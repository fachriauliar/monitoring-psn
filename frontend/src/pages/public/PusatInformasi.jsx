import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  Search,
  X,
  SearchX,
  Newspaper,
  ChevronLeft,
  ChevronRight,
  LoaderCircle,
  AlertCircle,
  RefreshCw,
} from "lucide-react";

import { apiRequest } from "../../services/api";

import "../../assets/styles/PusatInformasi.css";

const KATEGORI = ["Semua", "Berita", "Edukasi", "Pengumuman"];

const ARTIKEL_PER_HALAMAN = 12;
const SEARCH_DELAY = 400;

const formatterTanggal = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Asia/Jakarta",
});

function formatTanggal(tanggal) {
  if (!tanggal) {
    return "-";
  }

  const value = String(tanggal);

  const date = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T00:00:00+07:00`)
    : new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "-";
  }

  return formatterTanggal.format(date);
}

function normalizeArtikel(data = {}) {
  const rawViews =
    data.views ?? data.jumlah_pembaca ?? data.jumlah_dilihat ?? null;

  const views =
    rawViews !== null &&
    rawViews !== "" &&
    Number.isFinite(Number(rawViews)) &&
    Number(rawViews) >= 0
      ? Math.floor(Number(rawViews))
      : null;

  const readTime = Number(data.readTime ?? data.waktu_baca ?? 1);

  return {
    id: data.id ?? data.id_konten,

    kategori: data.type ?? data.jenis_konten ?? "Berita",

    kategoriDetail: data.category ?? data.kategori ?? "",

    judul: data.title ?? data.judul_konten ?? "Tanpa judul",

    tanggal: data.date ?? data.tanggal_publikasi ?? null,

    gambar: data.image ?? data.gambar_sampul ?? "",

    deskripsi: data.summary ?? data.ringkasan ?? "",

    isi: data.body ?? data.isi_konten ?? "",

    penulis: data.author ?? data.penulis ?? "",

    status: data.status ?? data.status_publikasi ?? "Terbit",

    readTime:
      Number.isFinite(readTime) && readTime > 0 ? Math.ceil(readTime) : 1,

    views,
  };
}

function getNomorHalaman(halamanAktif, totalHalaman) {
  if (totalHalaman <= 7) {
    return Array.from({ length: totalHalaman }, (_, index) => index + 1);
  }

  if (halamanAktif <= 4) {
    return [1, 2, 3, 4, 5, "...kanan", totalHalaman];
  }

  if (halamanAktif >= totalHalaman - 3) {
    return [
      1,
      "...kiri",
      totalHalaman - 4,
      totalHalaman - 3,
      totalHalaman - 2,
      totalHalaman - 1,
      totalHalaman,
    ];
  }

  return [
    1,
    "...kiri",
    halamanAktif - 1,
    halamanAktif,
    halamanAktif + 1,
    "...kanan",
    totalHalaman,
  ];
}

function ArtikelCard({ artikel }) {
  const [imageError, setImageError] = useState(false);

  const judul = artikel.judul ?? artikel.title ?? "Tanpa judul";
  const gambar = artikel.gambar ?? artikel.image ?? "";
  const deskripsi = String(artikel.deskripsi ?? artikel.summary ?? "").trim();
  const kategori = artikel.type ?? artikel.kategori ?? "Berita";
  const tanggal = artikel.tanggal ?? artikel.date;

  useEffect(() => {
    setImageError(false);
  }, [gambar]);

  return (
    <Link
      to={`/informasi/${encodeURIComponent(artikel.id)}`}
      className="info-card"
      aria-label={`Baca informasi: ${judul}`}
    >
      <div className="info-card-media">
        {gambar && !imageError ? (
          <img
            src={gambar}
            alt={judul}
            loading="lazy"
            decoding="async"
            onError={() => setImageError(true)}
          />
        ) : (
          <div className="info-image-placeholder">
            <Newspaper size={36} strokeWidth={1.5} />

            <span>Gambar tidak tersedia</span>
          </div>
        )}

        <span className="info-card-category">{kategori}</span>
      </div>

      <div className="info-card-content">
        <time className="info-card-date" dateTime={tanggal || undefined}>
          {formatTanggal(tanggal)}
        </time>

        <h2 className="info-card-title">{judul}</h2>

        {deskripsi.trim() && (
          <p className="info-card-description">{deskripsi}</p>
        )}
      </div>
    </Link>
  );
}

function LoadingArtikel() {
  return (
    <section className="info-loading" role="status" aria-live="polite">
      <div className="info-loading-icon">
        <LoaderCircle size={42} strokeWidth={1.5} aria-hidden="true" />
      </div>
      <h2>Memuat Informasi</h2>
      <p>Mohon tunggu, informasi sedang diambil dari server.</p>
    </section>
  );
}

function ErrorArtikel({ message, onRetry }) {
  return (
    <section className="info-empty info-error" role="alert">
      <div className="info-empty-icon info-error-icon">
        <AlertCircle size={42} strokeWidth={1.5} />
      </div>

      <h2>Gagal Memuat Informasi</h2>

      <p>
        {message ||
          "Terjadi kesalahan saat mengambil informasi. Silakan coba kembali."}
      </p>

      <button type="button" className="info-reset-button" onClick={onRetry}>
        <RefreshCw size={16} />
        Coba Lagi
      </button>
    </section>
  );
}

function Pagination({
  halamanAktif,
  totalHalaman,
  totalArtikel,
  indeksAwal,
  indeksAkhir,
  onPageChange,
}) {
  const nomorHalaman = getNomorHalaman(halamanAktif, totalHalaman);

  if (totalArtikel === 0) {
    return null;
  }

  return (
    <div className="info-pagination-wrapper">
      <p
        className="info-pagination-summary"
        aria-live="polite"
        aria-atomic="true"
      >
        Menampilkan{" "}
        <strong>
          {indeksAwal + 1}–{indeksAkhir}
        </strong>{" "}
        dari <strong>{totalArtikel.toLocaleString("id-ID")}</strong> informasi
      </p>

      {totalHalaman > 1 && (
        <nav
          className="info-pagination"
          aria-label="Navigasi halaman informasi"
        >
          <button
            type="button"
            className="info-pagination-button info-pagination-direction"
            disabled={halamanAktif <= 1}
            onClick={() => onPageChange(halamanAktif - 1)}
            aria-label="Halaman sebelumnya"
          >
            <ChevronLeft size={18} />

            <span>Sebelumnya</span>
          </button>

          <div className="info-pagination-numbers">
            {nomorHalaman.map((nomor) =>
              typeof nomor === "number" ? (
                <button
                  key={nomor}
                  type="button"
                  className={`info-pagination-button ${
                    halamanAktif === nomor ? "info-pagination-active" : ""
                  }`}
                  onClick={() => onPageChange(nomor)}
                  aria-label={`Halaman ${nomor}`}
                  aria-current={halamanAktif === nomor ? "page" : undefined}
                >
                  {nomor}
                </button>
              ) : (
                <span
                  key={nomor}
                  className="info-pagination-ellipsis"
                  aria-hidden="true"
                >
                  ...
                </span>
              ),
            )}
          </div>

          <button
            type="button"
            className="info-pagination-button info-pagination-direction"
            disabled={halamanAktif >= totalHalaman}
            onClick={() => onPageChange(halamanAktif + 1)}
            aria-label="Halaman selanjutnya"
          >
            <span>Selanjutnya</span>

            <ChevronRight size={18} />
          </button>
        </nav>
      )}
    </div>
  );
}

export default function PusatInformasi() {
  const [kategoriAktif, setKategoriAktif] = useState("Semua");

  const [kataKunci, setKataKunci] = useState("");

  const [debouncedKataKunci, setDebouncedKataKunci] = useState("");

  const [halamanAktif, setHalamanAktif] = useState(1);

  const [daftarArtikel, setDaftarArtikel] = useState([]);

  const [totalArtikel, setTotalArtikel] = useState(0);

  const [totalHalaman, setTotalHalaman] = useState(0);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");

  const [reloadKey, setReloadKey] = useState(0);

  const toolbarRef = useRef(null);

  const pencarianTertunda = kataKunci.trim() !== debouncedKataKunci;

  useEffect(() => {
    const timeout = setTimeout(() => {
      setDebouncedKataKunci(kataKunci.trim());
    }, SEARCH_DELAY);

    return () => {
      clearTimeout(timeout);
    };
  }, [kataKunci]);

  useEffect(() => {
    if (pencarianTertunda) {
      return;
    }

    let isActive = true;

    async function fetchArtikel() {
      setLoading(true);
      setError("");

      try {
        const params = new URLSearchParams({
          page: String(halamanAktif),
          limit: String(ARTIKEL_PER_HALAMAN),
        });

        if (kategoriAktif !== "Semua") {
          params.set("type", kategoriAktif);
        }

        if (debouncedKataKunci) {
          params.set("search", debouncedKataKunci);
        }

        const response = await apiRequest(
          `/api/konten/publik?${params.toString()}`,
          {
            method: "GET",
          },
        );

        if (!isActive) {
          return;
        }

        if (!response || response.success === false) {
          throw new Error(response?.message || "Gagal mengambil informasi.");
        }

        if (!Array.isArray(response.data)) {
          throw new Error("Format data informasi dari server tidak valid.");
        }

        const artikel = response.data
          .map(normalizeArtikel)
          .filter(
            (item) =>
              item.id !== null &&
              item.id !== undefined &&
              item.status === "Terbit",
          );

        const pagination = response.pagination;

        if (!pagination) {
          throw new Error("Data pagination tidak tersedia dari server.");
        }

        const total = Number(pagination.total);

        const pages = Number(pagination.totalPages);

        if (
          !Number.isSafeInteger(total) ||
          total < 0 ||
          !Number.isSafeInteger(pages) ||
          pages < 0
        ) {
          throw new Error("Data pagination dari server tidak valid.");
        }

        if (halamanAktif > Math.max(pages, 1)) {
          setHalamanAktif(Math.max(pages, 1));

          return;
        }

        setDaftarArtikel(artikel);
        setTotalArtikel(total);
        setTotalHalaman(pages);
      } catch (err) {
        if (!isActive) {
          return;
        }

        console.error("Gagal mengambil informasi publik:", err);

        setDaftarArtikel([]);
        setTotalArtikel(0);
        setTotalHalaman(0);

        setError(
          err instanceof Error
            ? err.message
            : "Gagal mengambil informasi dari server.",
        );
      } finally {
        if (isActive) {
          setLoading(false);
        }
      }
    }

    fetchArtikel();

    return () => {
      isActive = false;
    };
  }, [
    kategoriAktif,
    debouncedKataKunci,
    halamanAktif,
    reloadKey,
    pencarianTertunda,
  ]);

  const sedangMemuat = loading || pencarianTertunda;

  const memilikiFilter = kategoriAktif !== "Semua" || kataKunci.trim() !== "";

  const indeksAwal = (halamanAktif - 1) * ARTIKEL_PER_HALAMAN;

  const indeksAkhir = Math.min(indeksAwal + daftarArtikel.length, totalArtikel);

  function handleKategori(kategori) {
    if (kategori === kategoriAktif) {
      return;
    }

    setLoading(true);
    setError("");
    setKategoriAktif(kategori);
    setHalamanAktif(1);
  }

  function handlePencarian(value) {
    if (value === kataKunci) {
      return;
    }

    setKataKunci(value);
    setHalamanAktif(1);
    setError("");
  }

  function resetFilter() {
    setKategoriAktif("Semua");
    setKataKunci("");
    setDebouncedKataKunci("");
    setHalamanAktif(1);
    setError("");
    setLoading(true);

    setReloadKey((previous) => previous + 1);
  }

  function handleRetry() {
    setError("");
    setLoading(true);

    setReloadKey((previous) => previous + 1);
  }

  function handlePageChange(nomorHalaman) {
    if (
      nomorHalaman < 1 ||
      nomorHalaman > totalHalaman ||
      nomorHalaman === halamanAktif ||
      sedangMemuat
    ) {
      return;
    }

    setLoading(true);
    setHalamanAktif(nomorHalaman);

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;

    toolbarRef.current?.scrollIntoView({
      behavior: reducedMotion ? "auto" : "smooth",
      block: "start",
    });
  }

  return (
    <main className="info-page">
      <div className="info-container">
        <section className="info-banner">
          <div className="info-banner-content">
            <h1>Pusat Informasi Kelurahan</h1>

            <p>
              Kumpulan berita kegiatan Pemberantasan Sarang Nyamuk (PSN),
              panduan edukasi pencegahan DBD, dan pengumuman resmi bagi warga
              Kelurahan Srengseng Sawah.
            </p>
          </div>
        </section>

        <section
          ref={toolbarRef}
          className="info-toolbar"
          aria-label="Filter dan pencarian informasi"
        >
          <div className="info-filter">
            {KATEGORI.map((kategori) => (
              <button
                key={kategori}
                type="button"
                className={`info-filter-button ${
                  kategoriAktif === kategori ? "info-filter-active" : ""
                }`}
                aria-pressed={kategoriAktif === kategori}
                onClick={() => handleKategori(kategori)}
              >
                {kategori}
              </button>
            ))}
          </div>

          <div className="info-search">
            <Search
              size={19}
              strokeWidth={1.8}
              className="info-search-icon"
              aria-hidden="true"
            />

            <input
              type="search"
              placeholder="Cari informasi..."
              aria-label="Cari informasi"
              value={kataKunci}
              maxLength={200}
              onChange={(event) => handlePencarian(event.target.value)}
            />

            {kataKunci && (
              <button
                type="button"
                className="info-search-clear"
                aria-label="Hapus pencarian"
                onClick={() => handlePencarian("")}
              >
                <X size={16} />
              </button>
            )}
          </div>
        </section>

        {!sedangMemuat && !error && memilikiFilter && (
          <div className="info-result-count" aria-live="polite">
            Ditemukan <strong>{totalArtikel.toLocaleString("id-ID")}</strong>{" "}
            informasi
            {kategoriAktif !== "Semua" && ` kategori ${kategoriAktif}`}
            {kataKunci.trim() && (
              <>
                {" "}
                untuk pencarian <strong>“{kataKunci.trim()}”</strong>
              </>
            )}
          </div>
        )}

        <div aria-busy={sedangMemuat}>
          {sedangMemuat ? (
            <LoadingArtikel />
          ) : error ? (
            <ErrorArtikel message={error} onRetry={handleRetry} />
          ) : daftarArtikel.length > 0 ? (
            <>
              <section
                className="info-grid"
                aria-label="Daftar informasi kelurahan"
              >
                {daftarArtikel.map((artikel) => (
                  <ArtikelCard key={artikel.id} artikel={artikel} />
                ))}
              </section>

              <Pagination
                halamanAktif={halamanAktif}
                totalHalaman={totalHalaman}
                totalArtikel={totalArtikel}
                indeksAwal={indeksAwal}
                indeksAkhir={indeksAkhir}
                onPageChange={handlePageChange}
              />
            </>
          ) : (
            <section className="info-empty">
              <div className="info-empty-icon">
                {memilikiFilter ? (
                  <SearchX size={42} strokeWidth={1.5} />
                ) : (
                  <Newspaper size={42} strokeWidth={1.5} />
                )}
              </div>

              <h2>
                {memilikiFilter
                  ? "Informasi Tidak Ditemukan"
                  : "Belum Ada Informasi"}
              </h2>

              <p>
                {memilikiFilter
                  ? "Tidak ada informasi yang sesuai dengan kategori atau kata kunci pencarian Anda. Silakan gunakan kata kunci lainnya."
                  : "Belum ada informasi yang diterbitkan. Silakan kunjungi kembali halaman ini untuk mendapatkan informasi terbaru dari Kelurahan Srengseng Sawah."}
              </p>

              <button
                type="button"
                className="info-reset-button"
                onClick={memilikiFilter ? resetFilter : handleRetry}
              >
                {!memilikiFilter && <RefreshCw size={16} />}

                {memilikiFilter ? "Tampilkan Semua Informasi" : "Muat Ulang"}
              </button>
            </section>
          )}
        </div>
      </div>
    </main>
  );
}
