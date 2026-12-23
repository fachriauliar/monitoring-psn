const crypto = require("crypto");
const bcrypt = require("bcrypt");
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

const ALLOWED_ROLES = ["admin", "superadmin"];
const ALLOWED_STATUSES = ["aktif", "nonaktif"];
const BCRYPT_ROUNDS = Number(process.env.BCRYPT_ROUNDS || 12);
const MODUL = MODUL_AKTIVITAS.DATA_PENGGUNA;
const USER_LOCK_ID = 20261223;

const PUBLIC_COLUMNS = `
  id_pengguna, nama_lengkap, nip, email, no_hp,
  jabatan, bagian, pangkat_golongan, foto_profil,
  role, status_akun, wajib_ubah_password,
  created_at, updated_at
`;

const FIELD_PENGGUNA = [
  "nama_lengkap",
  "nip",
  "email",
  "no_hp",
  "jabatan",
  "bagian",
  "pangkat_golongan",
  "role",
];

// =====================================================
// HELPER
// =====================================================

function createError(message, statusCode = 400) {
  return Object.assign(new Error(message), { statusCode });
}

function sendSuccess(res, message, data, extra = {}, status = 200) {
  return res.status(status).json({
    success: true,
    message,
    data,
    ...extra,
  });
}

function sendError(res, message, status = 400) {
  return res.status(status).json({
    success: false,
    message,
  });
}

function cleanText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function isValidUserId(id) {
  const value = String(id ?? "");

  return (
    /^\d{1,19}$/.test(value) &&
    BigInt(value) > 0n &&
    BigInt(value) <= 9223372036854775807n
  );
}

function isSameUser(firstId, secondId) {
  return (
    isValidUserId(firstId) &&
    isValidUserId(secondId) &&
    BigInt(firstId) === BigInt(secondId)
  );
}

function validateUserId(id) {
  if (!isValidUserId(id)) {
    throw createError("ID pengguna tidak valid.");
  }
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

function generateTemporaryPassword() {
  return "Psn@2026Awal";
}

async function createTemporaryPassword() {
  validateBcryptRounds();

  const temporaryPassword = generateTemporaryPassword();
  const passwordHash = await bcrypt.hash(temporaryPassword, BCRYPT_ROUNDS);

  return { temporaryPassword, passwordHash };
}

function validateUserData(body = {}) {
  const data = Object.fromEntries(
    FIELD_PENGGUNA.map((field) => [field, cleanText(body[field])]),
  );

  data.email = data.email.toLowerCase();

  if (!ALLOWED_ROLES.includes(data.role)) {
    throw createError("Role pengguna tidak valid.");
  }

  if (!data.nama_lengkap || !data.email) {
    throw createError("Nama lengkap dan email wajib diisi.");
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) {
    throw createError("Format email tidak valid.");
  }

  return data;
}

function getUserValues(data) {
  return FIELD_PENGGUNA.map((field) => data[field] || null);
}

function preventSelfAction(req, id, message) {
  if (isSameUser(id, req.user?.id_pengguna)) {
    throw createError(message);
  }
}

// =====================================================
// TRANSAKSI DATABASE
// =====================================================

async function transaksi(callback) {
  const client = await pool.connect();
  let destroyConnection = false;

  try {
    await client.query("BEGIN");

    // Menyeragamkan perubahan data pengguna secara bersamaan.
    await client.query("SELECT pg_advisory_xact_lock($1::bigint)", [
      USER_LOCK_ID,
    ]);

    const result = await callback(client);

    await client.query("COMMIT");

    return result;
  } catch (error) {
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

async function getUserForUpdate(client, id) {
  const result = await client.query(
    `SELECT ${PUBLIC_COLUMNS}
     FROM pengguna
     WHERE id_pengguna = $1
     FOR UPDATE`,
    [id],
  );

  if (!result.rowCount) {
    throw createError("Pengguna tidak ditemukan.", 404);
  }

  return result.rows[0];
}

// =====================================================
// PERLINDUNGAN SUPERADMIN
// =====================================================

async function protectLastSuperadmin(client, user, removesAccess, message) {
  if (
    !removesAccess ||
    user.role !== "superadmin" ||
    user.status_akun !== "aktif"
  ) {
    return;
  }

  const result = await client.query(`
    SELECT COUNT(*)::int AS total
    FROM pengguna
    WHERE role = 'superadmin'
      AND status_akun = 'aktif'
  `);

  if (result.rows[0].total <= 1) {
    throw createError(message);
  }
}

// =====================================================
// RIWAYAT AKTIVITAS
// =====================================================

async function catatAktivitasPengguna({
  req,
  aktivitas,
  keterangan,
  idReferensi = null,
  status = STATUS_AKTIVITAS.BERHASIL,
  client = null,
}) {
  const options = {
    req,
    modul: MODUL,
    aktivitas,
    keterangan,
    status,
    id_referensi: isValidUserId(idReferensi) ? idReferensi : null,
  };

  return client
    ? catatAktivitas({ ...options, client })
    : catatAktivitasAman(options);
}

async function handleError(req, res, next, error, aktivitas, id = null) {
  const duplicate = error.code === "23505";

  const statusCode = duplicate ? 409 : error.statusCode || 500;

  const message = duplicate
    ? "Email atau NIP sudah digunakan."
    : error.statusCode
      ? error.message
      : "Terjadi kesalahan pada sistem.";

  try {
    await catatAktivitasPengguna({
      req,
      aktivitas,
      keterangan: message,
      idReferensi: id,
      status: STATUS_AKTIVITAS.GAGAL,
    });
  } catch (auditError) {
    console.error("[PENGGUNA AUDIT]", auditError.code || "AUDIT_ERROR");
  }

  return duplicate || error.statusCode
    ? sendError(res, message, statusCode)
    : next(error);
}

// =====================================================
// DAFTAR PENGGUNA
// =====================================================

async function listUsers(req, res, next) {
  try {
    const {
      search = "",
      role = "",
      status = "",
      page = "1",
      limit = "20",
    } = req.query;

    const pageNumber = Math.min(Math.max(parseInt(page, 10) || 1, 1), 1000000);

    const pageSize = Math.min(Math.max(parseInt(limit, 10) || 20, 1), 100);

    const offset = (pageNumber - 1) * pageSize;
    const conditions = [];
    const values = [];

    if (cleanText(search)) {
      values.push(`%${cleanText(search)}%`);

      const param = `$${values.length}`;

      conditions.push(`
        (
          nama_lengkap ILIKE ${param}
          OR email ILIKE ${param}
          OR COALESCE(no_hp, '') ILIKE ${param}
          OR COALESCE(nip, '') ILIKE ${param}
        )
      `);
    }

    if (ALLOWED_ROLES.includes(role)) {
      values.push(role);
      conditions.push(`role = $${values.length}`);
    }

    if (ALLOWED_STATUSES.includes(status)) {
      values.push(status);
      conditions.push(`status_akun = $${values.length}`);
    }

    const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

    const [countResult, result] = await Promise.all([
      query(
        `SELECT COUNT(*)::int AS total
         FROM pengguna ${where}`,
        values,
      ),
      query(
        `SELECT ${PUBLIC_COLUMNS}
         FROM pengguna ${where}
         ORDER BY created_at DESC, id_pengguna DESC
         LIMIT $${values.length + 1}
         OFFSET $${values.length + 2}`,
        [...values, pageSize, offset],
      ),
    ]);

    const total = countResult.rows[0].total;

    return sendSuccess(res, "Data pengguna berhasil diambil.", result.rows, {
      pagination: {
        page: pageNumber,
        limit: pageSize,
        total,
        total_pages: Math.ceil(total / pageSize),
      },
    });
  } catch (error) {
    return next(error);
  }
}

// =====================================================
// STATISTIK PENGGUNA
// =====================================================

async function getUserStatistics(req, res, next) {
  try {
    const result = await query(`
      SELECT
        COUNT(*)::int AS total_pengguna,
        COUNT(*) FILTER (WHERE role = 'admin')::int AS total_admin,
        COUNT(*) FILTER (WHERE role = 'superadmin')::int AS total_superadmin,
        COUNT(*) FILTER (WHERE status_akun = 'aktif')::int AS total_aktif,
        COUNT(*) FILTER (WHERE status_akun = 'nonaktif')::int AS total_nonaktif
      FROM pengguna
    `);

    return sendSuccess(
      res,
      "Statistik pengguna berhasil diambil.",
      result.rows[0],
    );
  } catch (error) {
    return next(error);
  }
}

// =====================================================
// DETAIL PENGGUNA
// =====================================================

async function getUser(req, res, next) {
  try {
    validateUserId(req.params.id);

    const result = await query(
      `SELECT ${PUBLIC_COLUMNS}
       FROM pengguna
       WHERE id_pengguna = $1`,
      [req.params.id],
    );

    if (!result.rowCount) {
      throw createError("Pengguna tidak ditemukan.", 404);
    }

    return sendSuccess(
      res,
      "Detail pengguna berhasil diambil.",
      result.rows[0],
    );
  } catch (error) {
    return error.statusCode
      ? sendError(res, error.message, error.statusCode)
      : next(error);
  }
}

// =====================================================
// TAMBAH PENGGUNA
// =====================================================

async function createUser(req, res, next) {
  const aktivitas = "Menambahkan Pengguna";

  try {
    const data = validateUserData(req.body);

    const { temporaryPassword, passwordHash } = await createTemporaryPassword();

    const user = await transaksi(async (client) => {
      const result = await client.query(
        `INSERT INTO pengguna (
          ${FIELD_PENGGUNA.join(", ")},
          password_hash,
          wajib_ubah_password
        )
        VALUES (
          ${FIELD_PENGGUNA.map((_, index) => `$${index + 1}`).join(", ")},
          $${FIELD_PENGGUNA.length + 1},
          TRUE
        )
        RETURNING ${PUBLIC_COLUMNS}`,
        [...getUserValues(data), passwordHash],
      );

      const pengguna = result.rows[0];

      await catatAktivitasPengguna({
        req,
        aktivitas,
        keterangan:
          `Menambahkan pengguna ${pengguna.nama_lengkap} ` +
          `dengan role ${pengguna.role}.`,
        idReferensi: pengguna.id_pengguna,
        client,
      });

      return pengguna;
    });

    res.set("Cache-Control", "no-store");

    return sendSuccess(
      res,
      "Pengguna berhasil ditambahkan. Password sementara wajib diganti saat login pertama.",
      user,
      { temporary_password: temporaryPassword },
      201,
    );
  } catch (error) {
    return handleError(req, res, next, error, aktivitas);
  }
}

// =====================================================
// PERBARUI PENGGUNA
// =====================================================

async function updateUser(req, res, next) {
  const { id } = req.params;
  const aktivitas = "Memperbarui Data Pengguna";

  try {
    validateUserId(id);

    const data = validateUserData(req.body);

    const user = await transaksi(async (client) => {
      const sebelum = await getUserForUpdate(client, id);

      if (isSameUser(id, req.user?.id_pengguna) && data.role !== sebelum.role) {
        throw createError("Anda tidak dapat mengubah role akun sendiri.");
      }

      await protectLastSuperadmin(
        client,
        sebelum,
        data.role !== "superadmin",
        "Tidak dapat mengubah role Superadmin aktif terakhir.",
      );

      const setClause = FIELD_PENGGUNA.map(
        (field, index) => `${field} = $${index + 1}`,
      ).join(", ");

      const result = await client.query(
        `UPDATE pengguna
         SET ${setClause}, updated_at = NOW()
         WHERE id_pengguna = $${FIELD_PENGGUNA.length + 1}
         RETURNING ${PUBLIC_COLUMNS}`,
        [...getUserValues(data), id],
      );

      const sesudah = result.rows[0];

      const perubahan = FIELD_PENGGUNA.filter(
        (field) =>
          String(sebelum[field] ?? "") !== String(sesudah[field] ?? ""),
      );

      await catatAktivitasPengguna({
        req,
        aktivitas,
        keterangan:
          `Memperbarui data pengguna ${sesudah.nama_lengkap}. ` +
          (perubahan.length
            ? `Field yang berubah: ${perubahan.join(", ")}.`
            : "Tidak terdapat perubahan isi data."),
        idReferensi: id,
        client,
      });

      return sesudah;
    });

    return sendSuccess(res, "Data pengguna berhasil diperbarui.", user);
  } catch (error) {
    return handleError(req, res, next, error, aktivitas, id);
  }
}

// =====================================================
// PERBARUI STATUS PENGGUNA
// =====================================================

async function updateUserStatus(req, res, next) {
  const { id } = req.params;
  const { status_akun } = req.body || {};

  let aktivitas = "Memperbarui Status Pengguna";

  try {
    validateUserId(id);

    if (!ALLOWED_STATUSES.includes(status_akun)) {
      throw createError("Status akun tidak valid.");
    }

    preventSelfAction(
      req,
      id,
      "Anda tidak dapat mengubah status akun sendiri.",
    );

    aktivitas =
      status_akun === "aktif"
        ? "Mengaktifkan Pengguna"
        : "Menonaktifkan Pengguna";

    const user = await transaksi(async (client) => {
      const sebelum = await getUserForUpdate(client, id);

      await protectLastSuperadmin(
        client,
        sebelum,
        status_akun !== "aktif",
        "Tidak dapat menonaktifkan Superadmin aktif terakhir.",
      );

      const result = await client.query(
        `UPDATE pengguna
         SET status_akun = $1, updated_at = NOW()
         WHERE id_pengguna = $2
         RETURNING ${PUBLIC_COLUMNS}`,
        [status_akun, id],
      );

      const sesudah = result.rows[0];

      await catatAktivitasPengguna({
        req,
        aktivitas,
        keterangan:
          `Memperbarui status akun ${sesudah.nama_lengkap} ` +
          `dari ${sebelum.status_akun} menjadi ${sesudah.status_akun}.`,
        idReferensi: id,
        client,
      });

      return sesudah;
    });

    return sendSuccess(res, "Status akun berhasil diperbarui.", user);
  } catch (error) {
    return handleError(req, res, next, error, aktivitas, id);
  }
}

// =====================================================
// RESET PASSWORD PENGGUNA
// =====================================================

async function resetUserPassword(req, res, next) {
  const { id } = req.params;
  const aktivitas = "Mereset Password Pengguna";

  try {
    validateUserId(id);

    preventSelfAction(
      req,
      id,
      "Anda tidak dapat mereset password akun sendiri melalui fitur ini.",
    );

    const { temporaryPassword, passwordHash } = await createTemporaryPassword();

    const user = await transaksi(async (client) => {
      const pengguna = await getUserForUpdate(client, id);

      await client.query(
        `UPDATE pengguna
         SET password_hash = $1,
             wajib_ubah_password = TRUE,
             updated_at = NOW()
         WHERE id_pengguna = $2`,
        [passwordHash, id],
      );

      await catatAktivitasPengguna({
        req,
        aktivitas,
        keterangan:
          `Mereset password pengguna ${pengguna.nama_lengkap}. ` +
          "Pengguna wajib mengganti password saat login berikutnya.",
        idReferensi: id,
        client,
      });

      return {
        id_pengguna: pengguna.id_pengguna,
        nama_lengkap: pengguna.nama_lengkap,
      };
    });

    res.set("Cache-Control", "no-store");

    return sendSuccess(
      res,
      "Password berhasil direset. Pengguna wajib mengganti password saat login berikutnya.",
      user,
      { temporary_password: temporaryPassword },
    );
  } catch (error) {
    return handleError(req, res, next, error, aktivitas, id);
  }
}

// =====================================================
// HAPUS PENGGUNA
// =====================================================

async function deleteUser(req, res, next) {
  const { id } = req.params;
  const aktivitas = "Menghapus Pengguna";

  try {
    validateUserId(id);

    preventSelfAction(req, id, "Anda tidak dapat menghapus akun sendiri.");

    await transaksi(async (client) => {
      const pengguna = await getUserForUpdate(client, id);

      await protectLastSuperadmin(
        client,
        pengguna,
        true,
        "Tidak dapat menghapus Superadmin aktif terakhir.",
      );

      await client.query("DELETE FROM pengguna WHERE id_pengguna = $1", [id]);

      await catatAktivitasPengguna({
        req,
        aktivitas,
        keterangan:
          `Menghapus pengguna ${pengguna.nama_lengkap} ` +
          `dengan role ${pengguna.role}.`,
        idReferensi: id,
        client,
      });
    });

    return sendSuccess(res, "Pengguna berhasil dihapus.", null);
  } catch (error) {
    return handleError(req, res, next, error, aktivitas, id);
  }
}

// =====================================================
// EXPORT CONTROLLER
// =====================================================

module.exports = {
  listUsers,
  getUserStatistics,
  getUser,
  createUser,
  updateUser,
  updateUserStatus,
  resetUserPassword,
  deleteUser,
};
