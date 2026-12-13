const bcrypt = require("bcrypt");
const fs = require("fs");
const path = require("path");
const { query } = require("../config/database");

const BCRYPT_ROUNDS = Number(process.env.BCRYPT_ROUNDS || 12);

const PROFILE_UPLOAD_DIRECTORY = path.join(__dirname, "../../uploads/profiles");

// =========================================================
// HELPER
// =========================================================

function isValidBcryptRounds() {
  return (
    Number.isInteger(BCRYPT_ROUNDS) &&
    BCRYPT_ROUNDS >= 10 &&
    BCRYPT_ROUNDS <= 15
  );
}

function profileColumns() {
  return `
    id_pengguna,
    nama_lengkap,
    nip,
    email,
    no_hp,
    jabatan,
    bagian,
    pangkat_golongan,
    foto_profil,
    role,
    status_akun,
    wajib_ubah_password,
    created_at,
    updated_at
  `;
}

function getProfileId(req) {
  return req.user?.id_pengguna;
}

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function deleteOldProfilePhoto(photoPath) {
  if (!photoPath) return;

  const filename = path.basename(photoPath);
  const fullPath = path.join(PROFILE_UPLOAD_DIRECTORY, filename);

  fs.unlink(fullPath, (error) => {
    if (error && error.code !== "ENOENT") {
      console.error("Gagal menghapus foto profil lama:", error);
    }
  });
}

// =========================================================
// 1. GET PROFILE
// GET /api/profile
// =========================================================

async function getProfile(req, res, next) {
  try {
    const userId = getProfileId(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Autentikasi pengguna tidak valid.",
      });
    }

    const result = await query(
      `SELECT ${profileColumns()}
       FROM pengguna
       WHERE id_pengguna = $1`,
      [userId],
    );

    if (!result.rowCount) {
      return res.status(404).json({
        success: false,
        message: "Profil pengguna tidak ditemukan.",
      });
    }

    return res.status(200).json({
      success: true,
      message: "Profil berhasil diambil.",
      data: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
}

// =========================================================
// 2. UPDATE PROFILE
// PUT /api/profile
// =========================================================

async function updateProfile(req, res, next) {
  let uploadedPhotoPath = null;

  try {
    const userId = getProfileId(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Autentikasi pengguna tidak valid.",
      });
    }

    // Data teks diterima dari multipart/form-data
    const nama_lengkap = normalizeText(req.body?.nama_lengkap);
    const nip = normalizeText(req.body?.nip);
    const email = normalizeText(req.body?.email).toLowerCase();
    const no_hp = normalizeText(req.body?.no_hp);
    const jabatan = normalizeText(req.body?.jabatan);
    const bagian = normalizeText(req.body?.bagian);
    const pangkat_golongan = normalizeText(req.body?.pangkat_golongan);

    // Validasi data wajib
    const validationErrors = [];

    if (!nama_lengkap) {
      validationErrors.push("Nama lengkap wajib diisi.");
    }

    if (!email) {
      validationErrors.push("Email wajib diisi.");
    }

    if (nama_lengkap.length > 150) {
      validationErrors.push("Nama lengkap maksimal 150 karakter.");
    }

    if (email.length > 150) {
      validationErrors.push("Email maksimal 150 karakter.");
    }

    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (email && !emailPattern.test(email)) {
      validationErrors.push("Format email tidak valid.");
    }

    if (nip.length > 30) {
      validationErrors.push("NIP maksimal 30 karakter.");
    }

    if (no_hp.length > 25) {
      validationErrors.push("Nomor telepon maksimal 25 karakter.");
    }

    if (jabatan.length > 120) {
      validationErrors.push("Jabatan maksimal 120 karakter.");
    }

    if (bagian.length > 120) {
      validationErrors.push("Bagian maksimal 120 karakter.");
    }

    if (pangkat_golongan.length > 50) {
      validationErrors.push("Pangkat/golongan maksimal 50 karakter.");
    }

    if (validationErrors.length > 0) {
      return res.status(400).json({
        success: false,
        message: validationErrors,
      });
    }

    // Ambil data profil lama
    const currentResult = await query(
      `SELECT foto_profil
       FROM pengguna
       WHERE id_pengguna = $1`,
      [userId],
    );

    if (!currentResult.rowCount) {
      return res.status(404).json({
        success: false,
        message: "Profil pengguna tidak ditemukan.",
      });
    }

    const oldPhoto = currentResult.rows[0].foto_profil;

    // Foto baru dari Multer
    const newPhoto = req.file || null;

    if (newPhoto) {
      uploadedPhotoPath = `/uploads/profiles/${newPhoto.filename}`;
    }

    // Jika tidak ada foto baru, gunakan foto lama
    const finalPhotoPath = newPhoto ? uploadedPhotoPath : oldPhoto;

    // Update profil
    const result = await query(
      `UPDATE pengguna
       SET
         nama_lengkap = $1,
         nip = NULLIF($2, ''),
         email = $3,
         no_hp = NULLIF($4, ''),
         jabatan = NULLIF($5, ''),
         bagian = NULLIF($6, ''),
         pangkat_golongan = NULLIF($7, ''),
         foto_profil = $8,
         updated_at = NOW()
       WHERE id_pengguna = $9
       RETURNING ${profileColumns()}`,
      [
        nama_lengkap,
        nip,
        email,
        no_hp,
        jabatan,
        bagian,
        pangkat_golongan,
        finalPhotoPath,
        userId,
      ],
    );

    if (!result.rowCount) {
      return res.status(404).json({
        success: false,
        message: "Profil pengguna tidak ditemukan.",
      });
    }

    // Hapus foto lama hanya setelah database berhasil diperbarui
    if (newPhoto && oldPhoto && oldPhoto !== finalPhotoPath) {
      deleteOldProfilePhoto(oldPhoto);
    }

    return res.status(200).json({
      success: true,
      message: "Profil berhasil diperbarui.",
      data: result.rows[0],
    });
  } catch (error) {
    // Hapus file baru jika proses penyimpanan database gagal
    if (uploadedPhotoPath) {
      deleteOldProfilePhoto(uploadedPhotoPath);
    }

    if (error.code === "23505") {
      return res.status(409).json({
        success: false,
        message: "Email atau NIP sudah digunakan pengguna lain.",
      });
    }

    next(error);
  }
}

// =========================================================
// 3. CHANGE PASSWORD
// PATCH /api/auth/change-password
// =========================================================

async function changePassword(req, res, next) {
  try {
    const userId = getProfileId(req);

    if (!userId) {
      return res.status(401).json({
        success: false,
        message: "Autentikasi pengguna tidak valid.",
      });
    }

    const { password_lama, password_baru } = req.body || {};

    if (
      typeof password_lama !== "string" ||
      typeof password_baru !== "string" ||
      !password_lama ||
      !password_baru
    ) {
      return res.status(400).json({
        success: false,
        message: "Password lama dan password baru wajib diisi.",
      });
    }

    if (password_baru.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password baru minimal 8 karakter.",
      });
    }

    if (Buffer.byteLength(password_baru, "utf8") > 72) {
      return res.status(400).json({
        success: false,
        message: "Password baru maksimal 72 byte.",
      });
    }

    if (password_lama === password_baru) {
      return res.status(400).json({
        success: false,
        message: "Password baru harus berbeda dari password lama.",
      });
    }

    if (!isValidBcryptRounds()) {
      return res.status(500).json({
        success: false,
        message: "Konfigurasi BCRYPT_ROUNDS tidak valid.",
      });
    }

    const current = await query(
      `SELECT password_hash
       FROM pengguna
       WHERE id_pengguna = $1`,
      [userId],
    );

    if (!current.rowCount) {
      return res.status(404).json({
        success: false,
        message: "Akun pengguna tidak ditemukan.",
      });
    }

    const valid = await bcrypt.compare(
      password_lama,
      current.rows[0].password_hash,
    );

    if (!valid) {
      return res.status(400).json({
        success: false,
        message: "Password lama tidak sesuai.",
      });
    }

    const hash = await bcrypt.hash(password_baru, BCRYPT_ROUNDS);

    await query(
      `UPDATE pengguna
       SET
         password_hash = $1,
         wajib_ubah_password = FALSE,
         updated_at = NOW()
       WHERE id_pengguna = $2`,
      [hash, userId],
    );

    return res.status(200).json({
      success: true,
      message: "Password berhasil diperbarui.",
      data: null,
    });
  } catch (error) {
    next(error);
  }
}

// =========================================================
// EXPORT CONTROLLER
// =========================================================

module.exports = {
  getProfile,
  updateProfile,
  changePassword,
};
