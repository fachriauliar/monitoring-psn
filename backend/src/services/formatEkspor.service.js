const layout = require("./layoutPdf.service");
async function sendExport(
  res,
  format,
  headers,
  rows,
  filename,
  title = "Riwayat Aktivitas",
) {
  if (format === "csv") {
    const cell = (v) => {
      let s = String(v ?? "");
      if (/^[\s]*[=+@-]|^[\t\r\n]/.test(s)) s = "'" + s;
      return '"' + s.replace(/"/g, '""') + '"';
    };
    res.set({
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}.csv"`,
    });
    return res.send(
      "\uFEFF" +
        [headers, ...rows].map((r) => r.map(cell).join(",")).join("\r\n"),
    );
  }
  if (format === "xlsx") {
    const ExcelJS = require("exceljs");
    const book = new ExcelJS.Workbook();
    const sheet = book.addWorksheet(title);
    sheet.addRow(headers);
    rows.forEach((row) =>
      sheet.addRow(row.map((v) => (v == null ? "" : String(v)))),
    );
    sheet.columns.forEach((col, i) => {
      col.width = i === 7 ? 65 : 24;
    });
    sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    sheet.getRow(1).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF145B43" },
    };
    sheet.views = [{ state: "frozen", ySplit: 1 }];
    sheet.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1, column: headers.length },
    };
    const buffer = await book.xlsx.writeBuffer();
    res.set({
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}.xlsx"`,
    });
    return res.send(Buffer.from(buffer));
  }
  if (format !== "pdf") throw new Error("Format ekspor tidak valid.");
  const PDFDocument = require("pdfkit");
  const doc = new PDFDocument({ size: "A4", margin: 36, bufferPages: true });
  const chunks = [];
  const done = new Promise((resolve, reject) => {
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  // Desain seragam untuk seluruh ekspor PDF umum, termasuk riwayat aktivitas.
  const titles = {
    pengguna: "Data Pengguna",
    jumantik: "Data Jumantik",
    dokumentasi: "Dokumentasi Kegiatan",
    konten: "Kelola Konten",
  };
  layout.heading(
    doc,
    titles[title] || title,
    `Kelurahan Srengseng Sawah | Total: ${rows.length} data`,
    { waktuEkspor: layout.formatWaktuEkspor() },
  );
  layout.cards(doc, headers, rows, { section: titles[title] || title });
  layout.footer(doc);
  doc.end();
  const buffer = await done;
  res.set({
    "Content-Type": "application/pdf",
    "Content-Disposition": `attachment; filename="${filename}.pdf"`,
  });
  return res.send(buffer);
}
module.exports = { sendExport };

async function sendWilayah(res, format, sections, filename) {
  const send = (buffer, ext, type) => {
    res.set({
      "Content-Type": type,
      "Content-Disposition": `attachment; filename="${filename}.${ext}"`,
    });
    return res.send(Buffer.from(buffer));
  };
  if (format === "csv") {
    const archiver = require("archiver");
    const archive = archiver("zip", { zlib: { level: 6 } });
    const chunks = [];
    const done = new Promise((resolve, reject) => {
      archive.on("data", (c) => chunks.push(c));
      archive.on("end", () => resolve(Buffer.concat(chunks)));
      archive.on("error", reject);
    });
    const cell = (v) => {
      let s = String(v ?? "");
      if (/^[\s]*[=+@-]|^[\t\r\n]/.test(s)) s = "'" + s;
      return '"' + s.replace(/"/g, '""') + '"';
    };
    for (const section of sections)
      archive.append(
        "\uFEFF" +
          [section.headers, ...section.rows]
            .map((r) => r.map(cell).join(","))
            .join("\r\n"),
        { name: section.rt ? "data-rt.csv" : "data-rw.csv" },
      );
    await archive.finalize();
    return send(await done, "zip", "application/zip");
  }
  if (format === "xlsx") {
    const ExcelJS = require("exceljs");
    const book = new ExcelJS.Workbook();
    for (const section of sections) {
      const sheet = book.addWorksheet(section.title);
      sheet.addRow(section.headers);
      section.rows.forEach((r) => sheet.addRow(r));
      sheet.columns.forEach((c, i) => {
        c.width = i === 0 ? 8 : section.headers[i] === "Alamat" ? 55 : 24;
      });
      sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
      sheet.getRow(1).fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF145B43" },
      };
      sheet.views = [{ state: "frozen", ySplit: 1 }];
      sheet.autoFilter = {
        from: { row: 1, column: 1 },
        to: { row: 1, column: section.headers.length },
      };
    }
    return send(
      await book.xlsx.writeBuffer(),
      "xlsx",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    );
  }
  if (format !== "pdf") throw new Error("Format ekspor tidak valid.");
  const PDFDocument = require("pdfkit");
  const doc = new PDFDocument({ size: "A4", margin: 36, bufferPages: true });
  const chunks = [];
  const done = new Promise((resolve, reject) => {
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  // Mempertahankan pemisahan RW dan RT dengan kartu dan penomoran terpisah.
  layout.heading(
    doc,
    "Laporan Data Wilayah",
    `Kelurahan Srengseng Sawah | Total: ${sections[0].rows.length} RW dan ${sections[1].rows.length} RT`,
    { waktuEkspor: layout.formatWaktuEkspor() },
  );
  for (const section of sections) {
    layout.heading(doc, section.heading, `${section.rows.length} data`);
    layout.cards(doc, section.headers, section.rows, {
      section: section.heading,
      titleFor: (row) =>
        `${row[0]}. ${row[1]}${section.rt ? " - RT " + row[2] : ""}`,
    });
  }
  layout.footer(doc);
  doc.end();
  return send(await done, "pdf", "application/pdf");
}
module.exports.sendWilayah = sendWilayah;

// Menyusun PDF pemeriksaan dengan margin, kartu statistik, tabel dan detail dua kolom.
async function sendPemeriksaan(res, headers, records, filename, a, options) {
  const PDFDocument = require("pdfkit");
  const {
    heading,
    chart,
    ranking,
    donut,
    colors,
    fmt,
    day,
  } = require("./grafikEkspor.service");
  const { drawPeta } = require("./petaEkspor.service");
  const doc = new PDFDocument({ size: "A4", margin: 36, bufferPages: true });
  const chunks = [];
  const done = new Promise((resolve, reject) => {
    doc.on("data", (c) => chunks.push(c));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);
  });
  const W = doc.page.width - 72,
    green = "#145b43";
  const sub = `Tanggal pemeriksaan: ${day(a.awal)} – ${day(a.akhir)} | ${a.filter.rw?.join(", ") || "Semua RW"} | Analisis: laporan disetujui`;
  // Menjaga blok informasi agar tidak terpotong di batas halaman.
  const space = (h) => {
    if (doc.y + h > 755) doc.addPage();
    doc.x = 36;
  };
  const title = (t, subtitle) => {
    space(65);
    doc
      .font("Helvetica-Bold")
      .fontSize(15)
      .fillColor(green)
      .text(t, 36, doc.y, { width: W });
    doc
      .font("Helvetica")
      .fontSize(9)
      .fillColor("#52635b")
      .text(subtitle, { width: W })
      .moveDown(0.8);
  };
  // Menampilkan jumlah laporan, waktu ekspor WIB, dan cakupan pemeriksaan.
  layout.heading(
    doc,
    "Laporan Pemeriksaan PSN",
    `Kelurahan Srengseng Sawah | Total: ${records.length} data`,
    { waktuEkspor: layout.formatWaktuEkspor(), detail: sub },
  );
  // Membuat ringkasan statistik dalam tiga kolom.
  if (options.includes("ringkasan")) {
    title("Ringkasan pemeriksaan", "Analisis berdasarkan laporan disetujui");
    const cards = [
      ["Jumlah laporan", records.length],
      ["Laporan disetujui", a.valid.length],
      ["ABJ", fmt(a.overall.abj) + (a.overall.abj == null ? "" : "%")],
      ["Tempat diperiksa", fmt(a.overall.total)],
      ["Bebas jentik", fmt(a.overall.free)],
      ["Positif jentik", fmt(a.overall.positive)],
    ];
    const top = doc.y,
      cw = (W - 16) / 3;
    cards.forEach(([label, value], i) => {
      const x = 36 + (i % 3) * (cw + 8),
        y = top + Math.floor(i / 3) * 57;
      doc.roundedRect(x, y, cw, 49, 5).fill("#edf5ef");
      doc
        .font("Helvetica")
        .fontSize(9)
        .fillColor("#52635b")
        .text(label, x + 9, y + 7, { width: cw - 18 });
      doc
        .font("Helvetica-Bold")
        .fontSize(18)
        .fillColor(green)
        .text(String(value), x + 9, y + 22, { width: cw - 18 });
    });
    doc.x = 36;
    doc.y = top + 122;
  }
  if (options.includes("peta")) await drawPeta(doc, a);
  // Menampilkan rekap periode terakhir sebagai tabel dengan warna kategori.
  if (options.includes("rekap")) {
    space(440);
    title(
      "Rekapitulasi ABJ per RW",
      a.last
        ? `${day(a.last)} – ${day(a.lastEnd)} | Laporan disetujui`
        : "Tidak ada laporan disetujui.",
    );
    const cols = [
      ["Wilayah", 75],
      ["Diperiksa", 90],
      ["Positif", 75],
      ["ABJ", 80],
      ["Kategori", W - 320],
    ];
    let y = doc.y;
    doc.rect(36, y, W, 22).fill(green);
    let x = 36;
    cols.forEach(([label, w]) => {
      doc
        .font("Helvetica-Bold")
        .fontSize(9)
        .fillColor("#ffffff")
        .text(label, x + 7, y + 6, { width: w - 14 });
      x += w;
    });
    y += 22;
    for (let i = 1; i <= 19; i++) {
      const rw = "RW " + String(i).padStart(2, "0"),
        r = a.latest.find((r) => r.name === rw),
        k =
          a.filter.rw && !a.filter.rw.includes(rw)
            ? "luar"
            : r?.kategori || "kosong";
      const label =
        {
          aman: "Aman",
          waspada: "Waspada",
          rawan: "Rawan",
          kosong: "Belum ada data",
          luar: "Di luar cakupan",
        }[k] || k;
      doc.rect(36, y, W, 19).fill(i % 2 ? "#f0f5f1" : "#ffffff");
      const vals = [
        rw,
        fmt(r?.total),
        fmt(r?.positive),
        fmt(r?.abj) + (r?.abj == null ? "" : "%"),
        label,
      ];
      x = 36;
      vals.forEach((v, j) => {
        if (j === 4)
          layout.badge(doc, "Kategori ABJ", v, x + 7, y + 1, cols[j][1] - 14);
        else
          doc
            .font("Helvetica")
            .fontSize(9)
            .fillColor("#26352e")
            .text(v, x + 7, y + 5, { width: cols[j][1] - 14 });
        x += cols[j][1];
      });
      y += 19;
    }
    doc.x = 36;
    doc.y = y + 16;
  }
  // Grafik memakai data analisis yang sama; halaman baru hanya jika ruang kurang.
  if (options.includes("abj")) chart(doc, a, "abj", sub);
  if (options.includes("psn")) chart(doc, a, "psn", sub);
  if (options.includes("ranking")) ranking(doc, a, sub);
  if (options.includes("kategori")) donut(doc, a, sub);
  // Detail laporan tetap lengkap, disusun dua kolom dengan tinggi dinamis.
  space(170);
  title("Detail Data Pemeriksaan", "Seluruh laporan sesuai filter ekspor");
  layout.cards(doc, headers, records, { section: "Detail Data Pemeriksaan" });
  layout.footer(doc);
  doc.end();
  const buffer = await done;
  res.set({
    "Content-Type": "application/pdf",
    "Content-Disposition": `attachment; filename="${filename}.pdf"`,
  });
  return res.send(buffer);
}
module.exports.sendPemeriksaan = sendPemeriksaan;
