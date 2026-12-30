import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  History,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Users,
  Filter,
  Search,
  RotateCcw,
  RefreshCw,
  ShieldCheck,
  Pencil,
  UserCog,
  MapPin,
  FileText,
  Eye,
  ChevronLeft,
  ChevronRight,
  Download,
  LoaderCircle,
} from "lucide-react";
import { apiRequest } from "../../../services/api";
import ModalEkspor from "../../../components/common/ModalEkspor";
import DetailRiwayatAktivitas from "./DetailRiwayatAktivitas";
import "./RiwayatAktivitas.css";

const API = "/api/riwayat-aktivitas";
const LIMIT = 10;
const FILTER_AWAL = {
  pencarian: "",
  modul: "",
  jenis: "",
  urutan: "terbaru",
  role: "",
  status: "",
  tanggalMulai: "",
  tanggalAkhir: "",
};
const FORMAT_ANGKA = new Intl.NumberFormat("id-ID");
const FORMAT_TANGGAL = new Intl.DateTimeFormat("id-ID", {
  day: "2-digit",
  month: "short",
  year: "numeric",
  timeZone: "Asia/Jakarta",
});
const FORMAT_WAKTU = new Intl.DateTimeFormat("id-ID", {
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
  timeZone: "Asia/Jakarta",
});
const STATUS = {
  berhasil: { label: "Berhasil", icon: CheckCircle2 },
  gagal: { label: "Gagal", icon: XCircle },
  sebagian: { label: "Sebagian", icon: AlertCircle },
};
const MODUL = {
  autentikasi: ["autentikasi", ShieldCheck],
  laporan_psn: ["lainnya", FileText],
  validasi_laporan: ["validasi", ShieldCheck],
  data_pengguna: ["pengguna", UserCog],
  data_jumantik: ["jumantik", Users],
  data_wilayah: ["wilayah", MapPin],
  manajemen_konten: ["konten", FileText],
  profil: ["profil", UserCog],
};

function requestApi(path = "", options = {}) {
  return apiRequest(`${API}${path}`, options);
}
async function loadExportMetadata(query, signal) {
  const result = await requestApi(`/ekspor/metadata?${query}`, { signal });
  return result.data;
}
async function downloadExport(query, format) {
  const token = localStorage.getItem("token");
  if (!token) throw new Error("Sesi login tidak tersedia.");
  const base = (
    import.meta.env.VITE_API_URL || "http://localhost:3000"
  ).replace(/\/+$/, "");
  const params = new URLSearchParams(query);
  params.set("format", format);
  const response = await fetch(`${base}${API}/ekspor?${params}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: "no-store",
  });
  if (!response.ok)
    throw new Error(
      (await response.json().catch(() => ({}))).message || "Ekspor gagal.",
    );
  const expected = {
    csv: "text/csv",
    xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    pdf: "application/pdf",
  };
  if (!response.headers.get("content-type")?.includes(expected[format]))
    throw new Error("Format respons ekspor tidak sesuai.");
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement("a");
  link.href = url;
  link.download = `riwayat-aktivitas.${format}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function formatWaktu(value, formatter, suffix = "") {
  if (!value) return "-";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "-" : formatter.format(date) + suffix;
}
function getInisial(nama) {
  return (
    String(nama || "?")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((kata) => kata[0]?.toUpperCase())
      .join("") || "?"
  );
}
function getJenis(item) {
  const aktivitas = String(item.aktivitas || "").toLowerCase();
  if (aktivitas.includes("perbaikan")) return ["perbaikan", Pencil];
  if (aktivitas.includes("validasi")) return ["validasi", ShieldCheck];
  if (aktivitas.includes("sinkronisasi")) return ["sinkronisasi", RefreshCw];
  return MODUL[item.modul] || ["lainnya", Activity];
}
function buildParams(filter) {
  const params = new URLSearchParams();
  const values = {
    search: filter.pencarian.trim(),
    modul: filter.modul,
    aktivitas: filter.jenis,
    urutan: filter.urutan,
    role: filter.role,
    status: filter.status,
    tanggal_mulai: filter.tanggalMulai,
    tanggal_akhir: filter.tanggalAkhir,
  };
  Object.entries(values).forEach(([key, value]) => {
    if (value) params.set(key, value);
  });
  return params;
}

export default function RiwayatAktivitas() {
  const [filter, setFilter] = useState({ ...FILTER_AWAL });
  const [halaman, setHalaman] = useState(1);
  const [data, setData] = useState([]);
  const [total, setTotal] = useState(0);
  const [statistik, setStatistik] = useState(null);
  const [pilihan, setPilihan] = useState({
    modul: [],
    role: [],
    status: [],
    aktivitas: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [errorRingkasan, setErrorRingkasan] = useState("");
  const [errorFilter, setErrorFilter] = useState("");
  const [ekspor, setEkspor] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [aktivitasTerpilih, setAktivitasTerpilih] = useState(null);
  const tanggalTidakValid = Boolean(
    filter.tanggalMulai &&
    filter.tanggalAkhir &&
    filter.tanggalMulai > filter.tanggalAkhir,
  );
  const query = useMemo(() => buildParams(filter).toString(), [filter]);
  const refresh = useCallback(() => setRefreshKey((prev) => prev + 1), []);

  useEffect(() => {
    const controller = new AbortController();
    let aktif = true;
    setErrorRingkasan("");
    setErrorFilter("");
    requestApi("/statistik", { signal: controller.signal })
      .then((result) => {
        if (aktif) setStatistik(result.data);
      })
      .catch((err) => {
        if (aktif) {
          setStatistik(null);
          setErrorRingkasan(err.message || "Gagal memuat statistik.");
        }
      });

    return () => {
      aktif = false;
      controller.abort();
    };
  }, [refreshKey]);

  useEffect(() => {
    const controller = new AbortController();
    let aktif = true;
    setErrorFilter("");
    setPilihan((prev) => ({ ...prev, aktivitas: [] }));
    const params = new URLSearchParams();
    if (filter.modul) params.set("modul", filter.modul);
    requestApi(`/filter?${params}`, { signal: controller.signal })
      .then((result) => {
        if (aktif) setPilihan(result.data);
      })
      .catch((err) => {
        if (aktif)
          setErrorFilter(err.message || "Gagal memuat pilihan filter.");
      });
    return () => {
      aktif = false;
      controller.abort();
    };
  }, [filter.modul, refreshKey]);

  useEffect(() => {
    if (tanggalTidakValid) {
      setData([]);
      setTotal(0);
      setLoading(false);
      setError("");
      return;
    }
    const controller = new AbortController();
    let aktif = true;
    setLoading(true);
    setError("");
    setData([]);
    const timer = setTimeout(async () => {
      try {
        const params = new URLSearchParams(query);
        params.set("page", String(halaman));
        params.set("limit", String(LIMIT));
        const result = await requestApi(`?${params}`, {
          signal: controller.signal,
        });
        if (!aktif) return;
        if (!Array.isArray(result.data) || !result.pagination)
          throw new Error("Respons daftar aktivitas tidak valid.");
        const jumlah = Number(result.pagination.total);
        const maksimum = Math.max(1, Number(result.pagination.total_pages));
        setTotal(jumlah);
        if (halaman > maksimum) {
          setHalaman(maksimum);
          return;
        }
        setData(result.data);
      } catch (err) {
        if (aktif) {
          setError(err.message || "Gagal memuat aktivitas.");
          setTotal(0);
        }
      } finally {
        if (aktif) setLoading(false);
      }
    }, 300);
    return () => {
      aktif = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, halaman, refreshKey, tanggalTidakValid]);

  function handleFilter(nama, nilai) {
    setHalaman(1);
    setFilter((prev) => ({
      ...prev,
      [nama]: nilai,
      ...(nama === "modul" ? { jenis: "" } : {}),
    }));
  }
  function resetFilter() {
    setHalaman(1);
    setFilter({ ...FILTER_AWAL });
    refresh();
  }
  const totalHalaman = Math.max(1, Math.ceil(total / LIMIT));
  const indeksAwal = (halaman - 1) * LIMIT;
  const awalNomor = Math.max(1, Math.min(halaman - 2, totalHalaman - 4));
  const daftarHalaman = Array.from(
    { length: Math.min(5, totalHalaman - awalNomor + 1) },
    (_, i) => awalNomor + i,
  );
  const kartu = [
    [
      "Total Aktivitas",
      "total_aktivitas",
      "Seluruh aktivitas tercatat",
      Activity,
      "hijau",
    ],
    [
      "Aktivitas Berhasil",
      "aktivitas_berhasil",
      "Aktivitas berhasil dilakukan",
      CheckCircle2,
      "hijau",
    ],
    [
      "Aktivitas Gagal",
      "aktivitas_gagal",
      "Aktivitas mengalami kegagalan",
      XCircle,
      "merah",
    ],
    [
      "Pengguna Tercatat",
      "pengguna_aktif",
      "Pengguna yang memiliki aktivitas",
      Users,
      "biru",
    ],
  ];

  return (
    <div className="riwayat-aktivitas-page">
      <section className="riwayat-aktivitas-page-heading">
        <div className="riwayat-aktivitas-heading-content">
          <div className="riwayat-aktivitas-heading-icon">
            <History size={27} />
          </div>
          <div className="riwayat-aktivitas-heading-text">
            <h1>Riwayat Aktivitas</h1>
            <p>
              Pantau dan telusuri seluruh aktivitas pengguna dalam sistem
              Monitoring PSN dan Jumantik.
            </p>
          </div>
        </div>
        <button
          type="button"
          className="riwayat-aktivitas-export-button"
          onClick={() => setEkspor(true)}
        >
          <Download size={17} /> Ekspor Data
        </button>
      </section>

      <section className="riwayat-aktivitas-summary">
        {kartu.map(([label, key, keterangan, Icon, warna]) => (
          <article key={key} className="riwayat-aktivitas-summary-card">
            <div
              className={`riwayat-aktivitas-summary-icon riwayat-aktivitas-summary-icon-${warna}`}
            >
              <Icon size={21} />
            </div>
            <div className="riwayat-aktivitas-summary-content">
              <span>{label}</span>
              <h2>
                {statistik?.[key] == null
                  ? "—"
                  : FORMAT_ANGKA.format(statistik[key])}
              </h2>
              <p>{keterangan}</p>
            </div>
          </article>
        ))}
      </section>
      {errorRingkasan && (
        <p className="riwayat-aktivitas-filter-error" role="alert">
          {errorRingkasan}
        </p>
      )}
      <section className="riwayat-aktivitas-filter-section">
        <div className="riwayat-aktivitas-section-heading">
          <div className="riwayat-aktivitas-section-icon">
            <Filter size={20} />
          </div>
          <div>
            <h2>Filter Aktivitas</h2>
            <p>Temukan riwayat aktivitas berdasarkan kriteria tertentu.</p>
          </div>
        </div>
        <div className="riwayat-aktivitas-filter-grid">
          <div className="riwayat-aktivitas-filter-group">
            <label htmlFor="aktivitas-pencarian">Cari Aktivitas</label>
            <div className="riwayat-aktivitas-search">
              <Search size={17} />
              <input
                id="aktivitas-pencarian"
                type="search"
                maxLength={150}
                placeholder="Nama atau aktivitas..."
                value={filter.pencarian}
                onChange={(e) => handleFilter("pencarian", e.target.value)}
              />
            </div>
          </div>
          {[
            ["modul", "Modul Aktivitas", "Semua modul"],
            ["jenis", "Jenis Aktivitas", "Semua aktivitas"],
            ["role", "Role Pengguna", "Semua role"],
          ].map(([key, label, semua]) => (
            <div key={key} className="riwayat-aktivitas-filter-group">
              <label htmlFor={`aktivitas-${key}`}>{label}</label>
              <select
                id={`aktivitas-${key}`}
                value={filter[key]}
                onChange={(e) => handleFilter(key, e.target.value)}
              >
                <option value="">{semua}</option>
                {(pilihan[key === "jenis" ? "aktivitas" : key] || []).map(
                  (item) => (
                    <option key={item.value} value={item.value}>
                      {item.label}
                    </option>
                  ),
                )}
              </select>
            </div>
          ))}
          <div className="riwayat-aktivitas-filter-group">
            <label htmlFor="aktivitas-tanggal-mulai">Tanggal Mulai</label>
            <input
              id="aktivitas-tanggal-mulai"
              type="date"
              min="2000-01-01"
              max={filter.tanggalAkhir || "2100-12-31"}
              value={filter.tanggalMulai}
              onChange={(e) => handleFilter("tanggalMulai", e.target.value)}
            />
          </div>
          <div className="riwayat-aktivitas-filter-group">
            <label htmlFor="aktivitas-tanggal-akhir">Tanggal Akhir</label>
            <input
              id="aktivitas-tanggal-akhir"
              type="date"
              min={filter.tanggalMulai || "2000-01-01"}
              max="2100-12-31"
              value={filter.tanggalAkhir}
              onChange={(e) => handleFilter("tanggalAkhir", e.target.value)}
            />
          </div>
          <div className="riwayat-aktivitas-filter-group">
            <label htmlFor="aktivitas-status">Status Aktivitas</label>
            <select
              id="aktivitas-status"
              value={filter.status}
              onChange={(e) => handleFilter("status", e.target.value)}
            >
              <option value="">Semua status</option>
              {(pilihan.status || []).map((item) => (
                <option key={item.value} value={item.value}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>
          <div className="riwayat-aktivitas-filter-group">
            <label htmlFor="aktivitas-urutan">Urutan</label>
            <select
              id="aktivitas-urutan"
              value={filter.urutan}
              onChange={(e) => handleFilter("urutan", e.target.value)}
            >
              <option value="terbaru">Terbaru dahulu</option>
              <option value="terlama">Terlama dahulu</option>
            </select>
          </div>
        </div>
        {tanggalTidakValid && (
          <p className="riwayat-aktivitas-filter-error" role="alert">
            Tanggal akhir tidak boleh lebih awal dari tanggal mulai.
          </p>
        )}
        {errorFilter && (
          <p className="riwayat-aktivitas-filter-error" role="alert">
            {errorFilter}
          </p>
        )}
        <div className="riwayat-aktivitas-filter-footer">
          <div className="riwayat-aktivitas-timezone">
            <span>Zona waktu: WIB</span>
          </div>
          <button
            type="button"
            className="riwayat-aktivitas-reset-button"
            onClick={resetFilter}
          >
            <RotateCcw size={15} />
            Reset Filter
          </button>
        </div>
      </section>
      <section className="riwayat-aktivitas-table-section" aria-busy={loading}>
        <div className="riwayat-aktivitas-table-heading">
          <div className="riwayat-aktivitas-section-heading">
            <div className="riwayat-aktivitas-section-icon">
              <Activity size={20} />
            </div>
            <div>
              <h2>Daftar Riwayat Aktivitas</h2>
              <p aria-live="polite">
                {loading
                  ? "Memuat aktivitas..."
                  : error
                    ? "Gagal memuat aktivitas"
                    : `${FORMAT_ANGKA.format(total)} aktivitas ditemukan`}
              </p>
            </div>
          </div>
        </div>
        <div className="riwayat-aktivitas-table-wrapper">
          <table className="riwayat-aktivitas-table">
            <thead>
              <tr>
                {[
                  "No.",
                  "Waktu Aktivitas",
                  "Pengguna",
                  "Jenis Aktivitas",
                  "Deskripsi",
                  "Status",
                  "Aksi",
                ].map((label) => (
                  <th key={label}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {!loading && !error && data.length > 0 ? (
                data.map((item, index) => {
                  const [jenis, Icon] = getJenis(item);
                  const status = STATUS[item.status] || {
                    label: item.label_status || "Tidak diketahui",
                    icon: AlertCircle,
                  };
                  const StatusIcon = status.icon;
                  return (
                    <tr key={item.id_aktivitas}>
                      <td className="riwayat-aktivitas-table-number">
                        {indeksAwal + index + 1}
                      </td>
                      <td data-label="Waktu Aktivitas">
                        <div className="riwayat-aktivitas-table-date">
                          <strong>
                            {formatWaktu(item.created_at, FORMAT_TANGGAL)}
                          </strong>
                          <span>
                            {formatWaktu(item.created_at, FORMAT_WAKTU, " WIB")}
                          </span>
                        </div>
                      </td>
                      <td data-label="Pengguna">
                        <div className="riwayat-aktivitas-user">
                          <div
                            className={`riwayat-aktivitas-user-avatar riwayat-aktivitas-user-avatar-${item.role}`}
                          >
                            {getInisial(item.nama_pengguna)}
                          </div>
                          <div className="riwayat-aktivitas-user-info">
                            <strong>{item.nama_pengguna || "-"}</strong>
                            <span>{item.label_role || item.role || "-"}</span>
                          </div>
                        </div>
                      </td>
                      <td data-label="Jenis Aktivitas">
                        <span
                          className={`riwayat-aktivitas-type riwayat-aktivitas-type-${jenis}`}
                        >
                          <Icon size={14} />
                          {item.aktivitas || "-"}
                        </span>
                      </td>
                      <td data-label="Deskripsi">
                        <div className="riwayat-aktivitas-description">
                          <strong>{item.keterangan || "-"}</strong>
                          <span>
                            Modul : {item.label_modul || item.modul || "-"}
                          </span>
                        </div>
                      </td>
                      <td data-label="Status">
                        <span
                          className={`riwayat-aktivitas-status riwayat-aktivitas-status-${item.status}`}
                        >
                          <StatusIcon size={14} />
                          {status.label}
                        </span>
                      </td>
                      <td data-label="Aksi">
                        <button
                          type="button"
                          className="riwayat-aktivitas-detail-button"
                          onClick={() =>
                            setAktivitasTerpilih(item.id_aktivitas)
                          }
                          aria-label={`Lihat detail aktivitas ${item.id_aktivitas}`}
                        >
                          <Eye size={15} />
                          Detail
                        </button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan={7}>
                    <div
                      className="riwayat-aktivitas-empty"
                      role={error ? "alert" : "status"}
                    >
                      <div className="riwayat-aktivitas-empty-icon">
                        {loading ? (
                          <LoaderCircle
                            size={30}
                            className="riwayat-aktivitas-loading-icon"
                          />
                        ) : error ? (
                          <AlertCircle size={30} />
                        ) : (
                          <History size={30} />
                        )}
                      </div>
                      <h3>
                        {loading
                          ? "Memuat aktivitas"
                          : error
                            ? "Gagal memuat aktivitas"
                            : "Tidak ada aktivitas ditemukan"}
                      </h3>
                      <p>
                        {loading
                          ? "Sedang mengambil data dari server."
                          : error ||
                            "Coba ubah pencarian atau kriteria filter yang digunakan."}
                      </p>
                      {!loading && (
                        <button
                          type="button"
                          className="riwayat-aktivitas-reset-button"
                          onClick={error ? refresh : resetFilter}
                        >
                          <RotateCcw size={15} />
                          {error ? "Coba Lagi" : "Reset Filter"}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <div className="riwayat-aktivitas-pagination">
          <p>
            Menampilkan{" "}
            <strong>
              {data.length ? indeksAwal + 1 : 0}–
              {data.length ? indeksAwal + data.length : 0}
            </strong>{" "}
            dari <strong>{FORMAT_ANGKA.format(total)}</strong> aktivitas
          </p>
          <div className="riwayat-aktivitas-pagination-buttons">
            <button
              type="button"
              className="riwayat-aktivitas-pagination-button"
              disabled={loading || halaman <= 1}
              onClick={() => setHalaman(halaman - 1)}
              aria-label="Halaman sebelumnya"
            >
              <ChevronLeft size={18} />
            </button>
            {daftarHalaman.map((nomor) => (
              <button
                key={nomor}
                type="button"
                disabled={loading}
                className={`riwayat-aktivitas-pagination-button ${halaman === nomor ? "riwayat-aktivitas-pagination-button-active" : ""}`}
                onClick={() => setHalaman(nomor)}
                aria-current={halaman === nomor ? "page" : undefined}
              >
                {nomor}
              </button>
            ))}
            <button
              type="button"
              className="riwayat-aktivitas-pagination-button"
              disabled={loading || halaman >= totalHalaman}
              onClick={() => setHalaman(halaman + 1)}
              aria-label="Halaman berikutnya"
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
      </section>
      <div className="riwayat-aktivitas-page-note">
        <ShieldCheck size={16} />
        <p>
          Riwayat aktivitas bersifat hanya baca dan digunakan untuk keperluan
          pengawasan sistem.
        </p>
      </div>
      {ekspor && (
        <ModalEkspor
          title="Ekspor Riwayat Aktivitas"
          namaData="Aktivitas"
          loadMetadata={loadExportMetadata}
          onExport={downloadExport}
          onClose={() => setEkspor(false)}
        />
      )}
      {aktivitasTerpilih != null && (
        <DetailRiwayatAktivitas
          idAktivitas={aktivitasTerpilih}
          requestApi={requestApi}
          onClose={() => setAktivitasTerpilih(null)}
        />
      )}
    </div>
  );
}
