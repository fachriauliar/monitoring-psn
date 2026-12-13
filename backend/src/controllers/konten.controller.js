const { pool } = require("../config/database");

// ======================================================
// KONSTANTA
// ======================================================

const ALLOWED_TYPES = ["Berita", "Edukasi", "Pengumuman"];

const ALLOWED_STATUSES = ["Terbit", "Draf"];

const MAX_IMAGE_LENGTH = 3_000_000;

// ======================================================
// NORMALISASI DATA REQUEST
// Mendukung camelCase dan snake_case
// ======================================================

const normalizeContent = (body = {}) => {
  return {
    type: body.type ?? body.jenis_konten ?? "",
    title: body.title ?? body.judul_konten ?? "",
    category: body.category ?? body.kategori ?? "",
    image: body.image ?? body.gambar_sampul ?? "",
    summary: body.summary ?? body.ringkasan ?? "",
    body: body.body ?? body.isi_konten ?? "",
    author: body.author ?? body.penulis ?? "",
    status: body.status ?? body.status_publikasi ?? "",
  };
};

// ======================================================
// FORMAT DATA DATABASE KE FRONTEND
// ======================================================

const formatKonten = (row) => {
  let formattedDate = null;

  if (row.tanggal_publikasi) {
    const date = new Date(row.tanggal_publikasi);

    if (!Number.isNaN(date.getTime())) {
      formattedDate = date.toISOString().slice(0, 10);
    }
  }

  return {
    id: row.id_konten,
    type: row.jenis_konten,
    title: row.judul_konten,
    category: row.kategori,
    image: row.gambar_sampul || "",
    summary: row.ringkasan,
    body: row.isi_konten,
    author: row.penulis,
    status: row.status_publikasi,
    date: formattedDate,
  };
};

// ======================================================
// VALIDASI ROLE ADMIN
// ======================================================

const isAdmin = (req) => {
  const role = String(req.user?.role || req.user?.nama_role || "")
    .trim()
    .toLowerCase();

  return role === "admin";
};

// ======================================================
// VALIDASI ID
// ======================================================

const isValidId = (id) => {
  return id && /^[0-9]+$/.test(String(id));
};

// ======================================================
// VALIDASI DATA KONTEN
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

  if (typeof body !== "string" || !body.trim()) {
    return "Isi konten wajib diisi.";
  }

  if (typeof author !== "string" || !author.trim()) {
    return "Penulis wajib diisi.";
  }

  if (!ALLOWED_STATUSES.includes(status)) {
    return "Status publikasi tidak valid.";
  }

  if (image !== "" && typeof image !== "string") {
    return "Format gambar tidak valid.";
  }

  if (image && image.length > MAX_IMAGE_LENGTH) {
    return "Ukuran gambar terlalu besar. Maksimal 2 MB.";
  }

  if (
    image &&
    !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(image)
  ) {
    return "Format gambar harus PNG, JPG, atau WEBP.";
  }

  return null;
};

// ======================================================
// FORMAT RESPONSE ERROR
// ======================================================

const sendServerError = (res, message, error, label) => {
  console.error(`${label}:`, error);

  return res.status(500).json({
    success: false,
    message,
  });
};

// ======================================================
// GET KONTEN PUBLIK
// GET /api/konten/publik
// Tidak memerlukan login
// Hanya menampilkan konten berstatus Terbit
// ======================================================

exports.getKontenPublik = async (req, res) => {
  try {
    const result = await pool.query(`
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
      WHERE status_publikasi = 'Terbit'
      ORDER BY
        tanggal_publikasi DESC NULLS LAST,
        id_konten DESC
    `);

    return res.status(200).json({
      success: true,
      message: "Informasi publik berhasil diambil.",
      data: result.rows.map(formatKonten),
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
// GET SEMUA KONTEN
// GET /api/konten
// Wajib login
// ======================================================

exports.getAllKonten = async (req, res) => {
  try {
    const result = await pool.query(`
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
      "GET KONTEN ERROR",
    );
  }
};

// ======================================================
// GET STATISTIK KONTEN
// GET /api/konten/statistik
// Wajib login
// ======================================================

exports.getStatistik = async (req, res) => {
  try {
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
// GET DETAIL KONTEN
// GET /api/konten/:id
// Wajib login
// ======================================================

exports.getKontenById = async (req, res) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: "ID konten tidak valid.",
      });
    }

    const result = await pool.query(
      `
        SELECT *
        FROM konten
        WHERE id_konten = $1
      `,
      [id],
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Konten tidak ditemukan.",
      });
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
// TAMBAH KONTEN
// POST /api/konten
// Hanya admin
// ======================================================

exports.createKonten = async (req, res) => {
  try {
    if (!isAdmin(req)) {
      return res.status(403).json({
        success: false,
        message: "Anda tidak memiliki akses untuk menambahkan konten.",
      });
    }

    const content = normalizeContent(req.body);

    const validationError = validateContent(content);

    if (validationError) {
      return res.status(400).json({
        success: false,
        message: validationError,
      });
    }

    const { type, title, category, image, summary, body, author, status } =
      content;

    const result = await pool.query(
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
          $1, $2, $3, $4, $5, $6, $7, $8, CURRENT_DATE
        )
        RETURNING *
      `,
      [
        type,
        title.trim(),
        category.trim(),
        image || null,
        summary.trim(),
        body.trim(),
        author.trim(),
        status,
      ],
    );

    return res.status(201).json({
      success: true,
      message: "Konten berhasil ditambahkan.",
      data: formatKonten(result.rows[0]),
    });
  } catch (error) {
    return sendServerError(
      res,
      "Gagal menambahkan konten.",
      error,
      "CREATE KONTEN ERROR",
    );
  }
};

// ======================================================
// EDIT KONTEN
// PUT /api/konten/:id
// Hanya admin
// ======================================================

exports.updateKonten = async (req, res) => {
  try {
    if (!isAdmin(req)) {
      return res.status(403).json({
        success: false,
        message: "Anda tidak memiliki akses untuk mengubah konten.",
      });
    }

    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: "ID konten tidak valid.",
      });
    }

    const content = normalizeContent(req.body);

    const validationError = validateContent(content);

    if (validationError) {
      return res.status(400).json({
        success: false,
        message: validationError,
      });
    }

    const { type, title, category, image, summary, body, author, status } =
      content;

    const result = await pool.query(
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
        body.trim(),
        author.trim(),
        status,
        id,
      ],
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Konten tidak ditemukan.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Konten berhasil diperbarui.",
      data: formatKonten(result.rows[0]),
    });
  } catch (error) {
    return sendServerError(
      res,
      "Gagal memperbarui konten.",
      error,
      "UPDATE KONTEN ERROR",
    );
  }
};

// ======================================================
// HAPUS KONTEN
// DELETE /api/konten/:id
// Hanya admin
// ======================================================

exports.deleteKonten = async (req, res) => {
  try {
    if (!isAdmin(req)) {
      return res.status(403).json({
        success: false,
        message: "Anda tidak memiliki akses untuk menghapus konten.",
      });
    }

    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: "ID konten tidak valid.",
      });
    }

    const result = await pool.query(
      `
        DELETE FROM konten
        WHERE id_konten = $1
        RETURNING id_konten
      `,
      [id],
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Konten tidak ditemukan.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Konten berhasil dihapus.",
    });
  } catch (error) {
    return sendServerError(
      res,
      "Gagal menghapus konten.",
      error,
      "DELETE KONTEN ERROR",
    );
  }
};
