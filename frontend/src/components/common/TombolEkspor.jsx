import { useEffect, useRef, useState } from "react";
import {
  Download,
  X,
  RotateCcw,
  ListChecks,
  FileText,
  FileSpreadsheet,
  CheckCircle2,
} from "lucide-react";
import { apiRequest, API_URL } from "../../services/api";
import "./ModalEkspor.css";
const fmt = (v) => (v ? v.split("-").reverse().join("/") : "—");
function Dialog({ jenis, title, onClose }) {
  const ref = useRef(null),
    [scope, setScope] = useState("all"),
    [filter, setFilter] = useState({}),
    [awal, setAwal] = useState(""),
    [akhir, setAkhir] = useState(""),
    [format, setFormat] = useState("xlsx"),
    [meta, setMeta] = useState(null),
    [preview, setPreview] = useState(null),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const pdfItems = [
    ["ringkasan", "Ringkasan data pemeriksaan"],
    ["peta", "Peta sebaran ABJ"],
    ["rekap", "Tabel rekapitulasi ABJ per RW"],
    ["abj", "Grafik perkembangan ABJ"],
    ["psn", "Grafik pemeriksaan PSN"],
    ["ranking", "Grafik peringkat temuan jentik per RW"],
    ["kategori", "Grafik kategori lokasi temuan"],
  ];
  const [pdfOptions, setPdfOptions] = useState(() => pdfItems.map(([k]) => k));
  const hierarchical = ["wilayah", "jumantik"].includes(jenis);
  const chosenRw = filter.rw?.length === 1 ? filter.rw[0] : null;
  const all = scope === "all",
    body = JSON.stringify(all ? {} : { filter, awal, akhir }),
    invalid =
      !all &&
      ((awal && akhir && awal > akhir) ||
        Object.values(filter).some((v) => !v.length));
  const endpoint = `/api/ekspor/${jenis}`;
  useEffect(() => {
    const d = ref.current;
    d.showModal();
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      d.close();
      document.body.style.overflow = old;
    };
  }, []);
  useEffect(() => {
    let live = true;
    const c = new AbortController();
    apiRequest(endpoint + "/metadata", {
      method: "POST",
      body: {},
      signal: c.signal,
    })
      .then((r) => {
        if (live) setMeta(r.data);
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
      c.abort();
    };
  }, [endpoint]);
  useEffect(() => {
    if (!meta || invalid) return;
    let live = true;
    const c = new AbortController();
    setPreview(null);
    setError("");
    const timer = setTimeout(
      () =>
        apiRequest(endpoint + "/metadata", {
          method: "POST",
          body,
          signal: c.signal,
        })
          .then((r) => {
            if (live) setPreview({ body, total: r.data.total });
          })
          .catch((e) => {
            if (live) setError(e.message);
          }),
      200,
    );
    return () => {
      live = false;
      clearTimeout(timer);
      c.abort();
    };
  }, [body, endpoint, meta, invalid]);
  const count = all
    ? meta?.total
    : preview?.body === body
      ? preview.total
      : null;
  const selected = (o) => filter[o.key] ?? o.items.map((i) => i.value);
  function update(k, v) {
    setFilter((f) => {
      const n = { ...f };
      if (v === null) delete n[k];
      else n[k] = v;
      if (hierarchical && k === "rw") delete n.rt;
      return n;
    });
  }
  const visibleOptions = (meta?.options || []).map((o) =>
    hierarchical && o.key === "rt"
      ? { ...o, items: chosenRw ? meta.rtByRw?.[chosenRw] || [] : [] }
      : o,
  );
  function summary(o) {
    if (all && hierarchical && o.key === "rt")
      return `Semua RT (${meta.totalRt} RT)`;
    if (!all && hierarchical && o.key === "rt" && !chosenRw)
      return "Semua RT (sesuai cakupan RW)";
    const values = all ? o.items.map((i) => i.value) : selected(o);
    const names = o.items
      .filter((i) => values.includes(i.value))
      .map((i) => i.label)
      .join(", ");
    return o.countOnly
      ? all
        ? `Semua ${o.title} (${o.items.length})`
        : `${values.length} dari ${o.items.length}`
      : values.length === o.items.length
        ? `Semua ${o.title} (${names || "—"})`
        : names || "Tidak ada pilihan";
  }
  async function download() {
    setBusy(true);
    setError("");
    try {
      const response = await fetch(API_URL + endpoint + "/file", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${localStorage.getItem("token") || ""}`,
        },
        body: JSON.stringify({
          ...JSON.parse(body),
          format,
          ...(jenis === "pemeriksaan" && format === "pdf"
            ? { pdfOptions }
            : {}),
        }),
      });
      if (!response.ok) {
        const e = await response.json().catch(() => null);
        throw new Error(e?.message || "Ekspor gagal.");
      }
      const url = URL.createObjectURL(await response.blob());
      const a = document.createElement("a");
      a.href = url;
      a.download = `ekspor-${jenis}.${jenis === "wilayah" && format === "csv" ? "zip" : format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      onClose();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <dialog
      ref={ref}
      className="modal-ekspor"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) onClose();
      }}
      aria-label={"Ekspor " + title}
    >
      <header className="modal-ekspor-heading">
        <span className="modal-ekspor-icon">
          <Download size={24} />
        </span>
        <div>
          <h2>Ekspor {title}</h2>
          <p>Tentukan cakupan dan format data yang akan diekspor.</p>
        </div>
        <button
          type="button"
          disabled={busy}
          onClick={onClose}
          aria-label="Tutup"
        >
          <X />
        </button>
      </header>
      <div className="modal-ekspor-body">
        <fieldset disabled={busy}>
          <legend>Cakupan Data</legend>
          {[
            ["all", "Seluruh Data"],
            ["filtered", "Berdasarkan Filter"],
          ].map(([v, t]) => (
            <label key={v} className="modal-ekspor-radio">
              <input
                type="radio"
                name="cakupan"
                checked={scope === v}
                onChange={() => setScope(v)}
              />
              <span>
                <strong>{t}</strong>
                <small>
                  {v === "all"
                    ? "Ekspor seluruh data tanpa filter."
                    : "Ekspor sesuai kriteria pilihan."}
                </small>
              </span>
            </label>
          ))}
        </fieldset>
        {!all && meta && (
          <fieldset disabled={busy}>
            <div className="modal-ekspor-filter-heading">
              <strong>Filter Data</strong>
              <button
                type="button"
                onClick={() => {
                  setFilter({});
                  setAwal("");
                  setAkhir("");
                }}
              >
                <RotateCcw size={14} /> Reset Filter
              </button>
            </div>
            <div className="modal-ekspor-grid">
              {meta.hasDate && (
                <>
                  <label>
                    {meta.dateLabel} awal
                    <input
                      type="date"
                      value={awal}
                      onChange={(e) => setAwal(e.target.value)}
                    />
                  </label>
                  <label>
                    {meta.dateLabel} akhir
                    <input
                      type="date"
                      value={akhir}
                      onChange={(e) => setAkhir(e.target.value)}
                    />
                  </label>
                </>
              )}
              {visibleOptions.map((o) => (
                <div key={o.key}>
                  <label>{o.title}</label>
                  {hierarchical && o.key === "rw" ? (
                    <select
                      aria-label="Wilayah RW"
                      value={chosenRw || ""}
                      onChange={(e) =>
                        update("rw", e.target.value ? [e.target.value] : null)
                      }
                    >
                      <option value="">Semua RW / Pilih RW</option>
                      {o.items.map((i) => (
                        <option key={i.value} value={i.value}>
                          {i.label}
                        </option>
                      ))}
                    </select>
                  ) : hierarchical && o.key === "rt" && !chosenRw ? (
                    <select disabled aria-label="Wilayah RT">
                      <option>Pilih RW terlebih dahulu</option>
                    </select>
                  ) : (
                    <details className="modal-ekspor-select">
                      <summary>
                        {selected(o).length === o.items.length
                          ? "Semua " + o.title
                          : selected(o).length + " dipilih"}
                      </summary>
                      <div className="modal-ekspor-options">
                        <label>
                          <input
                            type="checkbox"
                            checked={selected(o).length === o.items.length}
                            onChange={(e) =>
                              update(o.key, e.target.checked ? null : [])
                            }
                          />
                          Pilih semua
                        </label>
                        {o.items.map((i) => (
                          <label key={i.value}>
                            <input
                              type="checkbox"
                              checked={selected(o).includes(i.value)}
                              onChange={(e) =>
                                update(
                                  o.key,
                                  e.target.checked
                                    ? [...selected(o), i.value]
                                    : selected(o).filter((v) => v !== i.value),
                                )
                              }
                            />
                            {i.label}
                          </label>
                        ))}
                      </div>
                    </details>
                  )}
                </div>
              ))}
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
              {meta.hasDate && (
                <>
                  <dt>{meta.dateLabel}</dt>
                  <dd>
                    {all || (!awal && !akhir)
                      ? `Semua (${fmt(meta.awal)} – ${fmt(meta.akhir)})`
                      : `${fmt(awal || meta.awal)} – ${fmt(akhir || meta.akhir)}`}
                  </dd>
                </>
              )}
              {(all ? meta.options : visibleOptions).map((o) => (
                <div className="modal-ekspor-summary-row" key={o.key}>
                  <dt>{o.title}</dt>
                  <dd>{summary(o)}</dd>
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
                  : count == null
                    ? "…"
                    : count.toLocaleString("id-ID")}
              </b>
              <small>
                {jenis === "peta" ? "Rekap RW per periode" : "Data"}
              </small>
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
                <small>
                  {jenis === "wilayah" && v === "csv" ? ".csv (ZIP)" : "." + v}
                </small>
                {format === v ? (
                  <CheckCircle2 size={15} />
                ) : (
                  <span className="modal-ekspor-dot" />
                )}
              </button>
            ))}
          </div>
        </fieldset>
        {jenis === "pemeriksaan" && format === "pdf" && (
          <fieldset disabled={busy} className="modal-ekspor-pdf-options">
            <legend>Isi Tambahan PDF</legend>
            <label>
              <input
                type="checkbox"
                checked={pdfOptions.length === pdfItems.length}
                onChange={(e) =>
                  setPdfOptions(
                    e.target.checked ? pdfItems.map(([k]) => k) : [],
                  )
                }
              />
              Pilih semua
            </label>
            {pdfItems.map(([k, t]) => (
              <label key={k}>
                <input
                  type="checkbox"
                  checked={pdfOptions.includes(k)}
                  onChange={(e) =>
                    setPdfOptions((old) =>
                      e.target.checked
                        ? [...old, k]
                        : old.filter((v) => v !== k),
                    )
                  }
                />
                {t}
              </label>
            ))}
            <label>
              <input type="checkbox" checked disabled />
              Detail data pemeriksaan
            </label>
            <p className="modal-ekspor-note">
              Peta menggunakan periode terakhir yang memiliki laporan disetujui.
              Grafik mengikuti seluruh rentang ekspor.
            </p>
          </fieldset>
        )}
        <p className="modal-ekspor-note">
          Ekspor tidak dibatasi pagination. Maksimal 10.000 data per file.
        </p>
        {(error || invalid || count > 10000) && (
          <p role="alert" className="modal-ekspor-error">
            {error ||
              (invalid ? "Periksa pilihan filter." : "Persempit filter.")}
          </p>
        )}
      </div>
      <footer className="modal-ekspor-footer">
        <button type="button" disabled={busy} onClick={onClose}>
          Batal
        </button>
        <button
          type="button"
          disabled={busy || invalid || !count || count > 10000 || !!error}
          onClick={download}
        >
          <Download size={16} />
          {busy ? "Mengekspor…" : "Ekspor Data"}
        </button>
      </footer>
    </dialog>
  );
}
export default function TombolEkspor({ jenis, title }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="riwayat-aktivitas-export-button"
        onClick={() => setOpen(true)}
      >
        <Download size={17} /> Ekspor Data
      </button>
      {open && (
        <Dialog jenis={jenis} title={title} onClose={() => setOpen(false)} />
      )}
    </>
  );
}
