import { useEffect, useId, useMemo, useState } from "react";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  ReferenceLine,
  LabelList,
} from "recharts";

import {
  House,
  Bug,
  Trash2,
  MapPin,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Info,
  LoaderCircle,
  RefreshCw,
} from "lucide-react";

import SectionTitle from "./SectionTitle";
import { apiRequest } from "../../../services/api";

const TARGET_ABJ = 95;
const TOTAL_RW = 19;
const REFRESH_INTERVAL = 30000;

const FILTER_OPTIONS = [
  { value: "4", label: "4 Minggu Terakhir" },
  { value: "8", label: "8 Minggu Terakhir" },
  { value: "12", label: "12 Minggu Terakhir" },
  { value: "custom", label: "Kustom Periode" },
];

const SUMMARY_ITEMS = [
  {
    icon: House,
    label: "Total Lokasi Dikunjungi",
    field: "jumlah_dikunjungi_seluruhnya",
    color: "yellow",
  },
  {
    icon: Bug,
    label: "Total Temuan Jentik",
    field: "jumlah_jentik_seluruhnya",
    color: "red",
  },
  {
    icon: Trash2,
    label: "Kontainer Diperiksa",
    field: "jumlah_kontainer_diperiksa",
    color: "blue",
  },
  {
    icon: MapPin,
    label: "Jumlah RT Diperiksa",
    field: "jumlah_rt_diperiksa",
    color: "green",
  },
];

const NUMBER_FORMAT = new Intl.NumberFormat("id-ID");

const PERCENT_FORMAT = new Intl.NumberFormat("id-ID", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const DATE_FORMAT = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const SHORT_DATE_FORMAT = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});

function toNumber(value) {
  if (value === null || value === undefined || String(value).trim() === "") {
    return null;
  }

  const number = Number(value);

  return Number.isFinite(number) && number >= 0 ? number : null;
}

function toABJ(value) {
  const number = toNumber(value);

  return number !== null && number <= 100 ? number : null;
}

function formatNumber(value) {
  const number = toNumber(value);

  return number === null ? "—" : NUMBER_FORMAT.format(number);
}

function formatPercent(value) {
  const number = toABJ(value);

  return number === null ? "—" : `${PERCENT_FORMAT.format(number)}%`;
}

function parseDate(value) {
  if (!value) return null;

  const date = new Date(`${value}T00:00:00Z`);

  return Number.isNaN(date.getTime()) ? null : date;
}

function addDays(value, days) {
  const date = parseDate(value);

  if (!date) return null;

  date.setUTCDate(date.getUTCDate() + days);

  return date.toISOString().slice(0, 10);
}

function getActiveFriday() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const values = Object.fromEntries(
    parts.map(({ type, value }) => [type, value]),
  );

  const date = new Date(
    Date.UTC(Number(values.year), Number(values.month) - 1, Number(values.day)),
  );

  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 2) % 7));

  return date.toISOString().slice(0, 10);
}

function formatDate(value) {
  const date = parseDate(value);

  return date ? DATE_FORMAT.format(date) : "—";
}

function formatShortDate(value) {
  const date = parseDate(value);

  return date ? SHORT_DATE_FORMAT.format(date) : "—";
}

function formatPeriod(start, end) {
  const first = parseDate(start);
  const last = parseDate(end);

  if (!first || !last) return "—";

  const sameYear = first.getUTCFullYear() === last.getUTCFullYear();

  const sameMonth = sameYear && first.getUTCMonth() === last.getUTCMonth();

  if (sameMonth) {
    return `${first.getUTCDate()}–${formatDate(end)}`;
  }

  if (sameYear) {
    return `${new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "long",
      timeZone: "UTC",
    }).format(first)} – ${formatDate(end)}`;
  }

  return `${formatDate(start)} – ${formatDate(end)}`;
}

function normalizePeriod(item) {
  const mulai = item.periode_mulai;
  const akhir = item.periode_akhir || addDays(mulai, 6);

  const date = parseDate(mulai);

  if (!date || date.getUTCDay() !== 5 || !akhir) {
    return null;
  }

  return {
    mulai,
    akhir,
    label: formatPeriod(mulai, akhir),
    tanggal: formatShortDate(mulai),
    abj: toABJ(item.rata_rata_abj),
    jumlah_rw_valid: toNumber(item.jumlah_rw_valid) ?? 0,

    jumlah_dikunjungi_seluruhnya: toNumber(item.jumlah_dikunjungi_seluruhnya),

    jumlah_jentik_seluruhnya: toNumber(item.jumlah_jentik_seluruhnya),

    jumlah_kontainer_diperiksa: toNumber(item.jumlah_kontainer_diperiksa),

    jumlah_rt_diperiksa: toNumber(item.jumlah_rt_diperiksa),
  };
}

function createEmptyPeriod(mulai) {
  const akhir = addDays(mulai, 6);

  return {
    mulai,
    akhir,
    label: formatPeriod(mulai, akhir),
    tanggal: formatShortDate(mulai),
    abj: null,
    jumlah_rw_valid: 0,
    jumlah_dikunjungi_seluruhnya: null,
    jumlah_jentik_seluruhnya: null,
    jumlah_kontainer_diperiksa: null,
    jumlah_rt_diperiksa: null,
  };
}

function getAverageABJ(data) {
  const values = data.map((item) => item.abj).filter((value) => value !== null);

  if (!values.length) return null;

  return values.reduce((total, value) => total + value, 0) / values.length;
}

function getTotal(data, field) {
  const values = data
    .map((item) => toNumber(item[field]))
    .filter((value) => value !== null);

  if (!values.length) return null;

  return values.reduce((total, value) => total + value, 0);
}

function ChartTooltip({ active, payload, totalRw }) {
  if (!active || !payload?.length) return null;

  const item = payload[0]?.payload;

  if (!item) return null;

  return (
    <div className="abj-tooltip">
      <strong>{item.label}</strong>

      <div className="abj-tooltip-row">
        <span>Rata-rata ABJ</span>
        <b>{formatPercent(item.abj)}</b>
      </div>

      <div className="abj-tooltip-row">
        <span>Target ABJ</span>
        <b>{TARGET_ABJ}%</b>
      </div>

      <div className="abj-tooltip-row">
        <span>Cakupan ABJ valid</span>
        <b>
          {item.jumlah_rw_valid}/{totalRw} RW
        </b>
      </div>
    </div>
  );
}

export default function Progress() {
  const gradientId = useId().replace(/:/g, "");

  const [filter, setFilter] = useState("4");
  const [rw, setRw] = useState("all");
  const [selectedPeriod, setSelectedPeriod] = useState(null);
  const [loadedRw, setLoadedRw] = useState(null);
  const totalRw = rw === "all" ? TOTAL_RW : 1;
  const wilayah = rw === "all" ? "Seluruh RW" : `RW ${rw}`;

  const [periodeAwal, setPeriodeAwal] = useState("");
  const [periodeAkhir, setPeriodeAkhir] = useState("");

  const [periodeAktif, setPeriodeAktif] = useState(getActiveFriday);

  const [storedPeriods, setPeriods] = useState([]);
  const periods = useMemo(
    () => (loadedRw === rw ? storedPeriods : []),
    [loadedRw, rw, storedPeriods],
  );

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    const updatePeriod = () => {
      setPeriodeAktif(getActiveFriday());
    };

    const timer = window.setInterval(updatePeriod, 1000);

    window.addEventListener("focus", updatePeriod);

    document.addEventListener("visibilitychange", updatePeriod);

    return () => {
      window.clearInterval(timer);

      window.removeEventListener("focus", updatePeriod);

      document.removeEventListener("visibilitychange", updatePeriod);
    };
  }, []);

  useEffect(() => {
    let active = true;
    let busy = false;

    const loadData = async () => {
      if (busy || !active) return;

      busy = true;

      try {
        const result = await apiRequest(
          `/api/laporan-psn/publik/perkembangan${rw === "all" ? "" : `?rw=${encodeURIComponent(rw)}`}`,
          {
            method: "GET",
          },
        );

        if (!result?.success || !Array.isArray(result.data)) {
          throw new Error("Format data perkembangan ABJ tidak sesuai.");
        }

        const normalized = result.data
          .map(normalizePeriod)
          .filter(Boolean)
          .filter((item) => item.mulai <= periodeAktif);

        const uniquePeriods = [
          ...new Map(normalized.map((item) => [item.mulai, item])).values(),
        ].sort((a, b) => a.mulai.localeCompare(b.mulai));

        if (!active) return;

        setPeriods(uniquePeriods);
        setLoadedRw(rw);
        setError("");
      } catch (err) {
        if (!active) return;

        setError(err?.message || "Gagal mengambil data perkembangan ABJ.");
      } finally {
        busy = false;

        if (active) {
          setLoading(false);
        }
      }
    };

    const refreshOnFocus = () => {
      if (
        document.visibilityState === "visible" &&
        getActiveFriday() === periodeAktif
      ) {
        loadData();
      }
    };

    setLoading(true);
    setError("");

    loadData();

    const timer = window.setInterval(loadData, REFRESH_INTERVAL);

    window.addEventListener("focus", refreshOnFocus);

    document.addEventListener("visibilitychange", refreshOnFocus);

    return () => {
      active = false;

      window.clearInterval(timer);

      window.removeEventListener("focus", refreshOnFocus);

      document.removeEventListener("visibilitychange", refreshOnFocus);
    };
  }, [periodeAktif, retryKey, rw]);

  const availablePeriods = useMemo(
    () =>
      periods.filter(
        (item) =>
          item.jumlah_rw_valid > 0 ||
          item.jumlah_dikunjungi_seluruhnya !== null ||
          item.jumlah_rt_diperiksa !== null ||
          item.jumlah_jentik_seluruhnya !== null ||
          item.jumlah_kontainer_diperiksa !== null,
      ),
    [periods],
  );

  useEffect(() => {
    if (!availablePeriods.length) return;

    const latest = availablePeriods[availablePeriods.length - 1].mulai;

    const first =
      availablePeriods[Math.max(0, availablePeriods.length - 4)].mulai;

    setPeriodeAwal((previous) =>
      availablePeriods.some((item) => item.mulai === previous)
        ? previous
        : first,
    );

    setPeriodeAkhir((previous) =>
      availablePeriods.some((item) => item.mulai === previous)
        ? previous
        : latest,
    );
  }, [availablePeriods]);

  const range = useMemo(() => {
    if (filter === "custom") {
      if (!periodeAwal || !periodeAkhir || periodeAwal > periodeAkhir) {
        return null;
      }

      return {
        mulai: periodeAwal,
        akhir: periodeAkhir,
      };
    }

    const weeks = Number(filter);

    return {
      mulai: addDays(periodeAktif, -(weeks - 1) * 7),
      akhir: periodeAktif,
    };
  }, [filter, periodeAwal, periodeAkhir, periodeAktif]);

  const chartData = useMemo(() => {
    if (!range) return [];

    const periodMap = new Map(periods.map((item) => [item.mulai, item]));

    const result = [];

    let current = range.mulai;

    while (current && current <= range.akhir) {
      result.push(periodMap.get(current) || createEmptyPeriod(current));

      current = addDays(current, 7);
    }

    return result;
  }, [periods, range]);

  const rataRataABJ = useMemo(() => getAverageABJ(chartData), [chartData]);

  const selected = chartData.find(
    (item) => item.mulai === selectedPeriod && item.abj !== null,
  );
  const summaryData = useMemo(
    () => (selected ? [selected] : chartData),
    [selected, chartData],
  );
  const summaryABJ = getAverageABJ(summaryData);
  const summaryHasABJ = summaryABJ !== null;
  const summary = useMemo(
    () =>
      Object.fromEntries(
        SUMMARY_ITEMS.map(({ field }) => [field, getTotal(summaryData, field)]),
      ),
    [summaryData],
  );

  const jumlahPeriodeValid = chartData.filter(
    (item) => item.abj !== null,
  ).length;

  const hasABJ = rataRataABJ !== null;

  const targetTercapai = summaryHasABJ && summaryABJ >= TARGET_ABJ;

  const progressWidth = summaryHasABJ
    ? Math.min((summaryABJ / TARGET_ABJ) * 100, 100)
    : 0;

  const yAxisMin = useMemo(() => {
    const values = chartData
      .map((item) => item.abj)
      .filter((value) => value !== null);

    if (!values.length) return 70;

    const minimum = Math.min(...values);

    return Math.max(0, Math.min(70, Math.floor((minimum - 5) / 10) * 10));
  }, [chartData]);

  const yAxisTicks = useMemo(() => {
    const step = yAxisMin >= 60 ? 10 : 20;
    const ticks = [];

    for (let value = yAxisMin; value < 100; value += step) {
      ticks.push(value);
    }

    ticks.push(100);

    return ticks;
  }, [yAxisMin]);

  const rangeLabel = range
    ? formatPeriod(range.mulai, addDays(range.akhir, 6))
    : "Pilih rentang periode";

  const summaryTitle = selected ? "Ringkasan Periode" : "Ringkasan Pemeriksaan";
  const summaryLabel = selected ? selected.label : rangeLabel;
  const summaryPartial = summaryData.some(
    (item) => item.abj !== null && item.jumlah_rw_valid < totalRw,
  );
  const togglePeriod = (mulai) =>
    setSelectedPeriod((previous) => (previous === mulai ? null : mulai));

  const activePeriodData = chartData.find(
    (item) => item.mulai === periodeAktif,
  );

  const hasPartialCoverage = chartData.some(
    (item) => item.abj !== null && item.jumlah_rw_valid < totalRw,
  );

  const handleFilterChange = (event) => {
    setSelectedPeriod(null);
    setFilter(event.target.value);
  };

  const handleStartChange = (event) => {
    const value = event.target.value;

    setSelectedPeriod(null);
    setPeriodeAwal(value);

    if (!periodeAkhir || value > periodeAkhir) {
      setPeriodeAkhir(value);
    }
  };

  const handleEndChange = (event) => {
    setSelectedPeriod(null);
    setPeriodeAkhir(event.target.value);
  };

  const handleRetry = () => {
    setRetryKey((previous) => previous + 1);
  };

  return (
    <section className="section" id="perkembangan">
      <SectionTitle
        title="Perkembangan Angka Bebas Jentik (ABJ)"
        subtitle="Informasi tren hasil pemeriksaan jentik sebagai gambaran kondisi wilayah."
      />

      <div className="progress-grid">
        <div className="chart-card">
          <div className="chart-heading">
            <div className="abj-heading-info">
              <span className="abj-heading-label">
                Rata-rata ABJ · {wilayah}
              </span>

              <strong className="big-number">
                {loading && !periods.length ? "—" : formatPercent(rataRataABJ)}
              </strong>

              <small>{rangeLabel}</small>
            </div>

            <div className="abj-toolbar">
              <div className="abj-filter-wrapper">
                <select
                  className="period-btn"
                  aria-label="Wilayah RW"
                  value={rw}
                  onChange={(event) => {
                    setSelectedPeriod(null);
                    setPeriodeAwal("");
                    setPeriodeAkhir("");
                    setLoading(true);
                    setError("");
                    setRw(event.target.value);
                  }}
                >
                  <option value="all">Seluruh RW</option>
                  {Array.from({ length: TOTAL_RW }, (_, index) =>
                    String(index + 1).padStart(2, "0"),
                  ).map((value) => (
                    <option key={value} value={value}>
                      RW {value}
                    </option>
                  ))}
                </select>
                <ChevronDown className="abj-select-icon" aria-hidden="true" />
              </div>
              <div className="abj-filter-wrapper">
                <select
                  className="period-btn"
                  value={filter}
                  onChange={handleFilterChange}
                  aria-label="Filter rentang periode ABJ"
                >
                  {FILTER_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </select>

                <ChevronDown
                  className="abj-select-icon"
                  size={15}
                  aria-hidden="true"
                />
              </div>

              {filter === "custom" && (
                <div className="abj-custom-filter">
                  <div className="abj-filter-field">
                    <label htmlFor="abj-periode-awal">Periode Awal</label>

                    <div className="abj-filter-wrapper">
                      <select
                        id="abj-periode-awal"
                        value={periodeAwal}
                        onChange={handleStartChange}
                        disabled={!availablePeriods.length}
                      >
                        {!availablePeriods.length && (
                          <option value="">Belum ada periode</option>
                        )}

                        {availablePeriods.map((item) => (
                          <option key={item.mulai} value={item.mulai}>
                            {item.label}
                          </option>
                        ))}
                      </select>

                      <ChevronDown
                        className="abj-select-icon"
                        size={15}
                        aria-hidden="true"
                      />
                    </div>
                  </div>

                  <div className="abj-filter-field">
                    <label htmlFor="abj-periode-akhir">Periode Akhir</label>

                    <div className="abj-filter-wrapper">
                      <select
                        id="abj-periode-akhir"
                        value={periodeAkhir}
                        onChange={handleEndChange}
                        disabled={!availablePeriods.length}
                      >
                        {!availablePeriods.length && (
                          <option value="">Belum ada periode</option>
                        )}

                        {availablePeriods
                          .filter((item) => item.mulai >= periodeAwal)
                          .map((item) => (
                            <option key={item.mulai} value={item.mulai}>
                              {item.label}
                            </option>
                          ))}
                      </select>

                      <ChevronDown
                        className="abj-select-icon"
                        size={15}
                        aria-hidden="true"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="chart-wrap" aria-busy={loading}>
            {loading && !periods.length ? (
              <div className="abj-chart-state">
                <LoaderCircle size={30} className="abj-loading-icon" />

                <strong>Memuat data ABJ...</strong>

                <p>Sedang mengambil hasil pemeriksaan PSN.</p>
              </div>
            ) : error && !periods.length ? (
              <div className="abj-chart-state abj-chart-error">
                <AlertTriangle size={30} />

                <strong>Gagal memuat data</strong>

                <p>{error}</p>

                <button
                  type="button"
                  className="abj-retry-button"
                  onClick={handleRetry}
                >
                  <RefreshCw size={15} />
                  Coba Lagi
                </button>
              </div>
            ) : !hasABJ ? (
              <div className="abj-chart-state">
                <Info size={30} />

                <strong>Belum Ada Data ABJ</strong>

                <p>
                  Belum tersedia nilai ABJ valid pada rentang periode yang
                  dipilih.
                </p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={chartData}
                  margin={{
                    top: 26,
                    right: 22,
                    left: 0,
                    bottom: 5,
                  }}
                >
                  <defs>
                    <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                      <stop
                        offset="0%"
                        stopColor="#20b96b"
                        stopOpacity={0.25}
                      />

                      <stop
                        offset="100%"
                        stopColor="#20b96b"
                        stopOpacity={0.02}
                      />
                    </linearGradient>
                  </defs>

                  <CartesianGrid vertical={false} stroke="#dce9e4" />

                  <XAxis
                    dataKey="tanggal"
                    tick={{
                      fontSize: 11,
                      fill: "#52665e",
                    }}
                    axisLine={false}
                    tickLine={false}
                    tickMargin={10}
                    minTickGap={20}
                    interval="preserveStartEnd"
                  />

                  <YAxis
                    width={44}
                    domain={[yAxisMin, 100]}
                    ticks={yAxisTicks}
                    tickFormatter={(value) => `${value}%`}
                    tick={{
                      fontSize: 11,
                      fill: "#52665e",
                    }}
                    axisLine={false}
                    tickLine={false}
                  />

                  <Tooltip
                    content={<ChartTooltip totalRw={totalRw} />}
                    cursor={{
                      stroke: "#b8d8c7",
                      strokeDasharray: "4 4",
                    }}
                  />

                  <ReferenceLine
                    y={TARGET_ABJ}
                    stroke="#e5a63a"
                    strokeWidth={1.5}
                    strokeDasharray="5 5"
                  />

                  <Area
                    type="monotone"
                    dataKey="abj"
                    name="Rata-rata ABJ"
                    stroke="#20b96b"
                    fill={`url(#${gradientId})`}
                    strokeWidth={3}
                    connectNulls={false}
                    isAnimationActive={false}
                    dot={(props) => {
                      const { cx, cy, payload } = props;
                      if (
                        payload?.abj == null ||
                        !Number.isFinite(cx) ||
                        !Number.isFinite(cy)
                      )
                        return null;
                      const chosen = selected?.mulai === payload.mulai;
                      return (
                        <g
                          key={payload.mulai}
                          className="abj-point"
                          role="button"
                          tabIndex={0}
                          aria-label={`${payload.label}, ABJ ${formatPercent(payload.abj)}`}
                          aria-pressed={chosen}
                          onClick={(event) => {
                            event.stopPropagation();
                            togglePeriod(payload.mulai);
                          }}
                          onKeyDown={(event) => {
                            if (event.key === "Enter" || event.key === " ") {
                              event.preventDefault();
                              togglePeriod(payload.mulai);
                            }
                          }}
                        >
                          <circle cx={cx} cy={cy} r={12} fill="transparent" />
                          <circle
                            cx={cx}
                            cy={cy}
                            r={chosen ? 6 : 4}
                            fill={chosen ? "#168b46" : "#fff"}
                            stroke="#20b96b"
                            strokeWidth={2.5}
                          />
                        </g>
                      );
                    }}
                    activeDot={false}
                  >
                    {chartData.length <= 8 && (
                      <LabelList
                        dataKey="abj"
                        position="top"
                        offset={8}
                        formatter={(value) =>
                          value === null ? "" : formatPercent(value)
                        }
                        fontSize={10}
                        fill="#52665e"
                      />
                    )}
                  </Area>
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>

          <div className="chart-legend">
            <span>
              <i className="dot green-dot" />
              ABJ
            </span>

            <span>
              <i className="dash" />
              Target ({TARGET_ABJ}%)
            </span>
          </div>

          <div className="abj-chart-note">
            <Info size={15} />

            <div>
              <span>
                ABJ dihitung berdasarkan rata-rata RW yang memiliki nilai ABJ
                valid.
              </span>

              {hasABJ && (
                <span>
                  Data tersedia pada {jumlahPeriodeValid} dari{" "}
                  {chartData.length} periode.
                </span>
              )}

              {activePeriodData && (
                <span>
                  Cakupan ABJ periode aktif: {activePeriodData.jumlah_rw_valid}{" "}
                  dari {totalRw} RW.
                </span>
              )}

              {rw === "all" && hasPartialCoverage && (
                <span>Beberapa periode belum mencakup seluruh RW.</span>
              )}
            </div>
          </div>

          {error && periods.length > 0 && (
            <div className="abj-refresh-warning">
              <AlertTriangle size={15} />

              <span>
                Pembaruan data gagal. Menampilkan data terakhir yang berhasil
                dimuat.
              </span>

              <button type="button" onClick={handleRetry}>
                Coba lagi
              </button>
            </div>
          )}
        </div>

        <div className="summary-card">
          <div className="abj-summary-heading">
            <h3>{summaryTitle}</h3>

            <small>
              {wilayah} · {summaryLabel}
            </small>
            <button
              type="button"
              className="abj-reset"
              disabled={!selected}
              onClick={() => setSelectedPeriod(null)}
            >
              Semua Periode
            </button>
          </div>

          <div className="abj-summary-list">
            {SUMMARY_ITEMS.map(({ icon: Icon, label, field, color }) => (
              <div className="summary-item" key={field}>
                <span className={`stat-icon ${color}`}>
                  <Icon size={21} />
                </span>

                <div className="abj-summary-value">
                  <small>{label}</small>

                  <b>
                    {loading && !periods.length
                      ? "—"
                      : formatNumber(summary[field])}
                  </b>
                </div>
              </div>
            ))}
          </div>

          <div className="abj-target-section">
            <div className="progress-label">
              <span>Capaian vs Target</span>

              <b>
                {formatPercent(summaryABJ)} / {TARGET_ABJ}%
              </b>
            </div>

            <div
              className="progress-track"
              role="progressbar"
              aria-label="Capaian terhadap target ABJ"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={
                summaryHasABJ ? Number(progressWidth.toFixed(2)) : undefined
              }
              aria-valuetext={
                summaryHasABJ
                  ? `${formatPercent(summaryABJ)} dari target ${TARGET_ABJ}%`
                  : "Belum ada data"
              }
            >
              <i
                style={{
                  width: `${progressWidth}%`,
                }}
              />
            </div>

            {!summaryHasABJ ? (
              <p className="hint hint-empty">
                <Info size={16} />

                <span>
                  Belum tersedia nilai ABJ valid pada periode terpilih.
                </span>
              </p>
            ) : targetTercapai ? (
              <p className="hint hint-success">
                <CheckCircle2 size={16} />

                <span>
                  Rata-rata ABJ telah mencapai target
                  {summaryPartial ? " berdasarkan data RW yang tersedia." : "."}
                </span>
              </p>
            ) : (
              <p className="hint hint-warning">
                <AlertTriangle size={16} />

                <span>ABJ masih perlu ditingkatkan untuk mencapai target.</span>
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
