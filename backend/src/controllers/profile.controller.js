const bcrypt = require("bcrypt");
const fs = require("fs/promises");
const path = require("path");
const { query, pool } = require("../config/database");

const {
  catatAktivitas,
  catatAktivitasAman,
  MODUL_AKTIVITAS,
  STATUS_AKTIVITAS,
} = require("../services/riwayatAktivitas.service");

// =====================================================
// KONSTANTA
// =====================================================

const BCRYPT_ROUNDS = Number(process.env.BCRYPT_ROUNDS || 12);
const MODUL = MODUL_AKTIVITAS.PROFIL;

const PROFILE_UPLOAD_DIRECTORY = path.join(__dirname, "../../uploads/profiles");

const PROFILE_COLUMNS = `
  id_pengguna, nama_lengkap, nip, email, no_hp,
  jabatan, bagian, pangkat_golongan, foto_profil,
  role, status_akun, wajib_ubah_password,
  created_at, updated_at
`;

const FIELD_PROFIL = {
  nama_lengkap: { label: "Nama lengkap", max: 150, required: true },
  nip: { label: "NIP", max: 30 },
  email: { label: "Email", max: 150, required: true },
  no_hp: { label: "Nomor telepon", max: 25 },
  jabatan: { label: "Jabatan", max: 120 },
  bagian: { label: "Bagian", max: 120 },
  pangkat_golongan: { label: "Pangkat/golongan", max: 50 },
};

// =====================================================
// HELPER RESPONSE DAN VALIDASI
// =====================================================

function createError(message, statusCode = 400) {
  return Object.assign(
    new Error(Array.isArray(message) ? message.join(" ") : message),
    {
      statusCode,
      responseMessage: message,
    },
  );
}

function sendSuccess(res, message, data = null) {
  return res.status(200).json({
    success: true,
    message,
    data,
  });
}

function sendError(res, message, status = 400) {
  return res.status(status).json({
    success: false,
    message,
  });
}

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function getProfileId(req) {
  const id = String(req.user?.id_pengguna ?? "");

  if (
    !/^\d{1,19}$/.test(id) ||
    BigInt(id) <= 0n ||
    BigInt(id) > 9223372036854775807n
  ) {
    throw createError("Autentikasi pengguna tidak valid.", 401);
  }

  return id;
}

function validateBcryptRounds() {
  if (
    !Number.isInteger(BCRYPT_ROUNDS) ||
    BCRYPT_ROUNDS < 10 ||
    BCRYPT_ROUNDS > 15
  ) {
    throw createError("Konfigurasi BCRYPT_ROUNDS tidak valid.", 500);
  }
}

function validateProfileData(body = {}) {
  const data = {};
  const errors = [];

  for (const [field, config] of Object.entries(FIELD_PROFIL)) {
    const value = normalizeText(body[field]);

    data[field] = field === "email" ? value.toLowerCase() : value;

    if (config.required && !value) {
      errors.push(`${config.label} wajib diisi.`);
    }

    if (value.length > config.max) {
      errors.push(`${config.label} maksimal ${config.max} karakter.`);
    }
  }

  if (data.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
    errors.push("Format email tidak valid.");
  }

  if (errors.length) {
    throw createError(errors);
  }

  return data;
}

// =====================================================
// HELPER FOTO PROFIL
// =====================================================

function getUploadedPhotoPath(file) {
  if (!file?.filename) return null;

  const filename = file.filename;

  if (
    typeof filename !== "string" ||
    !/^[a-zA-Z0-9_.-]+$/.test(filename) ||
    filename === "." ||
    filename === ".."
  ) {
    throw createError("Nama file foto profil tidak valid.");
  }

  return `/uploads/profiles/${filename}`;
}

async function deleteProfilePhoto(photoPath) {
  if (
    typeof photoPath !== "string" ||
    !/^\/uploads\/profiles\/[a-zA-Z0-9_.-]+$/.test(photoPath)
  ) {
    return;
  }

  const filename = path.basename(photoPath);

  if (filename === "." || filename === "..") return;

  const fullPath = path.join(PROFILE_UPLOAD_DIRECTORY, filename);

  try {
    await fs.unlink(fullPath);
  } catch (error) {
    if (error.code !== "ENOENT") {
      console.error(
        "[PROFILE] Gagal menghapus foto:",
        error.code || "FILE_ERROR",
      );
    }
  }
}

// =====================================================
// HELPER TRANSAKSI DATABASE
// =====================================================

async function transaksi(callback) {
  const client = await pool.connect();

  let destroyConnection = false;
  let commitStarted = false;

  try {
    await client.query("BEGIN");

    const result = await callback(client);

    commitStarted = true;

    await client.query("COMMIT");

    return result;
  } catch (error) {
    // Jika COMMIT gagal, hasil transaksi mungkin belum diketahui.
    if (commitStarted) {
      error.commitTidakPasti = true;
      destroyConnection = true;
    }

    try {
      await client.query("ROLLBACK");
    } catch {
      destroyConnection = true;
    }

    throw error;
  } finally {
    client.release(destroyConnection);
  }
}

// =====================================================
// HELPER RIWAYAT AKTIVITAS
// =====================================================

async function catatAktivitasProfil({
  req,
  aktivitas,
  keterangan,
  status = STATUS_AKTIVITAS.BERHASIL,
  client = null,
}) {
  const options = {
    req,
    modul: MODUL,
    aktivitas,
    keterangan,
    status,
    id_referensi: req.user?.id_pengguna || null,
  };

  return client
    ? catatAktivitas({ ...options, client })
    : catatAktivitasAman(options);
}

async function handleError(req, res, next, error, aktivitas) {
  const duplicate = error.code === "23505";

  const statusCode = duplicate ? 409 : error.statusCode || 500;

  const message = duplicate
    ? "Email atau NIP sudah digunakan pengguna lain."
    : error.statusCode
      ? error.responseMessage || error.message
      : "Terjadi kesalahan pada sistem.";

  const keterangan = error.commitTidakPasti
    ? "Hasil penyimpanan transaksi belum dapat dipastikan."
    : Array.isArray(message)
      ? message.join(" ")
      : message;

  try {
    await catatAktivitasProfil({
      req,
      aktivitas,
      keterangan,
      status: error.commitTidakPasti
        ? STATUS_AKTIVITAS.SEBAGIAN
        : STATUS_AKTIVITAS.GAGAL,
    });
  } catch (auditError) {
    console.error("[PROFILE AUDIT]", auditError.code || "AUDIT_ERROR");
  }

  return duplicate || error.statusCode
    ? sendError(res, message, statusCode)
    : next(error);
}

// =====================================================
// 1. GET PROFILE
// GET /api/profile
// =====================================================

async function getProfile(req, res, next) {
  try {
    const userId = getProfileId(req);

    const result = await query(
      `SELECT ${PROFILE_COLUMNS}
       FROM pengguna
       WHERE id_pengguna = $1`,
      [userId],
    );

    if (!result.rowCount) {
      throw createError("Profil pengguna tidak ditemukan.", 404);
    }

    res.set("Cache-Control", "no-store");

    return sendSuccess(res, "Profil berhasil diambil.", result.rows[0]);
  } catch (error) {
    return error.statusCode
      ? sendError(res, error.message, error.statusCode)
      : next(error);
  }
}

// =====================================================
// 2. UPDATE PROFILE
// PUT /api/profile
// =====================================================

async function updateProfile(req, res, next) {
  const aktivitas = "Memperbarui Profil";

  let uploadedPhotoPath = null;
  let databaseCommitted = false;

  try {
    // Ambil foto terlebih dahulu agar dapat dibersihkan
    // jika validasi data profil gagal.
    uploadedPhotoPath = getUploadedPhotoPath(req.file);

    const userId = getProfileId(req);
    const data = validateProfileData(req.body || {});

    const result = await transaksi(async (client) => {
      // Mengunci profil selama proses perubahan.
      const current = await client.query(
        `SELECT ${PROFILE_COLUMNS}
         FROM pengguna
         WHERE id_pengguna = $1
         FOR UPDATE`,
        [userId],
      );

      if (!current.rowCount) {
        throw createError("Profil pengguna tidak ditemukan.", 404);
      }

      const sebelum = current.rows[0];

      const finalPhotoPath = uploadedPhotoPath || sebelum.foto_profil;

      const profileData = {
        ...data,
        foto_profil: finalPhotoPath,
      };

      const fields = Object.keys(profileData);

      const values = Object.values(profileData).map((value) =>
        value === "" ? null : value,
      );

      const setClause = fields
        .map((field, index) => `${field} = $${index + 1}`)
        .join(", ");

      const updated = await client.query(
        `UPDATE pengguna
         SET ${setClause}, updated_at = NOW()
         WHERE id_pengguna = $${fields.length + 1}
         RETURNING ${PROFILE_COLUMNS}`,
        [...values, userId],
      );

      if (!updated.rowCount) {
        throw createError("Profil pengguna tidak ditemukan.", 404);
      }

      const sesudah = updated.rows[0];

      // Menentukan field yang mengalami perubahan.
      const perubahan = fields
        .filter(
          (field) =>
            String(sebelum[field] ?? "") !== String(sesudah[field] ?? ""),
        )
        .map((field) => FIELD_PROFIL[field]?.label || "Foto profil");

      const fotoBerubah = sebelum.foto_profil !== sesudah.foto_profil;

      let keterangan = "Memperbarui profil akun sendiri.";

      if (perubahan.length) {
        keterangan += ` Data yang diubah: ${perubahan.join(", ")}.`;
      } else {
        keterangan += " Tidak terdapat perubahan isi data.";
      }

      // Menyimpan riwayat aktivitas dalam transaksi yang sama.
      await catatAktivitasProfil({
        req,
        aktivitas: fotoBerubah
          ? "Memperbarui Profil dan Foto Profil"
          : aktivitas,
        keterangan,
        client,
      });

      return {
        data: sesudah,
        oldPhoto: sebelum.foto_profil,
        finalPhoto: sesudah.foto_profil,
      };
    });

    databaseCommitted = true;

    // Hapus foto lama hanya setelah transaksi berhasil.
    if (
      uploadedPhotoPath &&
      result.oldPhoto &&
      result.oldPhoto !== result.finalPhoto
    ) {
      await deleteProfilePhoto(result.oldPhoto);
    }

    res.set("Cache-Control", "no-store");

    return sendSuccess(res, "Profil berhasil diperbarui.", result.data);
  } catch (error) {
    // Jangan menghapus foto baru apabila hasil COMMIT
    // belum diketahui atau database sudah berhasil diperbarui.
    if (uploadedPhotoPath && !databaseCommitted && !error.commitTidakPasti) {
      await deleteProfilePhoto(uploadedPhotoPath);
    }

    return handleError(req, res, next, error, aktivitas);
  }
}

// =====================================================
// 3. CHANGE PASSWORD
// =====================================================

async function changePassword(req, res, next) {
  const aktivitas = "Mengubah Password";

  try {
    const userId = getProfileId(req);

    const { password_lama, password_baru, konfirmasi_password } =
      req.body || {};

    if (
      typeof password_lama !== "string" ||
      typeof password_baru !== "string" ||
      !password_lama ||
      !password_baru
    ) {
      throw createError("Password lama dan password baru wajib diisi.");
    }

    if (password_baru.length < 8) {
      throw createError("Password baru minimal 8 karakter.");
    }

    if (Buffer.byteLength(password_baru, "utf8") > 72) {
      throw createError("Password baru maksimal 72 byte.");
    }

    // Mendukung konfirmasi password jika dikirim frontend.
    if (
      konfirmasi_password !== undefined &&
      konfirmasi_password !== password_baru
    ) {
      throw createError("Konfirmasi password tidak sesuai.");
    }

    if (password_lama === password_baru) {
      throw createError("Password baru harus berbeda dari password lama.");
    }

    validateBcryptRounds();

    await transaksi(async (client) => {
      // Mengunci akun agar password tidak berubah
      // secara bersamaan dengan proses reset password.
      const current = await client.query(
        `SELECT password_hash
         FROM pengguna
         WHERE id_pengguna = $1
         FOR UPDATE`,
        [userId],
      );

      if (!current.rowCount) {
        throw createError("Akun pengguna tidak ditemukan.", 404);
      }

      const currentHash = current.rows[0].password_hash;

      const validPassword = await bcrypt.compare(password_lama, currentHash);

      if (!validPassword) {
        throw createError("Password lama tidak sesuai.");
      }

      const samePassword = await bcrypt.compare(password_baru, currentHash);

      if (samePassword) {
        throw createError("Password baru harus berbeda dari password lama.");
      }

      const passwordHash = await bcrypt.hash(password_baru, BCRYPT_ROUNDS);

      await client.query(
        `UPDATE pengguna
         SET password_hash = $1,
             wajib_ubah_password = FALSE,
             updated_at = NOW()
         WHERE id_pengguna = $2`,
        [passwordHash, userId],
      );

      // Tidak menyimpan password maupun hash ke riwayat.
      await catatAktivitasProfil({
        req,
        aktivitas,
        keterangan: "Pengguna berhasil memperbarui password akun sendiri.",
        client,
      });
    });

    res.set("Cache-Control", "no-store");

    return sendSuccess(res, "Password berhasil diperbarui.");
  } catch (error) {
    return handleError(req, res, next, error, aktivitas);
  }
}

// =====================================================
// EXPORT CONTROLLER
// =====================================================

module.exports = {
  getProfile,
  updateProfile,
  changePassword,
};
