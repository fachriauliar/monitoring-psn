import { useState } from "react";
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
} from "lucide-react";

// =======================================================
// KATEGORI PEMERIKSAAN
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
// INFORMASI DETAIL
// =======================================================

function InfoCard({ icon: Icon, label, value }) {
  return (
    <div className="detail-info-card">
      <div className="detail-info-icon">
        <Icon size={20} />
      </div>

      <div className="detail-info-text">
        <span>{label}</span>
        <strong>{value || "-"}</strong>
      </div>
    </div>
  );
}

// =======================================================
// KOMPONEN DETAIL PEMERIKSAAN
// =======================================================

function DetailPemeriksaan({
  laporan,
  user,
  catatanValidasi,
  setCatatanValidasi,
  validating,
  onClose,
  onValidasi,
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
  const [gambarTerpilih, setGambarTerpilih] = useState(null);

  if (!laporan) {
    return null;
  }

  const item = laporan;

  // =====================================================
  // DOKUMENTASI GOOGLE DRIVE
  // =====================================================

  const getDokumentasi = () => {
    const value = item?.dokumentasi_kegiatan;

    if (!value) {
      return [];
    }

    return String(value)
      .split(/[\n,]+/)
      .map((url) => url.trim())
      .filter((url) => /^https?:\/\//i.test(url));
  };

  const getImageUrl = (url) => {
    const match = url.match(/\/d\/([^/]+)/) || url.match(/[?&]id=([^&]+)/);

    if (match) {
      return `https://drive.google.com/thumbnail?id=${match[1]}&sz=w1000`;
    }

    return url;
  };

  const dokumentasi = getDokumentasi();

  const totalDikunjungi = getNumber(item, "jumlah_dikunjungi_seluruhnya");

  const totalJentik = getNumber(item, "jumlah_jentik_seluruhnya");

  const totalKontainer = getNumber(item, "jumlah_kontainer_diperiksa");

  return (
    <>
      {/* MODAL DETAIL */}
      <div className="detail-modal-overlay" onClick={onClose}>
        <div
          className="detail-modal"
          onClick={(event) => event.stopPropagation()}
        >
          {/* HEADER */}
          <div className="detail-modal-header">
            <div>
              <h2>Detail Laporan Pemeriksaan PSN</h2>
              <p>Informasi lengkap hasil pemeriksaan dan validasi laporan</p>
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

          {/* ISI DETAIL */}
          <div className="detail-modal-body">
            {/* KODE LAPORAN */}
            <div className="kode-laporan-card">
              <div className="kode-laporan-icon">
                <FileText size={25} />
              </div>

              <div>
                <span>Kode Laporan</span>
                <strong>{getKodeLaporan(item)}</strong>

                <small>
                  Waktu Pengiriman: {formatTimestamp(item.timestamp_form)}
                </small>
              </div>
            </div>

            {/* INFORMASI KOORDINATOR */}
            <div className="detail-info-grid">
              <InfoCard
                icon={Calendar}
                label="Tanggal Pelaksanaan PSN"
                value={formatTanggal(item.tanggal_pelaksanaan)}
              />

              <InfoCard
                icon={MapPin}
                label="Wilayah"
                value={getWilayah(item)}
              />

              <InfoCard
                icon={UserCircle}
                label="Nama Koordinator Jumantik"
                value={getNamaKoordinator(item)}
              />

              <InfoCard
                icon={Phone}
                label="Nomor Telepon"
                value={getNomorHP(item)}
              />

              <InfoCard
                icon={Users}
                label="RT Diperiksa"
                value={`${formatNumber(
                  getNumber(item, "jumlah_rt_diperiksa"),
                )} RT`}
              />

              <InfoCard
                icon={Users}
                label="Jumlah Jumantik yang Melapor"
                value={`${formatNumber(
                  getNumber(item, "jumlah_jumantik_melapor"),
                )} Orang`}
              />
            </div>

            {/* RINCIAN PEMERIKSAAN */}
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
                          Dikunjungi:{" "}
                          <b>
                            {formatNumber(getNumber(item, kategori.jumlah))}
                          </b>
                          <span className="kategori-separator">{" | "}</span>
                          Jentik:{" "}
                          <b className="text-danger">
                            {formatNumber(getNumber(item, kategori.jentik))}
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
                    <strong>{formatNumber(totalDikunjungi)}</strong>
                  </div>

                  <div>
                    <Bug size={23} />
                    <span>Total Jentik</span>
                    <strong>{formatNumber(totalJentik)}</strong>
                  </div>

                  <div>
                    <Trash2 size={23} />
                    <span>Kontainer Diperiksa</span>
                    <strong>{formatNumber(totalKontainer)}</strong>
                  </div>
                </div>

                <div className="detail-abj-card">
                  <span>Angka Bebas Jentik (ABJ)</span>
                  <strong>{getABJ(item)}</strong>
                </div>
              </div>
            </div>

            {/* DOKUMENTASI DAN KENDALA */}
            <div className="detail-bottom-grid">
              {/* DOKUMENTASI */}
              <div className="detail-bottom-card">
                <h3>Dokumentasi Kegiatan PSN</h3>

                {dokumentasi.length > 0 ? (
                  <div className="dokumentasi-grid">
                    {dokumentasi.map((url, index) => (
                      <div className="dokumentasi-item" key={`${url}-${index}`}>
                        <button
                          type="button"
                          className="dokumentasi-image-button"
                          onClick={() => setGambarTerpilih(getImageUrl(url))}
                        >
                          <img
                            src={getImageUrl(url)}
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
                    ))}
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
                  {getCellValue(item, "kendala_lapangan") !== "-"
                    ? getCellValue(item, "kendala_lapangan")
                    : "Tidak ada kendala yang dilaporkan."}
                </div>
              </div>
            </div>

            {/* ANALISIS OTOMATIS */}
            <HasilAnalisis idLaporan={item.id_laporan} role={user?.role} />

            {/* FORM VALIDASI */}
            <div className="validasi-section">
              <div className="validasi-section-header">
                <ShieldCheck size={23} />

                <div>
                  <h3>Validasi Laporan</h3>
                  <p>
                    Berikan keputusan berdasarkan hasil pemeriksaan laporan.
                  </p>
                </div>
              </div>

              {/* STATUS SAAT INI */}
              <div className="validasi-status">
                <span>Status Laporan Saat Ini</span>
                {renderStatus(item.status_validasi)}
              </div>

              {/* CATATAN VALIDASI */}
              <div className="validasi-form-group">
                <label htmlFor="catatan-validasi">Catatan Validasi</label>

                <textarea
                  id="catatan-validasi"
                  rows="4"
                  placeholder="Masukkan catatan atau alasan validasi laporan..."
                  value={catatanValidasi}
                  onChange={(event) => setCatatanValidasi(event.target.value)}
                  disabled={validating}
                />

                <small>
                  Catatan dapat digunakan untuk memberikan keterangan kepada
                  Koordinator Jumantik.
                </small>
              </div>

              {/* TOMBOL VALIDASI */}
              <div className="validasi-actions">
                <button
                  type="button"
                  className="btn-tidak-disetujui"
                  onClick={() => onValidasi("tidak_disetujui")}
                  disabled={validating}
                >
                  <X size={17} />
                  {validating ? "Menyimpan..." : "Tidak Setujui Laporan"}
                </button>

                <button
                  type="button"
                  className="btn-setujui"
                  onClick={() => onValidasi("disetujui")}
                  disabled={validating}
                >
                  <CheckCircle2 size={17} />
                  {validating ? "Menyimpan..." : "Setujui Laporan"}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* PREVIEW GAMBAR */}
      {gambarTerpilih && (
        <div
          className="gambar-preview-overlay"
          onClick={() => setGambarTerpilih(null)}
        >
          <button
            type="button"
            className="gambar-preview-close"
            onClick={() => setGambarTerpilih(null)}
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
