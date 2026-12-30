// Mengambil batas RW dari sumber GIS yang sama dengan PetaSebaranAdmin.jsx.
const { heading, colors, day } = require("./grafikEkspor.service");
const URL =
  "https://gis-dpmptsp.jakarta.go.id/arcgis/rest/services/Hosted/ADMINISTRASI_AR_RW/FeatureServer/18/query?where=UPPER(wadmkd)%20LIKE%20%27%25SRENGSENG%20SAWAH%25%27&outFields=*&returnGeometry=true&outSR=4326&f=geojson";
async function getPeta() {
  const res = await fetch(URL, { signal: AbortSignal.timeout(8000) });
  if (!res.ok) throw Error("GIS tidak tersedia");
  const data = await res.json();
  if (!data.features?.length) throw Error("Batas RW tidak tersedia");
  return data.features;
}
// Memproyeksikan koordinat geografis menjadi vektor PDF, mempertahankan proporsi lokal.
async function drawPeta(doc, a) {
  if (doc.y > 330) doc.addPage();
  heading(
    doc,
    "Peta Sebaran ABJ",
    a.last
      ? `${day(a.last)} – ${day(a.lastEnd)} | Laporan disetujui dalam cakupan ekspor`
      : "Tidak ada periode dengan laporan disetujui.",
  );
  if (!a.last) return;
  let features;
  try {
    features = await getPeta();
  } catch (e) {
    doc.text(
      "Peta tidak tersedia: sumber GIS gagal diakses. Rekap ABJ tetap dapat digunakan.",
    );
    return;
  }
  const shapes = features.flatMap((f) => {
    const n = Number(String(f.properties?.wadmrw ?? "").replace(/[^0-9]/g, ""));
    const g = f.geometry;
    if (!n || !g) return [];
    return [
      {
        rw: "RW " + String(n).padStart(2, "0"),
        polys:
          g.type === "Polygon"
            ? [g.coordinates]
            : g.type === "MultiPolygon"
              ? g.coordinates
              : [],
      },
    ];
  });
  const pts = shapes.flatMap((s) => s.polys.flat(2));
  if (!pts.length) {
    doc.text("Geometri RW tidak tersedia.");
    return;
  }
  const xs = pts.map((p) => p[0]),
    ys = pts.map((p) => p[1]);
  const minX = xs.reduce((a, b) => Math.min(a, b)),
    maxX = xs.reduce((a, b) => Math.max(a, b)),
    minY = ys.reduce((a, b) => Math.min(a, b)),
    maxY = ys.reduce((a, b) => Math.max(a, b));
  const top = doc.y + 8;
  const cos = Math.cos((((minY + maxY) / 2) * Math.PI) / 180),
    scale = Math.min(
      490 / ((maxX - minX) * cos || 1),
      290 / (maxY - minY || 1),
    );
  const project = (p) => [
    36 + (523 - (maxX - minX) * cos * scale) / 2 + (p[0] - minX) * cos * scale,
    top + (maxY - p[1]) * scale,
  ];
  for (const s of shapes) {
    const cat =
      a.filter.rw && !a.filter.rw.includes(s.rw)
        ? "luar"
        : a.latest.find((r) => r.name === s.rw)?.kategori || "kosong";
    for (const poly of s.polys) {
      for (const ring of poly) {
        ring.forEach((p, i) => {
          const xy = project(p);
          if (i) doc.lineTo(...xy);
          else doc.moveTo(...xy);
        });
        doc.closePath();
      }
      doc
        .fillColor(colors[cat])
        .strokeColor("#ffffff")
        .lineWidth(0.6)
        .fillAndStroke("even-odd");
    }
    const ring = s.polys[0]?.[0];
    if (ring?.length) {
      const center = ring.reduce(
        (p, q) => [p[0] + q[0] / ring.length, p[1] + q[1] / ring.length],
        [0, 0],
      );
      const [x, y] = project(center);
      doc
        .fontSize(7)
        .fillColor("#222222")
        .text(s.rw, x - 20, y, { width: 40, align: "center" });
    }
  }
  doc.x = 36;
  doc.y = top + 290 + 12;
  for (const [k, label] of Object.entries({
    aman: "Aman: 98% atau lebih",
    waspada: "Waspada 95% – < 98%",
    rawan: "Rawan < 95%",
    kosong: "Belum ada data ABJ",
    luar: "Di luar cakupan ekspor",
  })) {
    const y = doc.y;
    doc.rect(36, y, 10, 10).fill(colors[k]);
    doc.fontSize(10).fillColor("#333333").text(label, 52, y);
    doc.x = 36;
    doc.y = y + 14;
  }
  doc.fontSize(8).text("Sumber batas wilayah: GIS DPMPTSP DKI Jakarta.");
}
module.exports = { drawPeta };
