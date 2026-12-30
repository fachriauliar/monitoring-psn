// Komponen PDF bersama: margin, judul, kartu, badge dan nomor halaman.
const GREEN = "#145b43";
const M = 36,
  BOTTOM = 755;
const palettes = {
  green: ["#dcfce7", "#86efac", "#166534"],
  yellow: ["#fef3c7", "#fcd34d", "#92400e"],
  red: ["#fee2e2", "#fca5a5", "#991b1b"],
  orange: ["#ffedd5", "#fdba74", "#9a3412"],
  gray: ["#f1f5f9", "#cbd5e1", "#475569"],
};
const clean = (v) => (v == null || v === "" ? "—" : String(v));
function badgePalette(label, value) {
  if (!/^(status(?:\s.*)?|kategori abj|capaian target)$/i.test(label))
    return null;
  const v = clean(value).trim().toLowerCase();
  if (
    [
      "aman",
      "tercapai",
      "disetujui",
      "aktif",
      "terbit",
      "berhasil",
      "valid",
    ].includes(v)
  )
    return palettes.green;
  if (
    [
      "waspada",
      "menunggu validasi",
      "draf",
      "draft",
      "belum_diperiksa",
    ].includes(v)
  )
    return palettes.yellow;
  if (
    [
      "rawan",
      "tidak tercapai",
      "tidak disetujui",
      "nonaktif",
      "tidak aktif",
      "gagal",
      "perlu_perbaikan",
    ].includes(v)
  )
    return palettes.red;
  if (v === "sebagian") return palettes.orange;
  return palettes.gray;
}
// Badge memakai latar, garis tepi dan teks kontras; tinggi mengikuti teks.
function badge(doc, label, value, x, y, width) {
  const p = badgePalette(label, value) || palettes.gray;
  doc.font("Helvetica-Bold").fontSize(8.5);
  const w = Math.min(width, doc.widthOfString(clean(value)) + 14);
  const h = doc.heightOfString(clean(value), { width: w - 12 }) + 8;
  doc.roundedRect(x, y, w, h, 4).fillAndStroke(p[0], p[1]);
  doc.fillColor(p[2]).text(clean(value), x + 6, y + 4, { width: w - 12 });
  return h;
}
// Menghasilkan waktu pembuatan PDF dalam zona waktu Indonesia Barat.
function formatWaktuEkspor(sekarang = new Date()) {
  const tanggal = sekarang.toLocaleDateString("id-ID", {
    timeZone: "Asia/Jakarta",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
  const waktu = sekarang.toLocaleTimeString("en-GB", {
    timeZone: "Asia/Jakarta",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  return `${tanggal} ${waktu} WIB`;
}

// Membuat judul PDF; waktu ekspor hanya ditampilkan pada header utama.
function heading(doc, title, sub, { waktuEkspor, detail } = {}) {
  const W = doc.page.width - 2 * M;
  doc.font("Helvetica-Bold").fontSize(17);
  const th = doc.heightOfString(title, { width: W });
  doc.font("Helvetica").fontSize(9);
  const lines = [
    sub,
    waktuEkspor && `Diekspor pada: ${waktuEkspor}`,
    detail,
  ].filter(Boolean);
  const h =
    th +
    24 +
    lines.reduce(
      (sum, line) => sum + doc.heightOfString(line, { width: W }),
      0,
    );
  if (doc.y + h > BOTTOM) doc.addPage();
  doc.rect(M, doc.y, W, 4).fill(GREEN);
  doc.y += 12;
  doc
    .font("Helvetica-Bold")
    .fontSize(17)
    .fillColor(GREEN)
    .text(title, M, doc.y, { width: W });
  doc.font("Helvetica").fontSize(9).fillColor("#52635b");
  for (const line of lines) doc.text(line, M, doc.y, { width: W });
  doc.moveDown(0.9);
}
// Kartu dua kolom. Teks panjang dipecah menjadi blok lanjutan, bukan dipotong.
function cards(doc, headers, rows, { titleFor, section = "Detail data" } = {}) {
  const W = doc.page.width - 2 * M,
    cw = (W - 30) / 2;
  for (const row of rows) {
    const title = titleFor ? titleFor(row) : `${row[0]}. ${clean(row[1])}`;
    const fields = headers.slice(1).map((h, i) => [h, clean(row[i + 1])]);
    // Memecah nilai panjang dengan batas karakter konservatif agar tidak melampaui halaman.
    const blocks = [];
    for (const [h, v] of fields) {
      doc.font("Helvetica").fontSize(9);
      if (doc.heightOfString(v, { width: cw }) <= 240) {
        blocks.push([h, v]);
        continue;
      }
      let rest = v,
        first = true;
      while (rest.length) {
        let n = Math.min(rest.length, 1500);
        while (
          n > 1 &&
          doc.heightOfString(rest.slice(0, n), { width: cw }) > 240
        )
          n = Math.floor(n * 0.8);
        blocks.push([first ? h : h + " (lanjutan)", rest.slice(0, n)]);
        rest = rest.slice(n);
        first = false;
      }
    }
    const pairs = [];
    for (let i = 0; i < blocks.length; i += 2) {
      const cells = blocks.slice(i, i + 2);
      const h =
        Math.max(
          ...cells.map(([k, v]) => {
            doc.font("Helvetica").fontSize(8);
            const lh = doc.heightOfString(k, { width: cw });
            doc
              .font(badgePalette(k, v) ? "Helvetica-Bold" : "Helvetica")
              .fontSize(9);
            return (
              lh +
              4 +
              doc.heightOfString(v, { width: cw - 12 }) +
              (badgePalette(k, v) ? 8 : 0)
            );
          }),
        ) + 9;
      pairs.push({ cells, h });
    }
    let start = 0;
    while (start < pairs.length) {
      doc.font("Helvetica-Bold").fontSize(11);
      const t = title + (start ? " (lanjutan)" : "");
      const th = doc.heightOfString(t, { width: W - 20 }) + 16;
      if (doc.y + th + pairs[start].h + 12 > BOTTOM) {
        doc.addPage();
        heading(
          doc,
          section + " (lanjutan)",
          "Monitoring PSN | Kelurahan Srengseng Sawah",
        );
      }
      const top = doc.y;
      let end = start,
        height = th + 10;
      while (end < pairs.length && top + height + pairs[end].h <= BOTTOM) {
        height += pairs[end].h;
        end++;
      }
      if (end === start) throw Error("Blok PDF melebihi kapasitas halaman.");
      doc.roundedRect(M, top, W, height, 5).fillAndStroke("#ffffff", "#dce6df");
      doc.rect(M + 1, top + 1, W - 2, th - 1).fill("#edf5ef");
      doc
        .font("Helvetica-Bold")
        .fontSize(11)
        .fillColor(GREEN)
        .text(t, M + 10, top + 8, { width: W - 20 });
      let y = top + th + 7;
      for (const { cells, h } of pairs.slice(start, end)) {
        cells.forEach(([k, v], j) => {
          const x = M + 10 + j * (cw + 10);
          doc
            .font("Helvetica")
            .fontSize(8)
            .fillColor("#52635b")
            .text(k, x, y, { width: cw });
          const yy = doc.y + 3;
          if (badgePalette(k, v)) badge(doc, k, v, x, yy, cw);
          else
            doc
              .font("Helvetica")
              .fontSize(9)
              .fillColor("#26352e")
              .text(v, x, yy, { width: cw });
        });
        y += h;
      }
      doc.x = M;
      doc.y = top + height + 9;
      start = end;
    }
  }
}
function footer(doc) {
  const W = doc.page.width - 2 * M;
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    doc
      .strokeColor("#dce6df")
      .moveTo(M, 778)
      .lineTo(M + W, 778)
      .stroke();
    doc
      .font("Helvetica")
      .fontSize(8)
      .fillColor("#64748b")
      .text("Monitoring PSN | Kelurahan Srengseng Sawah", M, 790, {
        width: W - 60,
        lineBreak: false,
      });
    doc.text(`${i + 1} / ${range.count}`, M + W - 60, 790, {
      width: 60,
      align: "right",
      lineBreak: false,
    });
  }
}
module.exports = { heading, cards, footer, badge, formatWaktuEkspor };
