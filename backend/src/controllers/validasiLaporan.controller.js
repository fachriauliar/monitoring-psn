const { pool } = require("../config/database");

const {
  analisisLaporan,
  simpanHasilValidasi,
} = require("../services/validasiLaporan.service");

// =============================================
// HELPER MENGAMBIL LAPORAN
// =============================================

async function ambilLaporan(idLaporan) {
  const result = await pool.query(
    `SELECT *
     FROM laporan_pemeriksaan
     WHERE id_laporan = $1
     LIMIT 1`,
    [idLaporan],
  );

  return result.rows[0] || null;
}

// =============================================
// HELPER VALIDASI PARAMETER ID
// =============================================

function idValid(id) {
  return typeof id === "string" && /^\d+$/.test(id);
}

// =============================================
// HELPER MEMASTIKAN LAPORAN TERSEDIA
// =============================================

async function pastikanLaporan(id, res) {
  if (!idValid(id)) {
    res.status(400).json({
      success: false,
      message: "ID laporan tidak valid.",
    });

    return null;
  }

  const laporan = await ambilLaporan(id);

  if (!laporan) {
    res.status(404).json({
      success: false,
      message: "Laporan tidak ditemukan.",
    });

    return null;
  }

  return laporan;
}

// =============================================
// MENJALANKAN ANALISIS OTOMATIS
// =============================================

exports.analisisOtomatis = async (req, res, next) => {
  try {
    const { id } = req.params;

    const laporan = await pastikanLaporan(id, res);

    if (!laporan) return;

    // Analisis menggunakan data terbaru dari laporan_pemeriksaan.
    const hasil = await analisisLaporan(laporan);

    // Simpan hasil analisis sebagai riwayat.
    const tersimpan = await simpanHasilValidasi(laporan.id_laporan, hasil);

    return res.status(200).json({
      success: true,
      message: "Analisis laporan berhasil dijalankan.",
      data: {
        ...hasil,
        id_validasi: tersimpan.id_validasi,
        waktu_validasi: tersimpan.waktu_validasi,
      },
    });
  } catch (error) {
    next(error);
  }
};

// =============================================
// MENGAMBIL HASIL VALIDASI TERAKHIR
// =============================================

exports.getHasilValidasi = async (req, res, next) => {
  try {
    const { id } = req.params;

    const laporan = await pastikanLaporan(id, res);

    if (!laporan) return;

    const result = await pool.query(
      `SELECT *
       FROM validasi_laporan
       WHERE id_laporan = $1
       ORDER BY waktu_validasi DESC, id_validasi DESC
       LIMIT 1`,
      [laporan.id_laporan],
    );

    if (result.rows.length === 0) {
      return res.status(200).json({
        success: true,
        data: null,
        message: "Laporan belum pernah dianalisis.",
      });
    }

    const validasi = result.rows[0];

    const detailMasalah = Array.isArray(validasi.detail_masalah)
      ? validasi.detail_masalah
      : [];

    return res.status(200).json({
      success: true,
      data: {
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
      },
    });
  } catch (error) {
    next(error);
  }
};

// =============================================
// MENGAMBIL RIWAYAT VALIDASI
// =============================================

exports.getRiwayatValidasi = async (req, res, next) => {
  try {
    const { id } = req.params;

    const laporan = await pastikanLaporan(id, res);

    if (!laporan) return;

    const result = await pool.query(
      `SELECT *
       FROM validasi_laporan
       WHERE id_laporan = $1
       ORDER BY waktu_validasi DESC, id_validasi DESC`,
      [laporan.id_laporan],
    );

    return res.status(200).json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    next(error);
  }
};

// =============================================
// MENGAMBIL RIWAYAT PERBAIKAN LAPORAN
// =============================================

exports.getRiwayatPerbaikan = async (req, res, next) => {
  try {
    const { id } = req.params;

    const laporan = await pastikanLaporan(id, res);

    if (!laporan) return;

    const result = await pool.query(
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

    return res.status(200).json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    next(error);
  }
};
