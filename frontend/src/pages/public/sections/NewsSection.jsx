import { useEffect, useState } from "react";
import { ArrowRight, CalendarDays } from "lucide-react";
import SectionTitle from "./SectionTitle";
import { apiRequest } from "../../../services/api";
const API_URL = "/api/konten/publik";
function getImageUrl(image) {
  if (!image) return "";
  if (/^(data:image|https?:\/\/)/i.test(image)) return image;
  return `${(import.meta.env.VITE_API_URL || "").replace(/\/$/, "")}${image.startsWith("/") ? "" : "/"}${image}`;
}
function formatDate(date) {
  if (!date) return "-";
  const d = new Date(date);
  return Number.isNaN(d.getTime())
    ? date
    : d.toLocaleDateString("id-ID", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      });
}
function NewsImage({ item }) {
  const [failed, setFailed] = useState(false);
  return item.image && !failed ? (
    <img
      src={getImageUrl(item.image)}
      alt={item.title}
      loading="lazy"
      onError={() => setFailed(true)}
    />
  ) : (
    <div className="news-image-placeholder">Tidak ada gambar</div>
  );
}
export default function NewsSection() {
  const [news, setNews] = useState([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(""),
    [all, setAll] = useState(false);
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const response = await apiRequest(API_URL);
        const published = (response.data || [])
          .filter(
            (item) => String(item.status).trim().toLowerCase() === "terbit",
          )
          .sort((a, b) => new Date(b.date) - new Date(a.date));
        if (active) setNews(published);
      } catch (e) {
        if (active) setError("Informasi terbaru gagal dimuat.");
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, []);
  const featured = news[0];
  return (
    <section className="section" id="informasi">
      <SectionTitle
        title="Informasi Terbaru"
        subtitle="Informasi, edukasi, dan pengumuman seputar kegiatan PSN."
        action={
          news.length > 4 && (
            <button className="text-link" onClick={() => setAll((v) => !v)}>
              {all ? "Tampilkan Lebih Sedikit" : "Lihat Semua"}{" "}
              <ArrowRight size={14} />
            </button>
          )
        }
      />
      {loading ? (
        <div className="news-empty">Memuat informasi terbaru...</div>
      ) : error ? (
        <div className="news-error">{error}</div>
      ) : !featured ? (
        <div className="news-empty">Belum ada informasi yang diterbitkan.</div>
      ) : (
        <div className="news-grid">
          <article className="featured-news">
            <div className="featured-media">
              <NewsImage key={featured.image} item={featured} />
              <span className="tag">{featured.category || featured.type}</span>
            </div>
            <div className="featured-overlay">
              <small>
                <CalendarDays size={14} /> {formatDate(featured.date)}
              </small>
              <h3>{featured.title}</h3>
              <p>{featured.summary}</p>
            </div>
          </article>
          <div className="news-list">
            {news.slice(1, all ? undefined : 4).map((item) => (
              <article className="news-row" key={item.id}>
                <div className="news-thumb">
                  <NewsImage key={item.image} item={item} />
                </div>
                <div>
                  <div className="news-meta">
                    <span className="tag muted-tag">
                      {item.category || item.type}
                    </span>
                    <small>{formatDate(item.date)}</small>
                  </div>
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
