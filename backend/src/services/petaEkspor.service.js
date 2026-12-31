const fs = require("fs");
const path = require("path");

const { heading, colors, day } = require("./grafikEkspor.service");

// =====================================================
// KONFIGURASI GEOJSON LOKAL
// =====================================================

// Lokasi file:
// backend/data/batas-rw-srengseng-sawah.geojson

const GEOJSON_PATH = path.resolve(
  __dirname,
  "../../data/batas-rw-srengseng-sawah.geojson",
);

// =====================================================
// MEMBACA DATA BATAS RW DARI FILE LOKAL
// =====================================================

function getPeta() {
  try {
    if (!fs.existsSync(GEOJSON_PATH)) {
      throw new Error(`File GeoJSON tidak ditemukan: ${GEOJSON_PATH}`);
    }

    const rawData = fs.readFileSync(GEOJSON_PATH, "utf8");

    const data = JSON.parse(rawData);

    if (
      data.type !== "FeatureCollection" ||
      !Array.isArray(data.features) ||
      data.features.length === 0
    ) {
      throw new Error("Format GeoJSON tidak valid atau tidak memiliki fitur.");
    }

    console.log(
      `[PETA PDF] GeoJSON lokal berhasil dibaca: ${data.features.length} fitur.`,
    );

    return data.features;
  } catch (error) {
    console.error("[PETA PDF] Gagal membaca GeoJSON:", error.message);

    throw error;
  }
}

// =====================================================
// NORMALISASI GEOMETRI
// Mendukung Polygon dan MultiPolygon
// =====================================================

function getPolygons(geometry) {
  if (!geometry || !Array.isArray(geometry.coordinates)) {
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
// NORMALISASI NOMOR RW
// =====================================================

function normalizeRW(value) {
  const number = Number(String(value ?? "").replace(/[^0-9]/g, ""));

  if (!Number.isFinite(number) || number <= 0) {
    return null;
  }

  return `RW ${String(number).padStart(2, "0")}`;
}

// =====================================================
// VALIDASI DAN PENGAMBILAN KOORDINAT
// =====================================================

function getValidPoints(shapes) {
  const points = [];

  for (const shape of shapes) {
    for (const polygon of shape.polygons) {
      if (!Array.isArray(polygon)) continue;

      for (const ring of polygon) {
        if (!Array.isArray(ring)) continue;

        for (const point of ring) {
          if (
            Array.isArray(point) &&
            Number.isFinite(point[0]) &&
            Number.isFinite(point[1]) &&
            point[0] >= -180 &&
            point[0] <= 180 &&
            point[1] >= -90 &&
            point[1] <= 90
          ) {
            points.push(point);
          }
        }
      }
    }
  }

  return points;
}

// =====================================================
// PROYEKSI KOORDINAT GEOGRAFIS KE PDF
// Mempertahankan rasio peta
// =====================================================

function createProjection(points, area) {
  if (!points.length) {
    throw new Error("Koordinat peta tidak tersedia.");
  }

  const xs = points.map((point) => point[0]);
  const ys = points.map((point) => point[1]);

  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);

  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);

  const centerY = (minY + maxY) / 2;

  // Koreksi distorsi longitude berdasarkan lintang.
  const cos = Math.cos((centerY * Math.PI) / 180);

  const geoWidth = Math.max((maxX - minX) * cos, 0.000001);

  const geoHeight = Math.max(maxY - minY, 0.000001);

  // Skala disesuaikan dengan area gambar.
  const scale = Math.min(area.width / geoWidth, area.height / geoHeight);

  const mapWidth = geoWidth * scale;
  const mapHeight = geoHeight * scale;

  // Pusatkan peta secara horizontal dan vertikal.
  const offsetX = area.x + (area.width - mapWidth) / 2;

  const offsetY = area.y + (area.height - mapHeight) / 2;

  return (point) => {
    return [
      offsetX + (point[0] - minX) * cos * scale,

      offsetY + (maxY - point[1]) * scale,
    ];
  };
}

// =====================================================
// MENGGAMBAR POLYGON
// =====================================================

function drawPolygon(doc, polygon, project, fillColor) {
  if (!Array.isArray(polygon)) return;

  doc.save();

  let hasPath = false;

  for (const ring of polygon) {
    if (!Array.isArray(ring) || ring.length < 3) {
      continue;
    }

    const validRing = ring.filter(
      (point) =>
        Array.isArray(point) &&
        Number.isFinite(point[0]) &&
        Number.isFinite(point[1]),
    );

    if (validRing.length < 3) continue;

    validRing.forEach((point, index) => {
      const [x, y] = project(point);

      if (index === 0) {
        doc.moveTo(x, y);
      } else {
        doc.lineTo(x, y);
      }
    });

    doc.closePath();

    hasPath = true;
  }

  if (hasPath) {
    doc.lineWidth(0.6).fillAndStroke(fillColor, "#ffffff", "even-odd");
  }

  doc.restore();
}

// =====================================================
// MENGAMBIL TITIK TENGAH POLYGON UNTUK LABEL RW
// =====================================================

function getCenter(polygons) {
  const points = [];

  for (const polygon of polygons) {
    const outerRing = polygon?.[0];

    if (!Array.isArray(outerRing)) continue;

    for (const point of outerRing) {
      if (
        Array.isArray(point) &&
        Number.isFinite(point[0]) &&
        Number.isFinite(point[1])
      ) {
        points.push(point);
      }
    }
  }

  if (!points.length) return null;

  const xs = points.map((point) => point[0]);
  const ys = points.map((point) => point[1]);

  // Titik tengah bounding box.
  return [
    (Math.min(...xs) + Math.max(...xs)) / 2,
    (Math.min(...ys) + Math.max(...ys)) / 2,
  ];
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
// MENGGAMBAR LEGENDA PETA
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
// PERSIAPAN DATA RW
// =====================================================

function prepareShapes(features) {
  return features
    .map((feature) => {
      const properties = feature.properties || {};

      const rw = normalizeRW(properties.wadmrw);

      const polygons = getPolygons(feature.geometry);

      if (!rw || !polygons.length) {
        return null;
      }

      return {
        rw,
        polygons,
      };
    })
    .filter(Boolean);
}

// =====================================================
// MENENTUKAN KATEGORI WARNA ABJ
// =====================================================

function getCategory(shape, a) {
  const isOutside = a.filter?.rw && !a.filter.rw.includes(shape.rw);

  if (isOutside) {
    return "luar";
  }

  const report = a.latest?.find((item) => normalizeRW(item.name) === shape.rw);

  return report?.kategori || "kosong";
}

// =====================================================
// FUNGSI UTAMA: MENGGAMBAR PETA KE PDF
// =====================================================

async function drawPeta(doc, a) {
  const pageWidth = doc.page.width;
  const pageHeight = doc.page.height;

  const margin = 40;

  const availableWidth = pageWidth - margin * 2;

  // ===================================================
  // CEK RUANG HALAMAN
  // ===================================================

  const requiredHeight = 390;

  if (doc.y > pageHeight - requiredHeight) {
    doc.addPage();
  }

  // ===================================================
  // JUDUL PETA
  // ===================================================

  heading(
    doc,
    "Peta Sebaran ABJ",
    a.last
      ? `${day(a.last)} – ${day(a.lastEnd)} | Laporan disetujui dalam cakupan ekspor`
      : "Tidak ada periode dengan laporan disetujui.",
  );

  if (!a.last) {
    return;
  }

  // ===================================================
  // MEMBACA GEOJSON LOKAL
  // ===================================================

  let features;

  try {
    features = getPeta();
  } catch (error) {
    doc
      .font("Helvetica")
      .fontSize(10)
      .fillColor("#cc3333")
      .text(
        "Peta tidak tersedia karena data GeoJSON lokal gagal dibaca.",
        margin,
        doc.y + 10,
        {
          width: availableWidth,
        },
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

  const shapes = prepareShapes(features);

  if (!shapes.length) {
    doc
      .fontSize(10)
      .fillColor("#cc3333")
      .text(
        "Geometri batas RW tidak tersedia atau format GeoJSON tidak sesuai.",
        margin,
        doc.y + 10,
        {
          width: availableWidth,
        },
      );

    return;
  }

  // ===================================================
  // KUMPULKAN KOORDINAT VALID
  // ===================================================

  const points = getValidPoints(shapes);

  if (!points.length) {
    doc
      .fontSize(10)
      .fillColor("#cc3333")
      .text("Koordinat batas RW tidak tersedia.", margin, doc.y + 10, {
        width: availableWidth,
      });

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
  // MENGGAMBAR SETIAP RW
  // ===================================================

  for (const shape of shapes) {
    const category = getCategory(shape, a);

    const fillColor = colors[category] || colors.kosong || "#cccccc";

    // Gambar seluruh polygon RW.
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
  // MENGGAMBAR LEGENDA
  // ===================================================

  doc.x = margin;
  doc.y = mapTop + mapArea.height + 15;

  const legendBottom = drawLegend(doc, doc.y);

  // ===================================================
  // INFORMASI SUMBER DATA
  // ===================================================

  const sourceText =
    "Sumber batas wilayah: GIS DPMPTSP DKI Jakarta. Data GeoJSON tersimpan secara lokal pada backend Monitoring PSN.";

  // Periksa apakah sumber masih muat.
  if (legendBottom + 35 > pageHeight - margin) {
    doc.addPage();
    doc.y = margin;
  } else {
    doc.y = legendBottom + 5;
  }

  doc
    .font("Helvetica")
    .fontSize(8)
    .fillColor("#666666")
    .text(sourceText, margin, doc.y, {
      width: availableWidth,
    });

  doc.x = margin;
  doc.y += 15;

  // ===================================================
  // LOG HASIL
  // ===================================================

  console.log(`[PETA PDF] Peta berhasil digambar menggunakan GeoJSON lokal.`);

  console.log(`[PETA PDF] Jumlah RW: ${shapes.length}`);

  console.log(`[PETA PDF] Jumlah koordinat: ${points.length}`);
}

// =====================================================
// EXPORT MODULE
// =====================================================

module.exports = {
  drawPeta,
};
