import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {
  X,
  History,
  CheckCircle2,
  XCircle,
  UserRound,
  CalendarDays,
  FileText,
  ClipboardList,
  Info,
  ShieldCheck,
  AlertCircle,
  LoaderCircle,
  RefreshCw,
  Hash,
} from "lucide-react";

// =====================================================
// KONSTANTA
// =====================================================

const FORMAT_WAKTU_LENGKAP = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "long",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
  timeZone: "Asia/Jakarta",
});

const STATUS_CONFIG = {
  berhasil: {
    label: "Berhasil",
    icon: CheckCircle2,
    deskripsi: "Aktivitas telah berhasil dilakukan dan tercatat dalam sistem.",
  },
  gagal: {
    label: "Gagal",
    icon: XCircle,
    deskripsi: "Aktivitas mengalami kegagalan dan telah tercatat dalam sistem.",
  },
  sebagian: {
    label: "Sebagian",
    icon: AlertCircle,
    deskripsi:
      "Aktivitas tercatat dengan hasil sebagian atau memerlukan pemeriksaan lebih lanjut.",
  },
};

// =====================================================
// HELPER FORMAT DATA
// =====================================================

function formatWaktuLengkap(value) {
  if (!value) return "-";

  const tanggal = new Date(value);

  return Number.isNaN(tanggal.getTime())
    ? "-"
    : `${FORMAT_WAKTU_LENGKAP.format(tanggal)} WIB`;
}

function formatRole(role) {
  const labels = {
    admin: "Admin",
    superadmin: "Superadmin",
    sistem: "Sistem",
    tidak_dikenal: "Tidak Dikenal",
  };

  return labels[role] || role || "-";
}

function formatNilai(value) {
  if (value === null || value === undefined || value === "") {
    return "-";
  }

  if (typeof value === "boolean") {
    return value ? "Ya" : "Tidak";
  }

  return String(value);
}

// =====================================================
// KOMPONEN DETAIL AKTIVITAS
// =====================================================

export default function DetailRiwayatAktivitas({
  idAktivitas,
  requestApi,
  onClose,
}) {
  const modalRef = useRef(null);
  const closeButtonRef = useRef(null);
  const onCloseRef = useRef(onClose);

  const [aktivitas, setAktivitas] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    onCloseRef.current = onClose;
  }, [onClose]);

  // =====================================================
  // MENGAMBIL DETAIL DARI BACKEND
  // =====================================================

  useEffect(() => {
    if (idAktivitas == null) return;

    const controller = new AbortController();

    async function fetchDetail() {
      setLoading(true);
      setError("");
      setAktivitas(null);

      try {
        const result = await requestApi(
          `/${encodeURIComponent(String(idAktivitas))}`,
          { signal: controller.signal },
        );

        if (controller.signal.aborted) return;

        if (!result.data) {
          throw new Error("Detail aktivitas tidak ditemukan.");
        }

        setAktivitas(result.data);
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(err.message);
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    fetchDetail();

    return () => controller.abort();
  }, [idAktivitas, requestApi, refreshKey]);

  // =====================================================
  // AKSESIBILITAS MODAL
  // =====================================================

  useEffect(() => {
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;

    document.body.style.overflow = "hidden";
    closeButtonRef.current?.focus();

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        onCloseRef.current?.();
        return;
      }

      if (event.key !== "Tab" || !modalRef.current) {
        return;
      }

      const focusableElements = modalRef.current.querySelectorAll(
        [
          "button:not([disabled])",
          "a[href]",
          "input:not([disabled])",
          "select:not([disabled])",
          "textarea:not([disabled])",
          '[tabindex="0"]',
        ].join(", "),
      );

      const firstElement = focusableElements[0];

      const lastElement = focusableElements[focusableElements.length - 1];

      if (!firstElement || !lastElement) return;

      if (!modalRef.current.contains(document.activeElement)) {
        event.preventDefault();
        firstElement.focus();
        return;
      }

      if (event.shiftKey && document.activeElement === firstElement) {
        event.preventDefault();
        lastElement.focus();
      } else if (!event.shiftKey && document.activeElement === lastElement) {
        event.preventDefault();
        firstElement.focus();
      }
    }

    document.addEventListener("keydown", handleKeyDown);

    return () => {
      document.body.style.overflow = previousOverflow;

      document.removeEventListener("keydown", handleKeyDown);

      previousFocus?.focus?.();
    };
  }, []);

  // =====================================================
  // INFORMASI AKTIVITAS
  // =====================================================

  const status = STATUS_CONFIG[aktivitas?.status] || {
    label: aktivitas?.label_status || "Tidak Diketahui",
    icon: AlertCircle,
    deskripsi: "Status aktivitas tidak tersedia.",
  };

  const StatusIcon = status.icon;

  const informasiAktivitas = aktivitas
    ? [
        {
          label: "ID Aktivitas",
          nilai: `#${aktivitas.id_aktivitas}`,
          icon: History,
        },
        {
          label: "Nama Pengguna",
          nilai: aktivitas.nama_pengguna,
          icon: UserRound,
        },
        {
          label: "Role Pengguna",
          nilai: aktivitas.label_role || formatRole(aktivitas.role),
          icon: ShieldCheck,
        },
        {
          label: "Waktu Aktivitas",
          nilai: formatWaktuLengkap(aktivitas.created_at),
          icon: CalendarDays,
        },
        {
          label: "Jenis Aktivitas",
          nilai: aktivitas.aktivitas,
          icon: ClipboardList,
        },
        {
          label: "Modul",
          nilai: aktivitas.label_modul || aktivitas.modul,
          icon: FileText,
        },
        {
          label: "ID Pengguna",
          nilai: aktivitas.id_pengguna,
          icon: UserRound,
        },
        {
          label: "ID Referensi",
          nilai: aktivitas.id_referensi,
          icon: Hash,
        },
      ]
    : [];

  // =====================================================
  // RENDER MODAL
  // =====================================================

  return createPortal(
    <div
      className="riwayat-aktivitas-modal-overlay"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <section
        ref={modalRef}
        className="riwayat-aktivitas-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="riwayat-aktivitas-modal-title"
        aria-busy={loading}
      >
        {/* MODAL HEADER */}
        <div className="riwayat-aktivitas-modal-header">
          <div className="riwayat-aktivitas-modal-heading">
            <div className="riwayat-aktivitas-modal-heading-icon">
              <History size={24} />
            </div>

            <div>
              <h2 id="riwayat-aktivitas-modal-title">Detail Aktivitas</h2>

              <p>Informasi lengkap riwayat aktivitas pengguna.</p>
            </div>
          </div>

          <button
            ref={closeButtonRef}
            type="button"
            className="riwayat-aktivitas-modal-close"
            onClick={onClose}
            aria-label="Tutup detail aktivitas"
          >
            <X size={22} />
          </button>
        </div>

        {/* MODAL BODY */}
        <div className="riwayat-aktivitas-modal-body">
          {loading ? (
            <div className="riwayat-aktivitas-empty" role="status">
              <div className="riwayat-aktivitas-empty-icon">
                <LoaderCircle
                  size={30}
                  className="riwayat-aktivitas-loading-icon"
                />
              </div>

              <h3>Memuat detail aktivitas</h3>
              <p>Sedang mengambil informasi dari server.</p>
            </div>
          ) : error ? (
            <div className="riwayat-aktivitas-empty" role="alert">
              <div className="riwayat-aktivitas-empty-icon">
                <AlertCircle size={30} />
              </div>

              <h3>Gagal memuat detail aktivitas</h3>
              <p>{error}</p>

              <button
                type="button"
                className="riwayat-aktivitas-reset-button"
                onClick={() => setRefreshKey((prev) => prev + 1)}
              >
                <RefreshCw size={15} />
                Coba Lagi
              </button>
            </div>
          ) : aktivitas ? (
            <>
              {/* STATUS AKTIVITAS */}
              <div
                className={`riwayat-aktivitas-modal-status riwayat-aktivitas-modal-status-${aktivitas.status}`}
              >
                <div className="riwayat-aktivitas-modal-status-icon">
                  <StatusIcon size={25} />
                </div>

                <div>
                  <h3>Aktivitas {status.label}</h3>
                  <p>{status.deskripsi}</p>
                </div>
              </div>

              {/* INFORMASI AKTIVITAS */}
              <section className="riwayat-aktivitas-modal-section">
                <div className="riwayat-aktivitas-modal-section-heading">
                  <ClipboardList size={19} />
                  <h3>Informasi Aktivitas</h3>
                </div>

                <div className="riwayat-aktivitas-modal-info-grid">
                  {informasiAktivitas.map((item) => {
                    const Icon = item.icon;

                    return (
                      <div
                        key={item.label}
                        className="riwayat-aktivitas-modal-info-item"
                      >
                        <div className="riwayat-aktivitas-modal-info-icon">
                          <Icon size={17} />
                        </div>

                        <div>
                          <span>{item.label}</span>

                          <strong>{formatNilai(item.nilai)}</strong>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* DESKRIPSI AKTIVITAS */}
              <section className="riwayat-aktivitas-modal-section">
                <div className="riwayat-aktivitas-modal-section-heading">
                  <FileText size={19} />
                  <h3>Deskripsi Aktivitas</h3>
                </div>

                <div className="riwayat-aktivitas-modal-description">
                  {aktivitas.aktivitas || "-"}
                </div>
              </section>

              {/* KETERANGAN AKTIVITAS */}
              <section className="riwayat-aktivitas-modal-section">
                <div className="riwayat-aktivitas-modal-section-heading">
                  <Info size={19} />
                  <h3>Keterangan Aktivitas</h3>
                </div>

                <div className="riwayat-aktivitas-modal-description">
                  {aktivitas.keterangan ||
                    "Tidak terdapat keterangan tambahan."}
                </div>
              </section>

              {/* INFORMASI PENGAWASAN */}
              <div className="riwayat-aktivitas-modal-note">
                <ShieldCheck size={18} />

                <p>
                  Riwayat aktivitas merupakan catatan pengawasan sistem dan
                  tidak dapat diubah melalui halaman ini.
                </p>
              </div>
            </>
          ) : (
            <div className="riwayat-aktivitas-empty">
              <div className="riwayat-aktivitas-empty-icon">
                <History size={30} />
              </div>

              <h3>Detail aktivitas tidak tersedia</h3>
            </div>
          )}
        </div>

        {/* MODAL FOOTER */}
        <div className="riwayat-aktivitas-modal-footer">
          <button
            type="button"
            className="riwayat-aktivitas-modal-button"
            onClick={onClose}
          >
            Tutup
          </button>
        </div>
      </section>
    </div>,
    document.body,
  );
}
