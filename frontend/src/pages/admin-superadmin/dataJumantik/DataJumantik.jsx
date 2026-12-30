import TombolEkspor from "../../../components/common/TombolEkspor";
import { useCallback, useEffect, useMemo, useState } from "react";
import { apiRequest } from "../../../services/api";
import "./DataJumantik.css";
import {
  Eye,
  Pencil,
  Trash2,
  FileText,
  Users,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { useAuth } from "../../../contexts/AuthContext";
import JumantikForm from "./JumantikForm";

const PAGE_SIZE = 10;

export default function DataJumantik() {
  const { user } = useAuth();
  const isAdmin = String(user?.role || "").toLowerCase() === "admin";

  const [jumantik, setJumantik] = useState([]);
  const [wilayah, setWilayah] = useState([]);
  const [modal, setModal] = useState(null);

  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [filterRw, setFilterRw] = useState("all");
  const [filterJabatan, setFilterJabatan] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");

  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [modalError, setModalError] = useState("");

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // ======================================================
  // MEMERIKSA RESPONS API
  // ======================================================

  const checkResponse = (response, fallbackMessage) => {
    if (!response?.success) {
      throw new Error(response?.message || fallbackMessage);
    }

    return response;
  };

  // ======================================================
  // MENGAMBIL DATA JUMANTIK DAN WILAYAH
  // ======================================================

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const [jumantikResponse, wilayahResponse] = await Promise.all([
        apiRequest("/api/jumantik"),
        apiRequest("/api/wilayah/rw"),
      ]);

      checkResponse(jumantikResponse, "Gagal mengambil data Jumantik.");
      checkResponse(wilayahResponse, "Gagal mengambil data wilayah.");

      setJumantik(jumantikResponse.data || []);
      setWilayah(wilayahResponse.data || []);
    } catch (err) {
      setError(err.message || "Terjadi kesalahan saat mengambil data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // ======================================================
  // FORMAT WILAYAH DAN TANGGAL
  // ======================================================

  const formatRw = (nomor) => `RW ${String(nomor ?? "-").padStart(2, "0")}`;

  const formatRt = (nomor) => `RT ${String(nomor ?? "-").padStart(3, "0")}`;

  const formatDate = (date) => {
    if (!date) return "-";

    const value = String(date).slice(0, 10);
    const parsedDate = new Date(`${value}T00:00:00`);

    if (Number.isNaN(parsedDate.getTime())) return "-";

    return parsedDate.toLocaleDateString("id-ID");
  };

  // ======================================================
  // RINGKASAN DATA JUMANTIK
  // ======================================================

  const totalKader = jumantik.filter((item) => item.jabatan === "Kader").length;

  const totalKoordinator = jumantik.filter(
    (item) => item.jabatan === "Koordinator",
  ).length;

  const totalRw = new Set(jumantik.map((item) => item.rw_id).filter(Boolean))
    .size;

  // ======================================================
  // MEMBUKA DAN MENUTUP MODAL
  // ======================================================

  const openModal = (type, data = null) => {
    if (!isAdmin && type !== "detail") return;

    setNotice("");
    setError("");
    setModalError("");

    setModal({ type, data });
  };

  const closeModal = () => {
    if (saving) return;

    setModal(null);
    setModalError("");
  };

  // ======================================================
  // TAMBAH DAN EDIT DATA JUMANTIK
  // ======================================================

  const saveJumantik = async (formData) => {
    if (!isAdmin || saving || !modal) return;

    try {
      setSaving(true);
      setModalError("");
      setError("");

      const isEdit = modal.type === "edit";

      const response = await apiRequest(
        isEdit ? `/api/jumantik/${modal.data.id}` : "/api/jumantik",
        {
          method: isEdit ? "PUT" : "POST",
          body: formData,
        },
      );

      checkResponse(response, "Gagal menyimpan data Jumantik.");

      setModal(null);

      setNotice(
        isEdit
          ? "Data Jumantik berhasil diperbarui."
          : "Data Jumantik berhasil ditambahkan.",
      );

      await fetchData();
    } catch (err) {
      setModalError(err.message || "Gagal menyimpan data Jumantik.");
    } finally {
      setSaving(false);
    }
  };

  // ======================================================
  // HAPUS DATA JUMANTIK
  // ======================================================

  const deleteJumantik = async (item) => {
    if (!isAdmin) return;

    const confirmed = window.confirm(
      `Hapus data Jumantik ${item.nama_lengkap}?`,
    );

    if (!confirmed) return;

    try {
      setError("");
      setNotice("");

      const response = await apiRequest(`/api/jumantik/${item.id}`, {
        method: "DELETE",
      });

      checkResponse(response, "Gagal menghapus data Jumantik.");

      setNotice(`Data Jumantik ${item.nama_lengkap} berhasil dihapus.`);

      await fetchData();
    } catch (err) {
      setError(err.message || "Gagal menghapus data Jumantik.");
    }
  };

  // ======================================================
  // PENCARIAN DAN FILTER DATA
  // ======================================================

  const filteredJumantik = useMemo(() => {
    const keyword = search.trim().toLowerCase();

    return jumantik.filter((item) => {
      const matchSearch =
        !keyword ||
        [item.nama_lengkap, item.nomor_hp, item.nomor_rw, item.nomor_rt]
          .join(" ")
          .toLowerCase()
          .includes(keyword);

      const matchRw = filterRw === "all" || String(item.rw_id) === filterRw;

      const matchJabatan =
        filterJabatan === "all" || item.jabatan === filterJabatan;

      const matchStatus =
        filterStatus === "all" || (item.status || "Aktif") === filterStatus;

      return matchSearch && matchRw && matchJabatan && matchStatus;
    });
  }, [jumantik, search, filterRw, filterJabatan, filterStatus]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredJumantik.length / PAGE_SIZE),
  );
  const currentPage = Math.min(page, totalPages);
  const offset = (currentPage - 1) * PAGE_SIZE;
  const paginatedJumantik = filteredJumantik.slice(offset, offset + PAGE_SIZE);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  // ======================================================
  // TAMPILAN HALAMAN
  // ======================================================

  return (
    <div className="data-jumantik-page">
      {/* HEADER HALAMAN */}
      <div className="data-jumantik-page-heading">
        <div className="data-jumantik-heading-content">
          <div className="data-jumantik-heading-icon">
            <Users size={27} />
          </div>

          <div className="data-jumantik-heading-text">
            <h1>Manajemen Kader Jumantik</h1>

            <p>
              Kelola data keanggotaan kader dan koordinator Jumantik wilayah
              Kelurahan Srengseng Sawah.
            </p>
          </div>
        </div>
      <TombolEkspor jenis="jumantik" title="Data Jumantik" />
      </div>

      {/* RINGKASAN DATA */}
      <div className="data-jumantik-summary-grid">
        <div className="data-jumantik-summary-card">
          <div className="data-jumantik-summary-icon blue">♟</div>
          <div>
            <span>Total Jumantik</span>
            <strong>{jumantik.length}</strong>
          </div>
        </div>

        <div className="data-jumantik-summary-card">
          <div className="data-jumantik-summary-icon purple">♟</div>
          <div>
            <span>Total Kader</span>
            <strong>{totalKader}</strong>
          </div>
        </div>

        <div className="data-jumantik-summary-card">
          <div className="data-jumantik-summary-icon orange">♙</div>
          <div>
            <span>Total Koordinator</span>
            <strong>{totalKoordinator}</strong>
          </div>
        </div>

        <div className="data-jumantik-summary-card">
          <div className="data-jumantik-summary-icon green">⌖</div>
          <div>
            <span>Wilayah Terjangkau</span>
            <strong>{totalRw} RW</strong>
          </div>
        </div>
      </div>

      {/* NOTIFIKASI */}
      {notice && (
        <div className="data-jumantik-notice" role="status">
          {notice}
          <button onClick={() => setNotice("")}>×</button>
        </div>
      )}

      {error && (
        <div className="data-jumantik-notice error" role="alert">
          {error}
          <button onClick={() => setError("")}>×</button>
        </div>
      )}

      {loading && (
        <div className="data-jumantik-notice" role="status">
          Memuat data Jumantik...
        </div>
      )}

      {/* PANEL TABEL JUMANTIK */}
      <section className="data-jumantik-panel">
        <div className="data-jumantik-panel-heading">
          <div>
            <h2>Daftar Data Jumantik</h2>
            <p>Informasi keanggotaan kader dan koordinator Jumantik wilayah.</p>
          </div>

          {isAdmin && (
            <button
              className="data-jumantik-button data-jumantik-button-primary"
              onClick={() => openModal("create")}
              disabled={loading}
            >
              ＋ Tambah Jumantik
            </button>
          )}
        </div>

        {/* PENCARIAN DAN FILTER */}
        <div className="data-jumantik-table-tools">
          <label className="data-jumantik-search">
            <span>⌕</span>
            <input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
              placeholder="Cari nama atau nomor HP..."
            />
          </label>

          <select
            value={filterRw}
            onChange={(event) => {
              setFilterRw(event.target.value);
              setPage(1);
            }}
            aria-label="Filter RW"
          >
            <option value="all">Semua RW</option>

            {wilayah.map((rw) => (
              <option key={rw.id_wilayah_rw} value={String(rw.id_wilayah_rw)}>
                {formatRw(rw.nomor_rw)}
              </option>
            ))}
          </select>

          <select
            value={filterJabatan}
            onChange={(event) => {
              setFilterJabatan(event.target.value);
              setPage(1);
            }}
            aria-label="Filter jabatan"
          >
            <option value="all">Semua Jabatan</option>
            <option value="Koordinator">Koordinator</option>
            <option value="Kader">Kader</option>
          </select>

          <select
            value={filterStatus}
            onChange={(event) => {
              setFilterStatus(event.target.value);
              setPage(1);
            }}
            aria-label="Filter status"
          >
            <option value="all">Semua Status</option>
            <option value="Aktif">Aktif</option>
            <option value="Nonaktif">Nonaktif</option>
          </select>
        </div>

        {/* TABEL DATA */}
        <div className="data-jumantik-table-wrap">
          <table className="data-jumantik-table">
            <thead>
              <tr>
                <th>No.</th>
                <th>Nama</th>
                <th>Jenis Kelamin</th>
                <th>Nomor HP</th>
                <th>RW</th>
                <th>RT</th>
                <th>Jabatan</th>
                <th>Tanggal Bergabung</th>
                <th>Status</th>
                <th>Aksi</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="10" className="data-jumantik-table-empty">
                    Memuat data...
                  </td>
                </tr>
              ) : filteredJumantik.length > 0 ? (
                paginatedJumantik.map((item, index) => (
                  <tr key={item.id}>
                    <td>{offset + index + 1}</td>
                    <td>{item.nama_lengkap}</td>
                    <td>{item.jenis_kelamin}</td>
                    <td>{item.nomor_hp}</td>
                    <td>{item.nomor_rw ? formatRw(item.nomor_rw) : "-"}</td>
                    <td>{item.nomor_rt ? formatRt(item.nomor_rt) : "-"}</td>

                    <td>
                      <span
                        className={`data-jumantik-jabatan-pill ${
                          item.jabatan === "Koordinator"
                            ? "coordinator"
                            : "kader"
                        }`}
                      >
                        {item.jabatan}
                      </span>
                    </td>

                    <td>{formatDate(item.tanggal_bergabung)}</td>

                    <td>
                      <span
                        className={`data-jumantik-status-pill ${
                          (item.status || "Aktif") === "Aktif"
                            ? "active"
                            : "inactive"
                        }`}
                      >
                        {item.status || "Aktif"}
                      </span>
                    </td>

                    <td>
                      <div className="data-jumantik-row-actions">
                        {isAdmin ? (
                          <>
                            <button
                              className="data-jumantik-action-view"
                              title="Lihat detail"
                              onClick={() => openModal("detail", item)}
                            >
                              <Eye size={16} />
                            </button>

                            <button
                              className="data-jumantik-action-edit"
                              title="Edit data"
                              onClick={() => openModal("edit", item)}
                            >
                              <Pencil size={16} />
                            </button>

                            <button
                              className="data-jumantik-action-delete"
                              title="Hapus data"
                              onClick={() => deleteJumantik(item)}
                            >
                              <Trash2 size={16} />
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            className="data-jumantik-button-detail"
                            onClick={() => openModal("detail", item)}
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
                  <td colSpan="10" className="data-jumantik-table-empty">
                    Tidak ada data Jumantik yang cocok.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="data-jumantik-pagination">
          <span aria-live="polite">
            Menampilkan {loading || !paginatedJumantik.length ? 0 : offset + 1}–
            {loading || !paginatedJumantik.length
              ? 0
              : offset + paginatedJumantik.length}{" "}
            dari {filteredJumantik.length} data
          </span>
          <nav
            className="data-jumantik-pagination-buttons"
            aria-label="Pagination"
          >
            <button
              type="button"
              aria-label="Halaman sebelumnya"
              disabled={loading || saving || currentPage <= 1}
              onClick={() => setPage(currentPage - 1)}
            >
              <ChevronLeft size={16} />
            </button>
            {Array.from(
              { length: Math.min(5, totalPages) },
              (_, i) =>
                Math.max(1, Math.min(currentPage - 2, totalPages - 4)) + i,
            ).map((number) => (
              <button
                type="button"
                key={number}
                aria-current={number === currentPage ? "page" : undefined}
                className={number === currentPage ? "active" : ""}
                disabled={loading || saving}
                onClick={() => setPage(number)}
              >
                {number}
              </button>
            ))}
            <button
              type="button"
              aria-label="Halaman berikutnya"
              disabled={loading || saving || currentPage >= totalPages}
              onClick={() => setPage(currentPage + 1)}
            >
              <ChevronRight size={16} />
            </button>
          </nav>
        </div>
      </section>

      {/* KOMPONEN FORM */}
      {modal && (
        <JumantikForm
          mode={modal.type}
          data={modal.data}
          wilayah={wilayah}
          saving={saving}
          error={modalError}
          onClose={closeModal}
          onSubmit={saveJumantik}
        />
      )}
    </div>
  );
}
