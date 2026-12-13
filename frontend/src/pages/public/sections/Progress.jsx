import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  ChevronDown,
  House,
  CheckCircle2,
  Bug,
  AlertTriangle,
} from "lucide-react";
import SectionTitle from "./SectionTitle";

const chartData = [
  { minggu: "Minggu 1", abj: 86.5, target: 95 },
  { minggu: "Minggu 2", abj: 88.7, target: 95 },
  { minggu: "Minggu 3", abj: 91.0, target: 95 },
  { minggu: "Minggu 4", abj: 92.3, target: 95 },
];

function Progress() {
  return (
    <section className="section" id="perkembangan">
      <SectionTitle
        title="Perkembangan Angka Bebas Jentik (ABJ)"
        subtitle="Informasi tren hasil pemeriksaan jentik sebagai gambaran kondisi wilayah."
      />

      <div className="progress-grid">
        <div className="chart-card">
          <div className="chart-heading">
            <div>
              <strong className="big-number">92,3%</strong>
              <span className="growth">+1,8%</span>
              <small>dari periode sebelumnya</small>
            </div>

            <button className="period-btn">
              4 Minggu Terakhir <ChevronDown size={14} />
            </button>
          </div>

          <div className="chart-wrap">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart
                data={chartData}
                margin={{ top: 18, right: 12, left: -18, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="abjFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#2bc878" stopOpacity={0.25} />
                    <stop
                      offset="100%"
                      stopColor="#2bc878"
                      stopOpacity={0.02}
                    />
                  </linearGradient>
                </defs>

                <CartesianGrid
                  strokeDasharray="3 4"
                  vertical={false}
                  stroke="#dce9e4"
                />

                <XAxis
                  dataKey="minggu"
                  tick={{ fontSize: 10, fill: "#74847d" }}
                  axisLine={false}
                  tickLine={false}
                />

                <YAxis
                  domain={[70, 100]}
                  ticks={[70, 80, 90, 100]}
                  tick={{ fontSize: 10, fill: "#74847d" }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${v}%`}
                />

                <Tooltip formatter={(v) => `${v}%`} />

                <Area
                  type="monotone"
                  dataKey="target"
                  stroke="#e5a63a"
                  strokeDasharray="5 5"
                  fill="none"
                  strokeWidth={1.5}
                  dot={false}
                />

                <Area
                  type="monotone"
                  dataKey="abj"
                  stroke="#20b96b"
                  fill="url(#abjFill)"
                  strokeWidth={3}
                  dot={{
                    r: 4,
                    fill: "#20b96b",
                    stroke: "#fff",
                    strokeWidth: 2,
                  }}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="chart-legend">
            <span>
              <i className="dot green-dot" /> ABJ
            </span>
            <span>
              <i className="dash" /> Target (95%)
            </span>
          </div>
        </div>

        <div className="summary-card">
          <h3>Ringkasan Minggu 4</h3>

          <div className="summary-item">
            <House />
            <div>
              <small>Rumah diperiksa</small>
              <b>1.250</b>
            </div>
          </div>

          <div className="summary-item">
            <CheckCircle2 />
            <div>
              <small>Bebas jentik</small>
              <b>1.154</b>
            </div>
          </div>

          <div className="summary-item">
            <Bug />
            <div>
              <small>Positif jentik</small>
              <b>96</b>
            </div>
          </div>

          <div className="progress-label">
            <span>Capaian vs Target</span>
            <b>92,3% / 95%</b>
          </div>

          <div className="progress-track">
            <i />
          </div>

          <p className="hint">
            <AlertTriangle size={13} /> ABJ masih perlu ditingkatkan untuk
            mencapai target.
          </p>
        </div>
      </div>
    </section>
  );
}

export default Progress;