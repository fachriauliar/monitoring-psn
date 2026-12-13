const { pool } = require("../config/database");

const {
  analisisLaporan,
  simpanHasilValidasi,
} = require("../services/validasiLaporan.service");

// =============================================
// MENGAMBIL LAPORAN BERDASARKAN ID
// =============================================
async function ambilLaporan(idLaporan, client = pool) {
  const result = await client.query(
    `SELECT *
     FROM laporan_pemeriksaan
     WHERE id_laporan = $1
     LIMIT 1`,
    [idLaporan],
  );

  return result.rows[0] || null;
}

// =============================================
// MENJALANKAN ANALISIS OTOMATIS
// =============================================
exports.analisisOtomatis = async (req, res, next) => {
  try {
    const { id } = req.params;

    const laporan = await ambilLaporan(id);

    if (!laporan) {
      return res.status(404).json({
        success: false,
        message: "Laporan tidak ditemukan.",
      });
    }

    // Ambil data koreksi yang masih berlaku
    const koreksi = await pool.query(
      `SELECT data_koreksi
       FROM laporan_koreksi
       WHERE id_laporan = $1`,
      [id],
    );

    const dataKoreksi = koreksi.rows[0]?.data_koreksi || {};

    // Gabungkan data asli dengan data koreksi
    const laporanEfektif = {
      ...laporan,
      ...dataKoreksi,
    };

    // Pastikan timestamp dan tanggal pelaksanaan
    // tersedia untuk pemeriksaan selisih tanggal.
    const hasil = await analisisLaporan(laporanEfektif);

    // Simpan hasil validasi
    const tersimpan = await simpanHasilValidasi(id, hasil);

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

    const laporan = await ambilLaporan(id);

    if (!laporan) {
      return res.status(404).json({
        success: false,
        message: "Laporan tidak ditemukan.",
      });
    }

    const result = await pool.query(
      `SELECT *
       FROM validasi_laporan
       WHERE id_laporan = $1
       ORDER BY waktu_validasi DESC, id_validasi DESC
       LIMIT 1`,
      [id],
    );

    if (result.rows.length === 0) {
      return res.status(200).json({
        success: true,
        data: null,
        message: "Laporan belum pernah dianalisis.",
      });
    }

    const validasi = result.rows[0];

    // Pastikan detail masalah selalu berbentuk array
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
            ? "Tidak ditemukan masalah pada laporan ini. Seluruh pemeriksaan validasi otomatis telah terpenuhi dan data laporan dinyatakan sesuai dengan aturan pemeriksaan sistem."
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

    const laporan = await ambilLaporan(id);

    if (!laporan) {
      return res.status(404).json({
        success: false,
        message: "Laporan tidak ditemukan.",
      });
    }

    const result = await pool.query(
      `SELECT *
       FROM validasi_laporan
       WHERE id_laporan = $1
       ORDER BY waktu_validasi DESC, id_validasi DESC`,
      [id],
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
// MENGAMBIL RIWAYAT KOREKSI
// =============================================
exports.getRiwayatKoreksi = async (req, res, next) => {
  try {
    const { id } = req.params;

    const laporan = await ambilLaporan(id);

    if (!laporan) {
      return res.status(404).json({
        success: false,
        message: "Laporan tidak ditemukan.",
      });
    }

    const result = await pool.query(
      `SELECT *
       FROM riwayat_koreksi_laporan
       WHERE id_laporan = $1
       ORDER BY created_at DESC`,
      [id],
    );

    return res.status(200).json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    next(error);
  }
};
