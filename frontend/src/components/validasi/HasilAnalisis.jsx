import { useCallback, useEffect, useState } from "react";
import { getHasilValidasi, jalankanAnalisisLaporan } from "../../services/api";

import "../../assets/styles/HasilAnalisis.css";

// =============================================
// NAMA VALIDASI
// =============================================

const namaValidasi = {
  tanggal_pelaksanaan: "Validasi Tanggal Pelaksanaan",
  tanggal_pengiriman: "Validasi Selisih Tanggal Pelaksanaan dan Pengiriman",
  duplikasi: "Deteksi Kemungkinan Laporan Duplikat",
  total_kunjungan: "Validasi Total Kunjungan",
  total_jentik: "Validasi Total Jentik",
  nilai_numerik: "Validasi Nilai Numerik",
  kelengkapan_data: "Validasi Kelengkapan Data",
};

// =============================================
// FORMAT WAKTU
// =============================================

function formatWaktu(value) {
  if (!value) return "-";

  const tanggal = new Date(value);

  if (Number.isNaN(tanggal.getTime())) {
    return "-";
  }

  return (
    new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      day: "2-digit",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(tanggal) + " WIB"
  );
}

// =============================================
// LABEL STATUS
// =============================================

function formatStatus(status) {
  const daftarStatus = {
    valid: "Valid",
    perlu_diperiksa: "Perlu diperiksa",
    perlu_perbaikan: "Perlu perbaikan",
    tidak_lengkap: "Tidak lengkap",
    tidak_valid: "Tidak valid",
    tidak_sesuai: "Tidak sesuai",
  };

  return daftarStatus[status] || "Tidak sesuai";
}

// =============================================
// KELAS STATUS
// =============================================

function getStatusClass(status) {
  if (status === "valid") return "valid";

  if (status === "perlu_diperiksa") return "warning";

  return "invalid";
}

// =============================================
// KOMPONEN HASIL ANALISIS
// =============================================

function HasilAnalisis({ idLaporan, role = "superadmin" }) {
  const [hasil, setHasil] = useState(null);
  const [loading, setLoading] = useState(true);
  const [menjalankan, setMenjalankan] = useState(false);
  const [error, setError] = useState("");

  const isAdmin = String(role).toLowerCase() === "admin";

  // =========================================
  // MENGAMBIL HASIL ANALISIS
  // =========================================

  const ambilHasil = useCallback(async () => {
    if (!idLaporan) {
      setHasil(null);
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError("");

      const response = await getHasilValidasi(idLaporan);

      if (!response?.success) {
        throw new Error(
          response?.message || "Gagal mengambil hasil analisis laporan.",
        );
      }

      // Struktur respons:
      // {
      //   success: true,
      //   data: {...} atau null,
      //   message: "..."
      // }

      setHasil(response.data || null);
    } catch (err) {
      setError(err.message || "Gagal mengambil hasil analisis laporan.");

      setHasil(null);
    } finally {
      setLoading(false);
    }
  }, [idLaporan]);

  // =========================================
  // MENJALANKAN ANALISIS OTOMATIS
  // =========================================

  const jalankanAnalisis = async () => {
    if (!idLaporan || menjalankan) return;

    try {
      setMenjalankan(true);
      setError("");

      const response = await jalankanAnalisisLaporan(idLaporan);

      if (!response?.success) {
        throw new Error(
          response?.message || "Analisis laporan gagal dijalankan.",
        );
      }

      // Tampilkan hasil analisis terbaru.
      setHasil(response.data || null);
    } catch (err) {
      setError(err.message || "Analisis laporan gagal dijalankan.");
    } finally {
      setMenjalankan(false);
    }
  };

  // =========================================
  // MEMUAT HASIL SAAT ID LAPORAN BERUBAH
  // =========================================

  useEffect(() => {
    ambilHasil();
  }, [ambilHasil]);

  // =========================================
  // LOADING
  // =========================================

  if (loading) {
    return (
      <div className="analisis-loading">Memuat hasil analisis laporan...</div>
    );
  }

  // =========================================
  // DATA HASIL ANALISIS
  // =========================================

  const masalah = Array.isArray(hasil?.detail_masalah)
    ? hasil.detail_masalah
    : [];

  const status = hasil?.hasil_validasi;

  const statusClass = getStatusClass(status);

  // =========================================
  // RENDER
  // =========================================

  return (
    <section className="hasil-analisis-card">
      {/* HEADER */}
      <div className="hasil-analisis-header">
        <div>
          <h3>Analisis dan Validasi Otomatis</h3>

          <p>Hasil pemeriksaan konsistensi dan kelengkapan laporan PSN.</p>
        </div>

        {isAdmin && (
          <button
            type="button"
            className="btn-jalankan-analisis"
            onClick={jalankanAnalisis}
            disabled={menjalankan}
          >
            {menjalankan
              ? "Memeriksa..."
              : hasil
                ? "Analisis Ulang"
                : "Jalankan Analisis"}
          </button>
        )}
      </div>

      {/* PESAN ERROR */}
      {error && <div className="analisis-error">{error}</div>}

      {/* BELUM PERNAH DIANALISIS */}
      {!hasil ? (
        <div className="analisis-empty">
          <p>Laporan ini belum pernah dianalisis.</p>

          {isAdmin && (
            <p>
              Klik tombol Jalankan Analisis untuk memulai pemeriksaan otomatis.
            </p>
          )}
        </div>
      ) : (
        <>
          {/* STATUS HASIL ANALISIS */}
          <div className={`analisis-status ${statusClass}`}>
            <div className="analisis-status-icon">
              {status === "valid" ? "✓" : "!"}
            </div>

            <div>
              <strong>
                {status === "valid"
                  ? "Laporan Valid"
                  : status === "perlu_diperiksa"
                    ? "Perlu Diperiksa"
                    : "Perlu Perbaikan"}
              </strong>

              <p>
                {masalah.length === 0
                  ? hasil.pesan ||
                    "Tidak ditemukan masalah pada laporan ini. Seluruh pemeriksaan validasi otomatis telah terpenuhi dan data laporan dinyatakan sesuai dengan aturan pemeriksaan sistem."
                  : `Ditemukan ${masalah.length} masalah atau peringatan yang perlu diperiksa.`}
              </p>
            </div>
          </div>

          {/* DAFTAR MASALAH */}
          {masalah.length > 0 && (
            <div className="analisis-list">
              {masalah.map((item, index) => (
                <div className="analisis-item" key={`${item.jenis}-${index}`}>
                  <div className="analisis-item-header">
                    <h4>{namaValidasi[item.jenis] || item.jenis}</h4>

                    <span
                      className={`analisis-badge ${
                        item.status === "perlu_diperiksa" ? "warning" : "danger"
                      }`}
                    >
                      {formatStatus(item.status)}
                    </span>
                  </div>

                  {/* HASIL ANALISIS */}
                  <div className="analisis-detail">
                    <strong>Hasil Analisis</strong>

                    <p>
                      {item.hasil_analisis ||
                        "Ditemukan ketidaksesuaian pada data laporan."}
                    </p>
                  </div>

                  {/* REKOMENDASI */}
                  <div className="analisis-rekomendasi">
                    <strong>Rekomendasi</strong>

                    <p>
                      {item.rekomendasi ||
                        "Periksa kembali data laporan yang ditandai oleh sistem."}
                    </p>
                  </div>

                  {/* DETAIL TAMBAHAN JIKA ADA */}
                  {Array.isArray(item.kolom_kosong) &&
                    item.kolom_kosong.length > 0 && (
                      <div className="analisis-detail-tambahan">
                        <strong>Kolom yang belum diisi:</strong>

                        <ul>
                          {item.kolom_kosong.map((kolom) => (
                            <li key={kolom}>{kolom}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                  {Array.isArray(item.laporan_terkait) &&
                    item.laporan_terkait.length > 0 && (
                      <div className="analisis-detail-tambahan">
                        <strong>ID laporan terkait:</strong>

                        <p>{item.laporan_terkait.join(", ")}</p>
                      </div>
                    )}

                  {item.selisih_hari !== undefined && (
                    <div className="analisis-detail-tambahan">
                      <strong>Selisih tanggal:</strong>

                      <p>{Math.abs(item.selisih_hari)} hari</p>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* FOOTER */}
          <div className="analisis-footer">
            <span>
              Terakhir dianalisis: {formatWaktu(hasil.waktu_validasi)}
            </span>

            {isAdmin && (
              <button
                type="button"
                className="btn-analisis-ulang"
                onClick={jalankanAnalisis}
                disabled={menjalankan}
              >
                {menjalankan ? "Memeriksa..." : "Analisis Ulang"}
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}

export default HasilAnalisis;
