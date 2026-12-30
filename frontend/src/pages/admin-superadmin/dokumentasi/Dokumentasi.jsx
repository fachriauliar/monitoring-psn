import TombolEkspor from "../../../components/common/TombolEkspor";
import { useEffect, useMemo, useState } from "react";
import {
  Images,
  CalendarDays,
  MapPin,
  Camera,
  Search,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Maximize,
} from "lucide-react";

import { apiRequest } from "../../../services/api";
import DetailDokumentasi from "./DetailDokumentasi";
import "./Dokumentasi.css";

// =====================================================
// KONSTANTA
// =====================================================

const PAGE_SIZE = 5;
const TIME_ZONE = "Asia/Jakarta";

const DAFTAR_BULAN = {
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

const FORMAT_TANGGAL = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const FORMAT_WIB = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

// =====================================================
// HELPER TANGGAL
// =====================================================

function iso(date) {
  return date.toISOString().slice(0, 10);
}

function validCalendarDate(year, month, day) {
  if (
    ![year, month, day].every(Number.isInteger) ||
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

  return date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
    ? date
    : null;
}

function parseTanggal(value) {
  if (value == null || value === "") return null;

  const text = String(value)
    .trim()
    .toLowerCase()
    .replace(
      /^(senin|selasa|rabu|kamis|jumat|jum'at|sabtu|minggu|ahad)[,\s]+/i,
      "",
    );

  const isoMatch = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:$|[ t])/);

  const numericMatch = text.match(
    /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:$|\s)/,
  );

  const writtenMatch = text.match(/^(\d{1,2})\s+([a-z]+)\s+(\d{4})$/);

  let year;
  let month;
  let day;

  if (isoMatch) {
    [, year, month, day] = isoMatch.map(Number);
  } else if (numericMatch) {
    const first = Number(numericMatch[1]);
    const second = Number(numericMatch[2]);

    year = Number(numericMatch[3]);

    // Mengikuti aturan parsing tanggal pada backend.
    day = first > 12 ? first : second;
    month = first > 12 ? second : first;
  } else if (writtenMatch) {
    day = Number(writtenMatch[1]);
    month = DAFTAR_BULAN[writtenMatch[2]];
    year = Number(writtenMatch[3]);
  } else {
    return null;
  }

  const date = validCalendarDate(year, month, day);

  return date ? iso(date) : null;
}

function formatDate(value) {
  const tanggal = parseTanggal(value);

  if (!tanggal) return "-";

  return FORMAT_TANGGAL.format(new Date(`${tanggal}T00:00:00Z`));
}

function tambahHari(tanggal, jumlahHari) {
  const date = new Date(`${tanggal}T00:00:00Z`);

  date.setUTCDate(date.getUTCDate() + jumlahHari);

  return iso(date);
}

function todayWib() {
  const parts = FORMAT_WIB.formatToParts(new Date());

  const get = (type) => parts.find((part) => part.type === type)?.value;

  return `${get("year")}-${get("month")}-${get("day")}`;
}

// =====================================================
// HELPER PERIODE
// =====================================================

function getPeriode(value) {
  const tanggal = parseTanggal(value);

  if (!tanggal) return null;

  const date = new Date(`${tanggal}T00:00:00Z`);
  const day = date.getUTCDay();

  // Pemeriksaan Kamis masuk periode Jumat berikutnya.
  const start =
    day === 4 ? tambahHari(tanggal, 1) : tambahHari(tanggal, -((day + 2) % 7));

  return {
    start,
    end: tambahHari(start, 6),
  };
}

function getPeriodeAktif() {
  const today = todayWib();

  const day = new Date(`${today}T00:00:00Z`).getUTCDay();

  // Kamis tetap menjadi bagian periode kalender berjalan.
  const start = tambahHari(today, -((day + 2) % 7));

  return {
    start,
    end: tambahHari(start, 6),
  };
}

function formatPeriode(start, end) {
  return `${formatDate(start)} – ${formatDate(end)}`;
}

// =====================================================
// HELPER WILAYAH
// =====================================================

function parseNomorRw(value) {
  const match = String(value ?? "").match(/\d+/);

  const nomor = Number(match?.[0]);

  return Number.isInteger(nomor) && nomor >= 1 && nomor <= 99 ? nomor : null;
}

function rwLabel(value) {
  const nomor = parseNomorRw(value);

  return nomor ? `RW ${String(nomor).padStart(2, "0")}` : "RW -";
}

// =====================================================
// HELPER FOTO DOKUMENTASI
// =====================================================

function safeUrl(value) {
  if (typeof value !== "string") return "";

  try {
    const url = new URL(value.trim());

    return ["https:", "http:"].includes(url.protocol) ? url.href : "";
  } catch {
    return "";
  }
}

function getFotoDokumentasi(value) {
  if (!value) return "";

  if (Array.isArray(value)) {
    for (const item of value) {
      const url = getFotoDokumentasi(item);

      if (url) return url;
    }

    return "";
  }

  if (typeof value === "object") {
    return getFotoDokumentasi(value.url || value.link || value.value);
  }

  const text = String(value).trim();

  if (!text) return "";

  // Mengantisipasi data berbentuk JSON.
  if (text.startsWith("[") || text.startsWith("{")) {
    try {
      return getFotoDokumentasi(JSON.parse(text));
    } catch {
      // Lanjutkan pencarian URL biasa.
    }
  }

  // Satu pemeriksaan hanya menggunakan satu foto.
  const urls = text.match(/https?:\/\/[^\s<>"',]+/gi) || [];

  for (const item of urls) {
    const url = safeUrl(item);

    if (url) return url;
  }

  return "";
}

function getGoogleDriveInfo(value) {
  try {
    const url = new URL(value);

    if (url.hostname !== "drive.google.com") {
      return null;
    }

    const pathMatch = url.pathname.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);

    const id = pathMatch?.[1] || url.searchParams.get("id");

    if (!id || !/^[a-zA-Z0-9_-]+$/.test(id)) {
      return null;
    }

    return {
      id,
      resourceKey: url.searchParams.get("resourcekey"),
    };
  } catch {
    return null;
  }
}

function getFotoPreview(value, size = 800) {
  const url = safeUrl(value);

  if (!url) return "";

  const drive = getGoogleDriveInfo(url);

  if (!drive) return url;

  const preview = new URL("https://drive.google.com/thumbnail");

  preview.searchParams.set("id", drive.id);
  preview.searchParams.set("sz", `w${size}`);

  if (drive.resourceKey) {
    preview.searchParams.set("resourcekey", drive.resourceKey);
  }

  return preview.href;
}

// =====================================================
// NORMALISASI DATA BACKEND
// =====================================================

function normalize(row) {
  if (!row || typeof row !== "object") {
    return null;
  }

  const tanggal = parseTanggal(row.tanggal_pelaksanaan);

  const periode = getPeriode(tanggal);

  const status = String(row.status_validasi ?? "")
    .trim()
    .toLowerCase();

  // Hanya laporan tervalidasi.
  if (status !== "valid") return null;

  // Field asli dari laporan_pemeriksaan.
  const fotoAsli = getFotoDokumentasi(row.dokumentasi_kegiatan);

  if (!tanggal || !periode || !fotoAsli) {
    return null;
  }

  const nomorRw = parseNomorRw(row.nomor_rw ?? row.wilayah_rw);

  return {
    ...row,

    tanggal,
    periode,

    nomor_rw: nomorRw,

    wilayah_rw: rwLabel(nomorRw),

    nama_koordinator_jumantik:
      row.nama_koordinator || row.nama_koordinator_jumantik || "-",

    foto: getFotoPreview(fotoAsli, 800),

    foto_preview: getFotoPreview(fotoAsli, 800),

    foto_detail: getFotoPreview(fotoAsli, 1600),

    foto_asli: fotoAsli,

    status_validasi: status,
  };
}

// =====================================================
// KOMPONEN FOTO
// =====================================================

function FotoDokumentasi({ item }) {
  const [gagal, setGagal] = useState(false);

  useEffect(() => {
    setGagal(false);
  }, [item.foto]);

  return (
    <div className="dokumentasi-photo">
      {!gagal && item.foto ? (
        <img
          src={item.foto}
          alt={`Dokumentasi ${rwLabel(item.nomor_rw)}`}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setGagal(true)}
        />
      ) : (
        <div className="dokumentasi-photo-empty">
          <Images size={27} />
          <span>Foto tidak dapat dimuat</span>
          <small>Klik untuk melihat detail</small>
        </div>
      )}
    </div>
  );
}

// =====================================================
// HALAMAN DOKUMENTASI
// =====================================================

export default function Dokumentasi() {
  const [data, setData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [refresh, setRefresh] = useState(0);

  const [search, setSearch] = useState("");
  const [periode, setPeriode] = useState("");
  const [rw, setRw] = useState("");

  const [page, setPage] = useState(1);
  const [opened, setOpened] = useState({});
  const [detail, setDetail] = useState(null);

  const [informasiData, setInformasiData] = useState({
    totalLaporan: 0,
    totalValid: 0,
    tanpaFoto: 0,
    tanggalTidakValid: 0,
  });

  const periodeAktif = getPeriodeAktif();

  const active = periodeAktif.start;

  // =====================================================
  // PENGAMBILAN DATA
  // =====================================================

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError("");

      try {
        const response = await apiRequest("/api/laporan-psn");

        if (!response?.success || !Array.isArray(response.data)) {
          throw new Error(
            response?.message || "Gagal mengambil data dokumentasi.",
          );
        }

        const laporan = response.data;

        const laporanValid = laporan.filter(
          (item) =>
            String(item.status_validasi ?? "")
              .trim()
              .toLowerCase() === "valid",
        );

        const dokumentasi = laporan.map(normalize).filter(Boolean);

        const tanpaFoto = laporanValid.filter(
          (item) => !getFotoDokumentasi(item.dokumentasi_kegiatan),
        ).length;

        const tanggalTidakValid = laporanValid.filter(
          (item) =>
            getFotoDokumentasi(item.dokumentasi_kegiatan) &&
            !parseTanggal(item.tanggal_pelaksanaan),
        ).length;

        if (!cancelled) {
          setData(dokumentasi);

          setInformasiData({
            totalLaporan: laporan.length,
            totalValid: laporanValid.length,
            tanpaFoto,
            tanggalTidakValid,
          });
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || "Gagal mengambil dokumentasi.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    load();

    return () => {
      cancelled = true;
    };
  }, [refresh]);

  // =====================================================
  // DAFTAR PERIODE DAN WILAYAH
  // =====================================================

  const periods = useMemo(
    () => [...new Set(data.map((item) => item.periode.start))].sort().reverse(),
    [data],
  );

  const regions = useMemo(
    () =>
      [
        ...new Set(
          data.map((item) => item.nomor_rw).filter((nomor) => nomor !== null),
        ),
      ].sort((a, b) => a - b),
    [data],
  );

  // =====================================================
  // FILTER DAN PENGELOMPOKAN DOKUMENTASI
  // =====================================================

  const groups = useMemo(() => {
    const map = new Map();

    const keyword = search.trim().toLowerCase();

    for (const item of data) {
      if (periode && item.periode.start !== periode) {
        continue;
      }

      if (rw && String(item.nomor_rw) !== rw) {
        continue;
      }

      const searchable = [
        item.kode_laporan,
        item.nama_koordinator_jumantik,
        item.wilayah_rw,
        rwLabel(item.nomor_rw),
        item.tanggal,
        formatDate(item.tanggal),
      ]
        .join(" ")
        .toLowerCase();

      if (keyword && !searchable.includes(keyword)) {
        continue;
      }

      const key = item.periode.start;

      if (!map.has(key)) {
        map.set(key, {
          ...item.periode,
          items: [],
        });
      }

      map.get(key).items.push(item);
    }

    return [...map.values()]
      .sort((a, b) => b.start.localeCompare(a.start))
      .map((group) => ({
        ...group,

        items: group.items.sort(
          (a, b) =>
            (a.nomor_rw ?? 999) - (b.nomor_rw ?? 999) ||
            b.tanggal.localeCompare(a.tanggal),
        ),
      }));
  }, [data, periode, rw, search]);

  // =====================================================
  // PAGINATION
  // =====================================================

  const totalPages = Math.max(1, Math.ceil(groups.length / PAGE_SIZE));

  const currentPage = Math.min(page, totalPages);

  const visible = groups.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE,
  );

  const paginationNumbers = Array.from(
    { length: Math.min(5, totalPages) },
    (_, index) =>
      Math.max(1, Math.min(currentPage - 2, totalPages - 4)) + index,
  );

  function handlePageChange(nextPage) {
    setPage(Math.max(1, Math.min(nextPage, totalPages)));

    setOpened({});
  }

  // =====================================================
  // RINGKASAN
  // =====================================================

  const stats = [
    {
      label: "Total Dokumentasi",
      value: data.length,
      Icon: Images,
      color: "blue",
    },
    {
      label: "Total Periode",
      value: periods.length,
      Icon: CalendarDays,
      color: "purple",
    },
    {
      label: "Wilayah Terdokumentasi",
      value: `${regions.length} RW`,
      Icon: MapPin,
      color: "orange",
    },
    {
      label: "Dokumentasi Periode Ini",
      value: data.filter((item) => item.periode.start === active).length,
      Icon: Camera,
      color: "green",
    },
  ];

  // =====================================================
  // INFORMASI DATA KOSONG
  // =====================================================

  function getEmptyMessage() {
    if (data.length > 0) {
      return "Tidak ada dokumentasi yang sesuai dengan filter.";
    }

    if (informasiData.totalLaporan === 0) {
      return "Belum ada laporan pemeriksaan PSN.";
    }

    if (informasiData.totalValid === 0) {
      return "Belum ada laporan pemeriksaan yang tervalidasi.";
    }

    return (
      `Belum ada dokumentasi yang dapat ditampilkan. ` +
      `${informasiData.tanpaFoto} laporan valid tidak memiliki URL foto yang dapat digunakan dan ` +
      `${informasiData.tanggalTidakValid} laporan memiliki tanggal yang tidak valid.`
    );
  }

  // =====================================================
  // TAMPILAN
  // =====================================================

  return (
    <div className="dokumentasi-page">
      {/* Header halaman */}

      <header className="dokumentasi-page-heading">
        <div className="dokumentasi-heading-content">
          <div className="dokumentasi-heading-icon">
            <Images size={27} />
          </div>

          <div className="dokumentasi-heading-text">
            <h1>Dokumentasi PSN</h1>

            <p>
              Dokumentasi kegiatan pemeriksaan PSN seluruh wilayah Kelurahan
              Srengseng Sawah.
            </p>
          </div>
        </div>
      <TombolEkspor jenis="dokumentasi" title="Dokumentasi Kegiatan" />
      </header>

      {/* Ringkasan dokumentasi */}

      <section className="dokumentasi-summary-grid">
        {stats.map(({ label, value, Icon, color }) => (
          <article className="dokumentasi-summary-card" key={label}>
            <div className={`dokumentasi-summary-icon ${color}`}>
              <Icon size={24} />
            </div>

            <div className="dokumentasi-summary-content">
              <span>{label}</span>

              <strong>{loading ? "..." : error ? "-" : value}</strong>
            </div>
          </article>
        ))}
      </section>

      {/* Daftar dokumentasi */}

      <section className="dokumentasi-panel">
        <div className="dokumentasi-panel-heading">
          <div>
            <h2>Daftar Dokumentasi</h2>

            <p>Dokumentasi pemeriksaan berdasarkan periode dan wilayah RW.</p>
          </div>

          <button
            type="button"
            className="dokumentasi-button"
            disabled={loading}
            onClick={() => setRefresh((old) => old + 1)}
            title="Muat ulang"
            aria-label="Muat ulang"
          >
            <RefreshCw
              size={17}
              className={loading ? "dokumentasi-refresh-spinning" : ""}
            />
          </button>
        </div>

        {/* Filter */}

        <div className="dokumentasi-filter">
          <label className="dokumentasi-search">
            <Search size={17} />

            <input
              aria-label="Cari dokumentasi"
              placeholder="Cari RW, kode laporan, koordinator..."
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
                setOpened({});
              }}
            />
          </label>

          <select
            aria-label="Periode pemeriksaan"
            value={periode}
            onChange={(event) => {
              const value = event.target.value;

              setPeriode(value);
              setPage(1);

              setOpened(value ? { [value]: true } : {});
            }}
          >
            <option value="">Semua Periode</option>

            {periods.map((item) => (
              <option key={item} value={item}>
                {formatPeriode(item, tambahHari(item, 6))}
              </option>
            ))}
          </select>

          <select
            aria-label="Wilayah RW"
            value={rw}
            onChange={(event) => {
              setRw(event.target.value);
              setPage(1);
              setOpened({});
            }}
          >
            <option value="">Semua RW</option>

            {regions.map((item) => (
              <option key={item} value={item}>
                {rwLabel(item)}
              </option>
            ))}
          </select>
        </div>

        {/* Galeri dokumentasi */}

        {loading ? (
          <div className="dokumentasi-empty">
            <RefreshCw size={25} className="dokumentasi-refresh-spinning" />

            <p>Memuat dokumentasi...</p>
          </div>
        ) : error ? (
          <div className="dokumentasi-error" role="alert">
            <p>{error}</p>

            <button
              type="button"
              className="dokumentasi-retry-button"
              onClick={() => setRefresh((old) => old + 1)}
            >
              <RefreshCw size={15} />
              Coba Lagi
            </button>
          </div>
        ) : !groups.length ? (
          <div className="dokumentasi-empty">
            <Images size={32} />

            <p>{getEmptyMessage()}</p>
          </div>
        ) : (
          visible.map((group) => {
            const isOpen =
              opened[group.start] ??
              (group.start === active ||
                periode === group.start ||
                group.start === visible[0]?.start);

            return (
              <article className="dokumentasi-periode" key={group.start}>
                <button
                  type="button"
                  className="dokumentasi-periode-header"
                  aria-expanded={isOpen}
                  onClick={() =>
                    setOpened((old) => ({
                      ...old,
                      [group.start]: !isOpen,
                    }))
                  }
                >
                  <CalendarDays size={23} />

                  <div>
                    <strong>{formatPeriode(group.start, group.end)}</strong>

                    {group.start === active && (
                      <span className="dokumentasi-active">Periode Aktif</span>
                    )}

                    <small>{group.items.length} dokumentasi pemeriksaan</small>
                  </div>

                  <ChevronDown
                    size={19}
                    className={isOpen ? "dokumentasi-chevron-open" : ""}
                  />
                </button>

                {isOpen && (
                  <div className="dokumentasi-gallery-grid">
                    {group.items.map((item) => (
                      <button
                        type="button"
                        key={item.id_laporan}
                        className="dokumentasi-gallery-card"
                        onClick={() => setDetail(item)}
                      >
                        <FotoDokumentasi item={item} />

                        <div className="dokumentasi-gallery-info">
                          <strong>{rwLabel(item.nomor_rw)}</strong>

                          <small>{formatDate(item.tanggal)}</small>

                          <small>{item.kode_laporan || "-"}</small>

                          <div className="dokumentasi-gallery-footer">
                            <span>Tervalidasi</span>

                            <Maximize size={15} />
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </article>
            );
          })
        )}

        {/* Pagination */}

        {!loading && !error && groups.length > 0 && (
          <footer className="dokumentasi-pagination">
            <span>
              Menampilkan {(currentPage - 1) * PAGE_SIZE + 1}–
              {Math.min(currentPage * PAGE_SIZE, groups.length)} dari{" "}
              {groups.length} periode
            </span>

            <nav aria-label="Pagination dokumentasi">
              <button
                type="button"
                disabled={currentPage === 1}
                onClick={() => handlePageChange(currentPage - 1)}
                aria-label="Sebelumnya"
              >
                <ChevronLeft size={16} />
              </button>

              {paginationNumbers.map((number) => (
                <button
                  type="button"
                  key={number}
                  className={number === currentPage ? "active" : ""}
                  aria-current={number === currentPage ? "page" : undefined}
                  onClick={() => handlePageChange(number)}
                >
                  {number}
                </button>
              ))}

              <button
                type="button"
                disabled={currentPage === totalPages}
                onClick={() => handlePageChange(currentPage + 1)}
                aria-label="Berikutnya"
              >
                <ChevronRight size={16} />
              </button>
            </nav>
          </footer>
        )}
      </section>

      {/* Modal detail dokumentasi */}

      {detail && (
        <DetailDokumentasi
          key={detail.id_laporan}
          data={detail}
          onClose={() => setDetail(null)}
        />
      )}
    </div>
  );
}
