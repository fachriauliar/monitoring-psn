const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const { query, pool } = require("../config/database");

const {
  catatAktivitas,
  catatAktivitasAman,
  MODUL_AKTIVITAS,
  STATUS_AKTIVITAS,
} = require("../services/riwayatAktivitas.service");

// =========================================================
// KONFIGURASI
// =========================================================

const BCRYPT_ROUNDS = Number(process.env.BCRYPT_ROUNDS || 12);

const ALLOWED_ROLES = ["admin", "superadmin"];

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

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function normalizePassword(value) {
  return typeof value === "string" ? value : "";
}

// =========================================================
// HELPER PENCATATAN AKTIVITAS AUTENTIKASI
// =========================================================

async function catatAktivitasAuth({
  req = null,
  pengguna = null,
  aktivitas,
  keterangan,
  status = STATUS_AKTIVITAS.BERHASIL,
  client = null,
}) {
  const options = {
    req,
    pengguna,
    modul: MODUL_AKTIVITAS.AUTENTIKASI,
    aktivitas,
    keterangan,
    status,
    id_referensi: pengguna?.id_pengguna || req?.user?.id_pengguna || null,
  };

  // Pencatatan dalam transaksi database.
  if (client) {
    return catatAktivitas({
      ...options,
      client,
    });
  }

  // Pencatatan tanpa mengganggu proses autentikasi.
  return catatAktivitasAman(options);
}

// =========================================================
// 1. LOGIN PENGGUNA
// POST /api/auth/login
// =========================================================

async function login(req, res, next) {
  let user = null;

  try {
    const email = normalizeText(req.body?.email).toLowerCase();

    const password = normalizePassword(req.body?.password);

    // Validasi data wajib.
    if (!email || !password) {
      return res.status(400).json({
        success: false,
        message: "Email dan password wajib diisi.",
      });
    }

    // Mengambil data pengguna berdasarkan email.
    const result = await query(
      `
        SELECT
          id_pengguna,
          nama_lengkap,
          email,
          role,
          status_akun,
          wajib_ubah_password,
          password_hash

        FROM pengguna

        WHERE LOWER(email) = LOWER($1)

        LIMIT 1
      `,
      [email],
    );

    user = result.rows[0] || null;

    // Memeriksa kecocokan email dan password.
    const passwordValid =
      user && (await bcrypt.compare(password, user.password_hash));

    if (!passwordValid) {
      await catatAktivitasAuth({
        aktivitas: "Login Gagal",

        keterangan:
          "Percobaan login dengan email atau password yang tidak sesuai.",

        status: STATUS_AKTIVITAS.GAGAL,
      });

      return res.status(401).json({
        success: false,
        message: "Email atau password tidak sesuai.",
      });
    }

    // Memeriksa status akun pengguna.
    if (user.status_akun !== "aktif") {
      await catatAktivitasAuth({
        pengguna: user,

        aktivitas: "Login Gagal",

        keterangan: "Pengguna mencoba masuk menggunakan akun yang tidak aktif.",

        status: STATUS_AKTIVITAS.GAGAL,
      });

      return res.status(403).json({
        success: false,
        message: "Akun tidak aktif. Hubungi Superadmin.",
      });
    }

    // Memeriksa hak akses pengguna.
    if (!ALLOWED_ROLES.includes(user.role)) {
      await catatAktivitasAuth({
        pengguna: user,

        aktivitas: "Login Gagal",

        keterangan:
          "Pengguna mencoba masuk dengan role yang tidak memiliki akses.",

        status: STATUS_AKTIVITAS.GAGAL,
      });

      return res.status(403).json({
        success: false,
        message: "Role akun tidak memiliki akses.",
      });
    }

    // Membuat token autentikasi.
    const token = jwt.sign(
      {
        id_pengguna: user.id_pengguna,
        email: user.email,
        role: user.role,
      },
      process.env.JWT_SECRET,
      {
        expiresIn: process.env.JWT_EXPIRES_IN || "1d",
      },
    );

    // Menghapus password hash dari data respons.
    const { password_hash, ...publicUser } = user;

    // Mencatat aktivitas login berhasil.
    await catatAktivitasAuth({
      pengguna: publicUser,

      aktivitas: "Login",

      keterangan: "Pengguna berhasil masuk ke dalam sistem Monitoring PSN.",

      status: STATUS_AKTIVITAS.BERHASIL,
    });

    return res.status(200).json({
      success: true,

      message: "Login berhasil.",

      data: {
        user: publicUser,
        token,
      },
    });
  } catch (error) {
    // Mencatat kegagalan akibat kesalahan sistem.
    await catatAktivitasAuth({
      aktivitas: "Login Gagal",

      keterangan: "Proses login gagal karena terjadi kesalahan pada sistem.",

      status: STATUS_AKTIVITAS.GAGAL,
    });

    return next(error);
  }
}

// =========================================================
// 2. MENGAMBIL DATA PENGGUNA YANG SEDANG LOGIN
// GET /api/auth/me
// =========================================================

async function me(req, res) {
  return res.status(200).json({
    success: true,

    message: "Data sesi pengguna.",

    data: req.user,
  });
}

// =========================================================
// 3. MENGUBAH PASSWORD PENGGUNA
// PATCH /api/auth/change-password
// =========================================================

async function changePassword(req, res, next) {
  let client = null;
  let transactionActive = false;

  try {
    const idPengguna = req.user?.id_pengguna;

    // Memastikan pengguna telah terautentikasi.
    if (!idPengguna) {
      return res.status(401).json({
        success: false,
        message: "Autentikasi pengguna tidak valid.",
      });
    }

    const passwordLama = normalizePassword(req.body?.password_lama);

    const passwordBaru = normalizePassword(req.body?.password_baru);

    const konfirmasiPassword = normalizePassword(req.body?.konfirmasi_password);

    // Validasi kelengkapan password.
    if (!passwordLama || !passwordBaru || !konfirmasiPassword) {
      return res.status(400).json({
        success: false,
        message: "Semua kolom password wajib diisi.",
      });
    }

    // Validasi panjang minimal password baru.
    if (passwordBaru.length < 8) {
      return res.status(400).json({
        success: false,
        message: "Password baru minimal 8 karakter.",
      });
    }

    // Validasi batas maksimal password bcrypt.
    if (Buffer.byteLength(passwordBaru, "utf8") > 72) {
      return res.status(400).json({
        success: false,
        message: "Password baru maksimal 72 byte.",
      });
    }

    // Validasi konfirmasi password.
    if (passwordBaru !== konfirmasiPassword) {
      return res.status(400).json({
        success: false,
        message: "Konfirmasi password tidak sesuai.",
      });
    }

    // Validasi konfigurasi bcrypt.
    if (!isValidBcryptRounds()) {
      return res.status(500).json({
        success: false,
        message: "Konfigurasi BCRYPT_ROUNDS tidak valid.",
      });
    }

    // Mengambil data pengguna.
    const result = await query(
      `
        SELECT
          id_pengguna,
          nama_lengkap,
          role,
          status_akun,
          wajib_ubah_password,
          password_hash

        FROM pengguna

        WHERE id_pengguna = $1

        LIMIT 1
      `,
      [idPengguna],
    );

    if (!result.rowCount) {
      return res.status(404).json({
        success: false,
        message: "Pengguna tidak ditemukan.",
      });
    }

    const user = result.rows[0];

    // Memastikan akun masih aktif.
    if (user.status_akun !== "aktif") {
      return res.status(403).json({
        success: false,
        message: "Akun tidak aktif. Hubungi Superadmin.",
      });
    }

    // Memastikan role masih memiliki akses.
    if (!ALLOWED_ROLES.includes(user.role)) {
      return res.status(403).json({
        success: false,
        message: "Role akun tidak memiliki akses.",
      });
    }

    // Memeriksa password lama.
    const passwordValid = await bcrypt.compare(
      passwordLama,
      user.password_hash,
    );

    if (!passwordValid) {
      await catatAktivitasAuth({
        req,

        pengguna: user,

        aktivitas: "Ubah Password Gagal",

        keterangan:
          "Pengguna gagal mengubah password karena password lama tidak sesuai.",

        status: STATUS_AKTIVITAS.GAGAL,
      });

      return res.status(400).json({
        success: false,
        message: "Password lama tidak sesuai.",
      });
    }

    // Memastikan password baru berbeda.
    const samePassword = await bcrypt.compare(passwordBaru, user.password_hash);

    if (samePassword) {
      return res.status(400).json({
        success: false,
        message: "Password baru harus berbeda dari password lama.",
      });
    }

    // Membuat password hash baru.
    const passwordHash = await bcrypt.hash(passwordBaru, BCRYPT_ROUNDS);

    // Membuka koneksi transaksi database.
    client = await pool.connect();

    await client.query("BEGIN");

    transactionActive = true;

    // Memperbarui password pengguna.
    // Password hash sebelumnya digunakan untuk mencegah
    // perubahan password secara bersamaan.
    const updated = await client.query(
      `
        UPDATE pengguna

        SET
          password_hash = $1,
          wajib_ubah_password = FALSE,
          updated_at = NOW()

        WHERE id_pengguna = $2

          AND password_hash = $3

          AND status_akun = 'aktif'

          AND role IN ('admin', 'superadmin')

        RETURNING
          id_pengguna,
          nama_lengkap,
          role,
          wajib_ubah_password
      `,
      [passwordHash, idPengguna, user.password_hash],
    );

    // Mencegah perubahan terhadap data akun
    // yang sudah berubah selama proses berlangsung.
    if (!updated.rowCount) {
      await client.query("ROLLBACK");

      transactionActive = false;

      client.release();
      client = null;

      await catatAktivitasAuth({
        req,

        pengguna: user,

        aktivitas: "Ubah Password Gagal",

        keterangan:
          "Perubahan password dibatalkan karena data akun telah berubah.",

        status: STATUS_AKTIVITAS.GAGAL,
      });

      return res.status(409).json({
        success: false,
        message: "Data akun telah berubah. Silakan coba kembali.",
      });
    }

    const updatedUser = updated.rows[0];

    // Mencatat perubahan password dalam transaksi yang sama.
    await catatAktivitasAuth({
      req,

      pengguna: updatedUser,

      aktivitas: "Ubah Password",

      keterangan: user.wajib_ubah_password
        ? "Pengguna berhasil menyelesaikan kewajiban perubahan password."
        : "Pengguna berhasil memperbarui password akun.",

      status: STATUS_AKTIVITAS.BERHASIL,

      client,
    });

    // Menyimpan perubahan password dan riwayat aktivitas.
    await client.query("COMMIT");

    transactionActive = false;

    return res.status(200).json({
      success: true,
      message: "Password berhasil diperbarui.",
    });
  } catch (error) {
    // Membatalkan transaksi apabila terjadi kesalahan.
    if (client) {
      if (transactionActive) {
        try {
          await client.query("ROLLBACK");

          client.release();
        } catch (rollbackError) {
          console.error(
            "[AUTH] Gagal membatalkan transaksi:",
            rollbackError.code || "ROLLBACK_ERROR",
          );

          // Koneksi bermasalah tidak dikembalikan ke pool.
          client.release(true);
        }
      } else {
        client.release();
      }

      client = null;
      transactionActive = false;
    }

    // Mencatat kegagalan di luar transaksi sebelumnya.
    await catatAktivitasAuth({
      req,

      aktivitas: "Ubah Password Gagal",

      keterangan:
        "Proses perubahan password gagal karena terjadi kesalahan pada sistem.",

      status: STATUS_AKTIVITAS.GAGAL,
    });

    return next(error);
  } finally {
    // Memastikan koneksi database selalu dilepaskan.
    if (client) {
      client.release();
    }
  }
}

// =========================================================
// EXPORT CONTROLLER
// =========================================================

module.exports = {
  login,
  me,
  changePassword,
};
