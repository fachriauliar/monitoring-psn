const { pool } = require("../config/database");

// =====================================================
// KONFIGURASI RIWAYAT AKTIVITAS
// =====================================================

const MODUL_AKTIVITAS = Object.freeze({
  AUTENTIKASI: "autentikasi",
  DASHBOARD: "dashboard",
  LAPORAN_PSN: "laporan_psn",
  VALIDASI_LAPORAN: "validasi_laporan",
  DATA_JUMANTIK: "data_jumantik",
  DATA_WILAYAH: "data_wilayah",
  DATA_PENGGUNA: "data_pengguna",
  MANAJEMEN_KONTEN: "manajemen_konten",
  PROFIL: "profil",
  RIWAYAT_AKTIVITAS: "riwayat_aktivitas",
  SISTEM: "sistem",
});

const STATUS_AKTIVITAS = Object.freeze({
  BERHASIL: "berhasil",
  GAGAL: "gagal",
  SEBAGIAN: "sebagian",
});

const ALLOWED_MODUL = Object.values(MODUL_AKTIVITAS);

const ALLOWED_STATUS = Object.values(STATUS_AKTIVITAS);

const ALLOWED_ROLES = ["admin", "superadmin", "sistem", "tidak_dikenal"];

// =====================================================
// HELPER NORMALISASI DATA
// =====================================================

function normalizeText(value, maxLength = 500) {
  if (typeof value !== "string") {
    return "";
  }

  return value
    .replace(/[\u0000-\u001F\u007F]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

function normalizeId(value) {
  if (value === null || value === undefined) {
    return null;
  }

  const id = String(value).trim();

  if (!/^[1-9]\d{0,18}$/.test(id)) {
    return null;
  }

  if (BigInt(id) > 9223372036854775807n) {
    return null;
  }

  return id;
}

function normalizeReferensi(value) {
  if (value === null || value === undefined) {
    return null;
  }

  if (
    typeof value !== "string" &&
    typeof value !== "number" &&
    typeof value !== "bigint"
  ) {
    return null;
  }

  return normalizeText(String(value), 100) || null;
}

// =====================================================
// MENGAMBIL IDENTITAS PENGGUNA
// =====================================================

async function getIdentitasPengguna(req, pengguna, database) {
  const user = pengguna ?? req?.user ?? null;

  const idPengguna = normalizeId(user?.id_pengguna);

  let namaPengguna = normalizeText(user?.nama_lengkap, 150);

  let role = normalizeText(user?.role, 30).toLowerCase();

  // Ambil identitas dari database jika belum lengkap.
  if (idPengguna && (!namaPengguna || !ALLOWED_ROLES.includes(role))) {
    const result = await database.query(
      `
        SELECT
          id_pengguna,
          nama_lengkap,
          role
        FROM pengguna
        WHERE id_pengguna = $1
        LIMIT 1
      `,
      [idPengguna],
    );

    if (result.rowCount > 0) {
      const dataPengguna = result.rows[0];

      namaPengguna = normalizeText(dataPengguna.nama_lengkap, 150);

      role = normalizeText(dataPengguna.role, 30).toLowerCase();
    }
  }

  if (!ALLOWED_ROLES.includes(role)) {
    role = "tidak_dikenal";
  }

  if (!namaPengguna) {
    namaPengguna = role === "sistem" ? "Sistem" : "Pengguna tidak dikenal";
  }

  return {
    id_pengguna: idPengguna,
    nama_pengguna: namaPengguna,
    role,
  };
}

// =====================================================
// MENCATAT RIWAYAT AKTIVITAS
// =====================================================

async function catatAktivitas({
  req = null,
  pengguna = null,
  modul,
  aktivitas,
  keterangan = null,
  status = STATUS_AKTIVITAS.BERHASIL,
  id_referensi = null,
  client = null,
} = {}) {
  const database = client || pool;

  const modulValid = normalizeText(modul, 50).toLowerCase();

  const aktivitasValid = normalizeText(aktivitas, 100);

  const statusValid = normalizeText(status, 20).toLowerCase();

  if (!ALLOWED_MODUL.includes(modulValid)) {
    throw new Error("Modul aktivitas tidak valid.");
  }

  if (!aktivitasValid) {
    throw new Error("Nama aktivitas wajib diisi.");
  }

  if (!ALLOWED_STATUS.includes(statusValid)) {
    throw new Error("Status aktivitas tidak valid.");
  }

  const identitas = await getIdentitasPengguna(req, pengguna, database);

  const keteranganValid = normalizeText(keterangan, 1000) || null;

  const referensiValid = normalizeReferensi(id_referensi);

  const result = await database.query(
    `
      INSERT INTO riwayat_aktivitas (
        id_pengguna,
        nama_pengguna,
        role,
        modul,
        aktivitas,
        keterangan,
        status,
        id_referensi,
        created_at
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
        NOW()
      )

      RETURNING
        id_aktivitas,
        id_pengguna,
        nama_pengguna,
        role,
        modul,
        aktivitas,
        keterangan,
        status,
        id_referensi,
        created_at
    `,
    [
      identitas.id_pengguna,
      identitas.nama_pengguna,
      identitas.role,
      modulValid,
      aktivitasValid,
      keteranganValid,
      statusValid,
      referensiValid,
    ],
  );

  return result.rows[0];
}

// =====================================================
// PENCATATAN TANPA MENGGANGGU PROSES UTAMA
// =====================================================

async function catatAktivitasAman(options = {}) {
  // Jangan menelan error di dalam transaksi PostgreSQL.
  if (options.client) {
    throw new Error("Gunakan catatAktivitas untuk pencatatan dalam transaksi.");
  }

  try {
    return await catatAktivitas(options);
  } catch (error) {
    console.error("[RIWAYAT AKTIVITAS] Gagal mencatat aktivitas:", {
      code: error.code || "ACTIVITY_LOG_ERROR",
    });

    return null;
  }
}

// =====================================================
// MENCATAT AKTIVITAS SISTEM
// =====================================================

async function catatAktivitasSistem({
  modul = MODUL_AKTIVITAS.SISTEM,
  aktivitas,
  keterangan = null,
  status = STATUS_AKTIVITAS.BERHASIL,
  id_referensi = null,
  client = null,
} = {}) {
  return catatAktivitas({
    pengguna: {
      id_pengguna: null,
      nama_lengkap: "Sistem",
      role: "sistem",
    },
    modul,
    aktivitas,
    keterangan,
    status,
    id_referensi,
    client,
  });
}

// =====================================================
// EXPORT SERVICE
// =====================================================

module.exports = {
  MODUL_AKTIVITAS,
  STATUS_AKTIVITAS,
  ALLOWED_MODUL,
  ALLOWED_STATUS,
  ALLOWED_ROLES,
  catatAktivitas,
  catatAktivitasAman,
  catatAktivitasSistem,
};
