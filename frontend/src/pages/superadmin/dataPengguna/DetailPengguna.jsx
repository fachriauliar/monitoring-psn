import { useEffect, useRef, useState } from "react";
import { UserRound, X, Eye, RefreshCw } from "lucide-react";
import "./DataPengguna.css";

const API_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:3000"
).replace(/\/+$/, "");

function formatTanggal(value) {
  if (!value) return "-";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "-"
    : date.toLocaleString("id-ID", {
        timeZone: "Asia/Jakarta",
        dateStyle: "long",
        timeStyle: "short",
      }) + " WIB";
}

export default function DetailPengguna({ id, onClose, onUnauthorized }) {
  const dialogRef = useRef(null);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [fotoGagal, setFotoGagal] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    const previousOverflow = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = "hidden";
    return () => {
      dialog.close();
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    async function fetchDetail() {
      setLoading(true);
      setError("");
      setData(null);
      setFotoGagal(false);
      try {
        const token = localStorage.getItem("token");
        if (!token) {
          onUnauthorized();
          return;
        }
        const response = await fetch(
          `${API_URL}/api/pengguna/${encodeURIComponent(id)}`,
          {
            headers: { Authorization: `Bearer ${token}` },
            signal: controller.signal,
            cache: "no-store",
          },
        );
        if (controller.signal.aborted) return;
        if (response.status === 401) {
          onUnauthorized();
          return;
        }
        const result = await response.json();
        if (!response.ok || !result.success || !result.data) {
          throw new Error(
            Array.isArray(result.message)
              ? result.message.join(", ")
              : result.message || "Gagal mengambil detail pengguna.",
          );
        }
        if (!controller.signal.aborted) setData(result.data);
      } catch (err) {
        if (!controller.signal.aborted)
          setError(err.message || "Gagal mengambil detail pengguna.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    fetchDetail();
    return () => controller.abort();
  }, [id, retry, onUnauthorized]);

  const foto = data?.foto_profil;
  const fotoUrl = foto
    ? /^https?:\/\//i.test(foto)
      ? foto
      : `${API_URL}/${foto.replace(/^\/+/, "")}`
    : "";
  const role =
    data?.role === "admin"
      ? "Admin Kelurahan"
      : data?.role === "superadmin"
        ? "Superadmin"
        : data?.role;
  const fields = data
    ? [
        ["Nama Lengkap", data.nama_lengkap],
        ["NIP", data.nip],
        ["Email", data.email],
        ["Nomor Telepon", data.no_hp],
        ["Jabatan", data.jabatan],
        ["Bagian", data.bagian],
        ["Pangkat / Golongan", data.pangkat_golongan],
        [
          "Role",
          <span className={`pengguna-role ${data.role}`}>{role || "-"}</span>,
        ],
        [
          "Status Akun",
          <span className={`pengguna-status ${data.status_akun}`}>
            {data.status_akun || "-"}
          </span>,
        ],
        [
          "Wajib Ubah Password",
          data.wajib_ubah_password === true
            ? "Ya"
            : data.wajib_ubah_password === false
              ? "Tidak"
              : "-",
        ],
        ["Dibuat Pada", formatTanggal(data.created_at)],
        ["Terakhir Diperbarui", formatTanggal(data.updated_at)],
      ]
    : [];

  return (
    <dialog
      ref={dialogRef}
      className="form-pengguna detail-pengguna"
      aria-labelledby="detail-pengguna-title"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
    >
      <header className="form-pengguna-header">
        <div className="form-pengguna-heading-icon">
          <Eye size={24} />
        </div>
        <div>
          <h1 id="detail-pengguna-title">Detail Pengguna</h1>
          <p>Informasi lengkap akun pengguna sistem Monitoring PSN.</p>
        </div>
        <button
          type="button"
          className="btn-kembali-pengguna"
          aria-label="Tutup detail"
          onClick={onClose}
        >
          <X size={20} />
        </button>
      </header>
      <div className="form-pengguna-container">
        {loading ? (
          <div className="form-pengguna-loading" role="status">
            Memuat detail pengguna...
          </div>
        ) : error ? (
          <div className="form-pengguna-error" role="alert">
            {error}
            <button
              type="button"
              className="detail-pengguna-retry"
              onClick={() => setRetry((v) => v + 1)}
            >
              <RefreshCw size={15} /> Coba lagi
            </button>
          </div>
        ) : (
          data && (
            <>
              <div className="detail-pengguna-profile">
                <div className="detail-pengguna-avatar">
                  {fotoUrl && !fotoGagal ? (
                    <img
                      src={fotoUrl}
                      alt={`Foto ${data.nama_lengkap}`}
                      onError={() => setFotoGagal(true)}
                    />
                  ) : (
                    <UserRound size={32} />
                  )}
                </div>
                <div>
                  <h2>{data.nama_lengkap || "-"}</h2>
                  <p>{role || "-"}</p>
                </div>
              </div>
              <div className="detail-pengguna-grid">
                {fields.map(([label, value]) => (
                  <div className="detail-pengguna-field" key={label}>
                    <span>{label}</span>
                    <div>
                      {value ?? "-"}
                      {value === "" ? "-" : null}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )
        )}
        <footer className="form-pengguna-footer">
          <button
            type="button"
            className="btn-batal-pengguna"
            onClick={onClose}
          >
            Tutup
          </button>
        </footer>
      </div>
    </dialog>
  );
}
