import TombolEkspor from "../../../components/common/TombolEkspor";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Plus,
  Search,
  FileText,
  Newspaper,
  Globe,
  Megaphone,
  Eye,
  Pencil,
  Trash2,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Image,
} from "lucide-react";

import { apiRequest } from "../../../services/api";
import { useAuth } from "../../../contexts/AuthContext";
import KontenForm from "./KontenForm";

import "./KelolaKonten.css";

// ======================================================
// KONSTANTA
// ======================================================

const API_URL = "/api/konten";
const ITEMS_PER_PAGE = 10;

const contentTypes = ["Berita", "Edukasi", "Pengumuman"];

// ======================================================
// HELPER
// ======================================================

// Format tanggal Indonesia
const formatDate = (date) => {
  if (!date) return "-";

  const value = String(date).slice(0, 10);
  const parsedDate = new Date(`${value}T00:00:00`);

  if (Number.isNaN(parsedDate.getTime())) {
    return "-";
  }

  return parsedDate.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
};

// Normalisasi data dari backend
const normalizeContent = (item) => ({
  id: item.id_konten ?? item.id ?? item.idKonten,
  type: item.jenis_konten ?? item.type ?? "Berita",
  title: item.judul_konten ?? item.title ?? "",
  category: item.kategori ?? item.category ?? "Lainnya",
  image: item.gambar_sampul ?? item.image ?? "",
  summary: item.ringkasan ?? item.summary ?? "",
  body: item.isi_konten ?? item.body ?? "",
  author: item.penulis ?? item.author ?? "",
  status: item.status_publikasi ?? item.status ?? "Draf",
  date:
    item.tanggal_publikasi ??
    item.created_at ??
    item.tanggal_dibuat ??
    item.date ??
    null,
});

// Mengambil data dari response API
const extractContents = (response) => {
  if (Array.isArray(response)) {
    return response;
  }

  if (Array.isArray(response?.data)) {
    return response.data;
  }

  if (Array.isArray(response?.data?.data)) {
    return response.data.data;
  }

  if (Array.isArray(response?.konten)) {
    return response.konten;
  }

  return [];
};

// ======================================================
// KOMPONEN UTAMA
// ======================================================

export default function KelolaKonten() {
  const { user } = useAuth();

  // ====================================================
  // ROLE PENGGUNA
  // ====================================================

  const role = String(user?.role || user?.nama_role || "")
    .trim()
    .toLowerCase();

  const isAdmin = role === "admin";

  // ====================================================
  // STATE DATA
  // ====================================================

  const [contents, setContents] = useState([]);

  const [loading, setLoading] = useState(true);

  const [saving, setSaving] = useState(false);

  const [deletingId, setDeletingId] = useState(null);

  // ====================================================
  // STATE FILTER DAN PENCARIAN
  // ====================================================

  const [search, setSearch] = useState("");

  const [filterType, setFilterType] = useState("all");

  const [filterStatus, setFilterStatus] = useState("all");

  const [currentPage, setCurrentPage] = useState(1);

  // ====================================================
  // STATE HALAMAN FORM
  // ====================================================

  const [formPage, setFormPage] = useState(null);

  // ====================================================
  // STATE NOTIFIKASI
  // ====================================================

  const [notice, setNotice] = useState("");

  const [noticeType, setNoticeType] = useState("success");

  // ====================================================
  // NOTIFIKASI
  // ====================================================

  const showNotice = (message, type = "success") => {
    setNotice(message);
    setNoticeType(type);
  };

  // ====================================================
  // MENGAMBIL DATA KONTEN
  // ====================================================

  const fetchContents = useCallback(async () => {
    try {
      setLoading(true);

      const result = await apiRequest(API_URL, {
        method: "GET",
      });

      const data = extractContents(result);

      setContents(data.map(normalizeContent));
    } catch (error) {
      console.error("FETCH KONTEN ERROR:", error);

      showNotice(error.message || "Gagal mengambil data konten.", "error");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchContents();
  }, [fetchContents]);

  // ====================================================
  // FILTER DAN PENCARIAN
  // ====================================================

  const filteredContents = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    return contents.filter((item) => {
      const searchableText = [
        item.title,
        item.author,
        item.category,
        item.summary,
      ]
        .join(" ")
        .toLowerCase();

      const matchSearch = !keyword || searchableText.includes(keyword);

      const matchType = filterType === "all" || item.type === filterType;

      const matchStatus =
        filterStatus === "all" || item.status === filterStatus;

      return matchSearch && matchType && matchStatus;
    });
  }, [contents, search, filterType, filterStatus]);

  // ====================================================
  // PAGINATION
  // ====================================================

  const totalPages = Math.max(
    1,
    Math.ceil(filteredContents.length / ITEMS_PER_PAGE),
  );

  const visibleContents = filteredContents.slice(
    (currentPage - 1) * ITEMS_PER_PAGE,
    currentPage * ITEMS_PER_PAGE,
  );

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  // ====================================================
  // STATISTIK
  // ====================================================

  const totalBerita = contents.filter((item) => item.type === "Berita").length;

  const totalEdukasi = contents.filter(
    (item) => item.type === "Edukasi",
  ).length;

  const totalPengumuman = contents.filter(
    (item) => item.type === "Pengumuman",
  ).length;

  // ====================================================
  // MEMBUKA HALAMAN FORM
  // ====================================================

  const openFormPage = (type, data = null) => {
    // Superadmin hanya boleh melihat detail.
    if (!isAdmin && (type === "add" || type === "edit")) {
      return;
    }

    setNotice("");

    setFormPage({
      type,
      data,
    });
  };

  // ====================================================
  // MENUTUP HALAMAN FORM
  // ====================================================

  const closeFormPage = () => {
    if (saving) return;

    setFormPage(null);
  };

  // ====================================================
  // TAMBAH DAN EDIT KONTEN
  // ====================================================

  const saveContent = async (formData) => {
    if (
      !isAdmin ||
      !formPage ||
      !["add", "edit"].includes(formPage.type) ||
      saving
    )
      return;

    try {
      setSaving(true);

      const isEdit = formPage.type === "edit";

      const payload = {
        jenis_konten: formData.type,
        judul_konten: formData.title.trim(),
        kategori: formData.category,
        gambar_sampul: formData.image || null,
        ringkasan: formData.summary.trim(),
        isi_konten: formData.body.trim(),
        penulis: formData.author.trim(),
        status_publikasi: formData.status,
      };

      const result = await apiRequest(
        isEdit ? `${API_URL}/${formPage.data.id}` : API_URL,
        {
          method: isEdit ? "PUT" : "POST",
          body: payload,
        },
      );

      await fetchContents();

      setFormPage(null);

      setCurrentPage(1);

      showNotice(
        result.message ||
          (isEdit
            ? "Konten berhasil diperbarui."
            : "Konten berhasil ditambahkan."),
      );
    } catch (error) {
      console.error("SAVE KONTEN ERROR:", error);

      showNotice(error.message || "Gagal menyimpan konten.", "error");
    } finally {
      setSaving(false);
    }
  };

  // ====================================================
  // HAPUS KONTEN
  // ====================================================

  const deleteContent = async (item) => {
    if (!isAdmin || deletingId !== null) {
      return;
    }

    const confirmed = window.confirm(
      `Apakah Anda yakin ingin menghapus konten "${item.title}"?`,
    );

    if (!confirmed) return;

    try {
      setDeletingId(item.id);

      const result = await apiRequest(`${API_URL}/${item.id}`, {
        method: "DELETE",
      });

      setContents((current) =>
        current.filter((content) => content.id !== item.id),
      );

      showNotice(result.message || "Konten berhasil dihapus.");
    } catch (error) {
      console.error("DELETE KONTEN ERROR:", error);

      showNotice(error.message || "Gagal menghapus konten.", "error");
    } finally {
      setDeletingId(null);
    }
  };

  // ====================================================
  // RESET FILTER
  // ====================================================

  const resetFilters = () => {
    setSearch("");
    setFilterType("all");
    setFilterStatus("all");
    setCurrentPage(1);
  };

  // ====================================================
  // PINDAH HALAMAN
  // ====================================================

  const changePage = (page) => {
    setCurrentPage(Math.min(Math.max(page, 1), totalPages));
  };

  // ====================================================
  // BADGE JENIS KONTEN
  // ====================================================

  const renderTypeBadge = (type) => (
    <span className={`kelola-konten-type-badge ${String(type).toLowerCase()}`}>
      {type}
    </span>
  );

  // ====================================================
  // BADGE STATUS
  // ====================================================

  const renderStatusBadge = (status) => (
    <span
      className={`kelola-konten-status-badge ${String(status).toLowerCase()}`}
    >
      {status}
    </span>
  );

  // ====================================================
  // TAMPILAN
  // ====================================================

  if (formPage) {
    return (
      <KontenForm
        key={`${formPage.type}-${formPage.data?.id ?? "new"}`}
        mode={formPage.type}
        data={formPage.data}
        user={user}
        saving={saving}
        error={noticeType === "error" ? notice : ""}
        onClose={closeFormPage}
        onSubmit={saveContent}
      />
    );
  }

  return (
    <div className="kelola-konten-page">
      {/* HEADER HALAMAN */}

      <div className="kelola-konten-page-heading">
        <div className="kelola-konten-heading-content">
          <div className="kelola-konten-heading-icon">
            <Newspaper size={27} />
          </div>

          <div className="kelola-konten-heading-text">
            <h1>Kelola Konten Berita dan Pengumuman</h1>

            <p>
              Kelola publikasi artikel berita, informasi edukasi kesehatan, dan
              pengumuman resmi wilayah.
            </p>
          </div>
        </div>
      <TombolEkspor jenis="konten" title="Kelola Konten" />
      </div>

      {/* RINGKASAN DATA */}

      <div className="kelola-konten-summary-grid">
        <div className="kelola-konten-summary-card">
          <div className="kelola-konten-summary-icon blue">
            <FileText size={23} />
          </div>

          <div>
            <span>Total Konten</span>
            <strong>{contents.length}</strong>
          </div>
        </div>

        <div className="kelola-konten-summary-card">
          <div className="kelola-konten-summary-icon purple">
            <Newspaper size={23} />
          </div>

          <div>
            <span>Berita</span>
            <strong>{totalBerita}</strong>
          </div>
        </div>

        <div className="kelola-konten-summary-card">
          <div className="kelola-konten-summary-icon orange">
            <Globe size={23} />
          </div>

          <div>
            <span>Edukasi</span>
            <strong>{totalEdukasi}</strong>
          </div>
        </div>

        <div className="kelola-konten-summary-card">
          <div className="kelola-konten-summary-icon green">
            <Megaphone size={23} />
          </div>

          <div>
            <span>Pengumuman</span>
            <strong>{totalPengumuman}</strong>
          </div>
        </div>
      </div>

      {/* NOTIFIKASI */}

      {notice && (
        <div className={`kelola-konten-notice ${noticeType}`} role="status">
          <span>{notice}</span>

          <button
            type="button"
            onClick={() => setNotice("")}
            aria-label="Tutup notifikasi"
          >
            ×
          </button>
        </div>
      )}

      {/* PANEL DAFTAR KONTEN */}

      <section className="kelola-konten-panel">
        {/* HEADER PANEL */}

        <div className="kelola-konten-panel-heading">
          <div>
            <h2>Daftar Konten</h2>

            <p>
              Kelola publikasi berita, edukasi kesehatan, dan pengumuman
              wilayah.
            </p>
          </div>

          {isAdmin && (
            <button
              type="button"
              className="kelola-konten-button kelola-konten-button-primary"
              onClick={() => openFormPage("add")}
            >
              <Plus size={19} />
              Tambah Konten
            </button>
          )}
        </div>

        {/* PENCARIAN DAN FILTER */}

        <div className="kelola-konten-table-tools">
          <label className="kelola-konten-search">
            <Search size={17} />

            <input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setCurrentPage(1);
              }}
              placeholder="Cari judul atau penulis..."
            />
          </label>

          <select
            value={filterType}
            onChange={(event) => {
              setFilterType(event.target.value);
              setCurrentPage(1);
            }}
            aria-label="Filter jenis konten"
          >
            <option value="all">Semua Jenis</option>

            {contentTypes.map((type) => (
              <option key={type} value={type}>
                {type}
              </option>
            ))}
          </select>

          <select
            value={filterStatus}
            onChange={(event) => {
              setFilterStatus(event.target.value);
              setCurrentPage(1);
            }}
            aria-label="Filter status konten"
          >
            <option value="all">Semua Status</option>
            <option value="Terbit">Terbit</option>
            <option value="Draf">Draf</option>
          </select>

          <button
            type="button"
            className="kelola-konten-reset-button"
            title="Reset filter"
            onClick={resetFilters}
          >
            <RotateCcw size={16} />
          </button>
        </div>

        {/* TABEL DATA */}

        <div className="kelola-konten-table-wrap">
          <table className="kelola-konten-table">
            <thead>
              <tr>
                <th>No.</th>
                <th>Judul Konten</th>
                <th>Jenis Konten</th>
                <th>Kategori</th>
                <th>Penulis</th>
                <th>Tanggal</th>
                <th>Status</th>
                <th>Aksi</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="8" className="kelola-konten-table-empty">
                    Memuat data konten...
                  </td>
                </tr>
              ) : visibleContents.length > 0 ? (
                visibleContents.map((item, index) => (
                  <tr key={item.id ?? index}>
                    <td>{(currentPage - 1) * ITEMS_PER_PAGE + index + 1}</td>

                    {/* JUDUL DAN GAMBAR */}

                    <td>
                      <div className="kelola-konten-title-cell">
                        {item.image ? (
                          <img src={item.image} alt="" />
                        ) : (
                          <div className="kelola-konten-image-placeholder">
                            <Image size={19} />
                          </div>
                        )}

                        <div>
                          <strong>{item.title}</strong>
                          <span>{item.summary}</span>
                        </div>
                      </div>
                    </td>

                    {/* JENIS */}

                    <td>{renderTypeBadge(item.type)}</td>

                    {/* KATEGORI */}

                    <td>{item.category}</td>

                    {/* PENULIS */}

                    <td>{item.author}</td>

                    {/* TANGGAL */}

                    <td>{formatDate(item.date)}</td>

                    {/* STATUS */}

                    <td>{renderStatusBadge(item.status)}</td>

                    {/* AKSI */}

                    <td>
                      <div className="kelola-konten-row-actions">
                        {isAdmin ? (
                          <>
                            <button
                              type="button"
                              className="kelola-konten-action-view"
                              title="Lihat detail"
                              onClick={() => openFormPage("detail", item)}
                            >
                              <Eye size={16} />
                            </button>

                            <button
                              type="button"
                              className="kelola-konten-action-edit"
                              title="Edit konten"
                              onClick={() => openFormPage("edit", item)}
                            >
                              <Pencil size={16} />
                            </button>

                            <button
                              type="button"
                              className="kelola-konten-action-delete"
                              title="Hapus konten"
                              disabled={deletingId === item.id}
                              onClick={() => deleteContent(item)}
                            >
                              <Trash2 size={16} />
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            className="kelola-konten-button-detail"
                            onClick={() => openFormPage("detail", item)}
                          >
                            <FileText size={14} />
                            Lihat Detail
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="8" className="kelola-konten-table-empty">
                    {contents.length === 0
                      ? "Belum ada data konten."
                      : "Tidak ada konten yang sesuai dengan pencarian atau filter."}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* FOOTER TABEL */}

        <div className="kelola-konten-table-foot">
          <span>
            Menampilkan{" "}
            {visibleContents.length
              ? (currentPage - 1) * ITEMS_PER_PAGE + 1
              : 0}
            –{(currentPage - 1) * ITEMS_PER_PAGE + visibleContents.length} dari{" "}
            {filteredContents.length} konten
          </span>

          <div className="kelola-konten-pagination">
            <button
              type="button"
              onClick={() => changePage(currentPage - 1)}
              disabled={currentPage === 1}
              aria-label="Halaman sebelumnya"
            >
              <ChevronLeft size={17} />
            </button>

            {Array.from({ length: totalPages }, (_, index) => index + 1).map(
              (page) => (
                <button
                  type="button"
                  key={page}
                  className={page === currentPage ? "active" : ""}
                  onClick={() => changePage(page)}
                >
                  {page}
                </button>
              ),
            )}

            <button
              type="button"
              onClick={() => changePage(currentPage + 1)}
              disabled={currentPage === totalPages}
              aria-label="Halaman selanjutnya"
            >
              <ChevronRight size={17} />
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
