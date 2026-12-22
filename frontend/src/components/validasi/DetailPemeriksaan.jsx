import { useEffect, useState } from "react";

import FormPerbaikanData from "./FormPerbaikanData";
import HasilAnalisis from "./HasilAnalisis";

import {
  X,
  FileText,
  Calendar,
  MapPin,
  UserCircle,
  Phone,
  Users,
  House,
  Building2,
  GraduationCap,
  Dumbbell,
  Utensils,
  BriefcaseMedical,
  Trash2,
  CheckCircle2,
  Image as ImageIcon,
  ExternalLink,
  ShieldCheck,
  Bug,
  Pencil,
  AlertCircle,
  LoaderCircle,
} from "lucide-react";

// =======================================================
// KONFIGURASI KATEGORI PEMERIKSAAN
// =======================================================

const KATEGORI = [
  {
    nama: "Rumah Tangga",
    jumlah: "jumlah_rumah_tangga_dikunjungi",
    jentik: "jumlah_jentik_rumah_tangga",
    icon: House,
    warna: "rumah",
  },
  {
    nama: "Perkantoran",
    jumlah: "jumlah_perkantoran_dikunjungi",
    jentik: "jumlah_jentik_perkantoran",
    icon: Building2,
    warna: "kantor",
  },
  {
    nama: "Sarana Pendidikan",
    jumlah: "jumlah_pendidikan_dikunjungi",
    jentik: "jumlah_jentik_pendidikan",
    icon: GraduationCap,
    warna: "pendidikan",
  },
  {
    nama: "Tempat Olahraga",
    jumlah: "jumlah_tempat_olahraga_dikunjungi",
    jentik: "jumlah_jentik_tempat_olahraga",
    icon: Dumbbell,
    warna: "olahraga",
  },
  {
    nama: "Pengelolaan Makanan",
    jumlah: "jumlah_tpm_dikunjungi",
    jentik: "jumlah_jentik_tpm",
    icon: Utensils,
    warna: "makanan",
  },
  {
    nama: "Sarana Kesehatan",
    jumlah: "jumlah_kesehatan_dikunjungi",
    jentik: "jumlah_jentik_kesehatan",
    icon: BriefcaseMedical,
    warna: "kesehatan",
  },
  {
    nama: "Tempat Umum",
    jumlah: "jumlah_tempat_umum_dikunjungi",
    jentik: "jumlah_jentik_tempat_umum",
    icon: Users,
    warna: "umum",
  },
];

// =======================================================
// KOMPONEN INFORMASI
// =======================================================

function InfoCard({ icon: Icon, label, value }) {
  return (
    <div className="detail-info-card">
      <div className="detail-info-icon">
        <Icon size={20} />
      </div>

      <div className="detail-info-text">
        <span>{label}</span>
        <strong>{value ?? "-"}</strong>
      </div>
    </div>
  );
}

// =======================================================
// NORMALISASI DATA LAPORAN
// Menyesuaikan nama field dari respons backend
// =======================================================

function normalisasiLaporan(data) {
  if (!data || typeof data !== "object") {
    return data;
  }

  return {
    ...data,

    // Identitas koordinator
    nama_koordinator:
      data.nama_koordinator ??
      data.nama_koordinator_jumantik ??
      data.nama_koordinator,

    nama_koordinator_jumantik:
      data.nama_koordinator_jumantik ?? data.nama_koordinator ?? "-",

    no_hp_koordinator:
      data.no_hp_koordinator ?? data.nomor_hp ?? data.no_hp ?? "-",

    nomor_hp: data.nomor_hp ?? data.no_hp_koordinator ?? data.no_hp ?? "-",

    // Wilayah
    wilayah_rw:
      data.wilayah_rw ??
      data.nomor_rw ??
      (data.id_wilayah_rw ? `RW ${data.id_wilayah_rw}` : "-"),

    // Dokumentasi
    dokumentasi_kegiatan: data.dokumentasi_kegiatan ?? "",

    // Status validasi
    status_validasi: data.status_validasi ?? "belum_diperiksa",
  };
}

// =======================================================
// HELPER DOKUMENTASI
// =======================================================

function ambilDokumentasi(value) {
  if (!value) {
    return [];
  }

  const daftarNilai = Array.isArray(value) ? value : [value];

  const daftarUrl = [];

  daftarNilai.forEach((item) => {
    const teks = String(item ?? "").trim();

    if (!teks) {
      return;
    }

    // Mendukung format URL biasa dan Markdown:
    // [Dokumentasi](https://drive.google.com/...)
    const hasil = teks.match(/https?:\/\/[^\s)>\]]+/gi);

    if (hasil) {
      hasil.forEach((url) => {
        const urlBersih = url.replace(/[.,;]+$/, "");

        if (!daftarUrl.includes(urlBersih)) {
          daftarUrl.push(urlBersih);
        }
      });
    }
  });

  return daftarUrl;
}

// =======================================================
// HELPER URL GAMBAR GOOGLE DRIVE
// =======================================================

function ubahUrlGambar(url) {
  if (!url) {
    return "";
  }

  const match = url.match(/\/d\/([^/]+)/) || url.match(/[?&]id=([^&]+)/);

  if (match) {
    return `https://drive.google.com/thumbnail?id=${match[1]}&sz=w1000`;
  }

  return url;
}

// =======================================================
// KOMPONEN UTAMA DETAIL PEMERIKSAAN
// =======================================================

function DetailPemeriksaan({
  laporan,
  user,
  readOnly = false,
  catatanValidasi = "",
  setCatatanValidasi,
  validating = false,
  onClose,
  onValidasi,
  onRefresh,
  formatTanggal,
  formatTimestamp,
  formatNumber,
  getNumber,
  getABJ,
  getKodeLaporan,
  getWilayah,
  getNamaKoordinator,
  getNomorHP,
  getCellValue,
  renderStatus,
}) {
  // =====================================================
  // STATE
  // =====================================================

  const [laporanTerbaru, setLaporanTerbaru] = useState(() =>
    normalisasiLaporan(laporan),
  );

  const [gambarTerpilih, setGambarTerpilih] = useState(null);

  const [showFormPerbaikan, setShowFormPerbaikan] = useState(false);

  const [errorPerbaikan, setErrorPerbaikan] = useState("");
  const [errorValidasi, setErrorValidasi] = useState("");

  const [prosesValidasi, setProsesValidasi] = useState(false);

  // =====================================================
  // SINKRONISASI DATA DARI PARENT
  // Jangan menimpa data lokal dengan props yang lebih lama.
  // =====================================================

  useEffect(() => {
    if (!laporan) {
      return;
    }

    const laporanDariParent = normalisasiLaporan(laporan);

    setLaporanTerbaru((sebelumnya) => {
      if (!sebelumnya) {
        return laporanDariParent;
      }

      // Jika ID laporan berbeda, gunakan laporan baru.
      if (
        String(sebelumnya.id_laporan) !== String(laporanDariParent.id_laporan)
      ) {
        return laporanDariParent;
      }

      const waktuLama = sebelumnya.updated_at
        ? new Date(sebelumnya.updated_at).getTime()
        : 0;

      const waktuBaru = laporanDariParent.updated_at
        ? new Date(laporanDariParent.updated_at).getTime()
        : 0;

      // Props hanya menggantikan data lokal jika lebih baru
      // atau memiliki waktu pembaruan yang sama.
      if (waktuBaru >= waktuLama) {
        return {
          ...sebelumnya,
          ...laporanDariParent,
        };
      }

      return sebelumnya;
    });
  }, [laporan]);

  // =====================================================
  // DATA LAPORAN YANG DIGUNAKAN UNTUK RENDER
  // =====================================================

  if (!laporanTerbaru) {
    return null;
  }

  const item = laporanTerbaru;

  // =====================================================
  // HAK AKSES
  // =====================================================

  const role = String(user?.role || "").toLowerCase();
  const isAdmin = role === "admin" && !readOnly;

  // =====================================================
  // HELPER FORMAT ANGKA
  // =====================================================

  const tampilkanAngka = (key) => {
    const nilaiCallback = getNumber?.(item, key);

    const value =
      nilaiCallback !== undefined && nilaiCallback !== null
        ? nilaiCallback
        : item[key];

    const angka = Number(value ?? 0);

    return formatNumber ? formatNumber(angka) : angka.toLocaleString("id-ID");
  };

  // =====================================================
  // HELPER FORMAT TANGGAL
  // =====================================================

  const tampilkanTanggal = (value) => {
    if (!value) {
      return "-";
    }

    return formatTanggal ? formatTanggal(value) : value;
  };

  const tampilkanTimestamp = (value) => {
    if (!value) {
      return "-";
    }

    return formatTimestamp ? formatTimestamp(value) : value;
  };

  // =====================================================
  // HELPER NILAI DATA
  // =====================================================

  const tampilkanNilai = (callback, fallback = "-") => {
    const value = callback?.(item);

    return value === null || value === undefined || value === ""
      ? fallback
      : value;
  };

  // =====================================================
  // INFORMASI KOORDINATOR
  // Mengutamakan data terbaru dari state.
  // =====================================================

  const namaKoordinator =
    item.nama_koordinator_jumantik ||
    item.nama_koordinator ||
    tampilkanNilai(getNamaKoordinator);

  const nomorHP =
    item.nomor_hp || item.no_hp_koordinator || tampilkanNilai(getNomorHP);

  const wilayahRW = item.wilayah_rw || tampilkanNilai(getWilayah);

  // =====================================================
  // DOKUMENTASI KEGIATAN
  // =====================================================

  const dokumentasi = ambilDokumentasi(item.dokumentasi_kegiatan);

  // =====================================================
  // TOTAL PEMERIKSAAN
  // =====================================================

  const totalDikunjungi = tampilkanAngka("jumlah_dikunjungi_seluruhnya");

  const totalJentik = tampilkanAngka("jumlah_jentik_seluruhnya");

  const totalKontainer = tampilkanAngka("jumlah_kontainer_diperiksa");

  // =====================================================
  // BERHASIL MENYIMPAN PERBAIKAN
  // Dipanggil oleh FormPerbaikanData.jsx
  // =====================================================

  const handlePerbaikanBerhasil = async (laporanBaru) => {
    try {
      setErrorPerbaikan("");

      if (!laporanBaru || typeof laporanBaru !== "object") {
        throw new Error("Data hasil perbaikan tidak ditemukan.");
      }

      const dataNormal = normalisasiLaporan(laporanBaru);

      // Langsung perbarui detail menggunakan respons API.
      setLaporanTerbaru((sebelumnya) => ({
        ...sebelumnya,
        ...dataNormal,
      }));

      // Tutup form perbaikan.
      setShowFormPerbaikan(false);

      // Reset catatan validasi pada tampilan jika diperlukan.
      setCatatanValidasi?.("");

      // Ambil ulang data dari halaman induk.
      if (typeof onRefresh === "function") {
        await onRefresh();
      }
    } catch (error) {
      console.error("Gagal memperbarui tampilan laporan:", error);

      setErrorPerbaikan(
        error?.message ||
          "Data berhasil diproses, tetapi tampilan gagal diperbarui.",
      );
    }
  };

  // =====================================================
  // VALIDASI LAPORAN
  // =====================================================

  const handleValidasi = async (status) => {
    if (!isAdmin || typeof onValidasi !== "function") {
      return;
    }

    if (prosesValidasi || validating) {
      return;
    }

    setErrorValidasi("");

    const statusValid = status === "valid" || status === "perlu_perbaikan";

    if (!statusValid) {
      setErrorValidasi("Status validasi tidak sesuai.");
      return;
    }

    if (status === "perlu_perbaikan" && !String(catatanValidasi || "").trim()) {
      setErrorValidasi(
        "Masukkan catatan atau alasan sebelum meminta perbaikan laporan.",
      );
      return;
    }

    try {
      setProsesValidasi(true);

      await onValidasi(status);

      // Perbarui status lokal agar langsung terlihat.
      setLaporanTerbaru((sebelumnya) => ({
        ...sebelumnya,
        status_validasi: status,
        catatan_validasi: String(catatanValidasi || "").trim() || null,
      }));

      if (typeof onRefresh === "function") {
        await onRefresh();
      }
    } catch (error) {
      console.error("Gagal melakukan validasi:", error);

      setErrorValidasi(
        error?.message || "Gagal menyimpan hasil validasi laporan.",
      );
    } finally {
      setProsesValidasi(false);
    }
  };

  const sedangValidasi = validating || prosesValidasi;

  // =====================================================
  // STATUS VALIDASI
  // =====================================================

  const statusValidasi = item.status_validasi || "belum_diperiksa";

  const statusLabel = {
    belum_diperiksa: "Belum Diperiksa",
    valid: "Valid",
    perlu_perbaikan: "Perlu Perbaikan",
  };

  // =====================================================
  // RENDER
  // =====================================================

  return (
    <>
      {/* =================================================
          MODAL DETAIL
      ================================================= */}

      <div className="detail-modal-overlay" onClick={onClose}>
        <div
          className="detail-modal"
          onClick={(event) => event.stopPropagation()}
        >
          {/* HEADER */}

          <div className="detail-modal-header">
            <div>
              <h2>Detail Laporan Pemeriksaan PSN</h2>
              <p>
                {readOnly
                  ? "Informasi lengkap hasil pemeriksaan PSN"
                  : "Informasi lengkap hasil pemeriksaan dan validasi laporan"}
              </p>
            </div>

            <button
              type="button"
              className="detail-close"
              onClick={onClose}
              aria-label="Tutup detail"
            >
              <X size={24} />
            </button>
          </div>

          {/* =================================================
              ISI DETAIL
          ================================================= */}

          <div className="detail-modal-body">
            {/* =============================================
                KODE LAPORAN
            ============================================= */}

            <div className="kode-laporan-card">
              <div className="kode-laporan-main">
                <div className="kode-laporan-icon">
                  <FileText size={25} />
                </div>

                <div className="kode-laporan-info">
                  <span>Kode Laporan</span>

                  <strong>{tampilkanNilai(getKodeLaporan)}</strong>

                  <small>
                    Waktu Pengiriman: {tampilkanTimestamp(item.timestamp_form)}
                  </small>
                </div>
              </div>

              {isAdmin && (
                <button
                  type="button"
                  className="btn-perbaikan-data"
                  onClick={() => {
                    setErrorPerbaikan("");
                    setShowFormPerbaikan(true);
                  }}
                >
                  <Pencil size={17} />
                  Perbaiki Data
                </button>
              )}
            </div>

            {/* =============================================
                FORM PERBAIKAN DATA
            ============================================= */}

            {isAdmin && showFormPerbaikan && (
              <FormPerbaikanData
                laporan={item}
                onClose={() => setShowFormPerbaikan(false)}
                onSuccess={handlePerbaikanBerhasil}
              />
            )}

            {!readOnly && errorPerbaikan && (
              <div className="detail-error-message">
                <AlertCircle size={18} />
                <span>{errorPerbaikan}</span>
              </div>
            )}

            {/* =============================================
                INFORMASI KOORDINATOR
            ============================================= */}

            <div className="detail-info-grid">
              <InfoCard
                icon={Calendar}
                label="Tanggal Pelaksanaan PSN"
                value={tampilkanTanggal(item.tanggal_pelaksanaan)}
              />

              <InfoCard icon={MapPin} label="Wilayah RW" value={wilayahRW} />

              <InfoCard
                icon={UserCircle}
                label="Nama Koordinator Jumantik"
                value={namaKoordinator}
              />

              <InfoCard icon={Phone} label="Nomor Telepon" value={nomorHP} />

              <InfoCard
                icon={Users}
                label="RT Diperiksa"
                value={`${tampilkanAngka("jumlah_rt_diperiksa")} RT`}
              />

              <InfoCard
                icon={Users}
                label="Jumlah Jumantik yang Melapor"
                value={`${tampilkanAngka("jumlah_jumantik_melapor")} Orang`}
              />
            </div>

            {/* =============================================
                RINCIAN PEMERIKSAAN
            ============================================= */}

            <div className="detail-section">
              <h3>Rincian Hasil Pemeriksaan</h3>

              <div className="kategori-grid">
                {KATEGORI.map((kategori) => {
                  const Icon = kategori.icon;

                  return (
                    <div
                      className={`kategori-card kategori-${kategori.warna}`}
                      key={kategori.nama}
                    >
                      <div className="kategori-icon">
                        <Icon size={23} />
                      </div>

                      <div className="kategori-content">
                        <strong>{kategori.nama}</strong>

                        <p>
                          Dikunjungi: <b>{tampilkanAngka(kategori.jumlah)}</b>
                          <span className="kategori-separator">{" | "}</span>
                          Jentik:{" "}
                          <b className="text-danger">
                            {tampilkanAngka(kategori.jentik)}
                          </b>
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* TOTAL PEMERIKSAAN */}

              <div className="detail-total-grid">
                <div className="detail-total-card">
                  <div>
                    <CheckCircle2 size={23} />
                    <span>Total Dikunjungi</span>
                    <strong>{totalDikunjungi}</strong>
                  </div>

                  <div>
                    <Bug size={23} />
                    <span>Total Jentik</span>
                    <strong>{totalJentik}</strong>
                  </div>

                  <div>
                    <Trash2 size={23} />
                    <span>Kontainer Diperiksa</span>
                    <strong>{totalKontainer}</strong>
                  </div>
                </div>

                <div className="detail-abj-card">
                  <span>Angka Bebas Jentik (ABJ)</span>

                  <strong>
                    {getABJ
                      ? getABJ(item)
                      : item.abj_persen != null
                        ? `${item.abj_persen}%`
                        : "-"}
                  </strong>
                </div>
              </div>
            </div>

            {/* =============================================
                DOKUMENTASI DAN KENDALA
            ============================================= */}

            <div className="detail-bottom-grid">
              {/* DOKUMENTASI */}

              <div className="detail-bottom-card">
                <h3>Dokumentasi Kegiatan PSN</h3>

                {dokumentasi.length > 0 ? (
                  <div className="dokumentasi-grid">
                    {dokumentasi.map((url, index) => {
                      const imageUrl = ubahUrlGambar(url);

                      return (
                        <div
                          className="dokumentasi-item"
                          key={`${url}-${index}`}
                        >
                          <button
                            type="button"
                            className="dokumentasi-image-button"
                            onClick={() => setGambarTerpilih(imageUrl)}
                          >
                            <img
                              src={imageUrl}
                              alt={`Dokumentasi PSN ${index + 1}`}
                              loading="lazy"
                              onError={(event) => {
                                event.currentTarget.style.display = "none";

                                event.currentTarget.parentElement.classList.add(
                                  "image-error",
                                );
                              }}
                            />

                            <span className="dokumentasi-fallback">
                              <ImageIcon size={24} />
                              Dokumentasi {index + 1}
                            </span>
                          </button>

                          <a
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="dokumentasi-link"
                          >
                            <ExternalLink size={13} />
                            Lihat
                          </a>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="detail-empty">
                    <ImageIcon size={25} />
                    <span>Belum ada dokumentasi kegiatan.</span>
                  </div>
                )}
              </div>

              {/* KENDALA */}

              <div className="detail-bottom-card">
                <h3>Kendala di Lapangan</h3>

                <div className="kendala-content">
                  {item.kendala_lapangan?.trim()
                    ? item.kendala_lapangan
                    : getCellValue
                      ? getCellValue(item, "kendala_lapangan") !== "-"
                        ? getCellValue(item, "kendala_lapangan")
                        : "Tidak ada kendala yang dilaporkan."
                      : "Tidak ada kendala yang dilaporkan."}
                </div>
              </div>
            </div>

            {/* =============================================
                ANALISIS OTOMATIS
            ============================================= */}

            {isAdmin && item.id_laporan && (
              <HasilAnalisis idLaporan={item.id_laporan} role={user?.role} />
            )}

            {/* =============================================
                VALIDASI LAPORAN
            ============================================= */}

            {!readOnly && (
              <div className="validasi-section">
                <div className="validasi-section-header">
                  <ShieldCheck size={23} />

                  <div>
                    <h3>Validasi Laporan</h3>

                    <p>
                      {isAdmin
                        ? "Berikan keputusan berdasarkan hasil pemeriksaan laporan."
                        : "Informasi status dan catatan validasi laporan pemeriksaan PSN."}
                    </p>
                  </div>
                </div>

                {!isAdmin && (
                  <div className="info-validasi-superadmin">
                    <ShieldCheck size={18} />

                    <span>
                      Hanya admin yang dapat melakukan validasi laporan. Anda
                      hanya dapat melihat status dan catatan validasi.
                    </span>
                  </div>
                )}

                {/* STATUS VALIDASI */}

                <div className="validasi-status">
                  <span>Status Laporan Saat Ini</span>

                  {renderStatus ? (
                    renderStatus(statusValidasi)
                  ) : (
                    <span className={`status-${statusValidasi}`}>
                      {statusLabel[statusValidasi] || statusValidasi}
                    </span>
                  )}
                </div>

                {/* CATATAN VALIDASI */}

                <div className="validasi-form-group">
                  <label htmlFor="catatan-validasi">Catatan Validasi</label>

                  {isAdmin ? (
                    <>
                      <textarea
                        id="catatan-validasi"
                        rows="4"
                        placeholder="Masukkan catatan atau alasan validasi laporan..."
                        value={catatanValidasi ?? ""}
                        onChange={(event) =>
                          setCatatanValidasi?.(event.target.value)
                        }
                        disabled={sedangValidasi}
                      />

                      <small>
                        Catatan dapat digunakan untuk memberikan keterangan
                        kepada Koordinator Jumantik.
                      </small>
                    </>
                  ) : (
                    <div className="catatan-validasi-readonly">
                      {item.catatan_validasi?.trim()
                        ? item.catatan_validasi
                        : "Belum ada catatan validasi."}
                    </div>
                  )}
                </div>

                {/* ERROR VALIDASI */}

                {errorValidasi && (
                  <div className="detail-error-message">
                    <AlertCircle size={18} />
                    <span>{errorValidasi}</span>
                  </div>
                )}

                {/* TOMBOL VALIDASI ADMIN */}

                {isAdmin && (
                  <div className="validasi-actions">
                    <button
                      type="button"
                      className="btn-tidak-disetujui"
                      onClick={() => handleValidasi("perlu_perbaikan")}
                      disabled={sedangValidasi}
                    >
                      {sedangValidasi ? (
                        <LoaderCircle size={17} className="animate-spin" />
                      ) : (
                        <X size={17} />
                      )}

                      {sedangValidasi ? "Menyimpan..." : "Tidak Disetujui"}
                    </button>

                    <button
                      type="button"
                      className="btn-setujui"
                      onClick={() => handleValidasi("valid")}
                      disabled={sedangValidasi}
                    >
                      {sedangValidasi ? (
                        <LoaderCircle size={17} className="animate-spin" />
                      ) : (
                        <CheckCircle2 size={17} />
                      )}

                      {sedangValidasi ? "Menyimpan..." : "Setujui Laporan"}
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* =================================================
          PREVIEW GAMBAR
      ================================================= */}

      {gambarTerpilih && (
        <div
          className="gambar-preview-overlay"
          onClick={() => setGambarTerpilih(null)}
        >
          <button
            type="button"
            className="gambar-preview-close"
            onClick={() => setGambarTerpilih(null)}
            aria-label="Tutup gambar"
          >
            <X size={25} />
          </button>

          <img
            src={gambarTerpilih}
            alt="Preview dokumentasi PSN"
            onClick={(event) => event.stopPropagation()}
          />
        </div>
      )}
    </>
  );
}

export default DetailPemeriksaan;
