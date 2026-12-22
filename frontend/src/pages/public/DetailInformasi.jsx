import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  CalendarDays,
  Clock3,
  Eye,
  CircleCheck,
  Newspaper,
  FileQuestion,
  MapPin,
  LoaderCircle,
  AlertCircle,
  RefreshCw,
} from "lucide-react";

import DOMPurify from "dompurify";

import { apiRequest } from "../../services/api";

import "../../assets/styles/DetailInformasi.css";

const ROUTE_INFORMASI = "/informasi";
const ROUTE_PETA = "/peta-sebaran";

const DEFAULT_AUTHOR = "Kelurahan Srengseng Sawah";
const RELATED_LIMIT = 3;
const WORDS_PER_MINUTE = 180;

const formatterTanggal = new Intl.DateTimeFormat("id-ID", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "Asia/Jakarta",
});

// Format tanggal
function formatTanggal(tanggal) {
  if (!tanggal) return "-";

  const value = String(tanggal);

  const date = /^\d{4}-\d{2}-\d{2}$/.test(value)
    ? new Date(`${value}T00:00:00+07:00`)
    : new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "-";
  }

  return formatterTanggal.format(date);
}

// Normalisasi data dari API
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

  const rawReadTime = Number(data.readTime ?? data.waktu_baca ?? 0);

  const rawPoinPenting = data.poinPenting ?? data.poin_penting ?? [];

  return {
    id: data.id ?? data.id_konten,

    kategori: data.type ?? data.jenis_konten ?? "Berita",

    kategoriDetail: data.category ?? data.kategori ?? "",

    judul: data.title ?? data.judul_konten ?? "Tanpa judul",

    tanggal: data.date ?? data.tanggal_publikasi ?? null,

    penulis: data.author ?? data.penulis ?? DEFAULT_AUTHOR,

    gambar: data.image ?? data.gambar_sampul ?? "",

    deskripsi: data.summary ?? data.ringkasan ?? "",

    isi: data.body ?? data.isi_konten ?? "",

    status: data.status ?? data.status_publikasi ?? "Terbit",

    poinPenting: Array.isArray(rawPoinPenting)
      ? rawPoinPenting.filter(
          (item) => typeof item === "string" && item.trim() !== "",
        )
      : [],

    readTime:
      Number.isFinite(rawReadTime) && rawReadTime > 0
        ? Math.ceil(rawReadTime)
        : null,

    views,
  };
}

// Mengubah karakter khusus menjadi teks HTML yang aman
function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Mendukung artikel HTML dan artikel teks lama
function prepareArticleHtml(content) {
  if (!content) return "";

  if (Array.isArray(content)) {
    return content
      .filter((item) => typeof item === "string")
      .map((item) => `<p>${escapeHtml(item)}</p>`)
      .join("");
  }

  const value = String(content).trim();

  if (!value) return "";

  const isHtml = /<\/?[a-z][\s\S]*?>/i.test(value);

  if (isHtml) {
    return value;
  }

  return value
    .split(/\r?\n\s*\r?\n/)
    .filter((item) => item.trim())
    .map(
      (item) => `<p>${escapeHtml(item.trim()).replace(/\r?\n/g, "<br>")}</p>`,
    )
    .join("");
}

// Sanitasi format Rich Text Editor
function sanitizeArticleHtml(content) {
  const html = prepareArticleHtml(content);

  if (!html) return "";

  const sanitized = DOMPurify.sanitize(html, {
    ALLOWED_TAGS: [
      "p",
      "br",
      "div",
      "span",
      "strong",
      "b",
      "em",
      "i",
      "u",
      "s",
      "strike",
      "del",
      "sub",
      "sup",
      "h1",
      "h2",
      "h3",
      "h4",
      "h5",
      "h6",
      "ul",
      "ol",
      "li",
      "blockquote",
      "hr",
      "a",
      "mark",
      "code",
      "pre",
    ],

    ALLOWED_ATTR: ["href", "title", "target", "rel", "style", "start"],

    FORBID_TAGS: [
      "script",
      "iframe",
      "object",
      "embed",
      "form",
      "input",
      "button",
      "textarea",
      "svg",
      "math",
      "style",
    ],

    ALLOW_DATA_ATTR: false,
  });

  const documentHtml = new DOMParser().parseFromString(sanitized, "text/html");

  // Membatasi inline style sesuai kebutuhan editor.
  documentHtml.body.querySelectorAll("[style]").forEach((element) => {
    const styles = element.style;

    const allowedStyles = [];

    const color = styles.getPropertyValue("color");

    const backgroundColor = styles.getPropertyValue("background-color");

    const fontSize = styles.getPropertyValue("font-size");

    const textAlign = styles.getPropertyValue("text-align");

    const fontWeight = styles.getPropertyValue("font-weight");

    const fontStyle = styles.getPropertyValue("font-style");

    const textDecoration = styles.getPropertyValue("text-decoration");

    if (color && !/url\s*\(/i.test(color)) {
      allowedStyles.push(`color: ${color}`);
    }

    if (backgroundColor && !/url\s*\(/i.test(backgroundColor)) {
      allowedStyles.push(`background-color: ${backgroundColor}`);
    }

    if (/^\d+(\.\d+)?px$/.test(fontSize)) {
      const size = parseFloat(fontSize);

      if (size >= 10 && size <= 72) {
        allowedStyles.push(`font-size: ${size}px`);
      }
    }

    if (["left", "center", "right", "justify"].includes(textAlign)) {
      allowedStyles.push(`text-align: ${textAlign}`);
    }

    if (/^(normal|bold|bolder|lighter|[1-9]00)$/.test(fontWeight)) {
      allowedStyles.push(`font-weight: ${fontWeight}`);
    }

    if (["normal", "italic", "oblique"].includes(fontStyle)) {
      allowedStyles.push(`font-style: ${fontStyle}`);
    }

    if (
      /^(none|underline|line-through)(\s+(underline|line-through))*$/.test(
        textDecoration,
      )
    ) {
      allowedStyles.push(`text-decoration: ${textDecoration}`);
    }

    if (allowedStyles.length > 0) {
      element.setAttribute("style", allowedStyles.join("; "));
    } else {
      element.removeAttribute("style");
    }
  });

  // Mengamankan tautan di dalam artikel.
  documentHtml.body.querySelectorAll("a").forEach((link) => {
    const href = link.getAttribute("href");

    if (!href) {
      link.removeAttribute("target");
      link.removeAttribute("rel");
      return;
    }

    if (/^https?:\/\//i.test(href)) {
      link.setAttribute("target", "_blank");

      link.setAttribute("rel", "noopener noreferrer");
    } else {
      link.removeAttribute("target");
      link.removeAttribute("rel");
    }
  });

  return documentHtml.body.innerHTML;
}

// Estimasi waktu baca
function hitungWaktuBaca(artikel, sanitizedHtml) {
  if (artikel.readTime) {
    return artikel.readTime;
  }

  const documentHtml = new DOMParser().parseFromString(
    sanitizedHtml,
    "text/html",
  );

  const isiArtikel = documentHtml.body.textContent || "";

  const teks = [
    artikel.judul,
    artikel.deskripsi,
    isiArtikel,
    ...artikel.poinPenting,
  ]
    .join(" ")
    .trim();

  const jumlahKata = teks.split(/\s+/).filter(Boolean).length;

  return Math.max(1, Math.ceil(jumlahKata / WORDS_PER_MINUTE));
}

// Gambar sampul
function GambarInformasi({ artikel }) {
  const [imageError, setImageError] = useState(false);

  useEffect(() => {
    setImageError(false);
  }, [artikel.gambar]);

  return (
    <div className="detail-info-media">
      {!artikel.gambar || imageError ? (
        <div className="detail-info-image-placeholder">
          <Newspaper size={48} strokeWidth={1.5} />

          <span>Gambar tidak tersedia</span>
        </div>
      ) : (
        <img
          src={artikel.gambar}
          alt={artikel.judul}
          decoding="async"
          fetchPriority="high"
          onError={() => setImageError(true)}
        />
      )}

      <span className="detail-info-category">{artikel.kategori}</span>
    </div>
  );
}

// Metadata artikel
function MetadataInformasi({ artikel, waktuBaca }) {
  return (
    <div className="detail-info-metadata">
      <span className="detail-info-author">
        {artikel.penulis || DEFAULT_AUTHOR}
      </span>

      <time
        className="detail-info-meta-item"
        dateTime={artikel.tanggal || undefined}
      >
        <CalendarDays size={15} strokeWidth={1.8} />

        <span>{formatTanggal(artikel.tanggal)}</span>
      </time>

      <span className="detail-info-meta-item">
        <Clock3 size={15} strokeWidth={1.8} />

        <span>{waktuBaca} Menit Baca</span>
      </span>

      {artikel.views !== null && (
        <span className="detail-info-meta-item detail-info-views">
          <Eye size={16} strokeWidth={1.8} />

          <span>{artikel.views.toLocaleString("id-ID")} Kali dibaca</span>
        </span>
      )}
    </div>
  );
}

// Isi artikel
function IsiInformasi({ artikel }) {
  const sanitizedHtml = useMemo(
    () => sanitizeArticleHtml(artikel.isi),
    [artikel.isi],
  );

  return (
    <div className="detail-info-article-content">
      <header className="detail-info-heading">
        <h1>{artikel.judul}</h1>
      </header>

      {artikel.deskripsi && (
        <div className="detail-info-highlight">
          <p>{artikel.deskripsi}</p>
        </div>
      )}

      {sanitizedHtml ? (
        <div
          className="detail-info-body detail-info-rich-text"
          dangerouslySetInnerHTML={{
            __html: sanitizedHtml,
          }}
        />
      ) : (
        <div className="detail-info-body">
          <p>Isi informasi belum tersedia.</p>
        </div>
      )}

      {artikel.poinPenting.length > 0 && (
        <section className="detail-info-important">
          <div className="detail-info-important-heading">
            <CircleCheck size={19} strokeWidth={1.8} />

            <h2>Poin Penting untuk Warga:</h2>
          </div>

          <ul>
            {artikel.poinPenting.map((poin, index) => (
              <li key={`${index}-${poin}`}>{poin}</li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

// Informasi lainnya
function InformasiTerkait({ daftarArtikel, loading, error, onRetry }) {
  return (
    <section className="detail-info-related-card">
      <h2>Informasi Lainnya</h2>

      {loading ? (
        <div className="detail-info-related-loading" role="status">
          <LoaderCircle size={22} className="detail-info-spinner" />

          <span>Memuat informasi...</span>
        </div>
      ) : error ? (
        <div className="detail-info-related-empty">
          <p>Gagal memuat informasi lainnya.</p>

          <button
            type="button"
            className="detail-info-related-retry"
            onClick={onRetry}
          >
            <RefreshCw size={14} />
            Coba Lagi
          </button>
        </div>
      ) : daftarArtikel.length > 0 ? (
        <div className="detail-info-related-list">
          {daftarArtikel.map((item) => (
            <Link
              key={item.id}
              to={`${ROUTE_INFORMASI}/${encodeURIComponent(item.id)}`}
              className="detail-info-related-item"
            >
              <div className="detail-info-related-meta">
                <span className="detail-info-related-category">
                  {item.kategori}
                </span>

                <time dateTime={item.tanggal || undefined}>
                  {formatTanggal(item.tanggal)}
                </time>
              </div>

              <h3>{item.judul}</h3>
            </Link>
          ))}
        </div>
      ) : (
        <div className="detail-info-related-empty">
          <Newspaper size={25} strokeWidth={1.5} />

          <p>Belum ada informasi lainnya.</p>
        </div>
      )}

      <Link to={ROUTE_INFORMASI} className="detail-info-all-button">
        Lihat Semua Informasi
        <ArrowRight size={17} strokeWidth={2} />
      </Link>
    </section>
  );
}

// Peta sebaran
function InformasiPeta() {
  return (
    <section className="detail-info-map-card">
      <h2>Cek Kondisi Wilayah RW Anda</h2>

      <p>
        Pantau nilai Angka Bebas Jentik (ABJ) terbaru di lingkungan tempat
        tinggal Anda melalui peta interaktif.
      </p>

      <Link to={ROUTE_PETA} className="detail-info-map-button">
        <MapPin size={18} strokeWidth={1.8} />
        Lihat Peta Sebaran
      </Link>
    </section>
  );
}

// Loading halaman
function LoadingInformasi() {
  return (
    <section
      className="detail-info-empty detail-info-loading"
      role="status"
      aria-live="polite"
    >
      <div className="detail-info-empty-icon">
        <LoaderCircle
          size={46}
          strokeWidth={1.6}
          className="detail-info-spinner"
        />
      </div>

      <h1>Memuat Informasi</h1>

      <p>Mohon tunggu, informasi sedang diambil dari server.</p>
    </section>
  );
}

// Informasi tidak ditemukan
function InformasiTidakDitemukan() {
  return (
    <section className="detail-info-empty">
      <div className="detail-info-empty-icon">
        <FileQuestion size={46} strokeWidth={1.5} />
      </div>

      <h1>Informasi Tidak Ditemukan</h1>

      <p>
        Informasi yang Anda cari tidak tersedia, belum diterbitkan, atau mungkin
        telah dihapus. Silakan kembali ke halaman Pusat Informasi untuk melihat
        informasi lainnya.
      </p>

      <Link to={ROUTE_INFORMASI} className="detail-info-all-button">
        <ArrowLeft size={17} />
        Kembali ke Pusat Informasi
      </Link>
    </section>
  );
}

// Error halaman
function ErrorInformasi({ onRetry }) {
  return (
    <section className="detail-info-empty detail-info-error" role="alert">
      <div className="detail-info-empty-icon detail-info-error-icon">
        <AlertCircle size={46} strokeWidth={1.5} />
      </div>

      <h1>Gagal Memuat Informasi</h1>

      <p>
        Terjadi kesalahan saat mengambil informasi. Silakan periksa koneksi
        internet Anda dan coba kembali.
      </p>

      <div className="detail-info-error-actions">
        <button
          type="button"
          className="detail-info-all-button"
          onClick={onRetry}
        >
          <RefreshCw size={17} />
          Coba Lagi
        </button>

        <Link to={ROUTE_INFORMASI} className="detail-info-error-back">
          <ArrowLeft size={17} />
          Kembali ke Pusat Informasi
        </Link>
      </div>
    </section>
  );
}

// Halaman detail informasi
export default function DetailInformasi() {
  const { id } = useParams();

  const [artikel, setArtikel] = useState(null);

  const [informasiTerkait, setInformasiTerkait] = useState([]);

  const [loading, setLoading] = useState(true);

  const [loadingTerkait, setLoadingTerkait] = useState(true);

  const [error, setError] = useState(false);

  const [errorTerkait, setErrorTerkait] = useState(false);

  const [notFound, setNotFound] = useState(false);

  const [reloadKey, setReloadKey] = useState(0);

  const [reloadTerkaitKey, setReloadTerkaitKey] = useState(0);

  const [loadedId, setLoadedId] = useState(null);

  const [loadedRelatedId, setLoadedRelatedId] = useState(null);

  const validId =
    typeof id === "string" &&
    /^\d+$/.test(id) &&
    Number.isSafeInteger(Number(id)) &&
    Number(id) > 0;

  // Kembali ke atas ketika artikel berubah.
  useEffect(() => {
    window.scrollTo({
      top: 0,
      left: 0,
      behavior: "instant",
    });
  }, [id]);

  // Mengambil detail artikel.
  useEffect(() => {
    let isActive = true;

    setArtikel(null);
    setError(false);
    setNotFound(false);
    setLoading(true);

    if (!validId) {
      setNotFound(true);
      setLoading(false);
      setLoadedId(id);

      return;
    }

    async function fetchDetailInformasi() {
      try {
        const response = await apiRequest(
          `/api/konten/publik/${encodeURIComponent(id)}`,
          {
            method: "GET",
          },
        );

        if (!isActive) return;

        if (!response || response.success === false) {
          const requestError = new Error(
            response?.message || "Gagal mengambil informasi.",
          );

          requestError.status = response?.statusCode ?? response?.status;

          throw requestError;
        }

        const data = response.data;

        if (data === null) {
          setNotFound(true);
          return;
        }

        if (!data || typeof data !== "object" || Array.isArray(data)) {
          throw new Error("Format detail informasi tidak valid.");
        }

        const normalized = normalizeArtikel(data);

        if (
          normalized.id === null ||
          normalized.id === undefined ||
          String(normalized.id) !== String(id) ||
          normalized.status !== "Terbit"
        ) {
          setNotFound(true);
          return;
        }

        setArtikel(normalized);
      } catch (err) {
        if (!isActive) return;

        const status = Number(
          err?.status ?? err?.statusCode ?? err?.response?.status,
        );

        if (status === 404) {
          setNotFound(true);
        } else {
          console.error("Gagal mengambil detail informasi:", err);

          setError(true);
        }
      } finally {
        if (isActive) {
          setLoadedId(id);
          setLoading(false);
        }
      }
    }

    fetchDetailInformasi();

    return () => {
      isActive = false;
    };
  }, [id, validId, reloadKey]);

  // Mengambil informasi lainnya secara terpisah.
  useEffect(() => {
    let isActive = true;

    setInformasiTerkait([]);
    setErrorTerkait(false);
    setLoadingTerkait(true);

    if (!validId || !artikel || String(artikel.id) !== String(id)) {
      setLoadingTerkait(false);
      return;
    }

    async function fetchInformasiTerkait() {
      try {
        const params = new URLSearchParams({
          page: "1",
          limit: String(RELATED_LIMIT + 1),
          excludeId: String(id),
        });

        const response = await apiRequest(
          `/api/konten/publik?${params.toString()}`,
          {
            method: "GET",
          },
        );

        if (!isActive) return;

        if (
          !response ||
          response.success === false ||
          !Array.isArray(response.data)
        ) {
          throw new Error("Gagal mengambil informasi lainnya.");
        }

        const uniqueArticles = new Map();

        response.data
          .map(normalizeArtikel)
          .filter(
            (item) =>
              item.id !== null &&
              item.id !== undefined &&
              String(item.id) !== String(id) &&
              item.status === "Terbit",
          )
          .forEach((item) => {
            uniqueArticles.set(String(item.id), item);
          });

        const related = Array.from(uniqueArticles.values()).slice(
          0,
          RELATED_LIMIT,
        );

        setInformasiTerkait(related);
      } catch (err) {
        if (!isActive) return;

        console.error("Gagal mengambil informasi lainnya:", err);

        setErrorTerkait(true);
      } finally {
        if (isActive) {
          setLoadedRelatedId(id);
          setLoadingTerkait(false);
        }
      }
    }

    fetchInformasiTerkait();

    return () => {
      isActive = false;
    };
  }, [id, validId, artikel, reloadTerkaitKey]);

  const sedangMemuat = loading || loadedId !== id;

  const sedangMemuatTerkait = loadingTerkait || loadedRelatedId !== id;

  // Mengatur judul tab browser.
  useEffect(() => {
    const judulSebelumnya = document.title;

    if (sedangMemuat) {
      document.title = "Memuat Informasi | PSN Srengseng Sawah";
    } else if (artikel) {
      document.title = `${artikel.judul} | PSN Srengseng Sawah`;
    } else if (notFound) {
      document.title = "Informasi Tidak Ditemukan | PSN Srengseng Sawah";
    } else {
      document.title = "Detail Informasi | PSN Srengseng Sawah";
    }

    return () => {
      document.title = judulSebelumnya;
    };
  }, [artikel, sedangMemuat, notFound]);

  const waktuBaca = useMemo(() => {
    if (!artikel) return 1;

    return hitungWaktuBaca(artikel, sanitizeArticleHtml(artikel.isi));
  }, [artikel]);

  function handleRetry() {
    setError(false);
    setNotFound(false);
    setLoading(true);

    setReloadKey((previous) => previous + 1);
  }

  function handleRetryTerkait() {
    setErrorTerkait(false);
    setLoadingTerkait(true);

    setReloadTerkaitKey((previous) => previous + 1);
  }

  return (
    <main className="detail-info-page">
      <div className="detail-info-container">
        <div className="detail-info-navigation">
          <Link to={ROUTE_INFORMASI} className="detail-info-back-button">
            <ArrowLeft size={18} strokeWidth={1.8} />
            Kembali ke Pusat Informasi
          </Link>
        </div>

        {sedangMemuat ? (
          <LoadingInformasi />
        ) : error ? (
          <ErrorInformasi onRetry={handleRetry} />
        ) : notFound || !artikel ? (
          <InformasiTidakDitemukan />
        ) : (
          <div className="detail-info-grid">
            <article className="detail-info-article">
              <GambarInformasi key={artikel.id} artikel={artikel} />

              <MetadataInformasi artikel={artikel} waktuBaca={waktuBaca} />

              <IsiInformasi artikel={artikel} />
            </article>

            <aside
              className="detail-info-sidebar"
              aria-label="Informasi lainnya"
            >
              <InformasiTerkait
                daftarArtikel={informasiTerkait}
                loading={sedangMemuatTerkait}
                error={errorTerkait}
                onRetry={handleRetryTerkait}
              />

              <InformasiPeta />
            </aside>
          </div>
        )}
      </div>
    </main>
  );
}
