const { heading, colors, day } = require("./grafikEkspor.service");

// =====================================================
// SUMBER DATA GIS BATAS RW
// =====================================================

const URL =
  "https://gis-dpmptsp.jakarta.go.id/arcgis/rest/services/Hosted/ADMINISTRASI_AR_RW/FeatureServer/18/query?where=UPPER(wadmkd)%20LIKE%20%27%25SRENGSENG%20SAWAH%25%27&outFields=*&returnGeometry=true&outSR=4326&f=geojson";

// =====================================================
// MENGAMBIL DATA BATAS RW
// =====================================================

const URL =
  "https://gis-dpmptsp.jakarta.go.id/arcgis/rest/services/Hosted/ADMINISTRASI_AR_RW/FeatureServer/18/query?where=UPPER(wadmkd)%20LIKE%20%27%25SRENGSENG%20SAWAH%25%27&outFields=*&returnGeometry=true&outSR=4326&f=geojson";

// Cache dalam memory untuk instance backend yang sama.
let cachedFeatures = null;
let cacheTime = 0;

const CACHE_DURATION = 24 * 60 * 60 * 1000;

// =====================================================
// AMBIL DATA GIS DENGAN RETRY
// =====================================================

async function getPeta() {
  const now = Date.now();

  // Gunakan cache jika masih berlaku.
  if (cachedFeatures && now - cacheTime < CACHE_DURATION) {
    console.log("[PETA PDF] Menggunakan cache GIS.");
    return cachedFeatures;
  }

  let lastError;

  for (let attempt = 1; attempt <= 3; attempt++) {
    try {
      console.log(`[PETA PDF] Request GIS percobaan ${attempt}/3`);

      const response = await fetch(URL, {
        signal: AbortSignal.timeout(25000),
        headers: {
          Accept: "application/geo+json, application/json",
          "User-Agent": "Monitoring-PSN/1.0",
        },
      });

      if (!response.ok) {
        throw new Error(`GIS HTTP Error: ${response.status}`);
      }

      const data = await response.json();

      if (data.error) {
        throw new Error(data.error.message || "GIS API Error");
      }

      if (!data.features?.length) {
        throw new Error("Data GIS kosong.");
      }

      // Simpan hasil berhasil.
      cachedFeatures = data.features;
      cacheTime = Date.now();

      console.log(
        `[PETA PDF] GIS berhasil. Jumlah fitur: ${data.features.length}`,
      );

      return cachedFeatures;
    } catch (error) {
      lastError = error;

      console.error(
        `[PETA PDF] Percobaan ${attempt} gagal:`,
        error.message,
        error.cause?.code || "",
      );

      if (attempt < 3) {
        await new Promise((resolve) => setTimeout(resolve, attempt * 1500));
      }
    }
  }

  // Jika request gagal, gunakan cache lama jika tersedia.
  if (cachedFeatures) {
    console.warn("[PETA PDF] GIS gagal. Menggunakan cache lama.");

    return cachedFeatures;
  }

  throw lastError || new Error("GIS tidak tersedia.");
}

// =====================================================
// NORMALISASI GEOMETRI
// =====================================================

function getPolygons(geometry) {
  if (!geometry || !geometry.coordinates) {
    return [];
  }

  if (geometry.type === "Polygon") {
    return [geometry.coordinates];
  }

  if (geometry.type === "MultiPolygon") {
    return geometry.coordinates;
  }

  return [];
}

// =====================================================
// PROYEKSI KOORDINAT GEOGRAFIS KE PDF
// =====================================================

function createProjection(points, area) {
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);

  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);

  const centerY = (minY + maxY) / 2;

  // Koreksi distorsi longitude berdasarkan lintang.
  const cos = Math.cos((centerY * Math.PI) / 180);

  const geoWidth = Math.max((maxX - minX) * cos, 0.000001);
  const geoHeight = Math.max(maxY - minY, 0.000001);

  // Mempertahankan rasio geografis peta.
  const scale = Math.min(area.width / geoWidth, area.height / geoHeight);

  const mapWidth = geoWidth * scale;
  const mapHeight = geoHeight * scale;

  const offsetX = area.x + (area.width - mapWidth) / 2;

  const offsetY = area.y + (area.height - mapHeight) / 2;

  return (point) => [
    offsetX + (point[0] - minX) * cos * scale,
    offsetY + (maxY - point[1]) * scale,
  ];
}

// =====================================================
// MENGGAMBAR POLYGON
// =====================================================

function drawPolygon(doc, polygon, project, fillColor) {
  if (!Array.isArray(polygon)) return;

  doc.save();

  for (const ring of polygon) {
    if (!Array.isArray(ring) || ring.length < 3) {
      continue;
    }

    ring.forEach((point, index) => {
      const [x, y] = project(point);

      if (index === 0) {
        doc.moveTo(x, y);
      } else {
        doc.lineTo(x, y);
      }
    });

    doc.closePath();
  }

  doc.lineWidth(0.6).fillAndStroke(fillColor, "#ffffff", "even-odd");

  doc.restore();
}

// =====================================================
// MENGAMBIL TITIK TENGAH RW UNTUK LABEL
// =====================================================

function getCenter(polygons) {
  const points = [];

  for (const polygon of polygons) {
    const outerRing = polygon[0];

    if (!outerRing) continue;

    for (const point of outerRing) {
      points.push(point);
    }
  }

  if (!points.length) return null;

  const total = points.reduce(
    (result, point) => {
      result.x += point[0];
      result.y += point[1];
      return result;
    },
    { x: 0, y: 0 },
  );

  return [total.x / points.length, total.y / points.length];
}

// =====================================================
// MENGGAMBAR LABEL RW
// =====================================================

function drawLabel(doc, text, x, y) {
  doc.save();

  doc
    .font("Helvetica-Bold")
    .fontSize(7)
    .fillColor("#222222")
    .text(text, x - 20, y - 5, {
      width: 40,
      align: "center",
      lineBreak: false,
    });

  doc.restore();
}

// =====================================================
// MENGGAMBAR LEGENDA
// =====================================================

function drawLegend(doc, startY) {
  const legend = [
    {
      key: "aman",
      label: "Aman: 98% atau lebih",
    },
    {
      key: "waspada",
      label: "Waspada: 95% – kurang dari 98%",
    },
    {
      key: "rawan",
      label: "Rawan: kurang dari 95%",
    },
    {
      key: "kosong",
      label: "Belum ada data ABJ",
    },
    {
      key: "luar",
      label: "Di luar cakupan ekspor",
    },
  ];

  let y = startY;

  for (const item of legend) {
    const color = colors[item.key] || "#cccccc";

    doc.save();

    doc.rect(40, y, 10, 10).fillAndStroke(color, "#999999");

    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor("#333333")
      .text(item.label, 58, y, {
        lineBreak: false,
      });

    doc.restore();

    y += 15;
  }

  return y;
}

// =====================================================
// FUNGSI UTAMA: MENGGAMBAR PETA KE PDF
// =====================================================

async function drawPeta(doc, a) {
  // Area halaman A4 portrait.
  const pageWidth = doc.page.width;
  const pageHeight = doc.page.height;

  const margin = 40;

  const availableWidth = pageWidth - margin * 2;

  // Pastikan judul dan peta tidak terpotong halaman.
  if (doc.y > pageHeight - 390) {
    doc.addPage();
  }

  heading(
    doc,
    "Peta Sebaran ABJ",
    a.last
      ? `${day(a.last)} – ${day(a.lastEnd)} | Laporan disetujui dalam cakupan ekspor`
      : "Tidak ada periode dengan laporan disetujui.",
  );

  if (!a.last) return;

  // ===================================================
  // AMBIL DATA GIS
  // ===================================================

  let features;

  try {
    features = await getPeta();
  } catch (error) {
    doc
      .fontSize(10)
      .fillColor("#cc3333")
      .text(
        "Peta tidak tersedia karena sumber GIS gagal diakses.",
        margin,
        doc.y + 10,
        { width: availableWidth },
      );

    doc
      .fontSize(8)
      .fillColor("#666666")
      .text(`Keterangan: ${error.message}`, margin, doc.y + 5, {
        width: availableWidth,
      });

    return;
  }

  // ===================================================
  // PERSIAPAN DATA RW
  // ===================================================

  const shapes = features
    .map((feature) => {
      const properties = feature.properties || {};

      const nomorRW = Number(
        String(properties.wadmrw || "").replace(/[^0-9]/g, ""),
      );

      const polygons = getPolygons(feature.geometry);

      if (!nomorRW || !polygons.length) {
        return null;
      }

      return {
        rw: `RW ${String(nomorRW).padStart(2, "0")}`,
        polygons,
      };
    })
    .filter(Boolean);

  if (!shapes.length) {
    doc
      .fontSize(10)
      .fillColor("#cc3333")
      .text(
        "Geometri batas RW tidak tersedia atau format GIS tidak sesuai.",
        margin,
        doc.y + 10,
        { width: availableWidth },
      );

    return;
  }

  // ===================================================
  // KUMPULKAN KOORDINAT
  // ===================================================

  const points = [];

  for (const shape of shapes) {
    for (const polygon of shape.polygons) {
      for (const ring of polygon) {
        for (const point of ring) {
          if (
            Array.isArray(point) &&
            Number.isFinite(point[0]) &&
            Number.isFinite(point[1])
          ) {
            points.push(point);
          }
        }
      }
    }
  }

  if (!points.length) {
    doc.text("Koordinat batas RW tidak tersedia.");
    return;
  }

  // ===================================================
  // TENTUKAN AREA PETA
  // ===================================================

  const mapTop = doc.y + 15;

  const mapArea = {
    x: margin,
    y: mapTop,
    width: availableWidth,
    height: 270,
  };

  const project = createProjection(points, mapArea);

  // ===================================================
  // GAMBAR SETIAP RW
  // ===================================================

  for (const shape of shapes) {
    const isOutside = a.filter?.rw && !a.filter.rw.includes(shape.rw);

    const report = a.latest?.find((item) => item.name === shape.rw);

    const category = isOutside ? "luar" : report?.kategori || "kosong";

    const fillColor = colors[category] || colors.kosong || "#cccccc";

    // Gambar seluruh polygon termasuk multipolygon.
    for (const polygon of shape.polygons) {
      drawPolygon(doc, polygon, project, fillColor);
    }

    // Tambahkan label RW.
    const center = getCenter(shape.polygons);

    if (center) {
      const [x, y] = project(center);

      drawLabel(doc, shape.rw, x, y);
    }
  }

  // ===================================================
  // LEGENDA DAN SUMBER
  // ===================================================

  doc.x = margin;
  doc.y = mapTop + mapArea.height + 15;

  const legendBottom = drawLegend(doc, doc.y);

  doc.font("Helvetica").fontSize(8).fillColor("#666666");

  const sourceText = "Sumber batas wilayah: GIS DPMPTSP DKI Jakarta.";

  // Jika legenda terlalu dekat dengan batas halaman,
  // pindahkan sumber ke halaman baru.
  if (legendBottom + 25 > pageHeight - margin) {
    doc.addPage();
    doc.y = margin;
  } else {
    doc.y = legendBottom + 5;
  }

  doc.text(sourceText, margin, doc.y, {
    width: availableWidth,
  });

  doc.x = margin;
  doc.y += 15;

  console.log(`[PETA PDF] Peta berhasil digambar: ${shapes.length} RW.`);
}

module.exports = {
  drawPeta,
};
