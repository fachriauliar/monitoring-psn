import { useEffect, useMemo, useState } from "react";
import {
  ShieldCheck,
  Home,
  MapPin,
  Hash,
  RefreshCw,
  Download,
  LayoutDashboard,
} from "lucide-react";
import {
  ResponsiveContainer,
  LineChart,
  Line,
  LabelList,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  Legend,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { apiRequest } from "../../services/api";
import "../../assets/styles/AdminDashboard.css";

const TARGET_ABJ = 95;
const API_LAPORAN = "/api/laporan-psn";

const kategori = [
  ["Rumah tangga", "rumah_tangga"],
  ["Perkantoran", "perkantoran"],
  ["Pendidikan", "pendidikan"],
  ["Tempat umum", "tempat_umum"],
  ["Olahraga", "tempat_olahraga"],
  ["TPM", "tpm"],
  ["Kesehatan", "kesehatan"],
];
const warna = [
  "#145c35",
  "#2e9360",
  "#83c8a0",
  "#edb83f",
  "#bd292e",
  "#4788bb",
  "#8666b1",
];
const angka = angkaPublik;
const jumlah = (rows, field) =>
  rows.reduce((a, r) => a + (angka(r[field]) ?? 0), 0);
const format = (v) =>
  v == null
    ? "—"
    : new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(v);
const tanggal = (d) => d.toISOString().slice(0, 10);
const geser = (d, n) => {
  const x = new Date(d);
  x.setUTCDate(x.getUTCDate() + n);
  return x;
};
const rw = (r) =>
  String(Number(String(r.nomor_rw ?? r.rw ?? "").replace(/^RW\s*/i, "")) || "");
function extract(response) {
  for (const v of [
    response,
    response?.data,
    response?.data?.data,
    response?.data?.laporan,
    response?.laporan,
    response?.users,
    response?.data?.users,
  ])
    if (Array.isArray(v)) return v;
  throw new Error("Format respons API tidak dikenali.");
}
function tanggalPublik(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  if (value instanceof Date) {
    return getTimestampDateKey(value);
  }

  const text = String(value)
    .trim()
    .toLowerCase()
    .replace(
      /^(senin|selasa|rabu|kamis|jumat|jum'at|sabtu|minggu|ahad)[,\s]+/i,
      "",
    );

  const daftarBulan = {
    januari: 1,
    jan: 1,
    februari: 2,
    feb: 2,
    maret: 3,
    mar: 3,
    april: 4,
    apr: 4,
    mei: 5,
    juni: 6,
    jun: 6,
    juli: 7,
    jul: 7,
    agustus: 8,
    agu: 8,
    ags: 8,
    september: 9,
    sep: 9,
    oktober: 10,
    okt: 10,
    november: 11,
    nov: 11,
    desember: 12,
    des: 12,
  };

  let year;
  let month;
  let day;

  const iso = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:$|[ t])/);

  const numeric = text.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})(?:$|\s)/);

  const written = text.match(/^(\d{1,2})\s+([a-z]+)\s+(\d{4})$/);

  if (iso) {
    year = Number(iso[1]);
    month = Number(iso[2]);
    day = Number(iso[3]);
  } else if (numeric) {
    const first = Number(numeric[1]);
    const second = Number(numeric[2]);

    year = Number(numeric[3]);

    if (first > 12) {
      day = first;
      month = second;
    } else {
      month = first;
      day = second;
    }
  } else if (written) {
    day = Number(written[1]);
    month = daftarBulan[written[2]];
    year = Number(written[3]);
  } else {
    return null;
  }

  if (
    !Number.isInteger(year) ||
    !Number.isInteger(month) ||
    !Number.isInteger(day) ||
    year < 2000 ||
    year > 2100 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }

  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  return date.toISOString().slice(0, 10);
}

function angkaPublik(value) {
  if (value === null || value === undefined || String(value).trim() === "") {
    return null;
  }

  const number = Number(value);

  if (!Number.isFinite(number) || number < 0) {
    return null;
  }

  return number;
}

function abjPublik(value) {
  const number = angkaPublik(value);

  if (number === null || number > 100) {
    return null;
  }

  return number;
}

function hitungAbjPublik(laporan) {
  if (!Array.isArray(laporan) || laporan.length === 0) {
    return null;
  }

  // Jika hanya ada satu laporan, gunakan ABJ asli.
  if (laporan.length === 1) {
    return abjPublik(laporan[0].abj_persen);
  }

  let totalBobot = 0;
  let totalAbjTertimbang = 0;

  const daftarAbj = [];

  for (const item of laporan) {
    const abj = abjPublik(item.abj_persen);

    const bobot = angkaPublik(item.jumlah_dikunjungi_seluruhnya);

    // Jangan menghasilkan ABJ gabungan yang
    // seolah-olah lengkap jika laporan tidak lengkap.
    if (abj === null) {
      return null;
    }

    daftarAbj.push(abj);

    if (bobot !== null && bobot > 0) {
      totalBobot += bobot;
      totalAbjTertimbang += abj * bobot;
    }
  }

  const semuaMemilikiBobot = laporan.every((item) => {
    const bobot = angkaPublik(item.jumlah_dikunjungi_seluruhnya);

    return bobot !== null && bobot > 0;
  });

  if (semuaMemilikiBobot && totalBobot > 0) {
    return totalAbjTertimbang / totalBobot;
  }

  // Jika seluruh laporan tidak memiliki bobot,
  // gunakan rata-rata ABJ yang tersedia.
  if (totalBobot === 0 && daftarAbj.length > 0) {
    return daftarAbj.reduce((total, abj) => total + abj, 0) / daftarAbj.length;
  }

  // Sebagian laporan memiliki bobot dan sebagian tidak.
  // Hindari menghasilkan rata-rata tertimbang yang keliru.
  return null;
}

function getTimestampDateKey(value) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(value);
  const get = (t) => parts.find((p) => p.type === t).value;
  return `${get("year")}-${get("month")}-${get("day")}`;
}
function minggu(key, pemeriksaan = false) {
  const d = new Date(key + "T00:00:00Z");
  return tanggal(
    geser(
      d,
      pemeriksaan && d.getUTCDay() === 4 ? 1 : -((d.getUTCDay() + 2) % 7),
    ),
  );
}
function rata(rows) {
  const groups = new Map();
  for (const r of rows) {
    const key = `${minggu(tanggalPublik(r.tanggal_pelaksanaan), true)}:${rw(r)}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(r);
  }
  const values = [...groups.values()]
    .map(hitungAbjPublik)
    .filter((v) => v !== null);
  return values.length
    ? values.reduce((a, b) => a + b, 0) / values.length
    : null;
}
function rentang(periode, today) {
  const now = new Date(today + "T00:00:00Z");
  const active = new Date(minggu(today) + "T00:00:00Z");
  const y = now.getUTCFullYear(),
    m = now.getUTCMonth();
  if (periode === "Bulan Lalu" || periode === "Bulan Ini") {
    const month = periode === "Bulan Lalu" ? m - 1 : m;
    const first = new Date(Date.UTC(y, month, 1));
    const last = new Date(Date.UTC(y, month + 1, 0));
    const start = geser(first, (5 - first.getUTCDay() + 7) % 7);
    const end = minggu(tanggal(last < active ? last : active));
    return [tanggal(start), tanggal(geser(new Date(end + "T00:00:00Z"), 6))];
  }
  return [
    tanggal(geser(active, periode === "1 Minggu Terakhir" ? 0 : -21)),
    tanggal(geser(active, 6)),
  ];
}

function AdminDashboard() {
  const [periode, setPeriode] = useState("4 Minggu Terakhir");
  const [wilayah, setWilayah] = useState("Semua RW");
  const [laporan, setLaporan] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    apiRequest(API_LAPORAN)
      .then(extract)
      .then((result) => {
        if (active) setLaporan(result);
      })
      .catch((err) => {
        if (active) {
          setLaporan([]);
          setError(err.message || "Gagal memuat laporan.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refresh]);
  const today = getTimestampDateKey(new Date());
  const [awal, akhir] = rentang(periode, today);
  const labelPeriode = `${awal} – ${akhir}${wilayah === "Semua RW" ? "" : ` | ${wilayah}`}`;
  const rows = useMemo(
    () =>
      laporan.filter((r) => {
        const d = tanggalPublik(r.tanggal_pelaksanaan);
        if (!d || d > today || !rw(r)) return false;
        const key = minggu(d, true);
        return (
          String(r.status_validasi).trim().toLowerCase() === "valid" &&
          key >= awal &&
          key <= akhir &&
          key <= minggu(today) &&
          (wilayah === "Semua RW" || rw(r) === String(Number(wilayah.slice(3))))
        );
      }),
    [laporan, awal, akhir, wilayah, today],
  );
  const data = useMemo(() => {
    const groups = new Map(),
      wilayahMap = new Map();
    for (
      let d = minggu(awal);
      d <= akhir;
      d = tanggal(geser(new Date(d + "T00:00:00Z"), 7))
    )
      groups.set(d, []);
    for (const r of rows) {
      const key = minggu(tanggalPublik(r.tanggal_pelaksanaan), true);
      groups.get(key)?.push(r);
      const k = rw(r);
      if (k) {
        if (!wilayahMap.has(k)) wilayahMap.set(k, []);
        wilayahMap.get(k).push(r);
      }
    }
    const chart = [...groups].map(([key, list]) => {
      const total = jumlah(list, "jumlah_dikunjungi_seluruhnya"),
        positif = jumlah(list, "jumlah_jentik_seluruhnya");
      return {
        key,
        minggu: key.slice(5),
        abj: rata(list),
        bebas: list.length ? Math.max(0, total - positif) : null,
        positif: list.length ? positif : null,
      };
    });
    const ranking = [...wilayahMap]
      .map(([key, list]) => ({
        rw: `RW ${key.padStart(2, "0")}`,
        jumlah: jumlah(list, "jumlah_jentik_seluruhnya"),
        abj: rata(list),
      }))
      .sort((a, b) => b.jumlah - a.jumlah);
    const tempat = kategori.map(([nama, key], i) => ({
      nama,
      jumlah: jumlah(rows, `jumlah_jentik_${key}`),
      warna: warna[i],
    }));
    return { chart, ranking, tempat };
  }, [rows, awal, akhir]);
  const totalTemuan = data.tempat.reduce((a, b) => a + b.jumlah, 0);
  const statistik = [
    {
      label: "Rata-rata ABJ",
      value: rata(rows),
      icon: Hash,
      color: "green",
      suffix: "%",
    },
    {
      label: "Rumah diperiksa",
      value: rows.length
        ? jumlah(rows, "jumlah_rumah_tangga_dikunjungi")
        : null,
      icon: Home,
      color: "orange",
    },
    {
      label: "Temuan positif",
      value: rows.length ? jumlah(rows, "jumlah_jentik_seluruhnya") : null,
      icon: ShieldCheck,
      color: "red",
    },
    {
      label: "Wilayah prioritas",
      value: rows.length
        ? data.ranking.filter((r) => r.abj !== null && r.abj < TARGET_ABJ)
            .length
        : null,
      icon: MapPin,
      color: "green",
    },
  ];

  return (
    <div className="admin-dashboard-page">
      <section className="admin-dashboard-page-heading">
        <div className="admin-dashboard-heading-content">
          <div className="admin-dashboard-heading-icon">
            <LayoutDashboard size={27} />
          </div>

          <div className="admin-dashboard-heading-text">
            <h1>Selamat datang, ADMIN</h1>

            <p>Pantau kondisi PSN dan tindak lanjut seluruh wilayah.</p>
          </div>
        </div>
      </section>

      <section className="admin-dashboard-filter">
        <label>
          Periode
          <select value={periode} onChange={(e) => setPeriode(e.target.value)}>
            {[
              "1 Minggu Terakhir",
              "4 Minggu Terakhir",
              "Bulan Ini",
              "Bulan Lalu",
            ].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        <label>
          Wilayah
          <select value={wilayah} onChange={(e) => setWilayah(e.target.value)}>
            <option>Semua RW</option>
            {Array.from({ length: 19 }, (_, i) => (
              <option key={i}>RW {String(i + 1).padStart(2, "0")}</option>
            ))}
          </select>
        </label>
        <button onClick={() => setRefresh((v) => v + 1)} disabled={loading}>
          <RefreshCw size={16} /> Muat ulang
        </button>
      </section>
      {loading && <p role="status">Memuat data...</p>}
      {error && <p role="alert">{error}</p>}
      {!loading && !error && !rows.length && (
        <p>Belum ada laporan valid pada periode ini.</p>
      )}
      <p className="admin-dashboard-period">
        Periode statistik: {labelPeriode}
      </p>
      <section className="admin-dashboard-summary-grid">
        {statistik.map(({ label, value, icon: Icon, color, suffix }) => (
          <div className="admin-dashboard-summary-card" key={label}>
            <div className={`admin-dashboard-summary-icon ${color}`}>
              <Icon size={23} />
            </div>
            <div>
              <span>{label}</span>
              <strong>
                {loading
                  ? "…"
                  : format(value) + (value != null ? suffix || "" : "")}
              </strong>
            </div>
          </div>
        ))}
      </section>
      <section className="admin-dashboard-chart-grid">
        <div className="admin-dashboard-panel">
          <h2>Grafik Perkembangan ABJ</h2>
          <p className="admin-dashboard-period">{periode}</p>
          <div className="admin-dashboard-chart">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={data.chart}
                margin={{ top: 28, right: 28, bottom: 8, left: 4 }}
              >
                <CartesianGrid
                  stroke="#e5ece7"
                  strokeDasharray="4 4"
                  vertical={false}
                />
                <XAxis
                  dataKey="minggu"
                  tickLine={false}
                  axisLine={false}
                  tickMargin={10}
                />
                <YAxis
                  domain={[0, 100]}
                  unit="%"
                  tickLine={false}
                  axisLine={false}
                  width={48}
                />
                <Tooltip formatter={(v) => `${format(v)}%`} />
                <ReferenceLine
                  y={95}
                  stroke="#d69b24"
                  strokeDasharray="5 5"
                  label={{
                    value: "Target 95%",
                    position: "insideBottomRight",
                    fill: "#94661b",
                    fontSize: 11,
                    offset: 8,
                  }}
                />
                <Line
                  dataKey="abj"
                  name="ABJ"
                  stroke="#168b46"
                  strokeWidth={2}
                  connectNulls={false}
                  dot={{ r: 4, fill: "#fff", strokeWidth: 2 }}
                  activeDot={{ r: 6 }}
                  isAnimationActive={false}
                >
                  <LabelList
                    dataKey="abj"
                    position="top"
                    offset={10}
                    fill="#145b43"
                    fontSize={11}
                    fontWeight={600}
                    formatter={(v) => (v == null ? "" : `${format(v)}%`)}
                  />
                </Line>
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="admin-dashboard-panel">
          <h2>Grafik Pemeriksaan PSN</h2>
          <p className="admin-dashboard-period">{periode}</p>
          <div className="admin-dashboard-chart">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={data.chart}
                margin={{ top: 28, right: 12, bottom: 8, left: 4 }}
                barMaxSize={52}
              >
                <CartesianGrid
                  stroke="#e5ece7"
                  strokeDasharray="4 4"
                  vertical={false}
                />
                <XAxis
                  dataKey="minggu"
                  tickLine={false}
                  axisLine={false}
                  tickMargin={10}
                />
                <YAxis
                  allowDecimals={false}
                  tickLine={false}
                  axisLine={false}
                  width={55}
                  tickFormatter={format}
                />
                <Tooltip />
                <Legend />
                <Bar
                  dataKey="bebas"
                  name="Bebas jentik"
                  stackId="a"
                  fill="#168b46"
                  isAnimationActive={false}
                >
                  <LabelList
                    dataKey="bebas"
                    position="inside"
                    fill="#fff"
                    fontSize={11}
                    fontWeight={600}
                    formatter={(v) => (v ? format(v) : "")}
                  />
                </Bar>
                <Bar
                  dataKey="positif"
                  name="Positif jentik"
                  stackId="a"
                  fill="#dc2626"
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={false}
                >
                  <LabelList
                    dataKey="positif"
                    position="top"
                    fill="#b91c1c"
                    fontSize={11}
                    fontWeight={600}
                    offset={7}
                    formatter={(v) => (v ? format(v) : "")}
                  />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>
      <section className="admin-dashboard-panel">
        <h2>Grafik Temuan Jentik</h2>
        <p className="admin-dashboard-period">{labelPeriode}</p>
        <div className="admin-dashboard-findings-grid">
          <div className="admin-dashboard-findings-column">
            <h3>Peringkat temuan per RW</h3>
            <div className="admin-dashboard-ranking-row admin-dashboard-ranking-heading">
              <span>Wilayah</span>
              <span>Distribusi</span>
              <span>Temuan</span>
              <span>ABJ</span>
            </div>
            {data.ranking.map((r, i) => (
              <div className="admin-dashboard-ranking-row" key={r.rw}>
                <span>
                  {i + 1}. {r.rw}
                </span>
                <div className="admin-dashboard-ranking-track">
                  <div
                    style={{
                      width: `${data.ranking[0].jumlah ? (r.jumlah / data.ranking[0].jumlah) * 100 : 0}%`,
                    }}
                  />
                </div>
                <strong>{format(r.jumlah)}</strong>
                <span>{r.abj === null ? "—" : format(r.abj) + "%"}</span>
              </div>
            ))}
          </div>
          <div className="admin-dashboard-findings-column">
            <h3>Kategori lokasi temuan</h3>
            {totalTemuan > 0 ? (
              <div className="admin-dashboard-chart admin-dashboard-donut">
                <div className="admin-dashboard-donut-total">
                  <strong>{format(totalTemuan)}</strong>
                  <span>Total kategori</span>
                </div>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.tempat}
                      dataKey="jumlah"
                      nameKey="nama"
                      innerRadius="65%"
                      outerRadius="90%"
                      paddingAngle={1}
                      stroke="#fff"
                    >
                      {data.tempat.map((t) => (
                        <Cell key={t.nama} fill={t.warna} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p>Tidak ada temuan tercatat.</p>
            )}
            {data.tempat.map((t) => (
              <div className="admin-dashboard-category-row" key={t.nama}>
                <i style={{ background: t.warna }} />
                <span>{t.nama}</span>
                <strong>{format(t.jumlah)}</strong>
                <span>
                  {format(totalTemuan ? (t.jumlah / totalTemuan) * 100 : 0)}%
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
export default AdminDashboard;
