import { useEffect, useMemo, useRef, useState } from "react";
import { apiRequest } from "../../services/api";

import {
  ArrowRight,
  MapPin,
  Map as MapIcon,
  Info,
  CalendarDays,
  ChevronDown,
  Target,
  LocateFixed,
  LoaderCircle,
  AlertCircle,
  RefreshCw,
  MousePointerClick,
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

import DetailPemeriksaan from "./DetailPemeriksaan";

import "leaflet/dist/leaflet.css";
import "../../assets/styles/PetaSebaran.css";

/* ==========================================================
   KONFIGURASI PETA
========================================================== */

const GEOJSON_ENDPOINT = "/api/wilayah/geojson";

const MAP_CENTER = [-6.35, 106.82];

const MAP_ZOOM = 14.5;

const MAP_PADDING_TOP = [15, 25];

const MAP_PADDING_BOTTOM = [15, 75];

const TARGET_ABJ = 95;

const MAP_OPACITY = {
  normal: 0.6,
  hover: 0.8,
  selected: 1.0,
  filterMatch: 0.75,
  filterMismatch: 0.4,
};

/* ==========================================================
   KONFIGURASI METRIK
========================================================== */

const METRIK = {
  totalDikunjungi: "Total Lokasi Dikunjungi",
  totalJentik: "Total Temuan Jentik",
  totalKontener: "Kontainer Diperiksa",
  jumlahRt: "RT Diperiksa",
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
   HELPER NORMALISASI DAN FORMAT DATA
========================================================== */

const angka = (value) => {
  if (value === null || value === undefined || String(value).trim() === "") {
    return null;
  }

  const number = Number(value);

  return Number.isFinite(number) ? number : null;
};

function normalize(value) {
  const text = String(value ?? "")
    .trim()
    .replace(/^RW\s*/i, "")
    .trim();

  if (!/^\d+$/.test(text)) {
    return "";
  }

  const number = Number(text);

  return number > 0 ? String(number) : "";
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
  if (
    value === null ||
    value === undefined ||
    !Number.isFinite(Number(value))
  ) {
    return "-";
  }

  return `${new Intl.NumberFormat("id-ID", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  }).format(value)}%`;
}

/* ==========================================================
   HELPER STATUS ABJ
========================================================== */

function getStatus(abj) {
  if (
    abj === null ||
    abj === undefined ||
    !Number.isFinite(Number(abj)) ||
    Number(abj) < 0 ||
    Number(abj) > 100
  ) {
    return STATUS_ABJ.kosong;
  }

  const value = Number(abj);

  if (value >= 98) {
    return STATUS_ABJ.aman;
  }

  if (value >= 95) {
    return STATUS_ABJ.waspada;
  }

  return STATUS_ABJ.rawan;
}

/* ==========================================================
   HELPER PERIODE JUMAT–KAMIS
========================================================== */

function activeFriday() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const get = (type) => parts.find((part) => part.type === type).value;

  const date = new Date(
    `${get("year")}-${get("month")}-${get("day")}T00:00:00Z`,
  );

  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 2) % 7));

  return date.toISOString().slice(0, 10);
}

function periodLabel(key) {
  const start = new Date(`${key}T00:00:00Z`);

  const end = new Date(start);

  end.setUTCDate(end.getUTCDate() + 6);

  const formatter = new Intl.DateTimeFormat("id-ID", {
    dateStyle: "medium",
    timeZone: "UTC",
  });

  return `${formatter.format(start)} – ${formatter.format(end)}`;
}

function periodOptions(active) {
  const date = new Date(`${active}T00:00:00Z`);

  return Array.from({ length: 261 }, () => {
    const key = date.toISOString().slice(0, 10);

    date.setUTCDate(date.getUTCDate() - 7);

    return key;
  });
}

/* ==========================================================
   AGREGASI DATA PEMERIKSAAN
========================================================== */

function agregat(rows) {
  if (!rows.length) {
    return null;
  }

  const result = {};

  for (const key of Object.keys(METRIK)) {
    const values = rows
      .map((row) => angka(row[key]))
      .filter((value) => value !== null);

    result[key] = values.length
      ? values.reduce((total, value) => total + value, 0)
      : null;
  }

  const abjValues = rows
    .map((row) => angka(row.abj))
    .filter((value) => value !== null && value >= 0 && value <= 100);

  result.abj = abjValues.length
    ? abjValues.reduce((total, value) => total + value, 0) / abjValues.length
    : null;

  return result;
}

/* ==========================================================
   KOMPONEN STATISTIK
========================================================== */

function StatistikItem({ label, value, variant = "" }) {
  return (
    <div className="psn-stat-item">
      <span>{label}</span>

      <strong className={variant ? `psn-text-${variant}` : ""}>{value}</strong>
    </div>
  );
}

/* ==========================================================
   KOMPONEN FILTER
========================================================== */

function FilterSelect({ label, value, onChange, children }) {
  return (
    <label className="psn-filter-field">
      <span>{label}</span>

      <div className="psn-select-wrapper">
        <select
          value={value}
          onChange={(event) => onChange(event.target.value)}
        >
          {children}
        </select>

        <ChevronDown size={15} className="psn-select-icon" />
      </div>
    </label>
  );
}

/* ==========================================================
   HALAMAN PETA SEBARAN
========================================================== */

export default function PetaSebaran() {
  /* ========================================================
     REF LEAFLET
  ======================================================== */

  const mapContainerRef = useRef(null);

  const mapRef = useRef(null);

  const geoJsonRef = useRef(null);

  const boundsRef = useRef(null);

  const initialViewRef = useRef(null);

  const polygonRefs = useRef(new Map());

  /* ========================================================
     STATE PERIODE
  ======================================================== */

  const [activePeriod, setActivePeriod] = useState(activeFriday);

  const [historicalPeriod, setHistoricalPeriod] = useState(null);

  const periode = historicalPeriod ?? activePeriod;

  const options = useMemo(() => periodOptions(activePeriod), [activePeriod]);

  /* Memantau pergantian periode aktif */

  useEffect(() => {
    const tick = () => {
      setActivePeriod(activeFriday());
    };

    const timer = setInterval(tick, 1000);

    window.addEventListener("focus", tick);

    return () => {
      clearInterval(timer);

      window.removeEventListener("focus", tick);
    };
  }, []);

  /* ========================================================
     STATE FILTER
  ======================================================== */

  const [filterKondisi, setFilterKondisi] = useState("semua");

  const [selectedRW, setSelectedRW] = useState("2");

  const [daftarRW, setDaftarRW] = useState([]);

  const [mode, setMode] = useState("kondisi");

  const [range, setRange] = useState("4");

  const [metric, setMetric] = useState("totalDikunjungi");

  const [awal, setAwal] = useState(() => periodOptions(activeFriday())[3]);

  const [akhir, setAkhir] = useState(activeFriday);

  const [isDetailOpen, setIsDetailOpen] = useState(false);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");

  const [reloadKey, setReloadKey] = useState(0);

  const perkembangan = mode !== "kondisi";

  /* ========================================================
     DATA PEMANTAUAN BERDASARKAN PERIODE
  ======================================================== */

  const [snapshot, setSnapshot] = useState(null);

  const [dataLoading, setDataLoading] = useState(true);

  const [dataError, setDataError] = useState("");

  const [dataRetry, setDataRetry] = useState(0);

  const dataPeriode = useMemo(() => {
    return snapshot?.periode === periode ? snapshot.rows : [];
  }, [snapshot, periode]);

  useEffect(() => {
    let active = true;

    let busy = false;

    setDataLoading(true);

    setDataError("");

    setSnapshot(null);

    setIsDetailOpen(false);

    const params = new URLSearchParams({
      periode,
    });

    const load = async () => {
      if (busy || !active) {
        return;
      }

      busy = true;

      try {
        const result = await apiRequest(`/api/laporan-psn/publik?${params}`, {
          method: "GET",
        });

        if (
          !result ||
          result.success === false ||
          !Array.isArray(result.data)
        ) {
          throw new Error(result?.message || "Data pemantauan tidak valid.");
        }

        if (active) {
          setSnapshot({
            periode,
            rows: result.data.map(normalRow),
          });

          setDataError("");
        }
      } catch (err) {
        if (active) {
          setDataError(err.message || "Gagal memuat data pemantauan.");
        }
      } finally {
        busy = false;

        if (active) {
          setDataLoading(false);
        }
      }
    };

    load();

    const timer = setInterval(load, 30000);

    const refresh = () => {
      if (
        !document.hidden &&
        (historicalPeriod || activeFriday() === periode)
      ) {
        load();
      }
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

  /* ========================================================
     DATA PERKEMBANGAN
  ======================================================== */

  const [history, setHistory] = useState(null);

  const [historyError, setHistoryError] = useState("");

  const [historyRetry, setHistoryRetry] = useState(0);

  const keys = useMemo(() => {
    if (range === "custom") {
      return options.filter((key) => key >= awal && key <= akhir).reverse();
    }

    return options.slice(0, Number(range)).reverse();
  }, [range, options, awal, akhir]);

  const historyKey = keys.join(",");

  useEffect(() => {
    if (!perkembangan || !historyKey) {
      return;
    }

    let live = true;

    let busy = false;

    setHistory(null);

    setHistoryError("");

    const load = async () => {
      if (busy || !live) {
        return;
      }

      busy = true;

      try {
        const periods = historyKey.split(",");

        const result = [];

        /* Membatasi permintaan paralel */

        for (let i = 0; i < periods.length && live; i += 4) {
          const batch = await Promise.all(
            periods.slice(i, i + 4).map(async (key) => {
              const response = await apiRequest(
                `/api/laporan-psn/publik?${new URLSearchParams({
                  periode: key,
                })}`,
                {
                  method: "GET",
                },
              );

              if (
                !response ||
                response.success === false ||
                !Array.isArray(response.data)
              ) {
                throw new Error("Data perkembangan tidak valid.");
              }

              return {
                key,
                rows: response.data.map(normalRow),
              };
            }),
          );

          result.push(...batch);
        }

        if (live) {
          setHistory({
            key: historyKey,
            periods: result,
          });

          setHistoryError("");
        }
      } catch (err) {
        if (live) {
          setHistoryError(err.message || "Gagal memuat perkembangan.");
        }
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

  /* ========================================================
     DATA GRAFIK
  ======================================================== */

  const chartRows = useMemo(() => {
    return periods.map((periodItem) => {
      const filteredRows = selectedRW
        ? periodItem.rows.filter((row) => row.rw === selectedRW)
        : periodItem.rows;

      return {
        key: periodItem.key,

        label: periodLabel(periodItem.key),

        ...agregat(filteredRows),
      };
    });
  }, [periods, selectedRW]);

  const rangeRows = useMemo(() => {
    const ids = [
      ...new Set(
        periods.flatMap((periodItem) => periodItem.rows.map((row) => row.rw)),
      ),
    ].filter(Boolean);

    return ids.map((rw) => ({
      rw,

      ...agregat(
        periods.flatMap((periodItem) =>
          periodItem.rows.filter((row) => row.rw === rw),
        ),
      ),
    }));
  }, [periods]);

  const displayedRows = perkembangan ? rangeRows : dataPeriode;

  const maxMetric = Math.max(0, ...rangeRows.map((row) => row[metric] ?? 0));

  /* ========================================================
     STATUS WARNA PETA
  ======================================================== */

  function mapStatus(row) {
    if (mode !== "pemeriksaan") {
      return getStatus(row?.abj);
    }

    if (row?.[metric] == null) {
      return STATUS_ABJ.kosong;
    }

    const colors = ["#d1e9dc", "#a0d5b7", "#65b88c", "#338d61", "#195438"];

    const index = Math.min(
      4,
      Math.floor((maxMetric ? row[metric] / maxMetric : 0) * 5),
    );

    return {
      color: colors[index],

      fillColor: colors[index],

      className: "aman",

      label: METRIK[metric],
    };
  }

  /* ========================================================
     DATA BERDASARKAN RW
  ======================================================== */

  const dataByRW = useMemo(() => {
    return Object.fromEntries(displayedRows.map((item) => [item.rw, item]));
  }, [displayedRows]);

  const dataTerpilih = selectedRW ? (dataByRW[selectedRW] ?? null) : null;

  const statusTerpilih = mapStatus(dataTerpilih);

  const periodeLabel =
    perkembangan && keys.length
      ? `${periodLabel(keys[0]).split(" – ")[0]} – ${
          periodLabel(keys[keys.length - 1]).split(" – ")[1]
        }`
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

    if (!perkembangan) {
      return agregat(dataPeriode) ?? empty;
    }

    const total =
      agregat(periods.flatMap((periodItem) => periodItem.rows)) ?? empty;

    const means = periods
      .map((periodItem) => agregat(periodItem.rows)?.abj)
      .filter((value) => value != null);

    return {
      ...total,

      abj: means.length
        ? means.reduce((a, b) => a + b, 0) / means.length
        : null,
    };
  }, [perkembangan, dataPeriode, periods]);

  /* ========================================================
     JUMLAH KONDISI WILAYAH
  ======================================================== */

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

  /* ========================================================
     FILTER WILAYAH
  ======================================================== */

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

    /* Resize observer */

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
       MEMUAT GEOJSON WILAYAH RW DARI BACKEND
    ====================================================== */

    async function loadGeoJSON() {
      try {
        const data = await apiRequest(GEOJSON_ENDPOINT, {
          method: "GET",
        });

        if (!active) {
          return;
        }

        if (
          !data ||
          data.type !== "FeatureCollection" ||
          !Array.isArray(data.features) ||
          data.features.length === 0
        ) {
          throw new Error(
            "Data batas wilayah RW tidak ditemukan atau tidak valid.",
          );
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

            /* Memilih wilayah */

            polygon.on("click", () => {
              if (polygon.psnVisible === false) {
                return;
              }

              setSelectedRW(rw);
            });

            /* Hover wilayah */

            polygon.on("mouseover", () => {
              if (!polygon.psnStyle || polygon.psnVisible === false) {
                return;
              }

              polygon.setStyle({
                weight: Math.max(polygon.psnStyle.weight, 3.5),

                fillOpacity: Math.max(
                  polygon.psnStyle.fillOpacity,
                  MAP_OPACITY.hover,
                ),
              });
            });

            /* Mouse keluar wilayah */

            polygon.on("mouseout", () => {
              if (polygon.psnStyle) {
                polygon.setStyle(polygon.psnStyle);
              }
            });
          },
        }).addTo(map);

        if (!active) {
          map.removeLayer(layer);
          return;
        }

        geoJsonRef.current = layer;

        const wilayah = [...daftarWilayah].sort(
          (a, b) => Number(a) - Number(b),
        );

        if (wilayah.length) {
          setDaftarRW(wilayah);

          setSelectedRW((current) =>
            current && wilayah.includes(current) ? current : wilayah[0],
          );
        } else {
          throw new Error("Tidak ditemukan nomor RW pada data GeoJSON.");
        }

        /* Menyesuaikan tampilan dengan batas wilayah */

        const bounds = layer.getBounds();

        if (!bounds.isValid()) {
          throw new Error("Koordinat batas wilayah RW tidak valid.");
        }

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

        /* Menyimpan posisi awal */

        initialViewRef.current = {
          center: map.getCenter(),

          zoom: map.getZoom(),
        };
      } catch (err) {
        if (active) {
          setError(err.message || "Gagal memuat peta wilayah RW.");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadGeoJSON();

    /* ======================================================
       CLEANUP PETA
    ====================================================== */

    return () => {
      active = false;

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
     UPDATE WARNA POLYGON BERDASARKAN DATA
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
  }, [
    loading,
    selectedRW,
    filterKondisi,
    dataByRW,
    mode,
    metric,
    maxMetric,
    perkembangan,
  ]);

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
    <main className="psn-map-page">
      <div className="psn-map-container">
        {/* Banner halaman */}

        <section className="psn-map-banner">
          <div className="psn-banner-decoration">
            <MapIcon size={240} strokeWidth={0.65} />
          </div>

          <div className="psn-banner-content">
            <h1>Peta Sebaran Kondisi PSN &amp; Angka Bebas Jentik (ABJ)</h1>

            <p>
              Transparansi data pemantauan jentik nyamuk mingguan di seluruh
              wilayah RW Kelurahan Srengseng Sawah. Pilih area RW pada peta
              untuk melihat hasil pemeriksaan.
            </p>
          </div>
        </section>

        {/* Filter periode dan kondisi */}

        <section className="psn-map-toolbar" aria-label="Filter peta sebaran">
          <div className="psn-mode-tabs" aria-label="Mode tampilan">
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

                  setIsDetailOpen(false);
                }}
              >
                {label}
              </button>
            ))}
          </div>

          {perkembangan ? (
            <div className="psn-filter-group psn-history-filters">
              <FilterSelect
                label="Wilayah"
                value={selectedRW ?? "all"}
                onChange={(value) =>
                  setSelectedRW(value === "all" ? null : value)
                }
              >
                <option value="all">Seluruh RW</option>

                {daftarRW.map((rw) => (
                  <option key={rw} value={rw}>
                    {formatRW(rw)}
                  </option>
                ))}
              </FilterSelect>

              <FilterSelect label="Rentang" value={range} onChange={setRange}>
                {[4, 8, 12].map((number) => (
                  <option key={number} value={number}>
                    {number} Minggu Terakhir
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
                  {Object.entries(METRIK).map(([key, value]) => (
                    <option key={key} value={key}>
                      {value}
                    </option>
                  ))}
                </FilterSelect>
              )}

              {range === "custom" && (
                <>
                  <FilterSelect
                    label="Periode Awal"
                    value={awal}
                    onChange={(value) => {
                      setAwal(value);

                      if (value > akhir) {
                        setAkhir(value);
                      }
                    }}
                  >
                    {options.map((key) => (
                      <option key={key} value={key}>
                        {periodLabel(key)}
                      </option>
                    ))}
                  </FilterSelect>

                  <FilterSelect
                    label="Periode Akhir"
                    value={akhir}
                    onChange={(value) => {
                      setAkhir(value);

                      if (value < awal) {
                        setAwal(value);
                      }
                    }}
                  >
                    {options
                      .filter((key) => key >= awal)
                      .map((key) => (
                        <option key={key} value={key}>
                          {periodLabel(key)}
                        </option>
                      ))}
                  </FilterSelect>
                </>
              )}
            </div>
          ) : (
            <div className="psn-filter-group">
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
            <div className="psn-map-legend">
              <span className="psn-legend-item">{METRIK[metric]}: rendah</span>

              {["#d1e9dc", "#a0d5b7", "#65b88c", "#338d61", "#195438"].map(
                (color) => (
                  <span
                    key={color}
                    className="psn-scale"
                    style={{
                      background: color,
                    }}
                  />
                ),
              )}

              <span className="psn-legend-item">
                tinggi ({formatAngka(maxMetric)}) · Abu-abu: belum ada data
              </span>
            </div>
          ) : (
            <div className="psn-map-legend">
              <div className="psn-legend-item psn-text-aman">
                <span className="psn-status-dot" />

                <span>Zona Aman 98–100% ({jumlahKondisi.aman} RW)</span>
              </div>

              <div className="psn-legend-item psn-text-waspada">
                <span className="psn-status-dot" />

                <span>
                  Zona Waspada 95–&lt;98% ({jumlahKondisi.waspada} RW)
                </span>
              </div>

              <div className="psn-legend-item psn-text-rawan">
                <span className="psn-status-dot" />

                <span>Zona Rawan &lt;95% ({jumlahKondisi.rawan} RW)</span>
              </div>

              <div className="psn-legend-item psn-text-kosong">
                <span className="psn-status-dot" />

                <span>Belum ada data ({jumlahKondisi.kosong} RW)</span>
              </div>
            </div>
          )}
        </section>

        {/* Pemberitahuan data */}

        <div className="psn-data-notice" role="status">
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
              className="psn-retry-button"
              onClick={() =>
                perkembangan
                  ? setHistoryRetry((value) => value + 1)
                  : setDataRetry((value) => value + 1)
              }
            >
              Coba Lagi
            </button>
          )}
        </div>

        {/* Layout peta dan sidebar */}

        <div className="psn-map-layout">
          {/* =================================================
              CARD PETA WILAYAH
          ================================================= */}

          <section className="psn-card psn-map-card">
            <div className="psn-map-header">
              <div>
                <h2>Peta Wilayah Kelurahan Srengseng Sawah</h2>

                <p>
                  Klik salah satu wilayah RW untuk melihat ringkasan hasil
                  pemeriksaan.
                </p>
              </div>

              <span className="psn-map-region-count">
                <MapPin size={14} />
                {daftarRW.length} RW
              </span>
            </div>

            {/* Area peta */}

            <div className="psn-map-wrapper">
              <div
                ref={mapContainerRef}
                className="psn-leaflet-map"
                aria-label="Peta wilayah RW Srengseng Sawah"
              />

              {/* Reset posisi peta */}

              <button
                type="button"
                className="psn-map-reset"
                onClick={resetPeta}
                title="Reset posisi peta"
                aria-label="Reset posisi peta"
              >
                <LocateFixed size={20} />
              </button>

              {/* Informasi wilayah */}

              <div className="psn-map-location">
                <MapPin size={13} />
                Kelurahan Srengseng Sawah
              </div>

              {/* Loading */}

              {loading && (
                <div className="psn-map-overlay" role="status">
                  <LoaderCircle size={32} className="psn-loading-icon" />

                  <strong>Memuat peta wilayah...</strong>

                  <p>Mengambil data batas administrasi RW.</p>
                </div>
              )}

              {/* Error */}

              {!loading && error && (
                <div className="psn-map-overlay" role="alert">
                  <AlertCircle size={34} className="psn-text-rawan" />

                  <strong>Peta gagal dimuat</strong>

                  <p>{error}</p>

                  <button
                    type="button"
                    className="psn-retry-button"
                    onClick={() => setReloadKey((value) => value + 1)}
                  >
                    <RefreshCw size={15} />
                    Coba Lagi
                  </button>
                </div>
              )}

              {/* Keterangan bawah peta */}

              {!loading && !error && (
                <div className="psn-map-caption">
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

            <div className="psn-quick-section">
              <h3>Pilih cepat wilayah RW:</h3>

              <div className="psn-quick-list">
                {perkembangan && (
                  <button
                    type="button"
                    className={`psn-quick-button ${
                      !selectedRW ? "psn-quick-active" : ""
                    }`}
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
                      className={`psn-quick-button ${
                        selectedRW === rw ? "psn-quick-active" : ""
                      }`}
                    >
                      {formatRW(rw)}

                      <span
                        className="psn-quick-dot"
                        style={{
                          backgroundColor: status.color,
                        }}
                      />
                    </button>
                  );
                })}

                {!daftarRWTerfilter.length && (
                  <p className="psn-empty-filter">
                    Tidak ada wilayah yang sesuai dengan filter kondisi.
                  </p>
                )}
              </div>
            </div>
          </section>

          {/* =================================================
              SIDEBAR INFORMASI
          ================================================= */}

          <aside className="psn-map-sidebar">
            {/* Detail wilayah terpilih */}

            <section className="psn-card psn-detail-card">
              <div className="psn-detail-header">
                <span className="psn-eyebrow">DETAIL WILAYAH TERPILIH</span>

                {selectedRW && (
                  <span
                    className={`psn-condition psn-condition-${statusTerpilih.className}`}
                  >
                    {statusTerpilih.label}
                  </span>
                )}
              </div>

              {selectedRW ? (
                <>
                  <h2>Detail Wilayah {formatRW(selectedRW)}</h2>

                  <p className="psn-detail-subtitle">
                    Kelurahan Srengseng Sawah
                  </p>

                  <div className="psn-detail-grid">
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
                      label="Kontener Diperiksa"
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
                      className="psn-detail-button"
                      onClick={() => setIsDetailOpen(true)}
                    >
                      Lihat Detail Pemeriksaan
                      <ArrowRight size={16} />
                    </button>
                  ) : (
                    <p className="psn-no-data">
                      {perkembangan && dataTerpilih
                        ? "Ringkasan akumulasi periode terpilih."
                        : "Belum ada data pemeriksaan untuk wilayah dan periode ini."}
                    </p>
                  )}
                </>
              ) : (
                <div className="psn-unselected">
                  <MapPin size={30} />

                  <strong>Pilih Wilayah RW</strong>

                  <p>
                    Pilih wilayah pada peta untuk menampilkan hasil pemantauan.
                  </p>
                </div>
              )}
            </section>

            {/* Ringkasan pemantauan kelurahan */}

            <section className="psn-card psn-summary-card">
              <div className="psn-summary-header">
                <h2>Ringkasan Kelurahan</h2>

                <p>{periodeLabel}</p>
              </div>

              <div className="psn-summary-grid">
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
                  label="Kontener Diperiksa"
                  value={formatAngka(ringkasan.totalKontener)}
                />
              </div>

              {/* Capaian ABJ */}

              <div
                className={`psn-target-card ${
                  ringkasan.abj === null
                    ? "psn-target-empty"
                    : targetTercapai
                      ? "psn-target-success"
                      : "psn-target-warning"
                }`}
              >
                <div className="psn-target-heading">
                  <h3>
                    <Target size={16} />
                    Capaian vs Target ABJ
                  </h3>
                </div>

                <div className="psn-target-value">
                  <strong>{formatPersen(ringkasan.abj)}</strong>

                  <span>/ {TARGET_ABJ}%</span>
                </div>

                <div
                  className="psn-progress-track"
                  role="progressbar"
                  aria-label="Capaian Angka Bebas Jentik"
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={ringkasan.abj ?? undefined}
                >
                  <div
                    className="psn-progress-fill"
                    style={{
                      width: `${Math.min(
                        100,
                        Math.max(0, ringkasan.abj ?? 0),
                      )}%`,
                    }}
                  />

                  <div
                    className="psn-progress-target"
                    style={{
                      left: `${TARGET_ABJ}%`,
                    }}
                  />
                </div>

                <p className="psn-target-description">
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

        {/* =================================================
            GRAFIK PERKEMBANGAN
        ================================================= */}

        {perkembangan && (
          <section className="psn-card psn-history-card">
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
                (row) => row[mode === "abj" ? "abj" : metric] != null,
              ) ? (
              <p>Belum tersedia data pada rentang ini.</p>
            ) : (
              <div className="psn-history-chart">
                <ResponsiveContainer width="100%" height="100%">
                  {mode === "abj" ? (
                    <LineChart data={chartRows}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} />

                      <XAxis dataKey="key" tick={{ fontSize: 11 }} />

                      <YAxis
                        domain={[0, 100]}
                        tickFormatter={(value) => `${value}%`}
                      />

                      <Tooltip
                        labelFormatter={periodLabel}
                        formatter={(value) => [formatPersen(value), "ABJ"]}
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
                        formatter={(value) => [
                          formatAngka(value),
                          METRIK[metric],
                        ]}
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

            {/* Tabel riwayat */}

            {periods.length > 0 && (
              <div className="psn-history-table">
                <table>
                  <thead>
                    <tr>
                      <th>Periode Jumat–Kamis</th>

                      <th>{mode === "abj" ? "ABJ" : METRIK[metric]}</th>
                    </tr>
                  </thead>

                  <tbody>
                    {[...chartRows].reverse().map((row) => (
                      <tr key={row.key}>
                        <td>{row.label}</td>

                        <td>
                          {mode === "abj"
                            ? formatPersen(row.abj)
                            : formatAngka(row[metric])}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        )}

        {/* Informasi tambahan */}

        <section className="psn-information-card">
          <div className="psn-information-icon">
            <Info size={22} strokeWidth={1.8} />
          </div>

          <div className="psn-information-content">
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

      {/* Modal detail pemeriksaan */}

      <DetailPemeriksaan
        open={isDetailOpen}
        onClose={() => setIsDetailOpen(false)}
        data={dataTerpilih}
        rw={selectedRW}
      />
    </main>
  );
}
