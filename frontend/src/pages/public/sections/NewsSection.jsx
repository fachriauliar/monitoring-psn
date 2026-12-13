
import { useEffect, useState } from "react";
import { ArrowRight } from "lucide-react";
import SectionTitle from "./SectionTitle";
import { apiRequest } from "../../../services/api";

// ======================================================
// API ENDPOINT
// ======================================================

const API_URL = "/api/konten/publik";

// ======================================================
// FORMAT URL GAMBAR
// ======================================================

function getImageUrl(image) {
  if (!image) return "";

  // Jika gambar berupa Base64
  if (image.startsWith("data:image")) {
    return image;
  }

  // Jika gambar sudah berupa URL lengkap
  if (image.startsWith("http://") || image.startsWith("https://")) {
    return image;
  }

  // Jika gambar berupa path dari backend
  const serverUrl = import.meta.env.VITE_API_URL || "";

  return `${serverUrl.replace(/\/$/, "")}${
    image.startsWith("/") ? "" : "/"
  }${image}`;
}

// ======================================================
// FORMAT TANGGAL
// ======================================================

function formatDate(date) {
  if (!date) return "-";

  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) {
    return date;
  }

  return parsedDate.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

// ======================================================
// KOMPONEN INFORMASI TERBARU
// ======================================================

function NewsSection() {
  const [news, setNews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // ====================================================
  // AMBIL DATA KONTEN PUBLIK
  // ====================================================

  useEffect(() => {
    const fetchNews = async () => {
      try {
        setLoading(true);
        setError("");

        const response = await apiRequest(API_URL);

        // Ambil konten yang diterbitkan
        const publishedNews = (response.data || [])
          .filter(
            (item) =>
              String(item.status).trim().toLowerCase() === "terbit",
          )
          .sort((a, b) => {
            return (
              new Date(b.date).getTime() -
              new Date(a.date).getTime()
            );
          });

        setNews(publishedNews);
      } catch (err) {
        console.error(
          "Gagal mengambil informasi terbaru:",
          err,
        );

        setError("Informasi terbaru gagal dimuat.");
      } finally {
        setLoading(false);
      }
    };

    fetchNews();
  }, []);

  // ====================================================
  // PEMBAGIAN INFORMASI
  // ====================================================

  const featuredNews = news[0];
  const otherNews = news.slice(1, 4);

  // ====================================================
  // RENDER
  // ====================================================

  return (
    <section className="section" id="informasi">
      <SectionTitle
        title="Informasi Terbaru"
        subtitle="Informasi, edukasi, dan pengumuman seputar kegiatan PSN."
        action={
          <a className="text-link" href="#informasi">
            Lihat Semua <ArrowRight size={14} />
          </a>
        }
      />

      {/* KONDISI LOADING */}
      {loading ? (
        <div className="news-empty">
          Memuat informasi terbaru...
        </div>
      ) : error ? (
        /* KONDISI ERROR */
        <div className="news-error">
          {error}
        </div>
      ) : news.length === 0 ? (
        /* BELUM ADA INFORMASI */
        <div className="news-empty">
          Belum ada informasi yang diterbitkan.
        </div>
      ) : (
        /* DAFTAR INFORMASI */
        <div className="news-grid">

          {/* BERITA UTAMA */}
          <article className="featured-news">
            {featuredNews.image ? (
              <img
                src={getImageUrl(featuredNews.image)}
                alt={featuredNews.title}
              />
            ) : (
              <div className="news-image-placeholder">
                Tidak ada gambar
              </div>
            )}

            <div className="featured-overlay">
              <span className="tag">
                {featuredNews.category || featuredNews.type}
              </span>

              <small>
                {formatDate(featuredNews.date)}
              </small>

              <h3>{featuredNews.title}</h3>

              <p>{featuredNews.summary}</p>
            </div>
          </article>

          {/* DAFTAR INFORMASI LAINNYA */}
          <div className="news-list">
            {otherNews.map((item) => (
              <article
                className="news-row"
                key={item.id}
              >
                {item.image ? (
                  <img
                    src={getImageUrl(item.image)}
                    alt={item.title}
                  />
                ) : (
                  <div className="news-image-placeholder">
                    Tidak ada gambar
                  </div>
                )}

                <div>
                  <span className="tag muted-tag">
                    {item.category || item.type}
                  </span>

                  <small>
                    {formatDate(item.date)}
                  </small>

                  <h3>{item.title}</h3>

                  <p>{item.summary}</p>
                </div>
              </article>
            ))}
          </div>

        </div>
      )}
    </section>
  );
}

export default NewsSection;
