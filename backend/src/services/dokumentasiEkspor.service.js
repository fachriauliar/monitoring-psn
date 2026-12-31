const { google } = require("googleapis");
const { oauth2Client } = require("../config/googleSheets");
const layout = require("./layoutPdf.service");

// Pembatasan khusus lampiran untuk menjaga ukuran respons dan memori serverless.
const BATAS_DOKUMENTASI = 25;
const BATAS_LAMPIRAN = 3_500_000;
const BATAS_HALAMAN_LAMPIRAN = 100;
const BATAS_FILE = 4_000_000;
const BATAS_JUMLAH_FILE = 100;
const LEBAR_DOKUMENTASI = (8 / 2.54) * 72; // 8 cm dalam point PDF.
const TINGGI_DOKUMENTASI = (12 / 2.54) * 72;
const MARGIN = 36;
const BATAS_BAWAH = 755;
const GREEN = "#145b43";
const FIELD_TERSEMBUNYI = new Set([
  "tautan dokumentasi",
  "waktu dibuat",
  "terakhir diperbarui",
]);
const mimeExt = {
  "application/pdf": "pdf",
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

// Mendukung satu atau beberapa tautan dalam teks, array, atau objek JSON.
function getFotos(value) {
  if (!value) return [];
  if (Array.isArray(value)) return value.flatMap(getFotos);
  if (typeof value === "object")
    return getFotos(value.url || value.link || value.value);
  const text = String(value).trim();
  if (/^[\[{]/.test(text)) {
    try {
      return getFotos(JSON.parse(text));
    } catch {
      /* URL biasa */
    }
  }
  const result = [];
  for (const match of text.match(/https?:\/\/[^\s<>"',;]+/gi) || []) {
    try {
      result.push(new URL(match).href);
    } catch {
      /* URL berikutnya */
    }
  }
  return [...new Set(result)];
}
function getFoto(value) {
  return getFotos(value)[0] || "";
}

// Jangan melakukan fetch ke URL bebas dari database (mencegah SSRF).
function driveInfo(value) {
  try {
    const url = new URL(getFoto(value));
    if (
      !["drive.google.com", "drive.usercontent.google.com"].includes(
        url.hostname,
      ) ||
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

// Kode diagnostik aman: tidak mencatat URL, token, ID file, atau respons Google mentah.
function gagalFoto(code, message) {
  return Object.assign(new Error(message), { fotoCode: code });
}
function klasifikasiErrorGoogle(error) {
  const data = error.response?.data;
  const body =
    data && typeof data === "object" && !Buffer.isBuffer(data)
      ? data.error
      : null;
  const status = Number(error.response?.status ?? error.status ?? error.code);
  const reasons = [
    ...(Array.isArray(body?.errors) ? body.errors.map((x) => x.reason) : []),
    ...(Array.isArray(body?.details) ? body.details.map((x) => x.reason) : []),
    body?.status,
    typeof body === "string" ? body : null,
  ].filter(Boolean);
  const has = (...values) => values.some((v) => reasons.includes(v));
  if (has("accessNotConfigured", "SERVICE_DISABLED", "API_DISABLED")) {
    return gagalFoto(
      "DRIVE_API_DISABLED",
      "Google Drive API belum aktif pada project OAuth.",
    );
  }
  if (has("insufficientPermissions", "ACCESS_TOKEN_SCOPE_INSUFFICIENT")) {
    return gagalFoto(
      "DRIVE_SCOPE",
      "Token OAuth belum memiliki izin membaca Google Drive (drive.readonly).",
    );
  }
  if (
    has("invalid_grant", "invalid_client", "UNAUTHENTICATED") ||
    status === 401
  ) {
    return gagalFoto(
      "DRIVE_AUTH",
      "Autentikasi Google gagal. Periksa refresh token dan OAuth Client.",
    );
  }
  if (status === 404) {
    return gagalFoto(
      "DRIVE_NOT_FOUND",
      "File tidak ditemukan atau akun OAuth tidak memiliki akses baca.",
    );
  }
  if (
    status === 429 ||
    has("rateLimitExceeded", "userRateLimitExceeded", "dailyLimitExceeded")
  ) {
    return gagalFoto(
      "DRIVE_LIMIT",
      "Batas permintaan Google Drive tercapai. Coba lagi nanti.",
    );
  }
  if (status === 403) {
    return gagalFoto(
      "DRIVE_FORBIDDEN",
      "Google Drive menolak akses (403). Periksa API, scope OAuth, izin akun, dan pembatasan unduhan.",
    );
  }
  if (status === 400) {
    return gagalFoto(
      "DRIVE_BAD_REQUEST",
      "Permintaan Google Drive tidak valid (400). Periksa tautan atau konfigurasi OAuth.",
    );
  }
  if (
    error.code === "ETIMEDOUT" ||
    error.code === "ECONNABORTED" ||
    error.name === "AbortError"
  ) {
    return gagalFoto(
      "DRIVE_TIMEOUT",
      "Waktu pengunduhan Google Drive terlampaui.",
    );
  }
  return gagalFoto(
    "DRIVE_ERROR",
    "Google Drive gagal merespons atau file gagal diunduh.",
  );
}
async function unduhFoto(drive, value, sisa, format) {
  const info = driveInfo(value);
  if (!info)
    throw gagalFoto(
      "INVALID_LINK",
      "Tautan bukan file Google Drive yang didukung.",
    );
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
        {
          fileId: info.id,
          fields: "mimeType,size,capabilities(canDownload)",
          supportsAllDrives: true,
        },
        options,
      )
    ).data;
  } catch (error) {
    throw klasifikasiErrorGoogle(error);
  }
  if (meta.capabilities?.canDownload === false) {
    throw gagalFoto(
      "DOWNLOAD_DISABLED",
      "Pemilik file membatasi izin pengunduhan dokumentasi.",
    );
  }
  const ext = mimeExt[String(meta.mimeType || "").toLowerCase()];
  if (!ext)
    throw gagalFoto(
      "INVALID_FILE",
      "File Google Drive bukan gambar atau PDF yang didukung.",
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
    if (!size) throw gagalFoto("EMPTY_FILE", "File dokumentasi kosong.");
    const buffer = Buffer.concat(chunks);
    if (
      ext === "pdf" &&
      !buffer.subarray(0, 1024).includes(Buffer.from("%PDF-"))
    ) {
      throw gagalFoto(
        "INVALID_PDF",
        "File tidak memiliki header PDF yang valid.",
      );
    }
    return { buffer, ext };
  } catch (error) {
    if (error.status === 413 || error.fotoCode) throw error;
    if (stream && !stream.destroyed) stream.destroy();
    throw klasifikasiErrorGoogle(error);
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

// Menjaga rasio gambar dan halaman sumber tanpa memperbesar melebihi 8 cm.
function ukuranDokumentasi(width, height) {
  if (![width, height].every((v) => Number.isFinite(v) && v > 0)) {
    throw new Error("Ukuran dokumentasi tidak valid.");
  }
  const scale = Math.min(
    LEBAR_DOKUMENTASI / width,
    TINGGI_DOKUMENTASI / height,
    1,
  );
  return { width: width * scale, height: height * scale, scale };
}

function infoHalamanPdf(page) {
  const crop = page.getCropBox();
  const media = page.getMediaBox();
  const left = Math.max(crop.x, media.x);
  const bottom = Math.max(crop.y, media.y);
  const right = Math.min(crop.x + crop.width, media.x + media.width);
  const top = Math.min(crop.y + crop.height, media.y + media.height);
  const w = right - left,
    h = top - bottom;
  const rotation = ((page.getRotation().angle % 360) + 360) % 360;
  if (![0, 90, 180, 270].includes(rotation))
    throw new Error("Rotasi PDF tidak didukung.");
  const swap = rotation === 90 || rotation === 270;
  const size = ukuranDokumentasi(swap ? h : w, swap ? w : h);
  return {
    page,
    box: { left, bottom, right, top },
    rotation,
    width: size.width,
    height: size.height,
    drawWidth: w * size.scale,
    drawHeight: h * size.scale,
  };
}

// Konversi format gambar yang umum ke JPEG, sekaligus mengurangi resolusi berlebih.
async function siapkanGambar(foto) {
  const sharp = require("sharp");
  const { data, info } = await sharp(foto.buffer, {
    limitInputPixels: 25_000_000,
    animated: false,
    failOn: "error",
  })
    .rotate()
    .resize({
      width: 1100,
      height: 1400,
      fit: "inside",
      withoutEnlargement: true,
    })
    .flatten({ background: "#ffffff" })
    .jpeg({ quality: 82 })
    .toBuffer({ resolveWithObject: true });
  return {
    type: "image",
    buffer: data,
    ...ukuranDokumentasi(info.width, info.height),
  };
}

// Menyiapkan seluruh lampiran sebelum tata letak dibuat. PDF sumber tidak dipisah ke akhir.
async function siapkanLampiran(items, pdfLib) {
  let jumlahHalaman = 0;
  for (const item of items) {
    item.blocks = [];
    for (const file of item.files) {
      if (!file.foto) {
        item.blocks.push({ type: "error", message: file.error });
        continue;
      }
      try {
        if (file.foto.ext === "pdf") {
          const sumber = await pdfLib.PDFDocument.load(file.foto.buffer, {
            updateMetadata: false,
          });
          const pages = sumber.getPages();
          if (!pages.length) throw new Error("PDF kosong");
          if (jumlahHalaman + pages.length > BATAS_HALAMAN_LAMPIRAN) {
            throw Object.assign(
              new Error(
                "Jumlah halaman lampiran PDF melebihi 100. Persempit filter atau gunakan ZIP.",
              ),
              { status: 413 },
            );
          }
          const blocks = pages.map((page, i) => ({
            type: "pdf",
            ...infoHalamanPdf(page),
            caption:
              pages.length > 1
                ? `Dokumentasi PDF - Halaman ${i + 1}/${pages.length}`
                : null,
          }));
          jumlahHalaman += pages.length;
          item.blocks.push(...blocks);
        } else {
          item.blocks.push(await siapkanGambar(file.foto));
        }
      } catch (error) {
        if (error.status === 413 || error.code === "MODULE_NOT_FOUND")
          throw error;
        item.blocks.push({
          type: "error",
          message:
            file.foto.ext === "pdf"
              ? "PDF tidak dapat dibaca atau terenkripsi. Gunakan ZIP untuk file asli."
              : "Gambar tidak dapat ditampilkan. Gunakan ZIP untuk file asli.",
        });
      }
    }
  }
}

function judulLampiran(doc, W, continuation, item) {
  doc
    .font("Helvetica-Bold")
    .fontSize(11)
    .fillColor(GREEN)
    .text(
      continuation
        ? `Lampiran dokumentasi - ${item.row.kode_laporan || item.index} (lanjutan)`
        : "Lampiran dokumentasi",
      MARGIN,
      doc.y,
      { width: W },
    )
    .moveDown(0.5);
}

function tinggiBlok(doc, block, W) {
  doc.font("Helvetica").fontSize(9);
  if (block.type === "error")
    return doc.heightOfString(block.message, { width: W }) + 10;
  return block.height + (block.caption ? 15 : 0) + 10;
}

// Perkirakan tinggi kartu dua kolom berdasarkan teks yang benar-benar ditampilkan.
function tinggiKartu(doc, headers, values, W) {
  const cw = (W - 30) / 2;
  let h = 45;
  for (let i = 1; i < headers.length; i += 2) {
    let pair = 0;
    for (let j = i; j < Math.min(i + 2, headers.length); j++) {
      doc.font("Helvetica").fontSize(8);
      const lh = doc.heightOfString(String(headers[j]), { width: cw });
      doc.font("Helvetica").fontSize(9);
      const vh = doc.heightOfString(String(values[j] ?? "—"), {
        width: cw - 12,
      });
      pair = Math.max(pair, lh + vh + 4);
    }
    h += pair + 9;
  }
  return h + 10;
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
  if (!["pdf", "zip"].includes(format))
    throw Object.assign(new Error("Format dokumentasi harus PDF atau ZIP."), {
      status: 400,
    });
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
  let sisa = BATAS_LAMPIRAN;
  let jumlahFile = 0;
  const kegagalan = new Map();
  for (let i = 0; i < selected.length; i++) {
    const row = selected[i];
    const item = { row, record: records[i], index: i + 1, files: [] };
    const urls = getFotos(row.dokumentasi_kegiatan);
    // URL berbeda yang merujuk file Drive yang sama cukup diunduh satu kali per laporan.
    const unik = new Map();
    for (const url of urls.length ? urls : [""]) {
      const info = driveInfo(url);
      const key = info?.id || url;
      if (!unik.has(key) || info?.resourceKey) unik.set(key, url);
    }
    for (const url of unik.values()) {
      if (++jumlahFile > BATAS_JUMLAH_FILE) {
        throw Object.assign(
          new Error("Jumlah file dokumentasi melebihi 100. Persempit filter."),
          { status: 413 },
        );
      }
      const file = { index: item.files.length + 1 };
      try {
        file.foto = await unduhFoto(drive, url, sisa, format);
        sisa -= file.foto.buffer.length;
      } catch (error) {
        if (error.status === 413) throw error;
        file.error = error.fotoCode
          ? error.message
          : "Dokumentasi gagal diunduh.";
        const code = error.fotoCode || "UNKNOWN";
        const entry = kegagalan.get(code) || { count: 0, message: file.error };
        entry.count++;
        kegagalan.set(code, entry);
      }
      item.files.push(file);
    }
    items.push(item);
  }
  const jumlahBerhasil = items.reduce(
    (n, item) => n + item.files.filter((file) => file.foto).length,
    0,
  );
  if (kegagalan.size)
    console.warn(
      "[EKSPOR DOKUMENTASI]",
      Object.fromEntries(
        [...kegagalan].map(([code, entry]) => [code, entry.count]),
      ),
    );
  if (!jumlahBerhasil) {
    const alasan = [...kegagalan.values()]
      .sort((a, b) => b.count - a.count)
      .map(({ count, message }) => `${count} file: ${message}`)
      .join(" ");
    throw Object.assign(
      new Error(`Tidak ada file dokumentasi yang dapat diunduh. ${alasan}`),
      { status: 400 },
    );
  }

  // ZIP tetap menyimpan file asli, tanpa perubahan ukuran atau format.
  if (format === "zip") {
    const archive = require("archiver")("zip", { zlib: { level: 6 } });
    const done = collect(archive);
    const manifest = [];
    for (const item of items) {
      const { row, index } = item;
      for (const file of item.files) {
        const { foto } = file;
        const name = `${bagianNama(row.rw)}/${tanggal(row.tanggal_pelaksanaan)}/${bagianNama(row.kode_laporan)}-${index}-${file.index}.${foto?.ext || "txt"}`;
        if (foto) archive.append(foto.buffer, { name });
        manifest.push(
          `${row.kode_laporan || index} | ${row.rw} | ${tanggal(row.tanggal_pelaksanaan)} | ${foto ? name : file.error}`,
        );
      }
    }
    archive.append(
      `Daftar dokumentasi (file yang gagal diunduh dicatat di sini).\r\n\r\n${manifest.join("\r\n")}`,
      { name: "informasi-dokumentasi.txt" },
    );
    await Promise.all([archive.finalize(), done]);
    return kirim(res, await done, filename, "zip", "application/zip");
  }

  const pdfLib = require("pdf-lib");
  await siapkanLampiran(items, pdfLib);
  const PDFDocument = require("../config/pdfkit");
  const doc = new PDFDocument({
    size: "A4",
    margin: MARGIN,
    bufferPages: true,
  });
  const done = collect(doc);
  const W = doc.page.width - 2 * MARGIN;
  const slots = [];
  try {
    const periode = items.map(({ row }) => tanggal(row.periode)).sort();
    layout.heading(
      doc,
      "Laporan Dokumentasi Kegiatan PSN",
      `Kelurahan Srengseng Sawah | Total: ${items.length} data`,
      {
        waktuEkspor: layout.formatWaktuEkspor(),
        detail: `Periode mulai: ${awal || periode[0]} – ${akhir || periode.at(-1)} | File berhasil diunduh: ${jumlahBerhasil}/${jumlahFile}`,
      },
    );
    const indexes = headers
      .map((h, i) => ({ h, i }))
      .filter(
        ({ h }) => !FIELD_TERSEMBUNYI.has(String(h).trim().toLowerCase()),
      );
    const fields = indexes.map(({ h }) => h);
    for (const item of items) {
      const values = indexes.map(({ i }) => item.record[i]);
      // Pindah halaman hanya bila kartu dan dokumentasi pertama tidak muat.
      const firstHeight = item.blocks.length
        ? tinggiBlok(doc, item.blocks[0], W)
        : 0;
      if (
        doc.y + tinggiKartu(doc, fields, values, W) + 30 + firstHeight >
          BATAS_BAWAH &&
        doc.y > MARGIN + 120
      ) {
        doc.addPage();
      }
      layout.cards(doc, fields, [values], { section: "Informasi dokumentasi" });
      if (doc.y + 30 + firstHeight > BATAS_BAWAH) {
        doc.addPage();
        judulLampiran(doc, W, true, item);
      } else judulLampiran(doc, W, false, item);

      for (const block of item.blocks) {
        if (doc.y + tinggiBlok(doc, block, W) > BATAS_BAWAH) {
          doc.addPage();
          judulLampiran(doc, W, true, item);
        }
        if (block.type === "error") {
          doc
            .font("Helvetica")
            .fontSize(9)
            .fillColor("#52635b")
            .text(block.message, MARGIN, doc.y, { width: W })
            .moveDown(0.6);
          continue;
        }
        if (block.caption) {
          doc
            .font("Helvetica")
            .fontSize(9)
            .fillColor("#52635b")
            .text(block.caption, MARGIN, doc.y, { width: W, align: "center" });
          doc.y += 3;
        }
        const x = MARGIN + (W - block.width) / 2;
        const top = doc.y;
        if (block.type === "image") {
          doc.image(block.buffer, x, top, {
            width: block.width,
            height: block.height,
          });
        } else {
          // Sisakan ruang pada posisi ini untuk halaman PDF sumber (bukan halaman tambahan).
          slots.push({
            ...block,
            x,
            top,
            pageIndex: doc.bufferedPageRange().count - 1,
          });
        }
        doc.x = MARGIN;
        doc.y = top + block.height + 10;
      }
      doc.y += 10;
    }
    layout.footer(doc);
    doc.end();
  } catch (error) {
    doc.destroy(error);
    await done.catch(() => {});
    throw error;
  }
  const laporan = await done;
  if (!slots.length)
    return kirim(res, laporan, filename, "pdf", "application/pdf");

  // Tanam halaman PDF sumber tepat pada ruang yang disediakan PDFKit.
  // Nomor halaman tetap berasal dari laporan utama karena tidak ada halaman yang ditambahkan di sini.
  const gabungan = await pdfLib.PDFDocument.load(laporan, {
    updateMetadata: false,
  });
  const pages = gabungan.getPages();
  for (const slot of slots) {
    const target = pages[slot.pageIndex];
    const embedded = await gabungan.embedPage(slot.page, slot.box);
    const y = target.getHeight() - slot.top - slot.height;
    let drawX = slot.x;
    let drawY = y;
    // /Rotate di halaman PDF menyatakan rotasi searah jarum jam.
    if (slot.rotation === 90) drawY += slot.drawWidth;
    if (slot.rotation === 180) {
      drawX += slot.drawWidth;
      drawY += slot.drawHeight;
    }
    if (slot.rotation === 270) drawX += slot.drawHeight;
    target.drawPage(embedded, {
      x: drawX,
      y: drawY,
      width: slot.drawWidth,
      height: slot.drawHeight,
      rotate: pdfLib.degrees(-slot.rotation),
    });
  }
  return kirim(
    res,
    Buffer.from(await gabungan.save()),
    filename,
    "pdf",
    "application/pdf",
  );
}

module.exports = { sendDokumentasi, BATAS_DOKUMENTASI, unduhFoto };
