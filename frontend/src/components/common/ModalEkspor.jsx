import { useEffect, useRef, useState } from "react";
import {
  Download,
  X,
  RotateCcw,
  ListChecks,
  FileText,
  FileSpreadsheet,
  CheckCircle2,
  Info,
} from "lucide-react";
import "./ModalEkspor.css";
const empty = {
  awal: "",
  akhir: "",
  modul: null,
  aktivitas: null,
  role: null,
  status: null,
};
const fmt = (v) => (v ? v.split("-").reverse().join("/") : "—");
export default function ModalEkspor({
  title,
  namaData,
  loadMetadata,
  onExport,
  onClose,
}) {
  const dialog = useRef(null);
  const [scope, setScope] = useState("all");
  const [filter, setFilter] = useState(empty);
  const [meta, setMeta] = useState(null);
  const [preview, setPreview] = useState(null);
  const [format, setFormat] = useState("xlsx");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const all = scope === "all";
  const options = meta
    ? {
        modul: meta.modul,
        aktivitas: [...new Set(meta.aktivitas.map((a) => a.aktivitas))].map(
          (value) => ({ value, label: value }),
        ),
        role: meta.role,
        status: meta.status,
      }
    : {};
  const available = meta
    ? [
        ...new Set(
          meta.aktivitas
            .filter(
              (a) => filter.modul === null || filter.modul.includes(a.modul),
            )
            .map((a) => a.aktivitas),
        ),
      ]
    : [];
  const selected = (k) =>
    filter[k] ??
    (k === "aktivitas" ? available : (options[k] || []).map((o) => o.value));
  const invalid =
    !!meta &&
    !all &&
    ((filter.awal && filter.akhir && filter.awal > filter.akhir) ||
      ["modul", "aktivitas", "role", "status"].some(
        (k) => !selected(k).length,
      ));
  const params = new URLSearchParams();
  if (!all) {
    if (filter.awal) params.set("tanggal_mulai", filter.awal);
    if (filter.akhir) params.set("tanggal_akhir", filter.akhir);
    for (const [k, p] of [
      ["modul", "moduls"],
      ["aktivitas", "aktivitas_list"],
      ["role", "roles"],
      ["status", "statuses"],
    ])
      if (filter[k] !== null && selected(k).length)
        selected(k).forEach((v) => params.append(p, v));
  }
  const query = params.toString();
  useEffect(() => {
    const d = dialog.current;
    d.showModal();
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      d.close();
      document.body.style.overflow = old;
    };
  }, []);
  useEffect(() => {
    let active = true;
    const c = new AbortController();
    loadMetadata("", c.signal)
      .then((data) => {
        if (active) setMeta(data);
      })
      .catch((e) => {
        if (active) {
          setError(e.message);
          setLoading(false);
        }
      });
    return () => {
      active = false;
      c.abort();
    };
  }, [loadMetadata]);
  useEffect(() => {
    if (!meta || invalid) return;
    let active = true;
    const c = new AbortController();
    setLoading(true);
    setError("");
    setPreview(null);
    const timer = setTimeout(
      () =>
        loadMetadata(query, c.signal)
          .then((data) => {
            if (active) setPreview({ query, data });
          })
          .catch((e) => {
            if (active) setError(e.message);
          })
          .finally(() => {
            if (active) setLoading(false);
          }),
      200,
    );
    return () => {
      active = false;
      clearTimeout(timer);
      c.abort();
    };
  }, [query, meta, invalid, loadMetadata]);
  const count = all
    ? meta?.total
    : preview?.query === query
      ? preview.data.total
      : null;
  const update = (k, v) =>
    setFilter((f) => ({
      ...f,
      [k]: v,
      ...(k === "modul" ? { aktivitas: null } : {}),
    }));
  const summary = (k) => {
    const list = options[k] || [];
    const values = all ? list.map((o) => o.value) : selected(k);
    if (k === "modul" || k === "aktivitas")
      return all
        ? `Semua ${k} (${list.length} ${k})`
        : `${values.length} dari ${list.length} ${k}`;
    const names = list
      .filter((o) => values.includes(o.value))
      .map((o) => o.label)
      .join(", ");
    return values.length === list.length
      ? `Semua ${k} (${names})`
      : names || "Tidak ada pilihan";
  };
  async function submit() {
    setBusy(true);
    setError("");
    try {
      await onExport(query, format);
      onClose();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={dialog}
      className="modal-ekspor"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      aria-labelledby="modal-ekspor-title"
    >
      <header className="modal-ekspor-heading">
        <span className="modal-ekspor-icon">
          <Download size={24} />
        </span>
        <div>
          <h2 id="modal-ekspor-title">{title}</h2>
          <p>Tentukan cakupan dan format data yang akan diekspor.</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={busy}
          aria-label="Tutup"
        >
          <X size={20} />
        </button>
      </header>
      <div className="modal-ekspor-body">
        <fieldset disabled={busy}>
          <legend>Cakupan Data</legend>
          {[
            ["all", "Seluruh Data", "Ekspor seluruh data tanpa filter."],
            [
              "filtered",
              "Berdasarkan Filter",
              "Ekspor data berdasarkan kriteria yang dipilih.",
            ],
          ].map(([v, t, d]) => (
            <label className="modal-ekspor-radio" key={v}>
              <input
                type="radio"
                name="cakupan-ekspor"
                checked={scope === v}
                onChange={() => setScope(v)}
              />
              <span>
                <strong>{t}</strong>
                <small>{d}</small>
              </span>
            </label>
          ))}
        </fieldset>
        {!all && meta && (
          <fieldset disabled={busy}>
            <div className="modal-ekspor-filter-heading">
              <strong>Filter Data</strong>
              <button type="button" onClick={() => setFilter(empty)}>
                <RotateCcw size={14} /> Reset Filter
              </button>
            </div>
            <div className="modal-ekspor-grid">
              {[
                ["awal", "Tanggal mulai"],
                ["akhir", "Tanggal akhir"],
              ].map(([k, t]) => (
                <label key={k}>
                  {t}
                  <input
                    type="date"
                    value={filter[k]}
                    onChange={(e) => update(k, e.target.value)}
                  />
                </label>
              ))}
              {[
                ["modul", "Modul aktivitas"],
                ["aktivitas", "Jenis aktivitas"],
                ["role", "Role pengguna"],
                ["status", "Status aktivitas"],
              ].map(([k, t]) => {
                const list =
                  k === "aktivitas"
                    ? options[k].filter((o) => available.includes(o.value))
                    : options[k];
                const values = selected(k);
                return (
                  <div key={k}>
                    <label>{t}</label>
                    <details className="modal-ekspor-select">
                      <summary>
                        {values.length === list.length
                          ? "Semua " + k
                          : values.length + " dipilih"}
                      </summary>
                      <div className="modal-ekspor-options">
                        <label>
                          <input
                            type="checkbox"
                            checked={
                              list.length > 0 && values.length === list.length
                            }
                            onChange={(e) =>
                              update(k, e.target.checked ? null : [])
                            }
                          />{" "}
                          Pilih semua
                        </label>
                        {list.map((o) => (
                          <label key={o.value}>
                            <input
                              type="checkbox"
                              checked={values.includes(o.value)}
                              onChange={(e) =>
                                update(
                                  k,
                                  e.target.checked
                                    ? [...values, o.value]
                                    : values.filter((v) => v !== o.value),
                                )
                              }
                            />
                            {o.label}
                          </label>
                        ))}
                      </div>
                    </details>
                  </div>
                );
              })}
            </div>
          </fieldset>
        )}
        <section className="modal-ekspor-summary">
          <h3>
            <ListChecks size={18} />
            {all ? "Ringkasan Seluruh Data" : "Ringkasan Filter Aktif"}
          </h3>
          {meta && (
            <dl>
              <dt>Tanggal</dt>
              <dd>
                {all || (!filter.awal && !filter.akhir)
                  ? `Semua tanggal (${fmt(meta.awal)} – ${fmt(meta.akhir)})`
                  : `${fmt(filter.awal || meta.awal)} – ${fmt(filter.akhir || meta.akhir)}`}
              </dd>
              {[
                ["modul", "Modul"],
                ["aktivitas", "Jenis aktivitas"],
                ["role", "Role"],
                ["status", "Status"],
              ].map(([k, t]) => (
                <div className="modal-ekspor-summary-row" key={k}>
                  <dt>{t}</dt>
                  <dd>{summary(k)}</dd>
                </div>
              ))}
            </dl>
          )}
          <div className="modal-ekspor-total">
            <div>
              <strong>Jumlah data</strong>
              <small>Total data yang akan diekspor</small>
            </div>
            <div>
              <b>
                {invalid
                  ? "—"
                  : loading || count == null
                    ? "…"
                    : count.toLocaleString("id-ID")}
              </b>
              <small>{namaData}</small>
            </div>
          </div>
        </section>
        <fieldset disabled={busy}>
          <legend>Format File</legend>
          <div className="modal-ekspor-formats">
            {[
              ["xlsx", "Excel", FileSpreadsheet],
              ["pdf", "PDF", FileText],
              ["csv", "CSV", FileText],
            ].map(([v, t, Icon]) => (
              <button
                type="button"
                key={v}
                className={format === v ? "active" : ""}
                aria-pressed={format === v}
                onClick={() => setFormat(v)}
              >
                <Icon size={22} />
                <strong>{t}</strong>
                <small>.{v}</small>
                {format === v ? (
                  <CheckCircle2 size={15} />
                ) : (
                  <span className="modal-ekspor-dot" />
                )}
              </button>
            ))}
          </div>
        </fieldset>
        <p className="modal-ekspor-note">
          <Info size={16} />
          Data yang diekspor mencakup seluruh hasil sesuai cakupan yang dipilih,
          tanpa dibatasi pagination.
        </p>
        {(error || invalid || count > meta?.limit) && (
          <p role="alert" className="modal-ekspor-error">
            {error ||
              (invalid
                ? "Periksa tanggal dan pilihan filter."
                : `Maksimal ${meta.limit.toLocaleString("id-ID")} data. Persempit filter.`)}
          </p>
        )}
      </div>
      <footer className="modal-ekspor-footer">
        <button type="button" disabled={busy} onClick={onClose}>
          Batal
        </button>
        <button
          type="button"
          disabled={busy || loading || invalid || !count || count > meta?.limit}
          onClick={submit}
        >
          <Download size={16} />
          {busy ? "Mengekspor…" : "Ekspor Data"}
        </button>
      </footer>
    </dialog>
  );
}
