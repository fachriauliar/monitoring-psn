import { useEffect, useMemo, useRef, useState } from "react";
import { apiRequest } from "../../../services/api";
import {
  ArrowRight,
  MapPin,
  Info,
  CalendarDays,
  ChevronDown,
  Target,
  LocateFixed,
  LoaderCircle,
  AlertCircle,
  RefreshCw,
  MousePointerClick,
  MapPinned,
} from "lucide-react";

import L from "leaflet";
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from "recharts";

import { useAuth } from "../../../contexts/AuthContext";
import DetailPemeriksaan from "../../../components/validasi/DetailPemeriksaan";

const METRIK = {
  totalDikunjungi: "Total Lokasi Dikunjungi",
  totalJentik: "Total Temuan Jentik",
  totalKontener: "Kontainer Diperiksa",
  jumlahRt: "RT Diperiksa",
};
const angka = (v) =>
  v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v);
function agregat(rows) {
  if (!rows.length) return null;
  const result = {};
  for (const key of Object.keys(METRIK)) {
    const values = rows.map((r) => angka(r[key])).filter((v) => v !== null);
    result[key] = values.length ? values.reduce((a, b) => a + b, 0) : null;
  }
  const abj = rows
    .map((r) => angka(r.abj))
    .filter((v) => v !== null && v >= 0 && v <= 100);
  result.abj = abj.length ? abj.reduce((a, b) => a + b, 0) / abj.length : null;
  return result;
}
function normalRow(row) {
  return {
    ...row,
    rw: normalize(row.nomor_rw),
    jumlahRt: angka(row.jumlah_rt_diperiksa),
    totalDikunjungi: angka(row.jumlah_dikunjungi_seluruhnya),
    totalJentik: angka(row.jumlah_jentik_seluruhnya),
    totalKontener: angka(row.jumlah_kontainer_diperiksa),
    abj: angka(row.abj_persen),
  };
}

import "leaflet/dist/leaflet.css";
import "./PetaSebaranAdmin.css";

/* ==========================================================
   KONFIGURASI PETA
========================================================== */

const URL =
  "https://gis-dpmptsp.jakarta.go.id/arcgis/rest/services/Hosted/ADMINISTRASI_AR_RW/FeatureServer/18/query?where=UPPER(wadmkd)%20LIKE%20%27%25SRENGSENG%20SAWAH%25%27&outFields=*&returnGeometry=true&outSR=4326&f=geojson";

const MAP_CENTER = [-6.35, 106.82];

const MAP_ZOOM = 14.5;
const MAP_PADDING_TOP = [15, 25];
const MAP_PADDING_BOTTOM = [15, 75];

const TARGET_ABJ = 95;

/* Pengaturan opacity polygon untuk setiap kondisi */
const MAP_OPACITY = {
  normal: 0.6,
  hover: 0.8,
  selected: 1.0,
  filterMatch: 0.75,
  filterMismatch: 0.4,
};

const BULAN = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

function activeFriday() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const get = (type) => parts.find((p) => p.type === type).value;
  const d = new Date(`${get("year")}-${get("month")}-${get("day")}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 2) % 7));
  return d.toISOString().slice(0, 10);
}
function periodLabel(key) {
  const start = new Date(`${key}T00:00:00Z`);
  const end = new Date(start);
  end.setUTCDate(end.getUTCDate() + 6);
  const fmt = new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeZone: "UTC",
  });
  return `${fmt.format(start)} – ${fmt.format(end)}`;
}
function periodOptions(active) {
  const d = new Date(`${active}T00:00:00Z`);
  return Array.from({ length: 261 }, () => {
    const key = d.toISOString().slice(0, 10);
    d.setUTCDate(d.getUTCDate() - 7);
    return key;
  });
}

/* ==========================================================
   KONFIGURASI STATUS ABJ
========================================================== */

const STATUS_ABJ = {
  aman: {
    label: "Zona Aman",
    color: "#168b46",
    fillColor: "#34d399",
    className: "aman",
  },

  waspada: {
    label: "Zona Waspada",
    color: "#ca8a04",
    fillColor: "#facc15",
    className: "waspada",
  },

  rawan: {
    label: "Zona Rawan",
    color: "#dc2626",
    fillColor: "#f87171",
    className: "rawan",
  },

  kosong: {
    label: "Belum Ada Data",
    color: "#64748b",
    fillColor: "#cbd5e1",
    className: "kosong",
  },
};

/* ==========================================================
   DATA PEMANTAUAN

   Data diperoleh dari API publik.
========================================================== */

/* ==========================================================
   HELPER
========================================================== */

function normalize(value) {
  const text = String(value ?? "").trim();

  if (!/^\d+$/.test(text)) {
    return "";
  }

  return String(Number(text));
}

function normalizeDetail(row) {
  let raw = row.data_mentah || row.raw_data || [];
  if (typeof raw === "string") {
    try {
      raw = JSON.parse(raw);
    } catch {
      raw = [];
    }
  }
  return { ...row, raw_data: Array.isArray(raw) ? raw : [] };
}
function detailRW(row) {
  const cell = row.raw_data?.[4];
  const raw = typeof cell === "object" && cell !== null ? cell.value : cell;
  for (const value of [
    row.nomor_rw,
    row.wilayah_rw,
    row.nama_rw,
    row.wilayah,
    raw,
  ]) {
    const match = String(value ?? "")
      .trim()
      .match(/^(?:RW[\s.:-]*)?0*(\d+)$/i);
    if (match) return normalize(match[1]);
  }
  return "";
}
function detailDate(value) {
  const text = String(value ?? "").trim();
  const slash = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (slash || iso) {
    const [y, m, d] = slash
      ? [Number(slash[3]), Number(slash[1]), Number(slash[2])]
      : iso.slice(1).map(Number);
    const date = new Date(Date.UTC(y, m - 1, d));
    return date.getUTCFullYear() === y &&
      date.getUTCMonth() === m - 1 &&
      date.getUTCDate() === d
      ? date.toISOString().slice(0, 10)
      : "";
  }
  if (!/^\d{4}-\d{2}-\d{2}T/.test(text)) return "";
  const date = new Date(text);
  if (!Number.isFinite(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const get = (type) => parts.find((p) => p.type === type)?.value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}
function findDetailRows(rows, { id, rw, period }) {
  const end = new Date(`${period}T00:00:00Z`);
  end.setUTCDate(end.getUTCDate() + 6);
  const last = end.toISOString().slice(0, 10);
  const valid = rows.map(normalizeDetail).filter(
    (row) =>
      row.id_laporan != null &&
      ["valid", "disetujui", "approved"].includes(
        String(row.status_validasi ?? "")
          .trim()
          .toLowerCase(),
      ),
  );
  const scoped = valid.filter((row) => {
    const date = detailDate(row.tanggal_pelaksanaan);
    return detailRW(row) === normalize(rw) && date >= period && date <= last;
  });
  const exact =
    id != null && String(id).trim() !== ""
      ? scoped.filter((row) => String(row.id_laporan) === String(id))
      : [];
  return [
    ...new globalThis.Map(
      (exact.length ? exact : scoped).map((row) => [
        String(row.id_laporan),
        row,
      ]),
    ).values(),
  ];
}

function formatRW(value) {
  return `RW ${String(value).padStart(2, "0")}`;
}

function formatAngka(value) {
  if (value === null || value === undefined) {
    return "-";
  }

  return new Intl.NumberFormat("id-ID").format(value);
}

function formatPersen(value) {
  if (value === null || value === undefined) {
    return "-";
  }

  return `${new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(value)}%`;
}

function getStatus(abj) {
  if (
    abj === null ||
    abj === undefined ||
    !Number.isFinite(abj) ||
    abj < 0 ||
    abj > 100
  ) {
    return STATUS_ABJ.kosong;
  }

  if (abj >= 98) {
    return STATUS_ABJ.aman;
  }

  if (abj >= 95) {
    return STATUS_ABJ.waspada;
  }

  return STATUS_ABJ.rawan;
}

/* ==========================================================
   KOMPONEN STATISTIK
========================================================== */

function StatistikItem({ label, value, variant = "" }) {
  return (
    <div className="peta-sebaran-stat-item">
      <span>{label}</span>

      <strong className={variant ? `peta-sebaran-text-${variant}` : ""}>
        {value}
      </strong>
    </div>
  );
}

/* ==========================================================
   KOMPONEN FILTER
========================================================== */

function FilterSelect({ label, value, onChange, children }) {
  return (
    <label className="peta-sebaran-filter-field">
      <span>{label}</span>

      <div className="peta-sebaran-select-wrapper">
        <select
          value={value}
          onChange={(event) => onChange(event.target.value)}
        >
          {children}
        </select>

        <ChevronDown size={15} className="peta-sebaran-select-icon" />
      </div>
    </label>
  );
}

/* ==========================================================
   HALAMAN PETA SEBARAN
========================================================== */

export default function PetaSebaranAdmin() {
  const { user } = useAuth();
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const geoJsonRef = useRef(null);
  const boundsRef = useRef(null);
  const initialViewRef = useRef(null);

  const polygonRefs = useRef(new MapConstructor());

  const [activePeriod, setActivePeriod] = useState(activeFriday);
  const [historicalPeriod, setHistoricalPeriod] = useState(null);
  const periode = historicalPeriod ?? activePeriod;
  const options = useMemo(() => periodOptions(activePeriod), [activePeriod]);
  useEffect(() => {
    const tick = () => setActivePeriod(activeFriday());
    const timer = setInterval(tick, 1000);
    window.addEventListener("focus", tick);
    return () => {
      clearInterval(timer);
      window.removeEventListener("focus", tick);
    };
  }, []);

  const [filterKondisi, setFilterKondisi] = useState("semua");

  const [selectedRW, setSelectedRW] = useState("1");

  const [daftarRW, setDaftarRW] = useState([]);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);

  const [detailRequest, setDetailRequest] = useState(null);
  const [detailResult, setDetailResult] = useState(null);
  const closeDetail = () => setDetailRequest(null);

  /* ========================================================
     DATA BERDASARKAN PERIODE
  ======================================================== */

  const [snapshot, setSnapshot] = useState(null);
  const dataPeriode = useMemo(
    () => (snapshot?.periode === periode ? snapshot.rows : []),
    [snapshot, periode],
  );
  const [dataLoading, setDataLoading] = useState(true);
  const [dataError, setDataError] = useState("");
  const [dataRetry, setDataRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setDataLoading(true);
    setDataError("");
    setSnapshot(null);
    setDetailRequest(null);
    const params = new URLSearchParams({ periode });
    let busy = false;
    const load = async () => {
      if (busy) return;
      busy = true;
      try {
        const result = await apiRequest(`/api/laporan-psn/publik?${params}`, {
          method: "GET",
        });
        if (!result || result.success === false || !Array.isArray(result.data))
          throw new Error(result?.message || "Data pemantauan tidak valid.");
        if (active) setDataError("");
        if (active)
          setSnapshot({
            periode,
            rows: result.data.map(normalRow),
          });
      } catch (err) {
        if (active) setDataError(err.message || "Gagal memuat data.");
      } finally {
        busy = false;
        if (active) setDataLoading(false);
      }
    };
    load();
    const timer = setInterval(load, 30000);
    const refresh = () => {
      if (!document.hidden && (historicalPeriod || activeFriday() === periode))
        load();
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      clearInterval(timer);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [periode, dataRetry, historicalPeriod]);

  const [mode, setMode] = useState("kondisi");
  const [range, setRange] = useState("4");
  const [metric, setMetric] = useState("totalDikunjungi");
  const [awal, setAwal] = useState(() => periodOptions(activeFriday())[3]);
  const [akhir, setAkhir] = useState(activeFriday);
  const [history, setHistory] = useState(null);
  const [historyError, setHistoryError] = useState("");
  const [historyRetry, setHistoryRetry] = useState(0);
  const perkembangan = mode !== "kondisi";
  const keys = useMemo(
    () =>
      (range === "custom"
        ? options.filter((k) => k >= awal && k <= akhir)
        : options.slice(0, Number(range))
      ).reverse(),
    [range, options, awal, akhir],
  );
  const historyKey = keys.join(",");
  useEffect(() => {
    if (!perkembangan || !historyKey) return;
    let live = true,
      busy = false;
    setHistory(null);
    setHistoryError("");
    const load = async () => {
      if (busy) return;
      busy = true;
      try {
        const periods = historyKey.split(",");
        const result = [];
        // Batasi permintaan paralel agar tidak membebani server.
        for (let i = 0; i < periods.length && live; i += 4) {
          const batch = await Promise.all(
            periods.slice(i, i + 4).map(async (key) => {
              const response = await apiRequest(
                `/api/laporan-psn/publik?${new URLSearchParams({ periode: key })}`,
                { method: "GET" },
              );
              if (
                !response ||
                response.success === false ||
                !Array.isArray(response.data)
              )
                throw new Error("Data perkembangan tidak valid.");
              return { key, rows: response.data.map(normalRow) };
            }),
          );
          result.push(...batch);
        }
        if (live) {
          setHistory({ key: historyKey, periods: result });
          setHistoryError("");
        }
      } catch (e) {
        if (live) setHistoryError(e.message || "Gagal memuat perkembangan.");
      } finally {
        busy = false;
      }
    };
    load();
    const timer = setInterval(load, 30000);
    return () => {
      live = false;
      clearInterval(timer);
    };
  }, [perkembangan, historyKey, historyRetry]);
  const periods = history?.key === historyKey ? history.periods : [];
  const chartRows = useMemo(
    () =>
      periods.map((p) => ({
        key: p.key,
        label: periodLabel(p.key),
        ...agregat(p.rows.filter((r) => !selectedRW || r.rw === selectedRW)),
      })),
    [periods, selectedRW],
  );
  const rangeRows = useMemo(() => {
    const ids = [...new Set(periods.flatMap((p) => p.rows.map((r) => r.rw)))];
    return ids.map((rw) => ({
      rw,
      ...agregat(periods.flatMap((p) => p.rows.filter((r) => r.rw === rw))),
    }));
  }, [periods]);
  const displayedRows = perkembangan ? rangeRows : dataPeriode;
  const maxMetric = Math.max(0, ...rangeRows.map((r) => r[metric] ?? 0));
  function mapStatus(row) {
    if (mode !== "pemeriksaan") return getStatus(row?.abj);
    if (row?.[metric] == null) return STATUS_ABJ.kosong;
    const colors = ["#d1e9dc", "#a0d5b7", "#65b88c", "#338d61", "#195438"];
    const i = Math.min(
      4,
      Math.floor((maxMetric ? row[metric] / maxMetric : 0) * 5),
    );
    return {
      color: colors[i],
      fillColor: colors[i],
      className: "aman",
      label: METRIK[metric],
    };
  }
  const dataByRW = useMemo(() => {
    return Object.fromEntries(displayedRows.map((item) => [item.rw, item]));
  }, [displayedRows]);

  const dataTerpilih = selectedRW ? (dataByRW[selectedRW] ?? null) : null;

  // Detail memakai laporan asli, bukan hasil agregasi beberapa periode.
  const detailKey =
    !perkembangan && selectedRW && dataTerpilih
      ? `${periode}:${selectedRW}:${dataTerpilih.id_laporan ?? ""}`
      : null;
  const activeDetail = detailRequest?.key === detailKey ? detailRequest : null;
  useEffect(() => {
    if (!activeDetail) return;
    let live = true;
    setDetailResult(null);
    async function loadDetail() {
      try {
        const response = await apiRequest("/api/laporan-psn", {
          method: "GET",
        });
        if (
          !response ||
          response.success === false ||
          !Array.isArray(response.data)
        ) {
          throw new Error("Respons daftar laporan tidak sesuai.");
        }
        const unique = findDetailRows(response.data, activeDetail);
        if (!unique.length)
          throw new Error(
            `Tidak ada laporan disetujui untuk ${formatRW(activeDetail.rw)} pada periode ${periodLabel(activeDetail.period)}. API admin mengembalikan ${response.data.length} laporan.`,
          );
        if (unique.length > 1) {
          if (live) setDetailResult({ request: activeDetail, choices: unique });
          return;
        }
        const laporan = unique[0];
        const required = [
          "jumlah_rumah_tangga_dikunjungi",
          "jumlah_perkantoran_dikunjungi",
          "jumlah_pendidikan_dikunjungi",
          "jumlah_tempat_olahraga_dikunjungi",
          "jumlah_tpm_dikunjungi",
          "jumlah_kesehatan_dikunjungi",
          "jumlah_tempat_umum_dikunjungi",
        ];
        if (required.some((key) => !Object.hasOwn(laporan, key))) {
          throw new Error(
            "API belum mengembalikan rincian pemeriksaan lengkap.",
          );
        }
        if (live) setDetailResult({ request: activeDetail, laporan });
      } catch (err) {
        if (live)
          setDetailResult({
            request: activeDetail,
            error: err.message || "Gagal memuat detail laporan.",
          });
      }
    }
    loadDetail();
    return () => {
      live = false;
    };
  }, [activeDetail]);
  const detail = detailResult?.request === activeDetail ? detailResult : null;

  const statusTerpilih = getStatus(dataTerpilih?.abj);

  const periodeLabel =
    perkembangan && keys.length
      ? `${keys[0]} – ${periodLabel(keys.at(-1)).split(" – ")[1]}`
      : periodLabel(periode);

  /* ========================================================
     RINGKASAN KELURAHAN
  ======================================================== */

  const ringkasan = useMemo(() => {
    const empty = {
      totalDikunjungi: null,
      totalJentik: null,
      totalKontener: null,
      abj: null,
    };
    if (!perkembangan) return agregat(dataPeriode) ?? empty;
    const total = agregat(periods.flatMap((p) => p.rows)) ?? empty;
    const means = periods
      .map((p) => agregat(p.rows)?.abj)
      .filter((v) => v != null);
    return {
      ...total,
      abj: means.length
        ? means.reduce((a, b) => a + b, 0) / means.length
        : null,
    };
  }, [perkembangan, dataPeriode, periods]);

  const jumlahKondisi = useMemo(() => {
    const hasil = {
      aman: 0,
      waspada: 0,
      rawan: 0,
      kosong: 0,
    };

    daftarRW.forEach((rw) => {
      const status = getStatus(dataByRW[rw]?.abj);

      hasil[status.className] += 1;
    });

    return hasil;
  }, [daftarRW, dataByRW]);

  const daftarRWTerfilter = useMemo(() => {
    return daftarRW.filter((rw) => {
      if (perkembangan || filterKondisi === "semua") {
        return true;
      }

      return getStatus(dataByRW[rw]?.abj).className === filterKondisi;
    });
  }, [daftarRW, dataByRW, filterKondisi, perkembangan]);

  /* ========================================================
     INISIALISASI PETA LEAFLET
  ======================================================== */

  useEffect(() => {
    if (!mapContainerRef.current) {
      return;
    }

    const controller = new AbortController();

    let active = true;
    let observer = null;

    polygonRefs.current.clear();

    setLoading(true);
    setError("");

    const map = L.map(mapContainerRef.current, {
      minZoom: 13,
      maxZoom: 18,

      zoomSnap: 0.3,
      zoomDelta: 0.5,

      zoomControl: false,
      scrollWheelZoom: false,
      doubleClickZoom: false,
      boxZoom: false,
      keyboard: true,
      maxBoundsViscosity: 1,
      worldCopyJump: false,
    }).setView(MAP_CENTER, MAP_ZOOM);

    mapRef.current = map;

    /* Kontrol zoom */

    L.control
      .zoom({
        position: "topleft",
      })
      .addTo(map);

    /* Basemap OpenStreetMap */

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
      noWrap: true,
    }).addTo(map);

    /* Batas awal area peta */

    map.setMaxBounds(L.latLngBounds([-6.39, 106.78], [-6.31, 106.86]));

    /* Menyesuaikan ukuran peta ketika layout berubah */

    if (typeof ResizeObserver !== "undefined") {
      observer = new ResizeObserver(() => {
        map.invalidateSize({
          pan: true,
          animate: false,
        });
      });

      observer.observe(mapContainerRef.current);
    }

    /* ======================================================
       MEMUAT GEOJSON WILAYAH RW
    ====================================================== */

    async function loadGeoJSON() {
      try {
        const response = await fetch(URL, {
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const data = await response.json();

        if (data.error) {
          throw new Error(
            data.error.message || "Gagal mengambil data wilayah.",
          );
        }

        if (!data.features?.length) {
          throw new Error("Data batas wilayah RW tidak ditemukan.");
        }

        if (!active) {
          return;
        }

        const daftarWilayah = new Set();

        const layer = L.geoJSON(data, {
          style: {
            color: "#64748b",
            weight: 2,
            fillColor: "#cbd5e1",
            fillOpacity: MAP_OPACITY.normal,
          },

          onEachFeature(feature, polygon) {
            const properties = feature.properties || {};

            const rw = normalize(properties.wadmrw);

            if (!rw) {
              return;
            }

            daftarWilayah.add(rw);

            const polygons = polygonRefs.current.get(rw) || [];

            polygons.push(polygon);

            polygonRefs.current.set(rw, polygons);

            /* Memilih wilayah tanpa membuka popup */

            polygon.on("click", () => {
              if (polygon.psnVisible === false) return;
              setSelectedRW(rw);
            });

            polygon.on("mouseover", () => {
              if (!polygon.psnStyle || polygon.psnVisible === false) return;

              polygon.setStyle({
                weight: Math.max(polygon.psnStyle.weight, 3.5),
                fillOpacity: Math.max(
                  polygon.psnStyle.fillOpacity,
                  MAP_OPACITY.hover,
                ),
              });
            });

            polygon.on("mouseout", () => {
              if (polygon.psnStyle) {
                polygon.setStyle(polygon.psnStyle);
              }
            });
          },
        }).addTo(map);

        geoJsonRef.current = layer;

        const wilayah = [...daftarWilayah].sort(
          (a, b) => Number(a) - Number(b),
        );

        if (wilayah.length) {
          setDaftarRW(wilayah);

          setSelectedRW((current) =>
            wilayah.includes(current) ? current : wilayah[0],
          );
        }

        const bounds = layer.getBounds();

        if (bounds.isValid()) {
          boundsRef.current = bounds;

          map.invalidateSize();

          map.fitBounds(bounds, {
            paddingTopLeft: MAP_PADDING_TOP,
            paddingBottomRight: MAP_PADDING_BOTTOM,
            maxZoom: 16,
            animate: false,
          });

          map.setMaxBounds(bounds.pad(0.4));

          map.setMinZoom(Math.max(13, map.getZoom() - 1));

          /* Simpan posisi dan zoom awal peta */
          initialViewRef.current = {
            center: map.getCenter(),
            zoom: map.getZoom(),
          };
        }
      } catch (err) {
        if (active && err.name !== "AbortError") {
          setError(err.message || "Gagal memuat peta wilayah RW.");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadGeoJSON();

    /* Cleanup */

    return () => {
      active = false;

      controller.abort();

      observer?.disconnect();

      map.remove();

      polygonRefs.current.clear();

      mapRef.current = null;
      geoJsonRef.current = null;
      boundsRef.current = null;
      initialViewRef.current = null;
    };
  }, [reloadKey]);

  /* ========================================================
     MENYESUAIKAN WILAYAH TERPILIH DENGAN FILTER
  ======================================================== */

  useEffect(() => {
    if (!perkembangan && !daftarRWTerfilter.includes(selectedRW)) {
      setSelectedRW(daftarRWTerfilter[0] ?? null);
    }
  }, [daftarRWTerfilter, selectedRW, perkembangan]);

  /* ========================================================
     UPDATE WARNA POLYGON BERDASARKAN ABJ
  ======================================================== */

  useEffect(() => {
    if (loading || !geoJsonRef.current) {
      return;
    }

    polygonRefs.current.forEach((polygons, rw) => {
      const data = dataByRW[rw];
      const status = mapStatus(data);

      const isSelected = selectedRW === rw;

      const isVisible =
        perkembangan ||
        filterKondisi === "semua" ||
        status.className === filterKondisi;

      const isFilterActive = !perkembangan && filterKondisi !== "semua";

      const style = {
        color: status.color,
        fillColor: status.fillColor,
        weight: isSelected && isVisible ? 4 : 2,
        opacity: isVisible ? 1 : MAP_OPACITY.filterMismatch,
        fillOpacity: !isVisible
          ? MAP_OPACITY.filterMismatch
          : isSelected
            ? MAP_OPACITY.selected
            : isFilterActive
              ? MAP_OPACITY.filterMatch
              : MAP_OPACITY.normal,
      };

      polygons.forEach((polygon) => {
        polygon.psnStyle = style;
        polygon.psnVisible = isVisible;

        polygon.setStyle(style);

        const element = polygon.getElement();

        if (element) {
          element.style.pointerEvents = isVisible ? "" : "none";
        }

        if (isSelected && isVisible) {
          polygon.bringToFront();
        }
      });
    });
  }, [loading, selectedRW, filterKondisi, dataByRW, mode, metric, maxMetric]);

  /* ========================================================
     PILIH WILAYAH RW
  ======================================================== */

  function pilihWilayah(rw) {
    setSelectedRW(rw);
  }

  /* ========================================================
     RESET POSISI PETA
  ======================================================== */

  function resetPeta() {
    const map = mapRef.current;
    const initialView = initialViewRef.current;

    if (!map || !initialView) {
      return;
    }

    map.stop();

    map.setView(initialView.center, initialView.zoom, {
      animate: false,
    });
  }

  /* ========================================================
     CAPAIAN TARGET ABJ
  ======================================================== */

  const selisihTarget =
    ringkasan.abj === null ? null : Math.max(0, TARGET_ABJ - ringkasan.abj);

  const targetTercapai = ringkasan.abj !== null && ringkasan.abj >= TARGET_ABJ;

  /* ========================================================
     RENDER HALAMAN
  ======================================================== */

  return (
    <main className="peta-sebaran-page">
      <div className="peta-sebaran-container">
        {/* Banner halaman */}

        <div className="peta-sebaran-page-heading">
          <div className="peta-sebaran-heading-content">
            <div className="peta-sebaran-heading-icon">
              <MapPinned size={27} />
            </div>

            <div className="peta-sebaran-heading-text">
              <h1>Peta Sebaran PSN</h1>

              <p>
                Monitoring dan evaluasi pemeriksaan PSN serta perkembangan ABJ
                seluruh wilayah RW Kelurahan Srengseng Sawah.
              </p>
            </div>
          </div>
        </div>

        <section
          className="peta-sebaran-stats-grid"
          aria-label="Ringkasan pemantauan"
        >
          {[
            ["Total Wilayah", "19 RW", "Wilayah administratif"],
            [
              "RW dengan Data Valid",
              `${displayedRows.filter((r) => r.rw && (angka(r.abj) !== null || Object.keys(METRIK).some((k) => angka(r[k]) !== null))).length} / 19`,
              "Dalam periode terpilih",
            ],
            [
              "RW di Bawah Target",
              `${jumlahKondisi.rawan} RW`,
              "ABJ kurang dari 95%",
            ],
            [
              "Rata-rata ABJ",
              formatPersen(ringkasan.abj),
              "Target minimal 95%",
            ],
          ].map(([label, value, desc], i) => (
            <div
              className="peta-sebaran-panel-card peta-sebaran-stat-card"
              key={label}
            >
              <span>{label}</span>
              <strong className={i === 2 ? "peta-sebaran-text-rawan" : ""}>
                {(perkembangan
                  ? history?.key !== historyKey
                  : dataLoading || snapshot?.periode !== periode) && i !== 0
                  ? "—"
                  : value}
              </strong>
              <small>{desc}</small>
            </div>
          ))}
        </section>

        {/* Filter periode dan kondisi */}

        <section
          className="peta-sebaran-toolbar"
          aria-label="Filter peta sebaran"
        >
          <div className="peta-sebaran-mode-tabs" aria-label="Mode tampilan">
            {[
              ["kondisi", "Kondisi PSN"],
              ["pemeriksaan", "Perkembangan Pemeriksaan"],
              ["abj", "Perkembangan ABJ"],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={mode === key}
                onClick={() => {
                  setMode(key);
                  setDetailRequest(null);
                }}
              >
                {label}
              </button>
            ))}
          </div>
          {perkembangan ? (
            <div className="peta-sebaran-filter-group peta-sebaran-history-filters">
              <FilterSelect
                label="Wilayah"
                value={selectedRW ?? "all"}
                onChange={(v) => setSelectedRW(v === "all" ? null : v)}
              >
                <option value="all">Seluruh RW</option>
                {daftarRW.map((rw) => (
                  <option key={rw} value={rw}>
                    {formatRW(rw)}
                  </option>
                ))}
              </FilterSelect>
              <FilterSelect label="Rentang" value={range} onChange={setRange}>
                {[4, 8, 12].map((n) => (
                  <option key={n} value={n}>
                    {n} Minggu Terakhir
                  </option>
                ))}
                <option value="custom">Periode Kustom</option>
              </FilterSelect>
              {mode === "pemeriksaan" && (
                <FilterSelect
                  label="Indikator"
                  value={metric}
                  onChange={setMetric}
                >
                  {Object.entries(METRIK).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </FilterSelect>
              )}
              {range === "custom" && (
                <>
                  <FilterSelect
                    label="Periode Awal"
                    value={awal}
                    onChange={(v) => {
                      setAwal(v);
                      if (v > akhir) setAkhir(v);
                    }}
                  >
                    {options.map((k) => (
                      <option key={k} value={k}>
                        {periodLabel(k)}
                      </option>
                    ))}
                  </FilterSelect>
                  <FilterSelect
                    label="Periode Akhir"
                    value={akhir}
                    onChange={(v) => {
                      setAkhir(v);
                      if (v < awal) setAwal(v);
                    }}
                  >
                    {options
                      .filter((k) => k >= awal)
                      .map((k) => (
                        <option key={k} value={k}>
                          {periodLabel(k)}
                        </option>
                      ))}
                  </FilterSelect>
                </>
              )}
            </div>
          ) : (
            <div className="peta-sebaran-filter-group">
              <FilterSelect
                label="Periode Jumat–Kamis"
                value={periode}
                onChange={(value) =>
                  setHistoricalPeriod(value === activePeriod ? null : value)
                }
              >
                {options.map((key) => (
                  <option key={key} value={key}>
                    {periodLabel(key)}
                    {key === activePeriod ? " (Aktif)" : ""}
                  </option>
                ))}
              </FilterSelect>

              <FilterSelect
                label="Filter Kondisi"
                value={filterKondisi}
                onChange={setFilterKondisi}
              >
                <option value="semua">Semua Kondisi</option>

                <option value="aman">Zona Aman (98–100%)</option>

                <option value="waspada">Zona Waspada (95–&lt;98%)</option>

                <option value="rawan">Zona Rawan (&lt;95%)</option>

                <option value="kosong">Belum Ada Data</option>
              </FilterSelect>
            </div>
          )}
          {/* Legenda kondisi */}

          {mode === "pemeriksaan" ? (
            <div className="peta-sebaran-map-legend">
              <span className="peta-sebaran-legend-item">
                {METRIK[metric]}: rendah
              </span>
              {["#d1e9dc", "#a0d5b7", "#65b88c", "#338d61", "#195438"].map(
                (c) => (
                  <span
                    key={c}
                    className="peta-sebaran-scale"
                    style={{ background: c }}
                  />
                ),
              )}
              <span className="peta-sebaran-legend-item">
                tinggi ({formatAngka(maxMetric)}) · Abu-abu: belum ada data
              </span>
            </div>
          ) : (
            <div className="peta-sebaran-map-legend">
              <div className="peta-sebaran-legend-item peta-sebaran-text-aman">
                <span className="peta-sebaran-status-dot" />

                <span>Zona Aman 98–100% ({jumlahKondisi.aman} RW)</span>
              </div>

              <div className="peta-sebaran-legend-item peta-sebaran-text-waspada">
                <span className="peta-sebaran-status-dot" />

                <span>
                  Zona Waspada 95–&lt;98% ({jumlahKondisi.waspada} RW)
                </span>
              </div>

              <div className="peta-sebaran-legend-item peta-sebaran-text-rawan">
                <span className="peta-sebaran-status-dot" />

                <span>Zona Rawan &lt;95% ({jumlahKondisi.rawan} RW)</span>
              </div>

              <div className="peta-sebaran-legend-item peta-sebaran-text-kosong">
                <span className="peta-sebaran-status-dot" />

                <span>Belum ada data ({jumlahKondisi.kosong} RW)</span>
              </div>
            </div>
          )}
        </section>

        {/* Pemberitahuan data sementara */}

        <div className="peta-sebaran-data-notice" role="status">
          <Info size={15} />

          <span>
            {perkembangan
              ? historyError ||
                (history?.key !== historyKey
                  ? "Memuat data perkembangan..."
                  : "Data perkembangan berdasarkan laporan tervalidasi.")
              : dataLoading
                ? "Memuat data pemeriksaan..."
                : dataError
                  ? dataError
                  : dataPeriode.length
                    ? "Data pemantauan berasal dari laporan yang telah divalidasi admin."
                    : "Data pemantauan pada periode ini belum tersedia."}
          </span>
          {(perkembangan ? historyError : dataError) && (
            <button
              type="button"
              className="peta-sebaran-button-retry"
              onClick={() =>
                perkembangan
                  ? setHistoryRetry((v) => v + 1)
                  : setDataRetry((v) => v + 1)
              }
            >
              Coba Lagi
            </button>
          )}
        </div>

        {/* Layout peta dan sidebar */}

        <div className="peta-sebaran-map-layout">
          {/* =================================================
              CARD PETA WILAYAH
          ================================================= */}

          <section className="peta-sebaran-panel-card peta-sebaran-map-card">
            <div className="peta-sebaran-map-heading">
              <div>
                <h2>Peta Wilayah Kelurahan Srengseng Sawah</h2>

                <p>
                  Klik salah satu wilayah RW untuk melihat ringkasan hasil
                  pemeriksaan.
                </p>
              </div>

              <span className="peta-sebaran-map-region-count">
                <MapPin size={14} />
                {daftarRW.length} RW
              </span>
            </div>

            {/* Area peta */}

            <div className="peta-sebaran-map-wrapper">
              <div
                ref={mapContainerRef}
                className="peta-sebaran-leaflet-map"
                aria-label="Peta wilayah RW Srengseng Sawah"
              />

              {/* Reset posisi peta */}

              <button
                type="button"
                className="peta-sebaran-map-reset"
                onClick={resetPeta}
                title="Reset posisi peta"
                aria-label="Reset posisi peta"
              >
                <LocateFixed size={20} />
              </button>

              {/* Informasi wilayah */}

              <div className="peta-sebaran-map-location">
                <MapPin size={13} />
                Kelurahan Srengseng Sawah
              </div>

              {/* Loading */}

              {loading && (
                <div className="peta-sebaran-map-overlay" role="status">
                  <LoaderCircle
                    size={32}
                    className="peta-sebaran-loading-icon"
                  />

                  <strong>Memuat peta wilayah...</strong>

                  <p>Mengambil data batas administrasi RW.</p>
                </div>
              )}

              {/* Error */}

              {!loading && error && (
                <div className="peta-sebaran-map-overlay" role="alert">
                  <AlertCircle size={34} className="peta-sebaran-text-rawan" />

                  <strong>Peta gagal dimuat</strong>

                  <p>{error}</p>

                  <button
                    type="button"
                    className="peta-sebaran-button-retry"
                    onClick={() => setReloadKey((value) => value + 1)}
                  >
                    <RefreshCw size={15} />
                    Coba Lagi
                  </button>
                </div>
              )}

              {/* Keterangan bagian bawah peta */}

              {!loading && !error && (
                <div className="peta-sebaran-map-caption">
                  <span>
                    <MousePointerClick size={14} />
                    Pilih wilayah RW pada peta
                  </span>

                  <strong>
                    <CalendarDays size={13} />

                    {periodeLabel}
                  </strong>
                </div>
              )}
            </div>

            {/* Pilihan cepat wilayah */}

            <div className="peta-sebaran-quick-section">
              <h3>Pilih cepat wilayah RW:</h3>

              <div className="peta-sebaran-quick-list">
                {perkembangan && (
                  <button
                    type="button"
                    className={`peta-sebaran-quick-button ${!selectedRW ? "peta-sebaran-quick-active" : ""}`}
                    onClick={() => setSelectedRW(null)}
                  >
                    Semua RW
                  </button>
                )}
                {daftarRWTerfilter.map((rw) => {
                  const status = mapStatus(dataByRW[rw]);

                  return (
                    <button
                      key={rw}
                      type="button"
                      aria-pressed={selectedRW === rw}
                      onClick={() => pilihWilayah(rw)}
                      className={`peta-sebaran-quick-button ${
                        selectedRW === rw ? "peta-sebaran-quick-active" : ""
                      }`}
                    >
                      {formatRW(rw)}

                      <span
                        className="peta-sebaran-quick-dot"
                        style={{
                          backgroundColor: status.color,
                        }}
                      />
                    </button>
                  );
                })}

                {!daftarRWTerfilter.length && (
                  <p className="peta-sebaran-empty-filter">
                    Tidak ada wilayah yang sesuai dengan filter kondisi.
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* =================================================
              SIDEBAR INFORMASI
          ================================================= */}

          <aside className="peta-sebaran-map-sidebar">
            {/* Detail wilayah terpilih */}

            <section className="peta-sebaran-panel-card peta-sebaran-detail-card">
              <div className="peta-sebaran-detail-heading">
                <span className="peta-sebaran-eyebrow">
                  DETAIL WILAYAH TERPILIH
                </span>

                {selectedRW && (
                  <span
                    className={`peta-sebaran-condition peta-sebaran-condition-${statusTerpilih.className}`}
                  >
                    {statusTerpilih.label}
                  </span>
                )}
              </div>

              {selectedRW ? (
                <>
                  <h2>Detail Wilayah {formatRW(selectedRW)}</h2>

                  <p className="peta-sebaran-detail-subtitle">
                    Kelurahan Srengseng Sawah
                  </p>

                  <div className="peta-sebaran-detail-grid">
                    <StatistikItem
                      label="Total Dikunjungi"
                      value={formatAngka(dataTerpilih?.totalDikunjungi)}
                    />

                    <StatistikItem
                      label="Total Temuan Jentik"
                      value={formatAngka(dataTerpilih?.totalJentik)}
                      variant={dataTerpilih?.totalJentik > 0 ? "rawan" : ""}
                    />

                    <StatistikItem
                      label="Kontainer Diperiksa"
                      value={formatAngka(dataTerpilih?.totalKontener)}
                    />

                    <StatistikItem
                      label="Angka Bebas Jentik"
                      value={formatPersen(dataTerpilih?.abj)}
                      variant={statusTerpilih.className}
                    />
                  </div>

                  {/* Navigasi halaman detail */}

                  {dataTerpilih && !perkembangan ? (
                    <button
                      type="button"
                      className="peta-sebaran-button-detail"
                      onClick={() =>
                        setDetailRequest({
                          key: detailKey,
                          id: dataTerpilih.id_laporan,
                          rw: selectedRW,
                          period: periode,
                        })
                      }
                    >
                      Lihat Detail Pemeriksaan
                      <ArrowRight size={16} />
                    </button>
                  ) : (
                    <p className="peta-sebaran-no-data">
                      {perkembangan && dataTerpilih
                        ? "Ringkasan akumulasi periode terpilih."
                        : "Belum ada data pemeriksaan untuk wilayah dan periode ini."}
                    </p>
                  )}
                </>
              ) : (
                <div className="peta-sebaran-unselected">
                  <MapPin size={30} />

                  <strong>Pilih Wilayah RW</strong>

                  <p>
                    Pilih wilayah pada peta untuk menampilkan hasil pemantauan.
                  </p>
                </div>
              )}
            </section>

            {/* Ringkasan pemantauan kelurahan */}

            <section className="peta-sebaran-panel-card peta-sebaran-summary-card">
              <div className="peta-sebaran-summary-heading">
                <h2>Ringkasan Kelurahan</h2>

                <p>{periodeLabel}</p>
              </div>

              <div className="peta-sebaran-summary-grid">
                <StatistikItem
                  label="Total Dikunjungi"
                  value={formatAngka(ringkasan.totalDikunjungi)}
                />

                <StatistikItem
                  label="Temuan Jentik"
                  value={formatAngka(ringkasan.totalJentik)}
                  variant={ringkasan.totalJentik > 0 ? "rawan" : ""}
                />

                <StatistikItem
                  label="Kontainer Diperiksa"
                  value={formatAngka(ringkasan.totalKontener)}
                />
              </div>

              {/* Capaian ABJ */}

              <div
                className={`peta-sebaran-target-card ${
                  ringkasan.abj === null
                    ? "peta-sebaran-target-empty"
                    : targetTercapai
                      ? "peta-sebaran-target-success"
                      : "peta-sebaran-target-warning"
                }`}
              >
                <div className="peta-sebaran-target-heading">
                  <h3>
                    <Target size={16} />
                    Capaian vs Target ABJ
                  </h3>
                </div>

                <div className="peta-sebaran-target-value">
                  <strong>{formatPersen(ringkasan.abj)}</strong>

                  <span>/ {TARGET_ABJ}%</span>
                </div>

                <div
                  className="peta-sebaran-progress-track"
                  role="progressbar"
                  aria-label="Capaian Angka Bebas Jentik"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={ringkasan.abj ?? undefined}
                >
                  <div
                    className="peta-sebaran-progress-fill"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.max(0, ringkasan.abj ?? 0),
                      )}%`,
                    }}
                  />

                  <div
                    className="peta-sebaran-progress-target"
                    style={{
                      left: `${TARGET_ABJ}%`,
                    }}
                  />
                </div>

                <p className="peta-sebaran-target-description">
                  {ringkasan.abj === null
                    ? "Data capaian ABJ belum tersedia pada periode ini."
                    : targetTercapai
                      ? "Angka Bebas Jentik kelurahan telah mencapai target."
                      : `Masih terdapat selisih ${selisihTarget.toLocaleString(
                          "id-ID",
                          {
                            minimumFractionDigits: 1,
                            maximumFractionDigits: 1,
                          },
                        )} poin persentase untuk mencapai target ABJ ${TARGET_ABJ}%.`}
                </p>
              </div>
            </section>
          </aside>
        </div>

        {perkembangan && (
          <section className="peta-sebaran-panel-card peta-sebaran-history-card">
            <h2>
              {mode === "abj"
                ? "Grafik Perkembangan ABJ"
                : "Grafik Perkembangan Pemeriksaan"}
            </h2>
            <p>
              {selectedRW ? formatRW(selectedRW) : "Seluruh RW"} ·{" "}
              {periodeLabel} ·{" "}
              {mode === "abj" ? "Target ABJ 95%" : METRIK[metric]}
            </p>
            {historyError && !periods.length ? (
              <p role="alert">{historyError}</p>
            ) : history?.key !== historyKey ? (
              <p>Memuat grafik...</p>
            ) : !chartRows.some(
                (r) => r[mode === "abj" ? "abj" : metric] != null,
              ) ? (
              <p>Belum tersedia data pada rentang ini.</p>
            ) : (
              <div className="peta-sebaran-history-chart">
                <ResponsiveContainer width="100%" height="100%">
                  {mode === "abj" ? (
                    <LineChart data={chartRows}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="key" tick={{ fontSize: 11 }} />
                      <YAxis domain={[0, 100]} tickFormatter={(v) => `${v}%`} />
                      <Tooltip
                        labelFormatter={periodLabel}
                        formatter={(v) => [formatPersen(v), "ABJ"]}
                      />
                      <ReferenceLine
                        y={95}
                        stroke="#ca8a04"
                        strokeDasharray="5 5"
                        label="Target 95%"
                      />
                      <Line
                        type="linear"
                        dataKey="abj"
                        stroke="#168b46"
                        strokeWidth={3}
                        connectNulls={false}
                      />
                    </LineChart>
                  ) : (
                    <BarChart data={chartRows}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="key" tick={{ fontSize: 11 }} />
                      <YAxis allowDecimals={false} />
                      <Tooltip
                        labelFormatter={periodLabel}
                        formatter={(v) => [formatAngka(v), METRIK[metric]]}
                      />
                      <Bar
                        dataKey={metric}
                        fill="#168b46"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  )}
                </ResponsiveContainer>
              </div>
            )}
            {periods.length > 0 && (
              <div className="peta-sebaran-history-table">
                <table>
                  <thead>
                    <tr>
                      <th>Periode Jumat–Kamis</th>
                      <th>{mode === "abj" ? "ABJ" : METRIK[metric]}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[...chartRows].reverse().map((r) => (
                      <tr key={r.key}>
                        <td>{r.label}</td>
                        <td>
                          {mode === "abj"
                            ? formatPersen(r.abj)
                            : formatAngka(r[metric])}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}
        <section className="peta-sebaran-panel-card peta-sebaran-history-card">
          <h2>Wilayah Perlu Perhatian</h2>
          <p>
            {periodeLabel} · ABJ di bawah target atau belum tersedia data ABJ
            valid.
          </p>
          {(
            perkembangan
              ? history?.key !== historyKey || historyError
              : dataLoading || dataError
          ) ? (
            <p>Data belum siap ditampilkan.</p>
          ) : (
            <div className="peta-sebaran-history-table">
              <table>
                <thead>
                  <tr>
                    <th>Wilayah</th>
                    <th>ABJ</th>
                    <th>Keterangan</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {daftarRW
                    .filter((rw) =>
                      ["rawan", "kosong"].includes(
                        getStatus(dataByRW[rw]?.abj).className,
                      ),
                    )
                    .map((rw) => (
                      <tr key={rw}>
                        <td>{formatRW(rw)}</td>
                        <td>{formatPersen(dataByRW[rw]?.abj)}</td>
                        <td>
                          {dataByRW[rw]?.abj == null
                            ? "Belum ada ABJ valid"
                            : "Di bawah target"}
                        </td>
                        <td>
                          <button
                            type="button"
                            className="peta-sebaran-button-link"
                            onClick={() => {
                              setFilterKondisi("semua");
                              setSelectedRW(rw);
                            }}
                          >
                            Pilih RW
                          </button>
                        </td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
        {/* Informasi tambahan */}

        <section className="peta-sebaran-information-card">
          <div className="peta-sebaran-information-icon">
            <Info size={22} strokeWidth={1.8} />
          </div>

          <div className="peta-sebaran-information-content">
            <h2>Tentang Peta Sebaran PSN</h2>

            <p>
              Peta sebaran ini menampilkan kondisi wilayah berdasarkan hasil
              pemantauan jentik dan capaian Angka Bebas Jentik (ABJ). Pilih
              wilayah RW untuk mengetahui informasi pemeriksaan secara lebih
              lengkap.{" "}
              {mode === "pemeriksaan"
                ? "Gradasi warna menunjukkan jumlah indikator pemeriksaan, bukan tingkat keamanan wilayah."
                : "Warna wilayah menunjukkan capaian ABJ, bukan jumlah kasus DBD."}
            </p>
          </div>
        </section>
      </div>

      {activeDetail && detail?.laporan && (
        <DetailPemeriksaan
          key={detail.laporan.id_laporan}
          laporan={detail.laporan}
          user={user}
          readOnly
          onClose={closeDetail}
          formatNumber={formatAngka}
          getABJ={(item) => formatPersen(angka(item.abj_persen))}
          getKodeLaporan={(item) => item.kode_laporan ?? item.id_laporan}
          getWilayah={(item) =>
            detailRW(item) ? formatRW(detailRW(item)) : "-"
          }
          formatTanggal={(value) => {
            const date = detailDate(value);
            return date
              ? new Date(`${date}T00:00:00+07:00`).toLocaleDateString("id-ID", {
                  timeZone: "Asia/Jakarta",
                  weekday: "long",
                  day: "numeric",
                  month: "long",
                  year: "numeric",
                })
              : "-";
          }}
          formatTimestamp={(value) => {
            const date = new Date(value);
            return Number.isNaN(date.getTime())
              ? String(value)
              : date.toLocaleString("id-ID", { timeZone: "Asia/Jakarta" });
          }}
        />
      )}
      {activeDetail && !detail?.laporan && (
        <div className="peta-sebaran-dialog-backdrop" onClick={closeDetail}>
          <section
            className="peta-sebaran-panel-card peta-sebaran-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Memuat detail pemeriksaan"
            onClick={(event) => event.stopPropagation()}
          >
            <h2>Detail Pemeriksaan</h2>
            {detail?.choices ? (
              <div>
                <p>
                  Beberapa laporan valid tersedia. Pilih laporan pemeriksaan:
                </p>
                {detail.choices.map((laporan) => (
                  <button
                    key={laporan.id_laporan}
                    type="button"
                    className="peta-sebaran-button-detail"
                    onClick={() =>
                      setDetailResult({ request: activeDetail, laporan })
                    }
                  >
                    {laporan.kode_laporan ?? `Laporan ${laporan.id_laporan}`} ·{" "}
                    {String(laporan.tanggal_pelaksanaan ?? "").slice(0, 10)}
                  </button>
                ))}
              </div>
            ) : (
              <p role={detail?.error ? "alert" : "status"}>
                {detail?.error ?? "Memuat laporan lengkap..."}
              </p>
            )}
            <button
              type="button"
              className="peta-sebaran-button-detail"
              onClick={closeDetail}
            >
              Tutup
            </button>
          </section>
        </div>
      )}
    </main>
  );
}

/* Alias Map bawaan JavaScript agar tidak bentrok
   dengan komponen ikon Map dari lucide-react. */

function MapConstructor() {
  return new globalThis.Map();
}
