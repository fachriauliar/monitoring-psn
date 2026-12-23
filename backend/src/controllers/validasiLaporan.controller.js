const { pool } = require("../config/database");

const {
  analisisLaporan,
  simpanHasilValidasi,
} = require("../services/validasiLaporan.service");

const {
  catatAktivitasAman,
  MODUL_AKTIVITAS,
  STATUS_AKTIVITAS,
} = require("../services/riwayatAktivitas.service");

const MODUL = MODUL_AKTIVITAS.VALIDASI_LAPORAN;
const AKTIVITAS_ANALISIS = "Menjalankan Analisis Otomatis";

// =====================================================
// HELPER RESPONSE DAN VALIDASI
// =====================================================

function createError(message, statusCode = 400) {
  return Object.assign(new Error(message), {
    statusCode,
    isPublicError: true,
  });
}

function sendSuccess(res, data, message) {
  return res.status(200).json({
    success: true,
    data,
    ...(message ? { message } : {}),
  });
}

function sendError(res, message, status = 400) {
  return res.status(status).json({
    success: false,
    message,
  });
}

function idValid(id) {
  const value = String(id ?? "");

  return (
    /^\d{1,19}$/.test(value) &&
    BigInt(value) > 0n &&
    BigInt(value) <= 9223372036854775807n
  );
}

async function pastikanLaporan(id) {
  if (!idValid(id)) {
    throw createError("ID laporan tidak valid.");
  }

  const { rows } = await pool.query(
    `SELECT *
     FROM laporan_pemeriksaan
     WHERE id_laporan = $1
     LIMIT 1`,
    [id],
  );

  if (!rows.length) {
    throw createError("Laporan tidak ditemukan.", 404);
  }

  return rows[0];
}

// =====================================================
// HELPER RIWAYAT AKTIVITAS
// =====================================================

async function catatAktivitasValidasi({
  req,
  keterangan,
  idLaporan = null,
  status = STATUS_AKTIVITAS.BERHASIL,
}) {
  try {
    return await catatAktivitasAman({
      req,
      modul: MODUL,
      aktivitas: AKTIVITAS_ANALISIS,
      keterangan,
      status,
      id_referensi: idValid(idLaporan) ? idLaporan : null,
    });
  } catch (error) {
    console.error("[VALIDASI AUDIT]", error.code || "AUDIT_ERROR");

    return null;
  }
}

async function handleError(req, res, next, error, catat = false) {
  if (catat) {
    await catatAktivitasValidasi({
      req,
      keterangan: error.isPublicError
        ? error.message
        : "Analisis laporan gagal karena terjadi kesalahan sistem.",
      idLaporan: req.params.id,
      status: STATUS_AKTIVITAS.GAGAL,
    });
  }

  return error.isPublicError
    ? sendError(res, error.message, error.statusCode)
    : next(error);
}

// =====================================================
// MENJALANKAN ANALISIS OTOMATIS
// =====================================================

async function analisisOtomatis(req, res, next) {
  try {
    const laporan = await pastikanLaporan(req.params.id);

    // Analisis berdasarkan data laporan terbaru.
    const hasil = await analisisLaporan(laporan);

    // Simpan hasil analisis ke riwayat validasi.
    const tersimpan = await simpanHasilValidasi(laporan.id_laporan, hasil);

    const jumlahMasalah = Array.isArray(hasil.detail_masalah)
      ? hasil.detail_masalah.length
      : Number(hasil.jumlah_masalah) || 0;

    const kodeLaporan = laporan.kode_laporan || laporan.id_laporan;

    // Catat aktivitas tanpa mengganggu hasil analisis.
    await catatAktivitasValidasi({
      req,
      keterangan:
        `Menjalankan analisis otomatis pada laporan ${kodeLaporan}. ` +
        `Hasil validasi: ${hasil.hasil_validasi || "-"}. ` +
        `Jumlah masalah ditemukan: ${jumlahMasalah}. ` +
        `ID validasi: ${tersimpan.id_validasi}.`,
      idLaporan: laporan.id_laporan,
    });

    return sendSuccess(
      res,
      {
        ...hasil,
        id_validasi: tersimpan.id_validasi,
        waktu_validasi: tersimpan.waktu_validasi,
      },
      "Analisis laporan berhasil dijalankan.",
    );
  } catch (error) {
    return handleError(req, res, next, error, true);
  }
}

// =====================================================
// MENGAMBIL HASIL VALIDASI TERAKHIR
// =====================================================

async function getHasilValidasi(req, res, next) {
  try {
    const laporan = await pastikanLaporan(req.params.id);

    const { rows } = await pool.query(
      `SELECT *
       FROM validasi_laporan
       WHERE id_laporan = $1
       ORDER BY waktu_validasi DESC, id_validasi DESC
       LIMIT 1`,
      [laporan.id_laporan],
    );

    if (!rows.length) {
      return sendSuccess(res, null, "Laporan belum pernah dianalisis.");
    }

    const validasi = rows[0];

    const detailMasalah = Array.isArray(validasi.detail_masalah)
      ? validasi.detail_masalah
      : [];

    return sendSuccess(res, {
      id_validasi: validasi.id_validasi,
      id_laporan: validasi.id_laporan,
      hasil_validasi: validasi.hasil_validasi,
      detail_masalah: detailMasalah,
      jumlah_masalah: detailMasalah.length,
      pesan:
        detailMasalah.length === 0
          ? "Tidak ditemukan masalah pada laporan ini. Seluruh pemeriksaan validasi otomatis telah terpenuhi."
          : null,
      waktu_validasi: validasi.waktu_validasi,
    });
  } catch (error) {
    return handleError(req, res, next, error);
  }
}

// =====================================================
// MENGAMBIL RIWAYAT VALIDASI
// =====================================================

async function getRiwayatValidasi(req, res, next) {
  try {
    const laporan = await pastikanLaporan(req.params.id);

    const { rows } = await pool.query(
      `SELECT *
       FROM validasi_laporan
       WHERE id_laporan = $1
       ORDER BY waktu_validasi DESC, id_validasi DESC`,
      [laporan.id_laporan],
    );

    return sendSuccess(res, rows);
  } catch (error) {
    return handleError(req, res, next, error);
  }
}

// =====================================================
// MENGAMBIL RIWAYAT PERBAIKAN LAPORAN
// =====================================================

async function getRiwayatPerbaikan(req, res, next) {
  try {
    const laporan = await pastikanLaporan(req.params.id);

    const { rows } = await pool.query(
      `SELECT
        rp.id_perbaikan,
        rp.id_laporan,
        rp.data_sebelum,
        rp.data_sesudah,
        rp.diperbaiki_oleh,
        p.nama_lengkap AS nama_pengguna,
        rp.created_at
       FROM riwayat_perbaikan_laporan rp
       LEFT JOIN pengguna p
         ON p.id_pengguna = rp.diperbaiki_oleh
       WHERE rp.id_laporan = $1
       ORDER BY rp.created_at DESC, rp.id_perbaikan DESC`,
      [laporan.id_laporan],
    );

    return sendSuccess(res, rows);
  } catch (error) {
    return handleError(req, res, next, error);
  }
}

// =====================================================
// EXPORT CONTROLLER
// =====================================================

module.exports = {
  analisisOtomatis,
  getHasilValidasi,
  getRiwayatValidasi,
  getRiwayatPerbaikan,
};
