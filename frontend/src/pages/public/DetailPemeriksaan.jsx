import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import {
  X,
  CalendarDays,
  MapPin,
  Users,
  House,
  Building2,
  GraduationCap,
  Landmark,
  Bike,
  Utensils,
  BriefcaseMedical,
  CheckCircle2,
  Bug,
  Container,
} from "lucide-react";
import "../../assets/styles/DetailPemeriksaan.css";

const CATEGORIES = [
  ["Rumah Tangga", House, "rumah_tangga", "red"],
  ["Perkantoran", Building2, "perkantoran", "blue"],
  ["Sarana Pendidikan", GraduationCap, "pendidikan", "purple"],
  ["Tempat Umum", Landmark, "tempat_umum", "green"],
  ["Tempat Olahraga", Bike, "tempat_olahraga", "blue"],
  ["Tempat Pengelolaan Makanan", Utensils, "tpm", "pink"],
  ["Sarana Kesehatan", BriefcaseMedical, "kesehatan", "teal"],
];
function numeric(value) {
  if (value == null || String(value).trim() === "") return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? n : null;
}
function angka(value) {
  const n = numeric(value);
  return n === null ? "—" : new Intl.NumberFormat("id-ID").format(n);
}
function tanggal(value) {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime())
    ? String(value)
    : new Intl.DateTimeFormat("id-ID", {
        dateStyle: "long",
        timeZone: "Asia/Jakarta",
      }).format(d);
}
function zona(abj) {
  if (abj === null || abj > 100) return ["Belum Ada Data", "empty"];
  if (abj >= 98) return ["Zona Aman", "safe"];
  if (abj >= 95) return ["Zona Waspada", "warning"];
  return ["Zona Rawan", "danger"];
}
function Metric({ icon: Icon, label, value, danger = false }) {
  return (
    <div className="dp-metric">
      <span className="dp-icon">
        <Icon size={20} />
      </span>
      <div className="dp-metric-copy">
        <span>{label}</span>
        <strong className={danger ? "dp-red" : ""}>{value}</strong>
      </div>
    </div>
  );
}
export default function DetailPemeriksaan({ open, onClose, data, rw }) {
  const titleId = useId();
  const dialogRef = useRef(null);
  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);
  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement;
    const oldOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    dialogRef.current?.querySelector("button")?.focus();
    function keydown(e) {
      if (e.key === "Escape") {
        e.preventDefault();
        closeRef.current?.();
      }
      if (e.key === "Tab") {
        const nodes = dialogRef.current?.querySelectorAll(
          "button:not([disabled]), [href], [tabindex='0']",
        );
        if (!nodes?.length) return;
        const first = nodes[0],
          last = nodes[nodes.length - 1];
        if (
          e.shiftKey &&
          (document.activeElement === first ||
            !dialogRef.current.contains(document.activeElement))
        ) {
          e.preventDefault();
          last.focus();
        } else if (
          !e.shiftKey &&
          (document.activeElement === last ||
            !dialogRef.current.contains(document.activeElement))
        ) {
          e.preventDefault();
          first.focus();
        }
      }
    }
    document.addEventListener("keydown", keydown);
    return () => {
      document.body.style.overflow = oldOverflow;
      document.removeEventListener("keydown", keydown);
      previous?.focus?.();
    };
  }, [open]);
  if (!open || typeof document === "undefined") return null;
  const d = data ?? {};
  const rawRW = rw ?? d.nomor_rw ?? d.rw ?? d.wilayah_rw;
  const rwLabel =
    rawRW == null
      ? "—"
      : `RW ${String(rawRW)
          .replace(/^RW\s*/i, "")
          .padStart(2, "0")}`;
  const parsedABJ = numeric(d.abj_persen ?? d.abj ?? d.angka_bebas_jentik);
  const abj = parsedABJ !== null && parsedABJ <= 100 ? parsedABJ : null;
  const [label, tone] = zona(abj);
  return createPortal(
    <div
      className="dp-overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <section
        ref={dialogRef}
        className={`dp-modal dp-${tone}`}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <header className="dp-header">
          <div>
            <div className="dp-heading">
              <h2 id={titleId}>Detail Pemeriksaan — {rwLabel}</h2>
              <span className="dp-zone">{label}</span>
            </div>
            <p>Hasil pemeriksaan PSN Kelurahan Srengseng Sawah.</p>
          </div>
          <button
            type="button"
            className="dp-x"
            onClick={onClose}
            aria-label="Tutup modal"
          >
            <X size={23} />
          </button>
        </header>
        <div className="dp-body">
          <div className="dp-meta">
            <Metric
              icon={CalendarDays}
              label="Tanggal Pemeriksaan Terakhir"
              value={tanggal(
                d.tanggal_pelaksanaan ?? d.tanggal_pelaksanaan_psn ?? d.tanggal,
              )}
            />
            <Metric icon={MapPin} label="Wilayah RW" value={rwLabel} />
            <Metric
              icon={Users}
              label="Jumlah RT Diperiksa"
              value={angka(d.jumlah_rt_diperiksa ?? d.jumlahRt)}
            />
          </div>
          <section className="dp-section">
            <h3>Rincian Hasil Pemeriksaan</h3>
            <div className="dp-categories">
              {CATEGORIES.map(([name, Icon, key, color]) => {
                const visit =
                  d[`jumlah_${key}_dikunjungi`] ?? d.rincian?.[key]?.dikunjungi;
                const larvae =
                  d[`jumlah_jentik_${key}`] ?? d.rincian?.[key]?.jentik;
                return (
                  <article key={key} className="dp-category">
                    <div className="dp-category-title">
                      <span className={`dp-icon dp-icon-${color}`}>
                        <Icon size={20} />
                      </span>
                      <h4>{name}</h4>
                    </div>
                    <div className="dp-values">
                      <div>
                        <span>Dikunjungi</span>
                        <strong>{angka(visit)}</strong>
                      </div>
                      <div>
                        <span>Temuan Jentik</span>
                        <strong className={numeric(larvae) > 0 ? "dp-red" : ""}>
                          {angka(larvae)}
                        </strong>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
          <section className="dp-section">
            <h3>Ringkasan Hasil Pemeriksaan</h3>
            <div className="dp-summary">
              <Metric
                icon={CheckCircle2}
                label="Total Dikunjungi"
                value={angka(
                  d.totalDikunjungi ?? d.jumlah_dikunjungi_seluruhnya,
                )}
              />
              <Metric
                icon={Bug}
                label="Total Temuan Jentik"
                value={angka(d.totalJentik ?? d.jumlah_jentik_seluruhnya)}
                danger={
                  numeric(d.totalJentik ?? d.jumlah_jentik_seluruhnya) > 0
                }
              />
              <Metric
                icon={Container}
                label="Kontener Diperiksa"
                value={angka(
                  d.totalKontener ??
                    d.jumlah_kontainer_diperiksa ??
                    d.jumlah_kontener_diperiksa,
                )}
              />
              <div className="dp-abj">
                <div>
                  <span>Angka Bebas Jentik (ABJ)</span>
                  <strong>
                    {abj === null
                      ? "—"
                      : `${abj.toLocaleString("id-ID", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}%`}
                  </strong>
                </div>
                <div
                  className="dp-track"
                  role="progressbar"
                  aria-label="Angka Bebas Jentik"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={abj ?? undefined}
                >
                  <span style={{ width: `${abj ?? 0}%` }} />
                </div>
              </div>
            </div>
          </section>
        </div>
        <footer className="dp-footer">
          <button type="button" onClick={onClose}>
            Tutup
          </button>
        </footer>
      </section>
    </div>,
    document.body,
  );
}
