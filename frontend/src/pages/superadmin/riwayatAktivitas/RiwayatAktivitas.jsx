import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  CheckCircle2,
  XCircle,
  Users,
  Download,
  Search,
  Filter,
  RotateCcw,
  Eye,
  ChevronLeft,
  ChevronRight,
  History,
  CalendarDays,
  ArrowUpDown,
  RefreshCw,
  ShieldCheck,
  Pencil,
  FileText,
  LogIn,
  MapPin,
  UserCog,
} from "lucide-react";

import DetailRiwayatAktivitas from "./DetailRiwayatAktivitas";
import "./RiwayatAktivitas.css";

const JUMLAH_DATA_PER_HALAMAN = 10;

const JENIS_AKTIVITAS = [
  "Autentikasi",
  "Sinkronisasi",
  "Validasi",
  "Perbaikan",
  "Pengguna",
  "Jumantik",
  "Wilayah",
  "Konten",
  "Profil",
];

const DATA_RIWAYAT_AKTIVITAS = [
  {
    id_aktivitas: 10,
    nama_pengguna: "Admin Kelurahan",
    role: "admin",
    jenis_aktivitas: "Sinkronisasi",
    modul: "Laporan Pemeriksaan PSN",
    deskripsi: "Melakukan sinkronisasi Google Sheets.",
    waktu_aktivitas: "2026-12-23T08:05:12+07:00",
    status: "berhasil",
    detail: {
      jumlah_data: 519,
      keterangan: "Sinkronisasi laporan berhasil dilakukan.",
    },
  },
  {
    id_aktivitas: 9,
    nama_pengguna: "Superadmin",
    role: "superadmin",
    jenis_aktivitas: "Validasi",
    modul: "Laporan Pemeriksaan PSN",
    deskripsi: "Melakukan validasi laporan pemeriksaan RW 05.",
    waktu_aktivitas: "2026-12-23T07:58:41+07:00",
    status: "berhasil",
    detail: {
      wilayah: "RW 05",
      periode: "18–24 Desember 2026",
      keterangan: "Laporan pemeriksaan telah divalidasi.",
    },
    perubahan: [
      {
        field: "Status validasi",
        sebelum: "Menunggu validasi",
        sesudah: "Valid",
      },
    ],
  },
  {
    id_aktivitas: 8,
    nama_pengguna: "Admin Kelurahan",
    role: "admin",
    jenis_aktivitas: "Perbaikan",
    modul: "Laporan Pemeriksaan PSN",
    deskripsi: "Melakukan perbaikan data pemeriksaan RW 03.",
    waktu_aktivitas: "2026-12-23T07:45:20+07:00",
    status: "berhasil",
    detail: {
      wilayah: "RW 03",
      periode: "18–24 Desember 2026",
      alasan: "Penyesuaian data berdasarkan hasil pemeriksaan ulang.",
    },
    perubahan: [
      {
        field: "Jumlah rumah diperiksa",
        sebelum: 120,
        sesudah: 125,
      },
      {
        field: "Jumlah rumah positif jentik",
        sebelum: 8,
        sesudah: 5,
      },
      {
        field: "Angka Bebas Jentik",
        sebelum: "93,33%",
        sesudah: "96,00%",
      },
    ],
  },
  {
    id_aktivitas: 7,
    nama_pengguna: "Superadmin",
    role: "superadmin",
    jenis_aktivitas: "Pengguna",
    modul: "Manajemen Pengguna",
    deskripsi: "Memperbarui informasi akun admin.",
    waktu_aktivitas: "2026-12-23T07:30:08+07:00",
    status: "berhasil",
    detail: {
      keterangan: "Informasi pengguna berhasil diperbarui.",
    },
  },
  {
    id_aktivitas: 6,
    nama_pengguna: "Admin Kelurahan",
    role: "admin",
    jenis_aktivitas: "Konten",
    modul: "Berita dan Informasi",
    deskripsi: "Memperbarui konten berita kegiatan PSN.",
    waktu_aktivitas: "2026-12-23T07:15:33+07:00",
    status: "berhasil",
    detail: {
      judul: "Kegiatan Pemberantasan Sarang Nyamuk",
      keterangan: "Konten berhasil diperbarui.",
    },
  },
  {
    id_aktivitas: 5,
    nama_pengguna: "Admin Kelurahan",
    role: "admin",
    jenis_aktivitas: "Sinkronisasi",
    modul: "Laporan Pemeriksaan PSN",
    deskripsi: "Melakukan sinkronisasi Google Sheets.",
    waktu_aktivitas: "2026-12-23T07:02:19+07:00",
    status: "gagal",
    detail: {
      keterangan: "Autentikasi Google OAuth gagal.",
    },
  },
  {
    id_aktivitas: 4,
    nama_pengguna: "Superadmin",
    role: "superadmin",
    jenis_aktivitas: "Autentikasi",
    modul: "Autentikasi Pengguna",
    deskripsi: "Berhasil masuk ke dalam sistem.",
    waktu_aktivitas: "2026-12-23T06:55:03+07:00",
    status: "berhasil",
  },
  {
    id_aktivitas: 3,
    nama_pengguna: "Admin Kelurahan",
    role: "admin",
    jenis_aktivitas: "Jumantik",
    modul: "Data Jumantik",
    deskripsi: "Memperbarui informasi data jumantik RW 04.",
    waktu_aktivitas: "2026-12-22T16:40:22+07:00",
    status: "berhasil",
    detail: {
      wilayah: "RW 04",
      keterangan: "Data jumantik berhasil diperbarui.",
    },
  },
  {
    id_aktivitas: 2,
    nama_pengguna: "Superadmin",
    role: "superadmin",
    jenis_aktivitas: "Wilayah",
    modul: "Data Wilayah",
    deskripsi: "Memperbarui informasi wilayah RT dan RW.",
    waktu_aktivitas: "2026-12-22T15:22:01+07:00",
    status: "berhasil",
  },
  {
    id_aktivitas: 1,
    nama_pengguna: "Admin Kelurahan",
    role: "admin",
    jenis_aktivitas: "Profil",
    modul: "Profil Pengguna",
    deskripsi: "Memperbarui informasi profil pengguna.",
    waktu_aktivitas: "2026-12-22T14:15:11+07:00",
    status: "berhasil",
  },
];

const FILTER_AWAL = {
  pencarian: "",
  jenis: "",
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

function formatTanggal(value) {
  const tanggal = new Date(value);

  return Number.isNaN(tanggal.getTime()) ? "-" : FORMAT_TANGGAL.format(tanggal);
}

function formatWaktu(value) {
  const tanggal = new Date(value);

  return Number.isNaN(tanggal.getTime())
    ? "-"
    : `${FORMAT_WAKTU.format(tanggal)} WIB`;
}

function formatTanggalFilter(value) {
  const tanggal = new Date(value);

  if (Number.isNaN(tanggal.getTime())) {
    return "";
  }

  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: "Asia/Jakarta",
  }).formatToParts(tanggal);

  const year = parts.find((part) => part.type === "year")?.value;
  const month = parts.find((part) => part.type === "month")?.value;
  const day = parts.find((part) => part.type === "day")?.value;

  return `${year}-${month}-${day}`;
}

function formatRole(role) {
  if (role === "superadmin") return "Superadmin";
  if (role === "admin") return "Admin";

  return role || "-";
}

function getInisial(nama) {
  return (
    String(nama || "")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((kata) => kata.charAt(0).toUpperCase())
      .join("") || "?"
  );
}

function getIkonAktivitas(jenis) {
  const icons = {
    Autentikasi: LogIn,
    Sinkronisasi: RefreshCw,
    Validasi: ShieldCheck,
    Perbaikan: Pencil,
    Pengguna: UserCog,
    Jumantik: Users,
    Wilayah: MapPin,
    Konten: FileText,
    Profil: UserCog,
  };

  return icons[jenis] || Activity;
}

function escapeCsv(value) {
  let text = String(value ?? "");

  if (/^[\s]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text)) {
    text = `'${text}`;
  }

  return `"${text.replace(/"/g, '""')}"`;
}

export default function RiwayatAktivitas() {
  const [dataAktivitas] = useState(DATA_RIWAYAT_AKTIVITAS);
  const [filter, setFilter] = useState({ ...FILTER_AWAL });
  const [halaman, setHalaman] = useState(1);
  const [urutan, setUrutan] = useState("terbaru");
  const [aktivitasTerpilih, setAktivitasTerpilih] = useState(null);

  // =====================================================
  // RINGKASAN AKTIVITAS
  // =====================================================

  const ringkasan = useMemo(() => {
    return {
      total: dataAktivitas.length,

      berhasil: dataAktivitas.filter((item) => item.status === "berhasil")
        .length,

      gagal: dataAktivitas.filter((item) => item.status === "gagal").length,

      pengguna: new Set(
        dataAktivitas.map((item) => `${item.nama_pengguna}-${item.role}`),
      ).size,
    };
  }, [dataAktivitas]);

  const kartuRingkasan = [
    {
      label: "Total Aktivitas",
      nilai: ringkasan.total,
      keterangan: "Seluruh aktivitas tercatat",
      icon: Activity,
      warna: "hijau",
    },
    {
      label: "Aktivitas Berhasil",
      nilai: ringkasan.berhasil,
      keterangan: "Aktivitas berhasil dilakukan",
      icon: CheckCircle2,
      warna: "hijau",
    },
    {
      label: "Aktivitas Gagal",
      nilai: ringkasan.gagal,
      keterangan: "Aktivitas mengalami kegagalan",
      icon: XCircle,
      warna: "merah",
    },
    {
      label: "Pengguna Tercatat",
      nilai: ringkasan.pengguna,
      keterangan: "Pengguna yang memiliki aktivitas",
      icon: Users,
      warna: "biru",
    },
  ];

  // =====================================================
  // FILTER DAN PENGURUTAN DATA
  // =====================================================

  const rentangTanggalTidakValid =
    Boolean(filter.tanggalMulai && filter.tanggalAkhir) &&
    filter.tanggalMulai > filter.tanggalAkhir;

  const dataTerfilter = useMemo(() => {
    if (rentangTanggalTidakValid) {
      return [];
    }

    const pencarian = filter.pencarian.trim().toLowerCase();

    return dataAktivitas
      .filter((item) => {
        const teksPencarian = [
          item.nama_pengguna,
          item.role,
          item.jenis_aktivitas,
          item.modul,
          item.deskripsi,
          item.status,
        ]
          .join(" ")
          .toLowerCase();

        const tanggal = formatTanggalFilter(item.waktu_aktivitas);

        return (
          (!pencarian || teksPencarian.includes(pencarian)) &&
          (!filter.jenis || item.jenis_aktivitas === filter.jenis) &&
          (!filter.role || item.role === filter.role) &&
          (!filter.status || item.status === filter.status) &&
          (!filter.tanggalMulai || tanggal >= filter.tanggalMulai) &&
          (!filter.tanggalAkhir || tanggal <= filter.tanggalAkhir)
        );
      })
      .sort((a, b) => {
        const waktuA = new Date(a.waktu_aktivitas).getTime();
        const waktuB = new Date(b.waktu_aktivitas).getTime();

        return urutan === "terbaru" ? waktuB - waktuA : waktuA - waktuB;
      });
  }, [dataAktivitas, filter, urutan, rentangTanggalTidakValid]);

  // =====================================================
  // PAGINATION
  // =====================================================

  const totalHalaman = Math.max(
    1,
    Math.ceil(dataTerfilter.length / JUMLAH_DATA_PER_HALAMAN),
  );

  const halamanAktif = Math.min(halaman, totalHalaman);

  const indeksAwal = (halamanAktif - 1) * JUMLAH_DATA_PER_HALAMAN;

  const indeksAkhir = Math.min(
    indeksAwal + JUMLAH_DATA_PER_HALAMAN,
    dataTerfilter.length,
  );

  const dataHalaman = dataTerfilter.slice(indeksAwal, indeksAkhir);

  const daftarHalaman = useMemo(() => {
    const awal = Math.max(1, Math.min(halamanAktif - 2, totalHalaman - 4));

    const akhir = Math.min(totalHalaman, awal + 4);

    return Array.from({ length: akhir - awal + 1 }, (_, index) => awal + index);
  }, [halamanAktif, totalHalaman]);

  useEffect(() => {
    setHalaman(1);
  }, [filter, urutan]);

  // =====================================================
  // HANDLER FILTER
  // =====================================================

  function handleFilter(nama, nilai) {
    setFilter((prev) => ({
      ...prev,
      [nama]: nilai,
    }));
  }

  function handleResetFilter() {
    setFilter({ ...FILTER_AWAL });
    setUrutan("terbaru");
    setHalaman(1);
  }

  // =====================================================
  // EKSPOR CSV
  // =====================================================

  function handleEksporCsv() {
    if (!dataTerfilter.length) return;

    const header = [
      "ID Aktivitas",
      "Tanggal",
      "Waktu",
      "Nama Pengguna",
      "Role",
      "Jenis Aktivitas",
      "Modul",
      "Deskripsi",
      "Status",
    ];

    const rows = dataTerfilter.map((item) => [
      item.id_aktivitas,
      formatTanggal(item.waktu_aktivitas),
      formatWaktu(item.waktu_aktivitas),
      item.nama_pengguna,
      formatRole(item.role),
      item.jenis_aktivitas,
      item.modul,
      item.deskripsi,
      item.status,
    ]);

    const csv = [header, ...rows]
      .map((row) => row.map(escapeCsv).join(","))
      .join("\r\n");

    const blob = new Blob(["\uFEFF", csv], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = `riwayat-aktivitas-${formatTanggalFilter(new Date())}.csv`;

    document.body.appendChild(link);
    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // =====================================================
  // RENDER HALAMAN
  // =====================================================

  return (
    <div className="riwayat-aktivitas-page">
      {/* PAGE HEADING */}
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
      </section>

      {/* RINGKASAN AKTIVITAS */}
      <section className="riwayat-aktivitas-summary">
        {kartuRingkasan.map((item) => {
          const Icon = item.icon;

          return (
            <article
              key={item.label}
              className="riwayat-aktivitas-summary-card"
            >
              <div
                className={`riwayat-aktivitas-summary-icon riwayat-aktivitas-summary-icon-${item.warna}`}
              >
                <Icon size={21} />
              </div>

              <div className="riwayat-aktivitas-summary-content">
                <span>{item.label}</span>

                <h2>{FORMAT_ANGKA.format(item.nilai)}</h2>

                <p>{item.keterangan}</p>
              </div>
            </article>
          );
        })}
      </section>

      {/* FILTER AKTIVITAS */}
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
                placeholder="Nama pengguna atau aktivitas..."
                value={filter.pencarian}
                onChange={(event) =>
                  handleFilter("pencarian", event.target.value)
                }
              />
            </div>
          </div>

          <div className="riwayat-aktivitas-filter-group">
            <label htmlFor="aktivitas-jenis">Jenis Aktivitas</label>

            <select
              id="aktivitas-jenis"
              value={filter.jenis}
              onChange={(event) => handleFilter("jenis", event.target.value)}
            >
              <option value="">Semua aktivitas</option>

              {JENIS_AKTIVITAS.map((jenis) => (
                <option key={jenis} value={jenis}>
                  {jenis}
                </option>
              ))}
            </select>
          </div>

          <div className="riwayat-aktivitas-filter-group">
            <label htmlFor="aktivitas-role">Role Pengguna</label>

            <select
              id="aktivitas-role"
              value={filter.role}
              onChange={(event) => handleFilter("role", event.target.value)}
            >
              <option value="">Semua role</option>
              <option value="admin">Admin</option>
              <option value="superadmin">Superadmin</option>
            </select>
          </div>

          <div className="riwayat-aktivitas-filter-group">
            <label htmlFor="aktivitas-tanggal-mulai">Tanggal Mulai</label>

            <input
              id="aktivitas-tanggal-mulai"
              type="date"
              value={filter.tanggalMulai}
              max={filter.tanggalAkhir || undefined}
              onChange={(event) =>
                handleFilter("tanggalMulai", event.target.value)
              }
            />
          </div>

          <div className="riwayat-aktivitas-filter-group">
            <label htmlFor="aktivitas-tanggal-akhir">Tanggal Akhir</label>

            <input
              id="aktivitas-tanggal-akhir"
              type="date"
              value={filter.tanggalAkhir}
              min={filter.tanggalMulai || undefined}
              onChange={(event) =>
                handleFilter("tanggalAkhir", event.target.value)
              }
            />
          </div>

          <div className="riwayat-aktivitas-filter-group">
            <label htmlFor="aktivitas-status">Status Aktivitas</label>

            <select
              id="aktivitas-status"
              value={filter.status}
              onChange={(event) => handleFilter("status", event.target.value)}
            >
              <option value="">Semua status</option>
              <option value="berhasil">Berhasil</option>
              <option value="gagal">Gagal</option>
            </select>
          </div>
        </div>

        {rentangTanggalTidakValid && (
          <p className="riwayat-aktivitas-filter-error" role="alert">
            Tanggal akhir tidak boleh lebih awal dari tanggal mulai.
          </p>
        )}

        <div className="riwayat-aktivitas-filter-footer">
          <div className="riwayat-aktivitas-timezone">
            <CalendarDays size={15} />
            <span>Zona waktu: Waktu Indonesia Barat (WIB)</span>
          </div>

          <button
            type="button"
            className="riwayat-aktivitas-reset-button"
            onClick={handleResetFilter}
          >
            <RotateCcw size={15} />
            Reset Filter
          </button>
        </div>
      </section>

      {/* TABEL AKTIVITAS */}
      <section className="riwayat-aktivitas-table-section">
        <div className="riwayat-aktivitas-table-heading">
          <div className="riwayat-aktivitas-section-heading">
            <div className="riwayat-aktivitas-section-icon">
              <Activity size={20} />
            </div>

            <div>
              <h2>Daftar Riwayat Aktivitas</h2>

              <p aria-live="polite">
                {FORMAT_ANGKA.format(dataTerfilter.length)} aktivitas ditemukan
              </p>
            </div>
          </div>

          <div className="riwayat-aktivitas-sort">
            <ArrowUpDown size={15} />

            <select
              aria-label="Urutkan aktivitas"
              value={urutan}
              onChange={(event) => setUrutan(event.target.value)}
            >
              <option value="terbaru">Terbaru dahulu</option>

              <option value="terlama">Terlama dahulu</option>
            </select>
          </div>
        </div>

        <div className="riwayat-aktivitas-table-wrapper">
          <table className="riwayat-aktivitas-table">
            <thead>
              <tr>
                <th>No.</th>
                <th>Waktu Aktivitas</th>
                <th>Pengguna</th>
                <th>Jenis Aktivitas</th>
                <th>Deskripsi</th>
                <th>Status</th>
                <th>Aksi</th>
              </tr>
            </thead>

            <tbody>
              {dataHalaman.length > 0 ? (
                dataHalaman.map((item, index) => {
                  const Icon = getIkonAktivitas(item.jenis_aktivitas);

                  return (
                    <tr key={item.id_aktivitas}>
                      <td className="riwayat-aktivitas-table-number">
                        {indeksAwal + index + 1}
                      </td>

                      <td>
                        <div className="riwayat-aktivitas-table-date">
                          <strong>{formatTanggal(item.waktu_aktivitas)}</strong>

                          <span>{formatWaktu(item.waktu_aktivitas)}</span>
                        </div>
                      </td>

                      <td>
                        <div className="riwayat-aktivitas-user">
                          <div
                            className={`riwayat-aktivitas-user-avatar riwayat-aktivitas-user-avatar-${item.role}`}
                          >
                            {getInisial(item.nama_pengguna)}
                          </div>

                          <div className="riwayat-aktivitas-user-info">
                            <strong>{item.nama_pengguna}</strong>

                            <span>{formatRole(item.role)}</span>
                          </div>
                        </div>
                      </td>

                      <td>
                        <span
                          className={`riwayat-aktivitas-type riwayat-aktivitas-type-${item.jenis_aktivitas.toLowerCase()}`}
                        >
                          <Icon size={14} />
                          {item.jenis_aktivitas}
                        </span>
                      </td>

                      <td>
                        <div className="riwayat-aktivitas-description">
                          <strong>{item.deskripsi}</strong>
                          <span>{item.modul}</span>
                        </div>
                      </td>

                      <td>
                        <span
                          className={`riwayat-aktivitas-status riwayat-aktivitas-status-${item.status}`}
                        >
                          {item.status === "berhasil" ? (
                            <CheckCircle2 size={14} />
                          ) : (
                            <XCircle size={14} />
                          )}

                          {item.status === "berhasil" ? "Berhasil" : "Gagal"}
                        </span>
                      </td>

                      <td>
                        <button
                          type="button"
                          className="riwayat-aktivitas-detail-button"
                          onClick={() => setAktivitasTerpilih(item)}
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
                    <div className="riwayat-aktivitas-empty">
                      <div className="riwayat-aktivitas-empty-icon">
                        <History size={30} />
                      </div>

                      <h3>Tidak ada aktivitas ditemukan</h3>

                      <p>
                        Coba ubah pencarian atau kriteria filter yang digunakan.
                      </p>

                      <button
                        type="button"
                        className="riwayat-aktivitas-reset-button"
                        onClick={handleResetFilter}
                      >
                        <RotateCcw size={15} />
                        Reset Filter
                      </button>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* PAGINATION */}
        <div className="riwayat-aktivitas-pagination">
          <p>
            Menampilkan{" "}
            <strong>
              {dataTerfilter.length ? indeksAwal + 1 : 0}
              {"–"}
              {indeksAkhir}
            </strong>{" "}
            dari <strong>{dataTerfilter.length}</strong> aktivitas
          </p>

          <div className="riwayat-aktivitas-pagination-buttons">
            <button
              type="button"
              className="riwayat-aktivitas-pagination-button"
              disabled={halamanAktif === 1}
              onClick={() => setHalaman(halamanAktif - 1)}
              aria-label="Halaman sebelumnya"
            >
              <ChevronLeft size={18} />
            </button>

            {daftarHalaman.map((nomor) => (
              <button
                key={nomor}
                type="button"
                className={`riwayat-aktivitas-pagination-button ${
                  halamanAktif === nomor
                    ? "riwayat-aktivitas-pagination-button-active"
                    : ""
                }`}
                onClick={() => setHalaman(nomor)}
                aria-current={halamanAktif === nomor ? "page" : undefined}
              >
                {nomor}
              </button>
            ))}

            <button
              type="button"
              className="riwayat-aktivitas-pagination-button"
              disabled={halamanAktif >= totalHalaman}
              onClick={() => setHalaman(halamanAktif + 1)}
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
          pengawasan sistem. Data yang ditampilkan saat ini merupakan data
          simulasi.
        </p>
      </div>

      {/* MODAL DETAIL AKTIVITAS */}
      {aktivitasTerpilih && (
        <DetailRiwayatAktivitas
          aktivitas={aktivitasTerpilih}
          onClose={() => setAktivitasTerpilih(null)}
        />
      )}
    </div>
  );
}
