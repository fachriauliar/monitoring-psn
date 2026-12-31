const { google } = require("googleapis");
const { oauth2Client } = require("../config/googleSheets");
const layout = require("./layoutPdf.service");

// Pembatasan khusus foto untuk menjaga ukuran respons dan memori serverless.
const BATAS_DOKUMENTASI = 25;
const BATAS_FOTO = 3_500_000;
const BATAS_FILE = 4_000_000;
const mimeExt = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/heic": "heic",
  "image/heif": "heif",
  "image/bmp": "bmp",
  "image/tiff": "tiff",
  "image/avif": "avif",
};
const errorUkuran = () =>
  Object.assign(
    new Error(
      "Ukuran dokumentasi terlalu besar. Persempit filter wilayah atau periode.",
    ),
    { status: 413 },
  );

// Mengikuti halaman Dokumentasi: satu foto pertama per laporan.
function getFoto(value) {
  if (!value) return "";
  if (Array.isArray(value)) return value.map(getFoto).find(Boolean) || "";
  if (typeof value === "object")
    return getFoto(value.url || value.link || value.value);
  const text = String(value).trim();
  if (/^[\[{]/.test(text)) {
    try {
      return getFoto(JSON.parse(text));
    } catch {
      /* URL biasa */
    }
  }
  for (const match of text.match(/https?:\/\/[^\s<>"',]+/gi) || []) {
    try {
      return new URL(match).href;
    } catch {
      /* URL berikutnya */
    }
  }
  return "";
}

// Jangan melakukan fetch ke URL bebas dari database (mencegah SSRF).
function driveInfo(value) {
  try {
    const url = new URL(getFoto(value));
    if (
      url.hostname !== "drive.google.com" ||
      !["http:", "https:"].includes(url.protocol)
    )
      return null;
    const id =
      url.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/)?.[1] ||
      url.searchParams.get("id");
    if (!id || !/^[a-zA-Z0-9_-]{1,200}$/.test(id)) return null;
    const resourceKey = url.searchParams.get("resourcekey");
    return {
      id,
      resourceKey: /^[a-zA-Z0-9_-]{1,200}$/.test(resourceKey || "")
        ? resourceKey
        : null,
    };
  } catch {
    return null;
  }
}

async function unduhFoto(drive, value, sisa, format) {
  const info = driveInfo(value);
  if (!info) throw new Error("Tautan bukan file Google Drive yang didukung.");
  const options = {
    timeout: 8000,
    retry: false,
    ...(info.resourceKey
      ? {
          headers: {
            "X-Goog-Drive-Resource-Keys": `${info.id}/${info.resourceKey}`,
          },
        }
      : {}),
  };
  let meta;
  try {
    meta = (
      await drive.files.get(
        { fileId: info.id, fields: "mimeType,size", supportsAllDrives: true },
        options,
      )
    ).data;
  } catch {
    throw new Error("Foto tidak dapat diakses melalui Google Drive.");
  }
  const ext = mimeExt[meta.mimeType];
  if (!ext) throw new Error("File bukan format gambar yang didukung.");
  if (format === "pdf" && !["jpg", "png"].includes(ext))
    throw new Error(
      "Format foto tidak didukung PDF. Gunakan ZIP untuk foto asli.",
    );
  if (Number(meta.size) > sisa) throw errorUkuran();
  let stream;
  try {
    stream = (
      await drive.files.get(
        { fileId: info.id, alt: "media", supportsAllDrives: true },
        { ...options, responseType: "stream" },
      )
    ).data;
    const chunks = [];
    let size = 0;
    for await (const chunk of stream) {
      const buffer = Buffer.from(chunk);
      size += buffer.length;
      if (size > sisa) {
        stream.destroy();
        throw errorUkuran();
      }
      chunks.push(buffer);
    }
    if (!size) throw new Error("Foto kosong.");
    return { buffer: Buffer.concat(chunks), ext };
  } catch (error) {
    if (error.status === 413) throw error;
    throw new Error("Foto gagal diunduh dari Google Drive.");
  }
}

function bagianNama(value) {
  return (
    String(value ?? "tidak-diketahui")
      .replace(/[^a-zA-Z0-9_-]+/g, "-")
      .slice(0, 100) || "tidak-diketahui"
  );
}
function tanggal(value) {
  if (value instanceof Date && Number.isFinite(value.getTime()))
    return value.toISOString().slice(0, 10);
  const match = String(value || "").match(/^\d{4}-\d{2}-\d{2}/);
  return match?.[0] || "tanggal-tidak-diketahui";
}
function kirim(res, buffer, filename, ext, type) {
  if (buffer.length > BATAS_FILE) throw errorUkuran();
  res.set({
    "Content-Type": type,
    "Content-Disposition": `attachment; filename="${filename}.${ext}"`,
  });
  return res.send(buffer);
}
function collect(stream) {
  const chunks = [];
  return new Promise((resolve, reject) => {
    stream.on("data", (chunk) => chunks.push(chunk));
    stream.on("end", () => resolve(Buffer.concat(chunks)));
    stream.on("error", reject);
  });
}

async function sendDokumentasi(
  res,
  format,
  selected,
  headers,
  records,
  filename,
  { awal, akhir } = {},
) {
  if (!selected.length || selected.length > BATAS_DOKUMENTASI)
    throw Object.assign(new Error("Persempit filter dokumentasi."), {
      status: 400,
    });
  if (!process.env.GOOGLE_REFRESH_TOKEN)
    throw Object.assign(new Error("Google OAuth belum dikonfigurasi."), {
      status: 400,
    });
  const drive = google.drive({ version: "v3", auth: oauth2Client });
  const items = [];
  let sisa = BATAS_FOTO;
  for (let i = 0; i < selected.length; i++) {
    const row = selected[i];
    const item = { row, record: records[i], index: i + 1 };
    try {
      item.foto = await unduhFoto(
        drive,
        row.dokumentasi_kegiatan,
        sisa,
        format,
      );
      sisa -= item.foto.buffer.length;
    } catch (error) {
      if (error.status === 413) throw error;
      item.error = error.message;
    }
    items.push(item);
  }
  if (!items.some((item) => item.foto))
    throw Object.assign(
      new Error(
        "Tidak ada foto yang dapat diunduh. Periksa akses Google Drive dan format file.",
      ),
      { status: 400 },
    );

  if (format === "zip") {
    const archive = require("archiver")("zip", { zlib: { level: 6 } });
    const done = collect(archive);
    const manifest = [];
    for (const item of items) {
      const { row, foto, index } = item;
      const name = `${bagianNama(row.rw)}/${tanggal(row.tanggal_pelaksanaan)}/${bagianNama(row.kode_laporan)}-${index}.${foto?.ext || "txt"}`;
      if (foto) archive.append(foto.buffer, { name });
      manifest.push(
        `${row.kode_laporan || index} | ${row.rw} | ${tanggal(row.tanggal_pelaksanaan)} | ${foto ? name : item.error}`,
      );
    }
    archive.append(
      `Daftar dokumentasi (foto yang gagal diunduh dicatat di sini).\r\n\r\n${manifest.join("\r\n")}`,
      { name: "informasi-dokumentasi.txt" },
    );
    await Promise.all([archive.finalize(), done]);
    return kirim(res, await done, filename, "zip", "application/zip");
  }

  const PDFDocument = require("../config/pdfkit");
  const doc = new PDFDocument({ size: "A4", margin: 36, bufferPages: true });
  const done = collect(doc);
  const W = doc.page.width - 72;
  try {
    const periode = items.map(({ row }) => tanggal(row.periode)).sort();
    const jumlahFoto = items.filter((item) => item.foto).length;
    layout.heading(
      doc,
      "Laporan Dokumentasi Kegiatan PSN",
      `Kelurahan Srengseng Sawah | Total: ${items.length} data`,
      {
        waktuEkspor: layout.formatWaktuEkspor(),
        detail: `Periode mulai: ${awal || periode[0]} – ${akhir || periode.at(-1)} | Foto berhasil diunduh: ${jumlahFoto}/${items.length}`,
      },
    );
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (i > 0) doc.addPage();
      const fields = headers.filter((h) => h !== "Tautan dokumentasi");
      const values = item.record.filter(
        (_, index) => headers[index] !== "Tautan dokumentasi",
      );
      layout.cards(doc, fields, [values], { section: "Informasi dokumentasi" });
      if (doc.y + 330 > 755) doc.addPage();
      doc
        .font("Helvetica-Bold")
        .fontSize(11)
        .fillColor("#145b43")
        .text("Foto dokumentasi", 36, doc.y, { width: W })
        .moveDown(0.5);
      if (item.foto) {
        const top = doc.y;
        try {
          const image = doc.openImage(item.foto.buffer);
          if (image.width * image.height > 25_000_000)
            throw new Error("Resolusi terlalu besar");
          doc.image(image, 36, top, {
            fit: [W, 300],
            align: "center",
            valign: "center",
          });
          doc.x = 36;
          doc.y = top + 310;
        } catch {
          doc
            .font("Helvetica")
            .fontSize(9)
            .fillColor("#52635b")
            .text(
              "Foto tidak dapat dimuat dalam PDF. Gunakan format ZIP untuk foto asli.",
              36,
              top,
              { width: W },
            );
        }
      } else
        doc
          .font("Helvetica")
          .fontSize(9)
          .fillColor("#52635b")
          .text(item.error, 36, doc.y, { width: W });
    }
    layout.footer(doc);
    doc.end();
  } catch (error) {
    doc.destroy(error);
    await done.catch(() => {});
    throw error;
  }
  return kirim(res, await done, filename, "pdf", "application/pdf");
}

module.exports = { sendDokumentasi, BATAS_DOKUMENTASI };
