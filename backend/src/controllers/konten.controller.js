const { pool } = require("../config/database");
const sanitizeHtml = require("sanitize-html");

const {
  catatAktivitas,
  catatAktivitasAman,
  MODUL_AKTIVITAS,
  STATUS_AKTIVITAS,
} = require("../services/riwayatAktivitas.service");

// ======================================================
// KONSTANTA
// ======================================================

const ALLOWED_TYPES = ["Berita", "Edukasi", "Pengumuman"];

const ALLOWED_STATUSES = ["Terbit", "Draf"];

const MAX_IMAGE_SIZE = 2 * 1024 * 1024;
const MAX_IMAGE_LENGTH = 3_000_000;

const MAX_PUBLIC_LIMIT = 100;
const DEFAULT_PUBLIC_LIMIT = 12;

const TODAY_JAKARTA = "(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Jakarta')::date";

// ======================================================
// KONFIGURASI SANITASI HTML
// ======================================================

const ALLOWED_COLORS = [
  /^#[0-9a-f]{3,8}$/i,
  /^rgb\(\s*\d{1,3},\s*\d{1,3},\s*\d{1,3}\s*\)$/,
  /^rgba\(\s*\d{1,3},\s*\d{1,3},\s*\d{1,3},\s*(0|1|0?\.\d+)\s*\)$/,
  /^[a-z]+$/i,
];

const HTML_OPTIONS = {
  allowedTags: [
    ...new Set([
      ...sanitizeHtml.defaults.allowedTags,

      "p",
      "div",
      "span",
      "br",
      "hr",

      "h1",
      "h2",
      "h3",
      "h4",
      "h5",
      "h6",

      "strong",
      "b",
      "em",
      "i",
      "u",
      "s",
      "strike",
      "mark",
      "sub",
      "sup",

      "ul",
      "ol",
      "li",

      "blockquote",
      "pre",
      "code",

      "a",

      "table",
      "thead",
      "tbody",
      "tfoot",
      "tr",
      "th",
      "td",
      "caption",
    ]),
  ],

  allowedAttributes: {
    "*": ["style"],

    a: ["href", "title", "target", "rel"],

    ol: ["start"],

    td: ["colspan", "rowspan"],

    th: ["colspan", "rowspan", "scope"],
  },

  allowedStyles: {
    "*": {
      "text-align": [/^(left|right|center|justify)$/],

      color: ALLOWED_COLORS,

      "background-color": ALLOWED_COLORS,

      "font-weight": [/^(normal|bold|[1-9]00)$/],

      "font-style": [/^(normal|italic)$/],

      "text-decoration": [
        /^(none|underline|line-through|underline line-through)$/,
      ],

      "font-size": [
        /^\d{1,2}(\.\d+)?px$/,
        /^[0-3](\.\d+)?rem$/,
        /^[0-3](\.\d+)?em$/,
      ],

      "vertical-align": [/^(top|middle|bottom|baseline)$/],
    },
  },

  allowedSchemes: ["http", "https", "mailto"],

  allowProtocolRelative: false,

  transformTags: {
    a: (tagName, attribs) => {
      const attributes = { ...attribs };

      if (attributes.target === "_blank") {
        attributes.rel = "noopener noreferrer";
      } else {
        delete attributes.target;
      }

      return {
        tagName,
        attribs: attributes,
      };
    },
  },

  disallowedTagsMode: "discard",
};

// ======================================================
// HELPER SANITASI HTML
// ======================================================

const cleanHtml = (value) => {
  return sanitizeHtml(String(value ?? ""), HTML_OPTIONS);
};

// ======================================================
// HELPER ESCAPE HTML
// ======================================================

const escapeHtml = (value) => {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
};

// ======================================================
// HELPER NORMALISASI ISI KONTEN
// Mendukung HTML dan teks biasa.
// ======================================================

const cleanBody = (value) => {
  const text = String(value ?? "").trim();

  if (!text) {
    return "";
  }

  const containsHtml = /<\/?[a-z][^>]*>/i.test(text);

  if (containsHtml) {
    return cleanHtml(text);
  }

  const paragraphs = escapeHtml(text)
    .split(/\r?\n\s*\r?\n/)
    .map((paragraph) => {
      return `<p>${paragraph.replace(/\r?\n/g, "<br>")}</p>`;
    })
    .join("");

  return cleanHtml(paragraphs);
};

// ======================================================
// HELPER MENGAMBIL TEKS DARI HTML
// ======================================================

const plainText = (value) => {
  const text = String(value ?? "")
    .replace(/<\/(p|div|li|h[1-6]|tr|blockquote|td|th)>/gi, " ")
    .replace(/<br\s*\/?\s*>/gi, " ");

  return sanitizeHtml(text, {
    allowedTags: [],
    allowedAttributes: {},
  })
    .replace(/&nbsp;|&#160;|&#xA0;/gi, " ")
    .replace(/[\u00A0\u200B-\u200D\uFEFF]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
};

// ======================================================
// HELPER ESTIMASI WAKTU BACA
// Rata-rata 200 kata per menit.
// ======================================================

const calculateReadTime = (value) => {
  const text = plainText(value);

  if (!text) {
    return 1;
  }

  const totalWords = text.split(/\s+/).filter(Boolean).length;

  return Math.max(1, Math.ceil(totalWords / 200));
};

// ======================================================
// HELPER FORMAT TANGGAL
// Output: YYYY-MM-DD
// ======================================================

const formatDate = (value) => {
  if (!value) {
    return null;
  }

  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value)) {
    return value.slice(0, 10);
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find((part) => part.type === "year")?.value;

  const month = parts.find((part) => part.type === "month")?.value;

  const day = parts.find((part) => part.type === "day")?.value;

  return `${year}-${month}-${day}`;
};

// ======================================================
// HELPER VALIDASI ID
// ======================================================

const isValidId = (id) => {
  if (typeof id !== "string" && typeof id !== "number") {
    return false;
  }

  const value = String(id);

  if (!/^\d+$/.test(value)) {
    return false;
  }

  const number = Number(value);

  return Number.isSafeInteger(number) && number > 0;
};

// ======================================================
// HELPER ROLE PENGGUNA
// ======================================================

const getUserRole = (req) => {
  return String(req.user?.role || req.user?.nama_role || "")
    .trim()
    .toLowerCase();
};

const isAdmin = (req) => {
  return getUserRole(req) === "admin";
};

const canReadKonten = (req) => {
  return ["admin", "superadmin"].includes(getUserRole(req));
};

// ======================================================
// HELPER RESPONSE ERROR
// ======================================================

const sendError = (res, status, message) => {
  return res.status(status).json({
    success: false,
    message,
  });
};

const sendServerError = (res, message, error, label) => {
  console.error(`[KONTEN] ${label}:`, error.code || "INTERNAL_ERROR");

  return res.status(500).json({
    success: false,
    message,
  });
};

// ======================================================
// HELPER VALIDASI HAK AKSES
// ======================================================

const validateReadAccess = (req, res) => {
  if (!req.user) {
    sendError(res, 401, "Silakan login terlebih dahulu.");

    return false;
  }

  if (!canReadKonten(req)) {
    sendError(res, 403, "Anda tidak memiliki akses untuk melihat konten.");

    return false;
  }

  return true;
};

const validateAdminAccess = (req, res) => {
  if (!req.user) {
    sendError(res, 401, "Silakan login terlebih dahulu.");

    return false;
  }

  if (!isAdmin(req)) {
    sendError(res, 403, "Anda tidak memiliki akses untuk mengelola konten.");

    return false;
  }

  return true;
};

// ======================================================
// HELPER NORMALISASI DATA REQUEST
// Mendukung camelCase dan snake_case.
// ======================================================

const normalizeContent = (body = {}) => {
  const source = body ?? {};

  return {
    type: source.type ?? source.jenis_konten ?? "",

    title: source.title ?? source.judul_konten ?? "",

    category: source.category ?? source.kategori ?? "",

    image: source.image ?? source.gambar_sampul ?? "",

    summary: source.summary ?? source.ringkasan ?? "",

    body: source.body ?? source.isi_konten ?? "",

    author: source.author ?? source.penulis ?? "",

    status: source.status ?? source.status_publikasi ?? "",
  };
};

// ======================================================
// HELPER FORMAT DATA DATABASE KE FRONTEND
// ======================================================

const formatKonten = (row) => {
  const body = cleanBody(row.isi_konten || "");

  return {
    id: row.id_konten,

    type: row.jenis_konten,

    title: row.judul_konten,

    category: row.kategori,

    image: row.gambar_sampul || "",

    summary: row.ringkasan || "",

    body,

    author: row.penulis || "",

    status: row.status_publikasi,

    date: formatDate(row.tanggal_publikasi),

    readTime: calculateReadTime(body),
  };
};

// ======================================================
// HELPER VALIDASI GAMBAR SAMPUL
// Format PNG, JPEG, WEBP.
// Maksimal 2 MB.
// ======================================================

const validateImage = (image) => {
  if (!image) {
    return null;
  }

  if (typeof image !== "string") {
    return "Format gambar tidak valid.";
  }

  if (image.length > MAX_IMAGE_LENGTH) {
    return "Ukuran gambar maksimal 2 MB.";
  }

  const pattern = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/]+={0,2})$/;

  const match = image.match(pattern);

  if (!match) {
    return "Format gambar harus PNG, JPG, atau WEBP.";
  }

  const mimeType = match[1];

  const base64Data = match[2];

  try {
    const buffer = Buffer.from(base64Data, "base64");

    if (!buffer.length) {
      return "File gambar tidak valid.";
    }

    // Memastikan data Base64 valid.
    if (
      buffer.toString("base64").replace(/=+$/, "") !==
      base64Data.replace(/=+$/, "")
    ) {
      return "Data gambar Base64 tidak valid.";
    }

    // Memastikan ukuran gambar tidak melebihi batas.
    if (buffer.length > MAX_IMAGE_SIZE) {
      return "Ukuran gambar maksimal 2 MB.";
    }

    // Validasi signature PNG.
    const isPng =
      buffer.length >= 8 &&
      buffer
        .subarray(0, 8)
        .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));

    // Validasi signature JPEG.
    const isJpeg =
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff;

    // Validasi signature WEBP.
    const isWebp =
      buffer.length >= 12 &&
      buffer.toString("ascii", 0, 4) === "RIFF" &&
      buffer.toString("ascii", 8, 12) === "WEBP";

    const validSignature =
      (mimeType === "png" && isPng) ||
      (mimeType === "jpeg" && isJpeg) ||
      (mimeType === "webp" && isWebp);

    if (!validSignature) {
      return "Isi file tidak sesuai dengan format gambar.";
    }
  } catch {
    return "File gambar tidak dapat diproses.";
  }

  return null;
};

// ======================================================
// HELPER VALIDASI DATA KONTEN
// ======================================================

const validateContent = (content) => {
  const { type, title, category, image, summary, body, author, status } =
    content;

  if (!ALLOWED_TYPES.includes(type)) {
    return "Jenis konten tidak valid. Pilih Berita, Edukasi, atau Pengumuman.";
  }

  if (typeof title !== "string" || !title.trim()) {
    return "Judul konten wajib diisi.";
  }

  if (typeof category !== "string" || !category.trim()) {
    return "Kategori wajib diisi.";
  }

  if (typeof summary !== "string" || !summary.trim()) {
    return "Ringkasan konten wajib diisi.";
  }

  if (typeof body !== "string" || !plainText(cleanBody(body))) {
    return "Isi konten wajib diisi.";
  }

  if (typeof author !== "string" || !author.trim()) {
    return "Nama penulis wajib diisi.";
  }

  if (!ALLOWED_STATUSES.includes(status)) {
    return "Status publikasi tidak valid.";
  }

  if (typeof image !== "string") {
    return "Format gambar tidak valid.";
  }

  const imageError = validateImage(image);

  if (imageError) {
    return imageError;
  }

  return null;
};

// ======================================================
// HELPER PAGINATION
// ======================================================

const parsePositiveInteger = (value, fallback, maximum) => {
  if (typeof value !== "string" && typeof value !== "number") {
    return fallback;
  }

  if (!/^\d+$/.test(String(value))) {
    return fallback;
  }

  const parsed = Number(value);

  if (!Number.isSafeInteger(parsed) || parsed < 1) {
    return fallback;
  }

  return Math.min(parsed, maximum);
};

// ======================================================
// HELPER PENCATATAN RIWAYAT AKTIVITAS KONTEN
// ======================================================

const catatAktivitasKonten = async ({
  req,
  aktivitas,
  keterangan,
  status = STATUS_AKTIVITAS.BERHASIL,
  idReferensi = null,
  client = null,
}) => {
  const options = {
    req,

    modul: MODUL_AKTIVITAS.MANAJEMEN_KONTEN,

    aktivitas,

    keterangan,

    status,

    id_referensi: idReferensi,
  };

  // Pencatatan wajib dalam transaksi database.
  if (client) {
    return catatAktivitas({
      ...options,
      client,
    });
  }

  // Pencatatan kegagalan di luar transaksi.
  return catatAktivitasAman(options);
};

// ======================================================
// HELPER PENCATATAN AKTIVITAS GAGAL
// ======================================================

const gagalKonten = async ({
  req,
  res,
  aktivitas,
  message,
  keterangan,
  statusCode = 400,
  idReferensi = null,
}) => {
  await catatAktivitasKonten({
    req,

    aktivitas,

    keterangan,

    status: STATUS_AKTIVITAS.GAGAL,

    idReferensi,
  });

  return sendError(res, statusCode, message);
};

// ======================================================
// HELPER TRANSAKSI DATABASE
// ======================================================

const transaksiKonten = async (callback) => {
  const client = await pool.connect();

  let transactionActive = false;

  let destroyConnection = false;

  try {
    await client.query("BEGIN");

    transactionActive = true;

    const result = await callback(client);

    await client.query("COMMIT");

    transactionActive = false;

    return result;
  } catch (error) {
    if (transactionActive) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        destroyConnection = true;

        console.error(
          "[KONTEN] ROLLBACK ERROR:",
          rollbackError.code || "ROLLBACK_ERROR",
        );
      }
    } else {
      destroyConnection = true;
    }

    throw error;
  } finally {
    client.release(destroyConnection);
  }
};

// ======================================================
// HELPER ERROR KONTEN TIDAK DITEMUKAN
// ======================================================

const kontenTidakDitemukan = () => {
  const error = new Error("Konten tidak ditemukan.");

  error.code = "KONTEN_NOT_FOUND";

  return error;
};

// ======================================================
// QUERY DASAR DATA KONTEN
// ======================================================

const baseSelect = `
  SELECT
    id_konten,
    jenis_konten,
    judul_konten,
    kategori,
    gambar_sampul,
    ringkasan,
    isi_konten,
    penulis,
    status_publikasi,
    tanggal_publikasi
  FROM konten
`;

// ======================================================
// 01. GET KONTEN PUBLIK
// GET /api/konten/publik
//
// Tidak memerlukan login.
// Hanya menampilkan konten berstatus Terbit.
// ======================================================

const getKontenPublik = async (req, res) => {
  try {
    const { type, category, search, limit, page, excludeId } = req.query;

    const conditions = ["status_publikasi = 'Terbit'"];

    const params = [];

    // Filter jenis konten.
    if (
      type !== undefined &&
      type !== "" &&
      type !== "all" &&
      type !== "semua"
    ) {
      if (!ALLOWED_TYPES.includes(type)) {
        return sendError(res, 400, "Jenis konten tidak valid.");
      }

      params.push(type);

      conditions.push(`jenis_konten = $${params.length}`);
    }

    // Filter kategori.
    if (
      typeof category === "string" &&
      category.trim() &&
      category !== "all" &&
      category !== "semua"
    ) {
      params.push(category.trim());

      conditions.push(`kategori = $${params.length}`);
    }

    // Pencarian konten.
    if (typeof search === "string" && search.trim()) {
      const keyword = search.trim().slice(0, 200);

      params.push(`%${keyword}%`);

      const index = params.length;

      conditions.push(`
        (
          judul_konten ILIKE $${index}
          OR ringkasan ILIKE $${index}
          OR penulis ILIKE $${index}
          OR kategori ILIKE $${index}
        )
      `);
    }

    // Mengecualikan konten tertentu.
    if (excludeId !== undefined) {
      if (!isValidId(excludeId)) {
        return sendError(res, 400, "ID konten tidak valid.");
      }

      params.push(excludeId);

      conditions.push(`id_konten <> $${params.length}`);
    }

    // Pagination.
    const usePagination = limit !== undefined || page !== undefined;

    const currentPage = parsePositiveInteger(page, 1, 1_000_000);

    const pageLimit = parsePositiveInteger(
      limit,
      DEFAULT_PUBLIC_LIMIT,
      MAX_PUBLIC_LIMIT,
    );

    const offset = (currentPage - 1) * pageLimit;

    const whereClause = conditions.join(" AND ");

    // Menghitung jumlah konten.
    const countResult = await pool.query(
      `
        SELECT
          COUNT(*)::INTEGER AS total

        FROM konten

        WHERE ${whereClause}
      `,
      params,
    );

    const total = countResult.rows[0]?.total || 0;

    // Mengambil data konten.
    let sql = `
      ${baseSelect}

      WHERE ${whereClause}

      ORDER BY
        tanggal_publikasi DESC NULLS LAST,
        id_konten DESC
    `;

    const queryParams = [...params];

    if (usePagination) {
      queryParams.push(pageLimit);

      const limitIndex = queryParams.length;

      queryParams.push(offset);

      const offsetIndex = queryParams.length;

      sql += `
        LIMIT $${limitIndex}
        OFFSET $${offsetIndex}
      `;
    }

    const result = await pool.query(sql, queryParams);

    const totalPages = usePagination
      ? Math.ceil(total / pageLimit)
      : total > 0
        ? 1
        : 0;

    return res.status(200).json({
      success: true,

      message: "Informasi publik berhasil diambil.",

      data: result.rows.map(formatKonten),

      pagination: {
        total,

        page: usePagination ? currentPage : 1,

        limit: usePagination ? pageLimit : total,

        totalPages,

        hasNextPage: usePagination && currentPage < totalPages,

        hasPreviousPage: usePagination && currentPage > 1,
      },
    });
  } catch (error) {
    return sendServerError(
      res,
      "Gagal mengambil informasi publik.",
      error,
      "GET KONTEN PUBLIK ERROR",
    );
  }
};

// ======================================================
// 02. GET DETAIL KONTEN PUBLIK
// GET /api/konten/publik/:id
//
// Tidak memerlukan login.
// Konten Draf tidak dapat diakses.
// ======================================================

const getKontenPublikById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return sendError(res, 400, "ID konten tidak valid.");
    }

    const result = await pool.query(
      `
        ${baseSelect}

        WHERE id_konten = $1

          AND status_publikasi = 'Terbit'
      `,
      [id],
    );

    if (!result.rowCount) {
      return sendError(res, 404, "Informasi tidak ditemukan.");
    }

    return res.status(200).json({
      success: true,

      message: "Detail informasi berhasil diambil.",

      data: formatKonten(result.rows[0]),
    });
  } catch (error) {
    return sendServerError(
      res,
      "Gagal mengambil detail informasi.",
      error,
      "DETAIL KONTEN PUBLIK ERROR",
    );
  }
};

// ======================================================
// 03. GET SELURUH KONTEN
// GET /api/konten
//
// Khusus admin dan superadmin.
// Menampilkan konten Terbit maupun Draf.
// ======================================================

const getAllKonten = async (req, res) => {
  try {
    if (!validateReadAccess(req, res)) {
      return;
    }

    const result = await pool.query(`
      ${baseSelect}

      ORDER BY
        tanggal_publikasi DESC NULLS LAST,
        id_konten DESC
    `);

    return res.status(200).json({
      success: true,

      message: "Data konten berhasil diambil.",

      data: result.rows.map(formatKonten),
    });
  } catch (error) {
    return sendServerError(
      res,
      "Gagal mengambil data konten.",
      error,
      "GET ALL KONTEN ERROR",
    );
  }
};

// ======================================================
// 04. GET STATISTIK KONTEN
// GET /api/konten/statistik
//
// Khusus admin dan superadmin.
// ======================================================

const getStatistik = async (req, res) => {
  try {
    if (!validateReadAccess(req, res)) {
      return;
    }

    const result = await pool.query(`
      SELECT
        COUNT(*)::INTEGER AS total_konten,

        COUNT(*) FILTER (
          WHERE jenis_konten = 'Berita'
        )::INTEGER AS total_berita,

        COUNT(*) FILTER (
          WHERE jenis_konten = 'Edukasi'
        )::INTEGER AS total_edukasi,

        COUNT(*) FILTER (
          WHERE jenis_konten = 'Pengumuman'
        )::INTEGER AS total_pengumuman,

        COUNT(*) FILTER (
          WHERE status_publikasi = 'Terbit'
        )::INTEGER AS total_terbit,

        COUNT(*) FILTER (
          WHERE status_publikasi = 'Draf'
        )::INTEGER AS total_draf

      FROM konten
    `);

    const data = result.rows[0];

    return res.status(200).json({
      success: true,

      message: "Statistik konten berhasil diambil.",

      data: {
        total: data.total_konten,

        berita: data.total_berita,

        edukasi: data.total_edukasi,

        pengumuman: data.total_pengumuman,

        terbit: data.total_terbit,

        draf: data.total_draf,
      },
    });
  } catch (error) {
    return sendServerError(
      res,
      "Gagal mengambil statistik konten.",
      error,
      "STATISTIK KONTEN ERROR",
    );
  }
};

// ======================================================
// 05. GET DETAIL KONTEN DASHBOARD
// GET /api/konten/:id
//
// Khusus admin dan superadmin.
// Dapat melihat konten Terbit maupun Draf.
// ======================================================

const getKontenById = async (req, res) => {
  try {
    if (!validateReadAccess(req, res)) {
      return;
    }

    const { id } = req.params;

    if (!isValidId(id)) {
      return sendError(res, 400, "ID konten tidak valid.");
    }

    const result = await pool.query(
      `
        ${baseSelect}

        WHERE id_konten = $1
      `,
      [id],
    );

    if (!result.rowCount) {
      return sendError(res, 404, "Konten tidak ditemukan.");
    }

    return res.status(200).json({
      success: true,

      message: "Detail konten berhasil diambil.",

      data: formatKonten(result.rows[0]),
    });
  } catch (error) {
    return sendServerError(
      res,
      "Gagal mengambil detail konten.",
      error,
      "DETAIL KONTEN ERROR",
    );
  }
};

// ======================================================
// 06. TAMBAH KONTEN
// POST /api/konten
//
// Khusus admin.
// ======================================================

const createKonten = async (req, res) => {
  let aktivitas = "Menambahkan Konten";

  try {
    if (!validateAdminAccess(req, res)) {
      return;
    }

    // Normalisasi dan validasi data.
    const content = normalizeContent(req.body);

    const validationError = validateContent(content);

    if (validationError) {
      return await gagalKonten({
        req,
        res,
        aktivitas,

        message: validationError,

        keterangan:
          "Penambahan konten gagal karena data yang dimasukkan tidak valid.",
      });
    }

    const { type, title, category, image, summary, body, author, status } =
      content;

    // Sanitasi isi konten.
    const sanitizedBody = cleanBody(body);

    aktivitas =
      status === "Terbit"
        ? "Menambahkan dan Menerbitkan Konten"
        : "Menyimpan Konten sebagai Draf";

    // Menyimpan konten dan riwayat aktivitas.
    const data = await transaksiKonten(async (client) => {
      const result = await client.query(
        `
            INSERT INTO konten (
              jenis_konten,
              judul_konten,
              kategori,
              gambar_sampul,
              ringkasan,
              isi_konten,
              penulis,
              status_publikasi,
              tanggal_publikasi
            )

            VALUES (
              $1,
              $2,
              $3,
              $4,
              $5,
              $6,
              $7,
              $8,
              ${TODAY_JAKARTA}
            )

            RETURNING *
          `,
        [
          type,
          title.trim(),
          category.trim(),
          image || null,
          summary.trim(),
          sanitizedBody,
          author.trim(),
          status,
        ],
      );

      const dataKonten = result.rows[0];

      // Mencatat aktivitas dalam transaksi.
      await catatAktivitasKonten({
        req,

        aktivitas,

        keterangan:
          `Menambahkan konten ID ${dataKonten.id_konten} ` +
          `dengan jenis ${dataKonten.jenis_konten} ` +
          `dan status ${dataKonten.status_publikasi}.`,

        status: STATUS_AKTIVITAS.BERHASIL,

        idReferensi: dataKonten.id_konten,

        client,
      });

      return formatKonten(dataKonten);
    });

    return res.status(201).json({
      success: true,

      message:
        status === "Terbit"
          ? "Konten berhasil ditambahkan dan diterbitkan."
          : "Konten berhasil disimpan sebagai draf.",

      data,
    });
  } catch (error) {
    // Mencatat kegagalan setelah transaksi dibatalkan.
    await catatAktivitasKonten({
      req,

      aktivitas,

      keterangan:
        "Penambahan konten gagal karena terjadi kesalahan pada sistem.",

      status: STATUS_AKTIVITAS.GAGAL,
    });

    return sendServerError(
      res,
      "Gagal menambahkan konten.",
      error,
      "CREATE KONTEN ERROR",
    );
  }
};

// ======================================================
// 07. EDIT KONTEN
// PUT /api/konten/:id
//
// Khusus admin.
// Mendukung perubahan Draf menjadi Terbit
// maupun Terbit menjadi Draf.
// ======================================================

const updateKonten = async (req, res) => {
  const { id } = req.params;

  let aktivitas = "Memperbarui Konten";

  try {
    if (!validateAdminAccess(req, res)) {
      return;
    }

    // Validasi ID konten.
    if (!isValidId(id)) {
      return await gagalKonten({
        req,
        res,
        aktivitas,

        message: "ID konten tidak valid.",

        keterangan: "Perubahan konten gagal karena ID tidak valid.",
      });
    }

    // Normalisasi dan validasi data.
    const content = normalizeContent(req.body);

    const validationError = validateContent(content);

    if (validationError) {
      return await gagalKonten({
        req,
        res,
        aktivitas,

        message: validationError,

        keterangan:
          `Perubahan konten ID ${id} gagal ` +
          "karena data yang dimasukkan tidak valid.",

        idReferensi: id,
      });
    }

    const { type, title, category, image, summary, body, author, status } =
      content;

    const sanitizedBody = cleanBody(body);

    // Memperbarui konten dan mencatat aktivitas.
    const data = await transaksiKonten(async (client) => {
      // Mengambil dan mengunci data sebelum perubahan.
      const beforeResult = await client.query(
        `
            SELECT
              id_konten,
              jenis_konten,
              judul_konten,
              kategori,
              gambar_sampul,
              ringkasan,
              isi_konten,
              penulis,
              status_publikasi,
              tanggal_publikasi

            FROM konten

            WHERE id_konten = $1

            FOR UPDATE
          `,
        [id],
      );

      if (!beforeResult.rowCount) {
        throw kontenTidakDitemukan();
      }

      const dataSebelum = beforeResult.rows[0];

      // Menentukan jenis aktivitas berdasarkan
      // perubahan status publikasi.
      if (dataSebelum.status_publikasi === "Draf" && status === "Terbit") {
        aktivitas = "Menerbitkan Konten";
      } else if (
        dataSebelum.status_publikasi === "Terbit" &&
        status === "Draf"
      ) {
        aktivitas = "Mengembalikan Konten menjadi Draf";
      }

      // Memperbarui data konten.
      const result = await client.query(
        `
            UPDATE konten

            SET
              jenis_konten = $1,

              judul_konten = $2,

              kategori = $3,

              gambar_sampul = $4,

              ringkasan = $5,

              isi_konten = $6,

              penulis = $7,

              tanggal_publikasi = CASE
                WHEN
                  $8 = 'Terbit'

                  AND (
                    status_publikasi IS DISTINCT FROM 'Terbit'

                    OR tanggal_publikasi IS NULL
                  )

                THEN ${TODAY_JAKARTA}

                ELSE tanggal_publikasi
              END,

              status_publikasi = $8,

              updated_at = CURRENT_TIMESTAMP

            WHERE id_konten = $9

            RETURNING *
          `,
        [
          type,
          title.trim(),
          category.trim(),
          image || null,
          summary.trim(),
          sanitizedBody,
          author.trim(),
          status,
          id,
        ],
      );

      if (!result.rowCount) {
        throw kontenTidakDitemukan();
      }

      const dataSesudah = result.rows[0];

      // Menentukan bagian konten yang berubah.
      const fieldPerubahan = {
        jenis_konten: "jenis konten",

        judul_konten: "judul konten",

        kategori: "kategori",

        gambar_sampul: "gambar sampul",

        ringkasan: "ringkasan",

        isi_konten: "isi konten",

        penulis: "penulis",

        status_publikasi: "status publikasi",
      };

      const perubahan = Object.entries(fieldPerubahan)
        .filter(([field]) => {
          const sebelum = String(dataSebelum[field] ?? "");

          const sesudah = String(dataSesudah[field] ?? "");

          return sebelum !== sesudah;
        })
        .map(([, label]) => label);

      let deskripsiAktivitas =
        `Memperbarui konten ID ${dataSesudah.id_konten} ` +
        `dengan jenis ${dataSesudah.jenis_konten}.`;

      // Menambahkan informasi field yang berubah.
      if (perubahan.length > 0) {
        deskripsiAktivitas += ` Data yang diubah: ${perubahan.join(", ")}.`;
      } else {
        deskripsiAktivitas +=
          " Konten disimpan kembali tanpa perubahan isi data.";
      }

      // Menambahkan informasi perubahan status.
      if (dataSebelum.status_publikasi !== dataSesudah.status_publikasi) {
        deskripsiAktivitas +=
          ` Status berubah dari ${dataSebelum.status_publikasi} ` +
          `menjadi ${dataSesudah.status_publikasi}.`;
      }

      // Mencatat aktivitas dalam transaksi.
      await catatAktivitasKonten({
        req,

        aktivitas,

        keterangan: deskripsiAktivitas,

        status: STATUS_AKTIVITAS.BERHASIL,

        idReferensi: dataSesudah.id_konten,

        client,
      });

      return formatKonten(dataSesudah);
    });

    return res.status(200).json({
      success: true,

      message:
        status === "Terbit"
          ? "Konten berhasil diperbarui dan tersedia untuk publik."
          : "Konten berhasil diperbarui sebagai draf.",

      data,
    });
  } catch (error) {
    // Menangani konten yang tidak ditemukan.
    if (error.code === "KONTEN_NOT_FOUND") {
      return await gagalKonten({
        req,
        res,
        aktivitas,

        statusCode: 404,

        message: "Konten tidak ditemukan.",

        keterangan:
          `Perubahan konten ID ${id} gagal ` + "karena data tidak ditemukan.",

        idReferensi: id,
      });
    }

    // Mencatat kegagalan setelah transaksi dibatalkan.
    await catatAktivitasKonten({
      req,

      aktivitas,

      keterangan:
        "Perubahan konten gagal karena terjadi kesalahan pada sistem.",

      status: STATUS_AKTIVITAS.GAGAL,

      idReferensi: isValidId(id) ? id : null,
    });

    return sendServerError(
      res,
      "Gagal memperbarui konten.",
      error,
      "UPDATE KONTEN ERROR",
    );
  }
};

// ======================================================
// 08. HAPUS KONTEN
// DELETE /api/konten/:id
//
// Khusus admin.
// ======================================================

const deleteKonten = async (req, res) => {
  const { id } = req.params;

  const aktivitas = "Menghapus Konten";

  try {
    if (!validateAdminAccess(req, res)) {
      return;
    }

    // Validasi ID konten.
    if (!isValidId(id)) {
      return await gagalKonten({
        req,
        res,
        aktivitas,

        message: "ID konten tidak valid.",

        keterangan: "Penghapusan konten gagal karena ID tidak valid.",
      });
    }

    // Menghapus konten dan mencatat aktivitas.
    await transaksiKonten(async (client) => {
      const result = await client.query(
        `
            DELETE FROM konten

            WHERE id_konten = $1

            RETURNING
              id_konten,
              jenis_konten,
              status_publikasi
          `,
        [id],
      );

      if (!result.rowCount) {
        throw kontenTidakDitemukan();
      }

      const dataKonten = result.rows[0];

      // Mencatat aktivitas sebelum transaksi disimpan.
      await catatAktivitasKonten({
        req,

        aktivitas,

        keterangan:
          `Menghapus konten ID ${dataKonten.id_konten} ` +
          `dengan jenis ${dataKonten.jenis_konten} ` +
          `dan status ${dataKonten.status_publikasi}.`,

        status: STATUS_AKTIVITAS.BERHASIL,

        idReferensi: dataKonten.id_konten,

        client,
      });
    });

    return res.status(200).json({
      success: true,

      message: "Konten berhasil dihapus.",
    });
  } catch (error) {
    // Menangani konten yang tidak ditemukan.
    if (error.code === "KONTEN_NOT_FOUND") {
      return await gagalKonten({
        req,
        res,
        aktivitas,

        statusCode: 404,

        message: "Konten tidak ditemukan.",

        keterangan:
          `Penghapusan konten ID ${id} gagal ` + "karena data tidak ditemukan.",

        idReferensi: id,
      });
    }

    // Mencatat kegagalan setelah transaksi dibatalkan.
    await catatAktivitasKonten({
      req,

      aktivitas,

      keterangan:
        "Penghapusan konten gagal karena terjadi kesalahan pada sistem.",

      status: STATUS_AKTIVITAS.GAGAL,

      idReferensi: isValidId(id) ? id : null,
    });

    return sendServerError(
      res,
      "Gagal menghapus konten.",
      error,
      "DELETE KONTEN ERROR",
    );
  }
};

// ======================================================
// EXPORT CONTROLLER
// ======================================================

module.exports = {
  getKontenPublik,
  getKontenPublikById,
  getAllKonten,
  getStatistik,
  getKontenById,
  createKonten,
  updateKonten,
  deleteKonten,
};
