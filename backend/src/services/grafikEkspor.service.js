// Mengolah laporan valid dengan rumus ABJ yang sama dengan halaman publik.
const {
  hitungAbjPublik,
  getStatusZonaPublik,
  tambahHariPublik,
} = require("../controllers/laporanPsn.controller");
const categories = [
  "rumah_tangga",
  "perkantoran",
  "pendidikan",
  "tempat_umum",
  "tempat_olahraga",
  "tpm",
  "kesehatan",
];
const names = [
  "Rumah tangga",
  "Perkantoran",
  "Pendidikan",
  "Tempat umum",
  "Olahraga",
  "TPM",
  "Kesehatan",
];
const colors = {
  aman: "#16834b",
  waspada: "#d6a72b",
  rawan: "#dc3535",
  kosong: "#aab4bd",
  luar: "#e5e7eb",
};
const num = (v) =>
  v == null || v === "" ? null : Number.isFinite(Number(v)) ? Number(v) : null;
const sum = (rs, k) =>
  rs.every((r) => num(r[k]) !== null)
    ? rs.reduce((s, r) => s + num(r[k]), 0)
    : null;
const fmt = (v) =>
  v == null
    ? "—"
    : Number(v).toLocaleString("id-ID", { maximumFractionDigits: 2 });
const day = (v) => (v ? v.split("-").reverse().join("/") : "—");
function stats(rs) {
  const abj = hitungAbjPublik(rs),
    total = sum(rs, "jumlah_dikunjungi_seluruhnya"),
    positive = sum(rs, "jumlah_jentik_seluruhnya");
  return {
    abj,
    total,
    positive,
    free:
      total == null || positive == null || positive > total
        ? null
        : total - positive,
    kategori: getStatusZonaPublik(abj),
  };
}
function group(rs, key) {
  const m = new Map();
  for (const r of rs) {
    if (!r[key]) continue;
    if (!m.has(r[key])) m.set(r[key], []);
    m.get(r[key]).push(r);
  }
  return [...m].map(([name, rows]) => ({ name, ...stats(rows) }));
}
function analisis(rows, filter, awal, akhir) {
  const valid = rows.filter((r) => r.status_validasi === "valid" && r.periode);
  const periods = group(valid, "periode").sort((a, b) =>
    a.name.localeCompare(b.name),
  );
  const last = periods.at(-1)?.name;
  const latest = valid.filter((r) => r.periode === last);
  return {
    valid,
    periods,
    last,
    lastEnd: last ? tambahHariPublik(last, 6) : null,
    latest: group(latest, "rw"),
    rank: group(valid, "rw").sort(
      (a, b) => (b.positive ?? -1) - (a.positive ?? -1),
    ),
    categories: categories.map((k, i) => ({
      name: names[i],
      value: valid.length ? sum(valid, "jumlah_jentik_" + k) : null,
    })),
    overall: valid.length ? stats(valid) : {},
    filter,
    awal,
    akhir,
  };
}
// Menggambar grafik vektor langsung pada PDFKit, tanpa browser atau screenshot.
function heading(doc, title, sub) {
  if (doc.y > 620) doc.addPage();
  doc.x = 36;
  doc.font("Helvetica-Bold").fontSize(16).fillColor("#145b43").text(title);
  doc.font("Helvetica").fontSize(10).fillColor("#444444").text(sub).moveDown();
}
function chart(doc, a, type, sub) {
  const line = type === "abj";
  if (doc.y > 475) doc.addPage();
  heading(
    doc,
    line ? "Grafik Perkembangan ABJ" : "Grafik Pemeriksaan PSN",
    sub,
  );
  if (!a.periods.length) return doc.text("Tidak ada laporan disetujui.");
  for (let start = 0; start < a.periods.length; start += 12) {
    if (start) {
      doc.addPage();
    }
    if (start)
      heading(
        doc,
        line
          ? "Grafik Perkembangan ABJ (lanjutan)"
          : "Grafik Pemeriksaan PSN (lanjutan)",
        sub,
      );
    const rows = a.periods.slice(start, start + 12),
      x = 80,
      y = doc.y + 22,
      w = 465,
      h = 175,
      max = line ? 100 : Math.max(1, ...rows.map((r) => r.total ?? 0)),
      step = w / rows.length;
    for (let i = 0; i <= 4; i++) {
      const yy = y + h - (i * h) / 4;
      doc
        .strokeColor("#dce4de")
        .moveTo(x, yy)
        .lineTo(x + w, yy)
        .stroke();
      doc
        .fontSize(8)
        .fillColor("#444444")
        .text(fmt((max * i) / 4) + (line ? "%" : ""), 36, yy - 5, {
          width: 40,
          align: "right",
        });
    }
    if (line) {
      const yy = y + h - h * 0.95;
      doc
        .strokeColor("#d6a72b")
        .dash(4, { space: 3 })
        .moveTo(x, yy)
        .lineTo(x + w, yy)
        .stroke()
        .undash();
    }
    let prev = null;
    rows.forEach((r, i) => {
      const xx = x + step * (i + 0.5);
      if (line) {
        if (r.abj != null) {
          const yy = y + h - (r.abj * h) / 100;
          if (prev)
            doc
              .strokeColor(colors.aman)
              .moveTo(...prev)
              .lineTo(xx, yy)
              .stroke();
          doc.circle(xx, yy, 3).fill(colors.aman);
          doc
            .fontSize(8)
            .fillColor(colors.aman)
            .text(fmt(r.abj) + "%", xx - step / 2, yy - 15, {
              width: step,
              align: "center",
            });
          prev = [xx, yy];
        } else prev = null;
      } else if (r.free != null) {
        const bw = step * 0.65,
          fh = (r.free * h) / max,
          ph = (r.positive * h) / max;
        doc.rect(xx - bw / 2, y + h - fh, bw, fh).fill(colors.aman);
        doc.rect(xx - bw / 2, y + h - fh - ph, bw, ph).fill(colors.rawan);
        doc
          .fontSize(8)
          .fillColor("#333333")
          .text(fmt(r.total), xx - step / 2, y + h - fh - ph - 13, {
            width: step,
            align: "center",
          });
      }
      doc
        .fontSize(7)
        .fillColor("#333333")
        .text(day(r.name), xx - step / 2, y + h + 8, {
          width: step,
          align: "center",
        });
    });
    doc.x = 36;
    doc.y = y + h + 38;
    doc
      .fontSize(10)
      .fillColor("#333333")
      .text(
        line
          ? "Garis kuning: target ABJ 95%."
          : "Hijau: bebas jentik | Merah: positif jentik.",
      );
  }
}
function ranking(doc, a, sub) {
  if (doc.y > 380) doc.addPage();
  heading(doc, "Peringkat Temuan Jentik per RW", sub);
  const max = Math.max(1, ...a.rank.map((r) => r.positive ?? 0));
  for (const r of a.rank) {
    if (doc.y > 735) heading(doc, "Peringkat Temuan (lanjutan)", sub);
    const y = doc.y;
    doc.fontSize(10).fillColor("#333333").text(r.name, 36, y, { width: 65 });
    doc.rect(110, y + 2, 280, 8).fill("#e5ece7");
    if (r.positive != null)
      doc.rect(110, y + 2, (280 * r.positive) / max, 8).fill(colors.aman);
    doc
      .fillColor("#333333")
      .text(fmt(r.positive), 400, y, { width: 50, align: "right" });
    doc
      .fillColor(colors[r.kategori])
      .text(
        fmt(r.abj) + (r.abj == null ? "" : "%") + " " + r.kategori,
        455,
        y,
        { width: 100, align: "right" },
      );
    doc.x = 36;
    doc.y = y + 20;
  }
}
function donut(doc, a, sub) {
  if (doc.y > 480) doc.addPage();
  heading(doc, "Kategori Lokasi Temuan", sub);
  const total = a.categories.every((r) => r.value != null)
    ? a.categories.reduce((s, r) => s + r.value, 0)
    : null;
  const palette = [
    "#145b43",
    "#32936d",
    "#86c4a4",
    "#e7b83c",
    "#bd3535",
    "#4c8db7",
    "#9072b1",
  ];
  const top = doc.y + 8,
    cy = top + 80;
  let angle = -Math.PI / 2;
  if (total > 0) {
    a.categories.forEach((r, i) => {
      if (!r.value) return;
      const end = angle + (2 * Math.PI * r.value) / total;
      doc.moveTo(125, cy);
      for (let t = angle; t < end; t += 0.025)
        doc.lineTo(125 + 70 * Math.cos(t), cy + 70 * Math.sin(t));
      doc
        .lineTo(125 + 70 * Math.cos(end), cy + 70 * Math.sin(end))
        .closePath()
        .fill(palette[i]);
      angle = end;
    });
    doc.circle(125, cy, 48).fill("#ffffff");
    doc
      .fontSize(20)
      .fillColor("#145b43")
      .text(fmt(total), 68, cy - 10, { width: 114, align: "center" });
  }
  doc.x = 36;
  doc.y = top;
  a.categories.forEach((r, i) => {
    const y = doc.y;
    doc.circle(225, y + 5, 4).fill(palette[i]);
    doc
      .fontSize(11)
      .fillColor("#333333")
      .text(
        `${r.name}: ${fmt(r.value)} (${total > 0 ? fmt((r.value / total) * 100) + "%" : "—"})`,
        238,
        y,
        { width: 310 },
      );
    doc.x = 36;
    doc.y = y + 22;
  });
  doc.y = Math.max(doc.y, top + 160) + 12;
}
module.exports = { analisis, heading, chart, ranking, donut, colors, fmt, day };
