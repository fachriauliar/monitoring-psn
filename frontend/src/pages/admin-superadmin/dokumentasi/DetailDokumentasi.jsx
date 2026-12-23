import { useEffect, useRef, useState } from "react";
import { Images, X, ExternalLink, ImageOff } from "lucide-react";

// =====================================================
// HELPER
// =====================================================

const FORMAT_TANGGAL = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

function formatDate(value) {
  if (!value) return "-";

  const date = new Date(`${String(value).slice(0, 10)}T00:00:00Z`);

  return Number.isNaN(date.getTime()) ? "-" : FORMAT_TANGGAL.format(date);
}

function formatRw(value) {
  const nomor = Number(value);

  return Number.isInteger(nomor) && nomor > 0
    ? `RW ${String(nomor).padStart(2, "0")}`
    : "RW -";
}

// =====================================================
// MODAL DETAIL DOKUMENTASI
// =====================================================

export default function DetailDokumentasi({ data, onClose }) {
  const dialogRef = useRef(null);

  const [failed, setFailed] = useState(false);

  const [foto, setFoto] = useState(
    data.foto_detail || data.foto_preview || data.foto,
  );

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) return;

    const previousOverflow = document.body.style.overflow;

    if (!dialog.open) {
      dialog.showModal();
    }

    document.body.style.overflow = "hidden";

    return () => {
      if (dialog.open) {
        dialog.close();
      }

      document.body.style.overflow = previousOverflow;
    };
  }, []);

  const rw = formatRw(data.nomor_rw);

  const periode = data.periode
    ? `${formatDate(data.periode.start)} – ${formatDate(data.periode.end)}`
    : "-";

  const fotoAsli = data.foto_asli;

  const informasi = [
    {
      label: "Kode Laporan",
      value: data.kode_laporan,
    },
    {
      label: "Wilayah",
      value: rw,
    },
    {
      label: "Tanggal Pelaksanaan",
      value: formatDate(data.tanggal),
    },
    {
      label: "Periode",
      value: periode,
    },
    {
      label: "Koordinator Jumantik",
      value: data.nama_koordinator || data.nama_koordinator_jumantik,
    },
    {
      label: "Status Laporan",
      value: "Tervalidasi",
    },
  ];

  function handleImageError() {
    if (data.foto_preview && foto !== data.foto_preview) {
      setFoto(data.foto_preview);
      return;
    }

    setFailed(true);
  }

  return (
    <dialog
      ref={dialogRef}
      className="dokumentasi-modal"
      aria-labelledby="dokumentasi-modal-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      {/* Header modal */}

      <header className="dokumentasi-modal-header">
        <div className="dokumentasi-heading-icon">
          <Images size={25} />
        </div>

        <div className="dokumentasi-modal-heading-text">
          <h2 id="dokumentasi-modal-title">Dokumentasi {rw}</h2>

          <p>Periode {periode}</p>
        </div>

        <button type="button" onClick={onClose} aria-label="Tutup">
          <X size={20} />
        </button>
      </header>

      {/* Isi modal */}

      <div className="dokumentasi-modal-body">
        {failed || !foto ? (
          <div className="dokumentasi-modal-photo-empty">
            <ImageOff size={38} />

            <strong>Foto tidak dapat dimuat</strong>

            <p>
              Foto mungkin memerlukan izin akses Google Drive. Silakan buka foto
              asli untuk melihat dokumentasi.
            </p>
          </div>
        ) : (
          <img
            className="dokumentasi-modal-photo"
            src={foto}
            alt={`Foto pemeriksaan ${rw}`}
            referrerPolicy="no-referrer"
            onError={handleImageError}
          />
        )}

        {/* Informasi pemeriksaan */}

        <div className="dokumentasi-detail-grid">
          {informasi.map(({ label, value }) => (
            <div className="dokumentasi-detail-item" key={label}>
              <span>{label}</span>

              <strong
                className={
                  label === "Status Laporan" ? "dokumentasi-detail-status" : ""
                }
              >
                {value || "-"}
              </strong>
            </div>
          ))}
        </div>

        {/* Footer modal */}

        <footer className="dokumentasi-modal-footer">
          <button type="button" onClick={onClose}>
            Tutup
          </button>

          {fotoAsli && (
            <a href={fotoAsli} target="_blank" rel="noopener noreferrer">
              <ExternalLink size={16} />
              Buka Foto Asli
            </a>
          )}
        </footer>
      </div>
    </dialog>
  );
}
