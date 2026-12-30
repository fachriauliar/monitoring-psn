const { pool } = require("../config/database");
const { metrics, FIXED_OPTIONS, limit } = require("../config/ekspor.config");
const {
  tanggalPublik,
  getPeriodeLaporanPublik,
  hitungAbjPublik,
  getStatusZonaPublik,
  tambahHariPublik,
} = require("../controllers/laporanPsn.controller");
const text = (v) => (v == null ? "" : String(v));
function date(v) {
  return tanggalPublik(v);
}
function aggregate(rows) {
  const groups = new Map();
  for (const r of rows) {
    if (!r.periode) continue;
    const k = r.periode + "|" + r.rw;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k).push(r);
  }
  return [...groups.values()].map((rs) => {
    const r = {
      periode: rs[0].periode,
      akhir_periode: tambahHariPublik(rs[0].periode, 6),
      rw: rs[0].rw,
    };
    for (const k of Object.keys(metrics)) {
      const nums = rs
        .map((x) => x[k])
        .filter((v) => v != null && v !== "" && Number.isFinite(Number(v)));
      r[k] = nums.length ? nums.reduce((a, b) => a + Number(b), 0) : null;
    }
    const abj = hitungAbjPublik(rs);
    r.abj_persen = abj == null ? null : Number(abj.toFixed(2));
    r.kategori = getStatusZonaPublik(abj);
    return r;
  });
}
function label(v) {
  return (
    {
      valid: "Disetujui",
      perlu_perbaikan: "Tidak disetujui",
      kosong: "ABJ belum tersedia",
      aman: "Aman",
      waspada: "Waspada",
      rawan: "Rawan",
      admin: "Admin",
      superadmin: "Superadmin",
      aktif: "Aktif",
      nonaktif: "Nonaktif",
      belum_diperiksa: "Menunggu Validasi",
    }[v] || v
  );
}

// Mengambil data, membangun metadata filter dan memilih laporan sesuai cakupan.
async function prepareEkspor(jenis, c, { filter, awal, akhir }) {
  let rows = (await pool.query(c.sql + " LIMIT 50001")).rows;
  if (rows.length > 50000)
    throw Object.assign(new Error("Sumber data melebihi batas pemrosesan."), {
      status: 413,
    });
  rows = rows.map((r) => ({
    ...r,
    ...(r.tanggal_pelaksanaan !== undefined
      ? { periode: getPeriodeLaporanPublik(r.tanggal_pelaksanaan) }
      : {}),
    ...(r.tanggal_publikasi !== undefined
      ? { tanggal_publikasi: date(r.tanggal_publikasi) }
      : {}),
  }));
  if (c.docs)
    rows = rows.filter(
      (r) =>
        r.periode && /https?:\/\/[^\s]+/i.test(text(r.dokumentasi_kegiatan)),
    );
  if (c.aggregate) rows = aggregate(rows);
  const fixedOptions = FIXED_OPTIONS[jenis] || {};
  const hierarchical = ["wilayah", "jumantik"].includes(jenis);
  const rtByRw = Object.create(null);
  if (hierarchical) {
    for (const r of rows) {
      if (!r.rw || !r.rt) continue;
      const key = text(r.rw);
      const value = text(r.rt);
      if (!rtByRw[key]) rtByRw[key] = [];
      if (!rtByRw[key].some((i) => i.value === value))
        rtByRw[key].push({ value, label: value });
    }
    for (const list of Object.values(rtByRw))
      list.sort((a, b) =>
        a.value.localeCompare(b.value, "id", { numeric: true }),
      );
    if (
      Object.hasOwn(filter, "rt") &&
      (filter.rw?.length !== 1 ||
        filter.rt.some(
          (v) => !rtByRw[filter.rw[0]]?.some((i) => i.value === v),
        ))
    ) {
      throw Object.assign(
        new Error("Pilih satu RW dan RT yang sesuai dengan RW tersebut."),
        { status: 400 },
      );
    }
  }
  const options = Object.entries(c.filters).map(([key, title]) => ({
    key,
    title,
    countOnly: ["rw", "rt", "kategori"].includes(key) && key !== "kategori",
    items: [
      ...new Set([
        ...(fixedOptions[key] || []),
        ...rows.map((r) => text(r[key])).filter(Boolean),
      ]),
    ]
      .sort((a, b) => a.localeCompare(b, "id", { numeric: true }))
      .map((value) => ({ value, label: label(value) })),
  }));
  const dates = c.date
    ? rows
        .map((r) => date(r[c.date]))
        .filter(Boolean)
        .sort()
    : [];
  const selected = rows.filter(
    (r) =>
      Object.entries(filter).every(([k, vs]) => vs.includes(text(r[k]))) &&
      (!(awal || akhir) ||
        (c.date &&
          date(r[c.date]) &&
          (!awal || date(r[c.date]) >= awal) &&
          (!akhir || date(r[c.date]) <= akhir))),
  );
  return {
    selected,
    metadata: {
      options,
      rtByRw,
      totalRt: Object.values(rtByRw).reduce((n, list) => n + list.length, 0),
      dateLabel:
        c.date === "periode"
          ? "Periode mulai"
          : c.date === "tanggal_pelaksanaan"
            ? "Tanggal pemeriksaan"
            : "Tanggal",
      hasDate: !!c.date,
      awal: dates[0] || null,
      akhir: dates.at(-1) || null,
      total: selected.length,
      limit,
    },
  };
}

function susunDataEkspor(c, selected) {
  selected.sort(
    (a, b) =>
      text(
        date(a.tanggal_pelaksanaan) || a.periode || a.tanggal_publikasi,
      ).localeCompare(
        text(date(b.tanggal_pelaksanaan) || b.periode || b.tanggal_publikasi),
      ) || text(a.rw).localeCompare(text(b.rw), "id", { numeric: true }),
  );
  const headers = ["No", ...Object.values(c.fields)];
  const records = selected.map((r, i) => [
    i + 1,
    ...Object.keys(c.fields).map((k) => formatValue(c, k, r)),
  ]);
  return { headers, records };
}
// Menyeragamkan tanggal WIB dan indikator ABJ pada semua format.
function formatValue(c, k, r) {
  if (k === "kategori_abj") return label(getStatusZonaPublik(r.abj_persen));
  if (k === "capaian_target") {
    const z = getStatusZonaPublik(r.abj_persen);
    return z === "kosong"
      ? "Belum diketahui"
      : z === "rawan"
        ? "Tidak tercapai"
        : "Tercapai";
  }
  const v = r[k];
  if (k === "waktu_validasi" && !v)
    return ["valid", "perlu_perbaikan"].includes(r.status_validasi)
      ? "Waktu validasi tidak tersedia"
      : "Belum divalidasi";
  if (
    ["timestamp_form", "waktu_validasi", "created_at", "updated_at"].includes(k)
  ) {
    if (!v) return "—";
    const d = new Date(v);
    if (!Number.isFinite(d.getTime())) return "—";
    const opts = {
      timeZone: "Asia/Jakarta",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    };
    return (
      new Intl.DateTimeFormat("en-GB", opts).format(d) +
      " " +
      new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Jakarta",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hourCycle: "h23",
      }).format(d) +
      " WIB"
    );
  }
  if (
    [
      "tanggal_pelaksanaan",
      "tanggal_publikasi",
      "tanggal_bergabung",
      "periode",
      "akhir_periode",
    ].includes(k)
  )
    return date(v)?.split("-").reverse().join("/") || "—";
  return Object.hasOwn(c.filters, k) ? label(text(v)) : (v ?? "");
}
// Memisahkan RW unik dan daftar RT untuk PDF, Excel dan CSV.
function susunWilayah(rows) {
  const sorted = [...rows].sort(
    (a, b) =>
      text(a.rw).localeCompare(text(b.rw), "id", { numeric: true }) ||
      text(a.rt).localeCompare(text(b.rt), "id", { numeric: true }),
  );
  const rw = [...new Map(sorted.map((r) => [r.rw, r])).values()];
  const rt = sorted.filter((r) => r.rt != null && r.rt !== "");
  const val = (v) => (v == null || v === "" ? "—" : v);
  return [
    {
      title: "Data RW",
      heading: "A. Data Rukun Warga (RW)",
      headers: [
        "No",
        "RW",
        "Ketua RW",
        "Telepon RW",
        "Waktu dibuat",
        "Terakhir diperbarui",
      ],
      rows: rw.map((r, i) => [
        i + 1,
        r.rw,
        val(r.nama_ketua_rw),
        val(r.telepon_ketua_rw),
        formatValue({ filters: {} }, "created_at", {
          created_at: r.rw_created_at,
        }),
        formatValue({ filters: {} }, "updated_at", {
          updated_at: r.rw_updated_at,
        }),
      ]),
    },
    {
      title: "Data RT",
      heading: "B. Data Rukun Tetangga (RT)",
      headers: [
        "No",
        "RW",
        "RT",
        "Ketua RT",
        "Telepon RT",
        "Jumlah rumah",
        "Alamat",
        "Waktu dibuat",
        "Terakhir diperbarui",
      ],
      rows: rt.map((r, i) => [
        i + 1,
        r.rw,
        String(r.rt).padStart(3, "0"),
        val(r.nama_ketua_rt),
        val(r.telepon_ketua_rt),
        val(r.jumlah_rumah),
        val(r.alamat_wilayah),
        formatValue({ filters: {} }, "created_at", {
          created_at: r.rt_created_at,
        }),
        formatValue({ filters: {} }, "updated_at", {
          updated_at: r.rt_updated_at,
        }),
      ]),
      rt: true,
    },
  ];
}
module.exports = { date, prepareEkspor, susunDataEkspor, susunWilayah };
