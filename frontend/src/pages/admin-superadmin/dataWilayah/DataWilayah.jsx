import { useCallback, useEffect, useMemo, useState } from "react";
import { Eye, Pencil, Trash2, FileText, MapPin } from "lucide-react";

import { apiRequest } from "../../../services/api";
import { useAuth } from "../../../contexts/AuthContext";
import WilayahForm from "./WilayahForm";

import "./DataWilayah.css";

// ======================================================
// HELPER
// ======================================================

const formatRw = (nomor) => `RW ${String(nomor ?? "").padStart(2, "0")}`;

const formatRt = (nomor) => `RT ${String(nomor ?? "").padStart(3, "0")}`;

// ======================================================
// KOMPONEN HALAMAN
// ======================================================

export default function DataWilayah() {
  const { user } = useAuth();

  const isAdmin =
    String(user?.role || "")
      .trim()
      .toLowerCase() === "admin";

  // ====================================================
  // STATE DATA
  // ====================================================

  const [wilayah, setWilayah] = useState([]);

  const [selectedRwId, setSelectedRwId] = useState(null);

  const [loading, setLoading] = useState(true);

  const [saving, setSaving] = useState(false);

  // ====================================================
  // STATE MODAL
  // ====================================================

  const [modal, setModal] = useState(null);

  // ====================================================
  // STATE PENCARIAN
  // ====================================================

  const [search, setSearch] = useState("");

  // ====================================================
  // STATE NOTIFIKASI
  // ====================================================

  const [notice, setNotice] = useState("");

  const [error, setError] = useState("");

  // ====================================================
  // NOTIFIKASI
  // ====================================================

  const showNotice = (message) => {
    setNotice(message);
    setError("");
  };

  const showError = (message) => {
    setError(message);
    setNotice("");
  };

  // ====================================================
  // MENGAMBIL DATA RW DAN RT
  // ====================================================

  const fetchWilayah = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const response = await apiRequest("/api/wilayah/rw");

      if (!response?.success) {
        throw new Error(response?.message || "Gagal mengambil data wilayah.");
      }

      const data = response.data || [];

      setWilayah(data);

      setSelectedRwId((currentId) => {
        const selectedExists = data.some(
          (rw) => String(rw.id_wilayah_rw) === String(currentId),
        );

        if (selectedExists) return currentId;

        return data.length > 0 ? data[0].id_wilayah_rw : null;
      });
    } catch (err) {
      showError(
        err.message || "Terjadi kesalahan saat mengambil data wilayah.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchWilayah();
  }, [fetchWilayah]);

  // ====================================================
  // RW TERPILIH
  // ====================================================

  const selectedRw = useMemo(
    () =>
      wilayah.find((rw) => String(rw.id_wilayah_rw) === String(selectedRwId)) ||
      null,
    [wilayah, selectedRwId],
  );

  // ====================================================
  // FILTER DATA RT
  // ====================================================

  const filteredRt = useMemo(() => {
    if (!selectedRw) return [];

    const rtList = selectedRw.rt || [];
    const keyword = search.trim().toLowerCase();

    if (!keyword) return rtList;

    return rtList.filter((rt) =>
      [rt.nomor_rt, rt.nama_ketua_rt, rt.telepon_ketua_rt, rt.alamat_wilayah]
        .join(" ")
        .toLowerCase()
        .includes(keyword),
    );
  }, [selectedRw, search]);

  // ====================================================
  // STATISTIK
  // ====================================================

  const totalRt = wilayah.reduce(
    (total, rw) => total + Number(rw.jumlah_rt ?? rw.rt?.length ?? 0),
    0,
  );

  // ====================================================
  // MEMBUKA MODAL
  // ====================================================

  const openModal = (type, data = null) => {
    if (!isAdmin && (type === "rw" || type === "rt")) {
      return;
    }

    setNotice("");
    setError("");

    setModal({
      type,
      data,
    });
  };

  // ====================================================
  // MENUTUP MODAL
  // ====================================================

  const closeModal = () => {
    if (saving) return;

    setModal(null);
  };

  // ====================================================
  // VALIDASI RESPONSE API
  // ====================================================

  const checkResponse = (response, fallbackMessage) => {
    if (!response?.success) {
      throw new Error(response?.message || fallbackMessage);
    }

    return response;
  };

  // ====================================================
  // SIMPAN DATA RW
  // ====================================================

  const saveRw = async (formData) => {
    if (!isAdmin || saving || !modal) return;

    try {
      setSaving(true);
      setError("");

      const nomorRw = Number(formData.nomor_rw);

      const payload = {
        nomor_rw: nomorRw,
        nama_rw: formatRw(nomorRw),
        nama_ketua_rw: formData.nama_ketua_rw,
        telepon_ketua_rw: formData.telepon_ketua_rw,
        alamat_sekretariat: formData.alamat_sekretariat,
        keterangan: formData.keterangan,
      };

      const isEdit = Boolean(modal.data);

      const response = await apiRequest(
        isEdit
          ? `/api/wilayah/rw/${modal.data.id_wilayah_rw}`
          : "/api/wilayah/rw",
        {
          method: isEdit ? "PUT" : "POST",
          body: payload,
        },
      );

      checkResponse(response, "Gagal menyimpan data RW.");

      const savedId = response.data?.id_wilayah_rw;

      await fetchWilayah();

      if (savedId) {
        setSelectedRwId(savedId);
      } else if (modal.data?.id_wilayah_rw) {
        setSelectedRwId(modal.data.id_wilayah_rw);
      }

      setModal(null);

      showNotice(
        isEdit
          ? "Data RW berhasil diperbarui."
          : "Data RW berhasil ditambahkan.",
      );
    } catch (err) {
      showError(err.message || "Gagal menyimpan data RW.");
    } finally {
      setSaving(false);
    }
  };

  // ====================================================
  // SIMPAN DATA RT
  // ====================================================

  const saveRt = async (formData) => {
    if (!isAdmin || !selectedRw || saving || !modal) return;

    try {
      setSaving(true);
      setError("");

      const nomorRt = String(formData.nomor_rt).trim();

      const payload = {
        nomor_rt: nomorRt,
        nama_rt: formatRt(nomorRt),
        nama_ketua_rt: formData.nama_ketua_rt,
        telepon_ketua_rt: formData.telepon_ketua_rt,
        jumlah_rumah: Number(formData.jumlah_rumah || 0),
        alamat_wilayah: formData.alamat_wilayah,
        keterangan: formData.keterangan,
      };

      const isEdit = Boolean(modal.data);

      const response = await apiRequest(
        isEdit
          ? `/api/wilayah/rt/${modal.data.id_wilayah_rt}`
          : `/api/wilayah/rw/${selectedRw.id_wilayah_rw}/rt`,
        {
          method: isEdit ? "PUT" : "POST",
          body: payload,
        },
      );

      checkResponse(response, "Gagal menyimpan data RT.");

      const currentRwId = selectedRw.id_wilayah_rw;

      await fetchWilayah();

      setSelectedRwId(currentRwId);
      setModal(null);

      showNotice(
        isEdit
          ? "Data RT berhasil diperbarui."
          : "Data RT berhasil ditambahkan.",
      );
    } catch (err) {
      showError(err.message || "Gagal menyimpan data RT.");
    } finally {
      setSaving(false);
    }
  };

  // ====================================================
  // MENGHAPUS DATA RW
  // ====================================================

  const deleteRw = async (rw) => {
    if (!isAdmin || !rw) return;

    const confirmed = window.confirm(
      `Apakah Anda yakin ingin menghapus ${formatRw(rw.nomor_rw)}?`,
    );

    if (!confirmed) return;

    try {
      setError("");

      const response = await apiRequest(`/api/wilayah/rw/${rw.id_wilayah_rw}`, {
        method: "DELETE",
      });

      checkResponse(response, "Gagal menghapus data RW.");

      setSelectedRwId((currentId) =>
        String(currentId) === String(rw.id_wilayah_rw) ? null : currentId,
      );

      await fetchWilayah();

      showNotice(`${formatRw(rw.nomor_rw)} berhasil dihapus.`);
    } catch (err) {
      showError(err.message || "Gagal menghapus data RW.");
    }
  };

  // ====================================================
  // MENGHAPUS DATA RT
  // ====================================================

  const deleteRt = async (rt) => {
    if (!isAdmin || !selectedRw) return;

    const confirmed = window.confirm(
      `Hapus ${formatRt(rt.nomor_rt)} dari ${formatRw(selectedRw.nomor_rw)}?`,
    );

    if (!confirmed) return;

    try {
      setError("");

      const response = await apiRequest(`/api/wilayah/rt/${rt.id_wilayah_rt}`, {
        method: "DELETE",
      });

      checkResponse(response, "Gagal menghapus data RT.");

      const currentRwId = selectedRw.id_wilayah_rw;

      await fetchWilayah();

      setSelectedRwId(currentRwId);

      showNotice(`${formatRt(rt.nomor_rt)} berhasil dihapus.`);
    } catch (err) {
      showError(err.message || "Gagal menghapus data RT.");
    }
  };

  // ====================================================
  // TAMPILKAN DETAIL
  // ====================================================

  const showDetail = (type, data) => {
    openModal(type === "rw" ? "detail-rw" : "detail-rt", data);
  };

  // ====================================================
  // TAMPILAN HALAMAN
  // ====================================================

  return (
    <div className="data-wilayah-page">
      {/* HEADER HALAMAN */}

      <div className="data-wilayah-page-heading">
        <div className="data-wilayah-heading-content">
          <div className="data-wilayah-heading-icon">
            <MapPin size={27} />
          </div>

          <div className="data-wilayah-heading-text">
            <h1>Manajemen Data Wilayah</h1>

            <p>
              Kelola data Rukun Warga (RW) dan Rukun Tetangga (RT) Kelurahan
              Srengseng Sawah.
            </p>
          </div>
        </div>
      </div>

      {/* RINGKASAN DATA */}

      <div className="data-wilayah-summary-grid">
        <div className="data-wilayah-summary-card">
          <div className="data-wilayah-summary-icon blue">⌂</div>

          <div>
            <span>Total RW</span>
            <strong>{wilayah.length}</strong>
          </div>
        </div>

        <div className="data-wilayah-summary-card">
          <div className="data-wilayah-summary-icon green">▦</div>

          <div>
            <span>Total RT</span>
            <strong>{totalRt}</strong>
          </div>
        </div>

        <div className="data-wilayah-summary-card">
          <div className="data-wilayah-summary-icon orange">⌖</div>

          <div>
            <span>RW Dipilih</span>
            <strong>{selectedRw ? formatRw(selectedRw.nomor_rw) : "-"}</strong>
          </div>
        </div>
      </div>

      {/* NOTIFIKASI */}

      {notice && (
        <div className="data-wilayah-notice" role="status">
          {notice}

          <button type="button" onClick={() => setNotice("")}>
            ×
          </button>
        </div>
      )}

      {error && (
        <div className="data-wilayah-notice" role="alert">
          {error}

          <button type="button" onClick={() => setError("")}>
            ×
          </button>
        </div>
      )}

      {loading && (
        <div className="data-wilayah-notice" role="status">
          Memuat data wilayah...
        </div>
      )}

      {/* KONTEN UTAMA */}

      <div className="data-wilayah-content-grid">
        {/* PANEL DAFTAR RW */}

        <aside className="data-wilayah-rw-panel">
          <div className="data-wilayah-panel-heading">
            <div>
              <h2>Daftar RW</h2>
              <p>Pilih RW untuk melihat data RT</p>
            </div>

            {isAdmin && (
              <button
                type="button"
                className="data-wilayah-button data-wilayah-button-primary data-wilayah-button-small"
                onClick={() => openModal("rw")}
                disabled={loading}
              >
                ＋ Tambah RW
              </button>
            )}
          </div>

          <div className="data-wilayah-rw-list">
            {wilayah.map((rw) => (
              <button
                type="button"
                key={rw.id_wilayah_rw}
                className={`data-wilayah-rw-item ${
                  String(selectedRwId) === String(rw.id_wilayah_rw)
                    ? "active"
                    : ""
                }`}
                onClick={() => {
                  setSelectedRwId(rw.id_wilayah_rw);
                  setSearch("");
                  setNotice("");
                  setError("");
                }}
              >
                <span className="data-wilayah-rw-avatar">⌂</span>

                <span className="data-wilayah-rw-info">
                  <strong>{formatRw(rw.nomor_rw)}</strong>

                  <small>{rw.nama_ketua_rw || "Ketua RW belum diisi"}</small>

                  <small>
                    {rw.jumlah_rt ?? rw.rt?.length ?? 0} RT terdaftar
                  </small>
                </span>

                <span className="data-wilayah-rw-arrow">›</span>
              </button>
            ))}

            {!loading && wilayah.length === 0 && (
              <div className="data-wilayah-empty">Belum ada data RW.</div>
            )}
          </div>

          <div className="data-wilayah-panel-foot">
            Menampilkan {wilayah.length} wilayah RW
          </div>
        </aside>

        {/* PANEL DETAIL RW DAN RT */}

        <main className="data-wilayah-detail-panel">
          {selectedRw ? (
            <>
              {/* INFORMASI RW */}

              <section className="data-wilayah-selected-rw">
                <div className="data-wilayah-selected-icon">⌂</div>

                <div className="data-wilayah-selected-info">
                  <span className="data-wilayah-eyebrow">Wilayah terpilih</span>

                  <h2>{formatRw(selectedRw.nomor_rw)}</h2>

                  <p>
                    Ketua: {selectedRw.nama_ketua_rw || "-"}
                    <i />
                    Telepon: {selectedRw.telepon_ketua_rw || "-"}
                  </p>

                  <small>
                    {selectedRw.alamat_sekretariat ||
                      "Alamat sekretariat belum diisi"}
                  </small>
                </div>

                <div className="data-wilayah-selected-actions">
                  {isAdmin ? (
                    <>
                      <button
                        type="button"
                        className="data-rw-action-view"
                        title="Lihat detail"
                        onClick={() => showDetail("rw", selectedRw)}
                      >
                        <Eye size={16} />
                        Lihat Detail
                      </button>

                      <button
                        type="button"
                        className="data-rw-action-edit"
                        title="Edit RW"
                        onClick={() => openModal("rw", selectedRw)}
                      >
                        <Pencil size={16} />
                        Edit RW
                      </button>

                      <button
                        type="button"
                        className="data-rw-action-delete"
                        title="Hapus RW"
                        onClick={() => deleteRw(selectedRw)}
                      >
                        <Trash2 size={16} />
                        Hapus RW
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      className="data-rw-button-detail"
                      onClick={() => showDetail("rw", selectedRw)}
                    >
                      <FileText size={14} />
                      Lihat Detail
                    </button>
                  )}
                </div>
              </section>

              {/* DAFTAR RT */}

              <section className="data-wilayah-rt-section">
                <div className="data-wilayah-rt-heading">
                  <div>
                    <h2>Daftar RT di {formatRw(selectedRw.nomor_rw)}</h2>

                    <p>
                      {selectedRw.jumlah_rt ?? selectedRw.rt?.length ?? 0} RT
                      terdaftar pada wilayah ini
                    </p>
                  </div>

                  {isAdmin && (
                    <button
                      type="button"
                      className="data-wilayah-button data-wilayah-button-primary"
                      onClick={() => openModal("rt")}
                    >
                      ＋ Tambah RT
                    </button>
                  )}
                </div>

                {/* PENCARIAN RT */}

                <div className="data-wilayah-table-tools">
                  <label className="data-wilayah-search">
                    <span>⌕</span>

                    <input
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                      placeholder="Cari nomor RT, ketua, atau alamat..."
                    />
                  </label>

                  <span className="data-wilayah-result-count">
                    {filteredRt.length} data
                  </span>
                </div>

                {/* TABEL RT */}

                <div className="data-wilayah-table-wrap">
                  <table className="data-wilayah-table">
                    <thead>
                      <tr>
                        <th>No.</th>
                        <th>Nomor RT</th>
                        <th>Nama Ketua RT</th>
                        <th>Telepon</th>
                        <th>Jumlah Rumah</th>
                        <th>Alamat</th>
                        <th>Aksi</th>
                      </tr>
                    </thead>

                    <tbody>
                      {filteredRt.map((rt, index) => (
                        <tr key={rt.id_wilayah_rt}>
                          <td>{index + 1}</td>

                          <td>
                            <strong className="data-wilayah-rt-number">
                              {formatRt(rt.nomor_rt)}
                            </strong>
                          </td>

                          <td>{rt.nama_ketua_rt || "-"}</td>

                          <td>{rt.telepon_ketua_rt || "-"}</td>

                          <td>{rt.jumlah_rumah ?? 0}</td>

                          <td>{rt.alamat_wilayah || "-"}</td>

                          <td>
                            <div className="data-wilayah-row-actions">
                              {isAdmin ? (
                                <>
                                  <button
                                    type="button"
                                    className="data-wilayah-action-view"
                                    title="Lihat detail RT"
                                    onClick={() => showDetail("rt", rt)}
                                  >
                                    <Eye size={16} />
                                  </button>

                                  <button
                                    type="button"
                                    className="data-wilayah-action-edit"
                                    title="Edit RT"
                                    onClick={() => openModal("rt", rt)}
                                  >
                                    <Pencil size={16} />
                                  </button>

                                  <button
                                    type="button"
                                    className="data-wilayah-action-delete"
                                    title="Hapus RT"
                                    onClick={() => deleteRt(rt)}
                                  >
                                    <Trash2 size={16} />
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  className="data-wilayah-button data-rw-button-detail"
                                  onClick={() => showDetail("rt", rt)}
                                >
                                  <FileText size={14} />
                                  Lihat Detail
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}

                      {filteredRt.length === 0 && (
                        <tr>
                          <td colSpan="7" className="data-wilayah-table-empty">
                            Tidak ada data RT yang cocok.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                <div className="data-wilayah-table-foot">
                  Menampilkan {filteredRt.length} dari{" "}
                  {selectedRw.rt?.length || 0} data RT
                </div>
              </section>
            </>
          ) : (
            <div className="data-wilayah-empty-state">
              <span>⌂</span>

              <h2>Belum ada wilayah RW</h2>

              <p>Data RW akan ditampilkan di sini setelah ditambahkan.</p>

              {isAdmin && (
                <button
                  type="button"
                  className="data-wilayah-button data-wilayah-button-primary"
                  onClick={() => openModal("rw")}
                >
                  ＋ Tambah RW
                </button>
              )}
            </div>
          )}
        </main>
      </div>

      {/* FORM DAN DETAIL TERPISAH */}

      {modal && (
        <WilayahForm
          mode={modal.type}
          data={modal.data}
          selectedRw={selectedRw}
          saving={saving}
          onClose={closeModal}
          onSubmit={
            modal.type === "rw"
              ? saveRw
              : modal.type === "rt"
                ? saveRt
                : undefined
          }
        />
      )}
    </div>
  );
}
