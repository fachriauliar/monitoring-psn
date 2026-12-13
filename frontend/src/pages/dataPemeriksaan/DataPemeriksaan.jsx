import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import DetailPemeriksaan from "../../components/validasi/DetailPemeriksaan";
import { useAuth } from "../../contexts/AuthContext";

import {
  RefreshCw,
  FileSpreadsheet,
  ClipboardList,
  Search,
  FileText,
  Clock,
  AlertCircle,
  ShieldCheck,
  ChevronUp,
  ChevronDown,
  ChevronsUpDown,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

import { apiRequest } from "../../services/api";
import "../../assets/styles/DataPemeriksaan.css";

function DataPemeriksaan() {
  const navigate = useNavigate();
  const { logout, user } = useAuth();

  const [laporan, setLaporan] = useState([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [validating, setValidating] = useState(false);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("Semua Status");

  const [laporanTerpilih, setLaporanTerpilih] = useState(null);
  const [catatanValidasi, setCatatanValidasi] = useState("");

  // PAGINATION DAN SORTING
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [sortConfig, setSortConfig] = useState({
    key: "",
    direction: "asc",
  });

  const pilihanBaris = [10, 25, 50, 75, 100];

  // =====================================================
  // SESI KEDALUWARSA
  // =====================================================

  const handleUnauthorized = useCallback(() => {
    logout();
    navigate("/login", { replace: true });
  }, [logout, navigate]);

  // =====================================================
  // NORMALISASI DATA
  // =====================================================

  const normalizeLaporan = (item) => {
    let rawData = item?.data_mentah || [];

    if (typeof rawData === "string") {
      try {
        rawData = JSON.parse(rawData);
      } catch {
        rawData = [];
      }
    }

    return {
      ...item,
      id_laporan: item?.id_laporan ?? null,
      raw_data: Array.isArray(rawData) ? rawData : [],
    };
  };

  const getIdLaporan = (item) => item?.id_laporan ?? null;

  // =====================================================
  // MEMBACA DATA MENTAH GOOGLE SHEETS
  // =====================================================

  const getRawValue = (item, index) => {
    const cell = item?.raw_data?.[index];
    const value = typeof cell === "object" && cell !== null ? cell.value : cell;

    if (value === null || value === undefined || value === "") {
      return "-";
    }

    return String(value).trim();
  };

  // =====================================================
  // MEMBACA NILAI DATABASE
  // =====================================================

  const getCellValue = (item, field) => {
    const value = item?.[field];

    if (value === null || value === undefined || value === "") {
      return "-";
    }

    return String(value).trim();
  };

  const getWilayah = (item) => {
    if (item?.nama_rw) return String(item.nama_rw);
    if (item?.wilayah) return String(item.wilayah);

    return getRawValue(item, 4);
  };

  const getNamaKoordinator = (item) => {
    return getCellValue(item, "nama_koordinator");
  };

  const getNomorHP = (item) => {
    return getCellValue(item, "no_hp_koordinator");
  };

  const getTanggal = (item) => {
    return getCellValue(item, "tanggal_pelaksanaan");
  };

  // =====================================================
  // FORMAT TANGGAL
  // =====================================================

  function formatTanggal(value) {
    if (!value) return "-";

    const tanggal = String(value).trim();
    let date;

    if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(tanggal)) {
      const [bulan, hari, tahun] = tanggal.split("/").map(Number);
      date = new Date(tahun, bulan - 1, hari);
    } else if (/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
      const [tahun, bulan, hari] = tanggal.split("-").map(Number);
      date = new Date(tahun, bulan - 1, hari);
    } else {
      return tanggal;
    }

    if (
      Number.isNaN(date.getTime()) ||
      date.getDate() !==
        Number(
          tanggal.includes("/") ? tanggal.split("/")[1] : tanggal.split("-")[2],
        ) ||
      date.getMonth() + 1 !==
        Number(
          tanggal.includes("/") ? tanggal.split("/")[0] : tanggal.split("-")[1],
        )
    ) {
      return tanggal;
    }

    return new Intl.DateTimeFormat("id-ID", {
      weekday: "long",
      day: "2-digit",
      month: "long",
      year: "numeric",
      timeZone: "Asia/Jakarta",
    }).format(date);
  }

  const formatTimestamp = (timestamp) => {
    if (!timestamp) return "-";

    const date = new Date(timestamp);

    if (Number.isNaN(date.getTime())) return "-";

    return (
      new Intl.DateTimeFormat("id-ID", {
        timeZone: "Asia/Jakarta",
        day: "2-digit",
        month: "long",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(date) + " WIB"
    );
  };

  // =====================================================
  // FORMAT ANGKA DAN ABJ
  // =====================================================

  const getNumber = (item, field) => {
    const value = item?.[field];

    if (value === null || value === undefined || value === "") {
      return 0;
    }

    const number = Number(
      String(value)
        .replace(",", ".")
        .replace(/[^\d.-]/g, ""),
    );

    return Number.isFinite(number) ? number : 0;
  };

  const formatNumber = (value) => {
    return Number(value || 0).toLocaleString("id-ID");
  };

  const getABJValue = (item) => {
    const value = item?.abj_persen;

    if (value === null || value === undefined || value === "") {
      return null;
    }

    const number = Number(String(value).replace(",", "."));

    return Number.isFinite(number) ? number : null;
  };

  const getABJ = (item) => {
    const number = getABJValue(item);

    if (number === null) return "-";

    return `${number.toLocaleString("id-ID", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 2,
    })}%`;
  };

  // =====================================================
  // KODE LAPORAN
  // =====================================================

  const getKodeLaporan = (item) => {
    return item?.kode_laporan || "-";
  };

  // =====================================================
  // STATUS VALIDASI
  // =====================================================

  const getStatusLabel = (status) => {
    const value = String(status || "")
      .trim()
      .toLowerCase();

    if (value === "valid" || value === "disetujui" || value === "approved") {
      return "Disetujui";
    }

    if (
      value === "perlu_perbaikan" ||
      value === "tidak_disetujui" ||
      value === "tidak disetujui" ||
      value === "ditolak" ||
      value === "rejected"
    ) {
      return "Tidak Disetujui";
    }

    return "Menunggu Validasi";
  };

  const renderStatus = (status) => {
    const value = getStatusLabel(status);
    let className = "status-menunggu";

    if (value === "Disetujui") {
      className = "status-disetujui";
    } else if (value === "Tidak Disetujui") {
      className = "status-tidak-disetujui";
    }

    return <span className={`status-badge ${className}`}>{value}</span>;
  };

  // =====================================================
  // AMBIL DATA LAPORAN
  // =====================================================

  const fetchLaporan = useCallback(async () => {
    try {
      setLoading(true);
      setError("");

      const result = await apiRequest("/api/laporan-psn");

      const data = Array.isArray(result.data)
        ? result.data.map(normalizeLaporan)
        : [];

      setLaporan(data);
    } catch (err) {
      if (err.status === 401) {
        handleUnauthorized();
        return;
      }

      setError(err.message || "Gagal mengambil data laporan.");
    } finally {
      setLoading(false);
    }
  }, [handleUnauthorized]);

  useEffect(() => {
    fetchLaporan();
  }, [fetchLaporan]);

  // =====================================================
  // SINKRONISASI GOOGLE SHEETS
  // =====================================================

  const handleSync = async () => {
    try {
      setSyncing(true);
      setError("");
      setNotice("");

      const result = await apiRequest("/api/laporan-psn/sync", {
        method: "POST",
      });

      const data = result.data || {};

      setNotice(
        `${result.message || "Sinkronisasi berhasil."} ` +
          `Total dibaca: ${data.total_dibaca ?? 0}, ` +
          `berhasil disimpan: ${data.berhasil_disimpan ?? 0}, ` +
          `dilewati: ${data.dilewati ?? 0}.`,
      );

      await fetchLaporan();
    } catch (err) {
      if (err.status === 401) {
        handleUnauthorized();
        return;
      }

      setError(err.message || "Gagal menyinkronkan Google Sheets.");
    } finally {
      setSyncing(false);
    }
  };

  // =====================================================
  // DETAIL LAPORAN
  // =====================================================

  const handleBukaDetail = (item) => {
    setLaporanTerpilih(item);
    setCatatanValidasi(item.catatan_validasi || "");
    setError("");
  };

  const handleTutupDetail = () => {
    setLaporanTerpilih(null);
    setCatatanValidasi("");
  };

  // =====================================================
  // VALIDASI LAPORAN
  // =====================================================

  const handleValidasi = async (status) => {
    if (!laporanTerpilih) return;

    const idLaporan = getIdLaporan(laporanTerpilih);

    if (
      idLaporan === null ||
      idLaporan === undefined ||
      String(idLaporan).trim() === ""
    ) {
      setError("ID laporan tidak ditemukan.");
      console.error("Data laporan terpilih:", laporanTerpilih);
      return;
    }

    if (status === "tidak_disetujui" && !catatanValidasi.trim()) {
      setError("Masukkan catatan atau alasan jika laporan perlu diperbaiki.");
      return;
    }

    try {
      setValidating(true);
      setError("");
      setNotice("");

      const payload = {
        status_validasi: status,
        catatan_validasi: catatanValidasi.trim(),
      };

      await apiRequest(
        `/api/laporan-psn/${encodeURIComponent(idLaporan)}/validasi`,
        {
          method: "POST",
          body: JSON.stringify(payload),
        },
      );

      setNotice(
        status === "disetujui"
          ? "Laporan berhasil disetujui."
          : "Laporan ditandai perlu perbaikan.",
      );

      handleTutupDetail();
      await fetchLaporan();
    } catch (err) {
      if (err.status === 401) {
        handleUnauthorized();
        return;
      }

      setError(err.message || "Gagal menyimpan validasi laporan.");
    } finally {
      setValidating(false);
    }
  };

  // =====================================================
  // FILTER LAPORAN
  // =====================================================

  const laporanFiltered = useMemo(() => {
    return laporan.filter((item) => {
      const nama = getNamaKoordinator(item);
      const rw = getWilayah(item);
      const tanggal = formatTanggal(getTanggal(item));
      const kode = getKodeLaporan(item);

      const keyword = search.toLowerCase();

      const cocokSearch =
        nama.toLowerCase().includes(keyword) ||
        rw.toLowerCase().includes(keyword) ||
        tanggal.toLowerCase().includes(keyword) ||
        kode.toLowerCase().includes(keyword);

      const status = getStatusLabel(item.status_validasi);

      const cocokStatus =
        filterStatus === "Semua Status" || status === filterStatus;

      return cocokSearch && cocokStatus;
    });
  }, [laporan, search, filterStatus]);

  // =====================================================
  // SORTING
  // =====================================================

  const getSortValue = (item, key) => {
    switch (key) {
      case "nomor":
        return getIdLaporan(item) ?? 0;

      case "tanggal": {
        const value = getTanggal(item);
        const date = new Date(value);

        if (!Number.isNaN(date.getTime())) {
          return date.getTime();
        }

        // Menangani format tanggal MM/DD/YYYY
        if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(value)) {
          const [bulan, hari, tahun] = value.split("/").map(Number);
          return new Date(tahun, bulan - 1, hari).getTime();
        }

        return value;
      }

      case "wilayah":
        return getWilayah(item);

      case "koordinator":
        return getNamaKoordinator(item);

      case "dikunjungi":
        return getNumber(item, "jumlah_dikunjungi_seluruhnya");

      case "jentik":
        return getNumber(item, "jumlah_jentik_seluruhnya");

      case "abj":
        return getABJValue(item) ?? -1;

      case "status":
        return getStatusLabel(item.status_validasi);

      default:
        return "";
    }
  };

  const laporanSorted = useMemo(() => {
    if (!sortConfig.key) return laporanFiltered;

    return [...laporanFiltered].sort((a, b) => {
      const valueA = getSortValue(a, sortConfig.key);
      const valueB = getSortValue(b, sortConfig.key);

      let comparison = 0;

      if (typeof valueA === "number" && typeof valueB === "number") {
        comparison = valueA - valueB;
      } else {
        comparison = String(valueA).localeCompare(String(valueB), "id", {
          numeric: true,
          sensitivity: "base",
        });
      }

      return sortConfig.direction === "asc" ? comparison : -comparison;
    });
  }, [laporanFiltered, sortConfig]);

  const handleSort = (key) => {
    setSortConfig((previous) => ({
      key,
      direction:
        previous.key === key && previous.direction === "asc" ? "desc" : "asc",
    }));
  };

  const renderSortButton = (label, key) => {
    const active = sortConfig.key === key;

    return (
      <button
        type="button"
        className={`pemeriksaan-sort-button ${active ? "active" : ""}`}
        onClick={() => handleSort(key)}
        title={`Urutkan berdasarkan ${label}`}
      >
        <span>{label}</span>

        {active ? (
          sortConfig.direction === "asc" ? (
            <ChevronUp size={15} />
          ) : (
            <ChevronDown size={15} />
          )
        ) : (
          <ChevronsUpDown size={15} />
        )}
      </button>
    );
  };

  // =====================================================
  // PAGINATION
  // =====================================================

  useEffect(() => {
    setCurrentPage(1);
  }, [search, filterStatus, rowsPerPage]);

  const totalPages = Math.max(1, Math.ceil(laporanSorted.length / rowsPerPage));

  useEffect(() => {
    if (currentPage > totalPages) {
      setCurrentPage(totalPages);
    }
  }, [currentPage, totalPages]);

  const startIndex = (currentPage - 1) * rowsPerPage;
  const endIndex = Math.min(startIndex + rowsPerPage, laporanSorted.length);

  const laporanPerHalaman = laporanSorted.slice(startIndex, endIndex);

  const getPageNumbers = () => {
    if (totalPages <= 7) {
      return Array.from({ length: totalPages }, (_, index) => index + 1);
    }

    const pages = [1];

    if (currentPage > 3) {
      pages.push("...");
    }

    for (
      let page = Math.max(2, currentPage - 1);
      page <= Math.min(totalPages - 1, currentPage + 1);
      page++
    ) {
      pages.push(page);
    }

    if (currentPage < totalPages - 2) {
      pages.push("...");
    }

    pages.push(totalPages);

    return pages;
  };

  // =====================================================
  // STATISTIK
  // =====================================================

  const statistik = {
    total: laporan.length,

    menunggu: laporan.filter(
      (item) => getStatusLabel(item.status_validasi) === "Menunggu Validasi",
    ).length,

    disetujui: laporan.filter(
      (item) => getStatusLabel(item.status_validasi) === "Disetujui",
    ).length,

    perbaikan: laporan.filter(
      (item) => getStatusLabel(item.status_validasi) === "Tidak Disetujui",
    ).length,
  };

  // =====================================================
  // TAMPILAN UTAMA
  // =====================================================

  return (
    <div className="data-pemeriksaan">
      {/* HEADER HALAMAN */}
      <div className="pemeriksaan-header">
        <div className="pemeriksaan-header-icon">
          <ClipboardList size={30} />
        </div>

        <div>
          <h1>Validasi Data Laporan PSN</h1>
          <p>
            Periksa dan validasi laporan pemeriksaan PSN yang dikirim oleh
            Koordinator Jumantik.
          </p>
        </div>
      </div>

      {/* STATISTIK */}
      <div className="pemeriksaan-statistik">
        <div className="statistik-card">
          <div className="statistik-icon total">
            <ClipboardList size={24} />
          </div>

          <div>
            <span>Total Laporan</span>
            <strong>{statistik.total}</strong>
          </div>
        </div>

        <div className="statistik-card">
          <div className="statistik-icon menunggu">
            <Clock size={24} />
          </div>

          <div>
            <span>Menunggu Validasi</span>
            <strong>{statistik.menunggu}</strong>
          </div>
        </div>

        <div className="statistik-card">
          <div className="statistik-icon disetujui">
            <ShieldCheck size={24} />
          </div>

          <div>
            <span>Disetujui</span>
            <strong>{statistik.disetujui}</strong>
          </div>
        </div>

        <div className="statistik-card">
          <div className="statistik-icon perbaikan">
            <AlertCircle size={24} />
          </div>

          <div>
            <span>Tidak Disetujui</span>
            <strong>{statistik.perbaikan}</strong>
          </div>
        </div>
      </div>

      {/* CONTAINER TABEL */}
      <div className="pemeriksaan-container">
        {/* HEADER TABEL */}
        <div className="pemeriksaan-top">
          <div>
            <h2>Daftar Laporan Pemeriksaan PSN</h2>
            <p>Data laporan pemeriksaan PSN dari database.</p>
          </div>

          <div className="pemeriksaan-top-actions">
            <button
              type="button"
              className="btn-refresh-sheet"
              onClick={fetchLaporan}
              disabled={loading || syncing}
              title="Muat ulang data"
            >
              <RefreshCw size={17} className={loading ? "sync-spinning" : ""} />
            </button>

            <button
              type="button"
              className="btn-sync-sheet"
              onClick={handleSync}
              disabled={syncing || loading}
            >
              <RefreshCw size={17} className={syncing ? "sync-spinning" : ""} />

              {syncing ? "Menyinkronkan..." : "Sinkronkan Google Sheets"}
            </button>
          </div>
        </div>

        {/* NOTIFIKASI BERHASIL */}
        {notice && (
          <div className="pemeriksaan-notice">
            <FileSpreadsheet size={18} />

            <span>{notice}</span>

            <button type="button" onClick={() => setNotice("")}>
              ×
            </button>
          </div>
        )}

        {/* NOTIFIKASI ERROR */}
        {error && (
          <div className="pemeriksaan-error">
            <span>{error}</span>

            <button type="button" onClick={() => setError("")}>
              ×
            </button>
          </div>
        )}

        {/* FILTER DAN PENCARIAN */}
        <div className="pemeriksaan-filter">
          <div className="pemeriksaan-search">
            <Search size={17} />

            <input
              type="text"
              placeholder="Cari nama koordinator, wilayah, atau tanggal..."
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </div>

          <select
            value={filterStatus}
            onChange={(event) => setFilterStatus(event.target.value)}
          >
            <option>Semua Status</option>
            <option>Menunggu Validasi</option>
            <option>Disetujui</option>
            <option>Tidak Disetujui</option>
          </select>
        </div>

        {/* TABEL LAPORAN */}
        <div className="pemeriksaan-table-wrapper">
          <table className="pemeriksaan-table">
            <thead>
              <tr>
                {/* NOMOR - TIDAK BISA SORT */}
                <th>{renderSortButton("No.", "no.")}</th>

                {/* TANGGAL */}
                <th>{renderSortButton("Tanggal", "tanggal")}</th>

                {/* WILAYAH */}
                <th>{renderSortButton("Wilayah", "wilayah")}</th>

                {/* NAMA KOORDINATOR */}
                <th>
                  {renderSortButton("Nama Koordinator Jumantik", "koordinator")}
                </th>

                {/* JUMLAH TEMPAT DIKUNJUNGI */}
                <th>
                  {renderSortButton("Jumlah Tempat Dikunjungi", "dikunjungi")}
                </th>

                {/* JUMLAH JENTIK */}
                <th>{renderSortButton("Jumlah Jentik", "jentik")}</th>

                {/* ABJ */}
                <th>{renderSortButton("ABJ", "abj")}</th>

                {/* STATUS */}
                <th>{renderSortButton("Status", "status")}</th>

                {/* AKSI - TIDAK BISA SORT */}
                <th>Aksi</th>
              </tr>
            </thead>

            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="9" className="pemeriksaan-empty">
                    Memuat data pemeriksaan...
                  </td>
                </tr>
              ) : laporanPerHalaman.length === 0 ? (
                <tr>
                  <td colSpan="9" className="pemeriksaan-empty">
                    Tidak ada laporan pemeriksaan yang ditemukan.
                  </td>
                </tr>
              ) : (
                laporanPerHalaman.map((item, index) => {
                  const id = getIdLaporan(item);

                  return (
                    <tr key={id ?? `laporan-${startIndex + index}`}>
                      {/* NOMOR */}
                      <td>{startIndex + index + 1}</td>

                      {/* TANGGAL */}
                      <td>{formatTanggal(getTanggal(item))}</td>

                      {/* WILAYAH */}
                      <td>{getWilayah(item)}</td>

                      {/* NAMA KOORDINATOR */}
                      <td className="nama-koordinator">
                        {getNamaKoordinator(item)}
                      </td>

                      {/* JUMLAH TEMPAT DIKUNJUNGI */}
                      <td>
                        {formatNumber(
                          getNumber(item, "jumlah_dikunjungi_seluruhnya"),
                        )}
                      </td>

                      {/* JUMLAH JENTIK */}
                      <td className="jumlah-jentik">
                        {formatNumber(
                          getNumber(item, "jumlah_jentik_seluruhnya"),
                        )}
                      </td>

                      {/* ABJ */}
                      <td className="nilai-abj">{getABJ(item)}</td>

                      {/* STATUS */}
                      <td>{renderStatus(item.status_validasi)}</td>

                      {/* AKSI */}
                      <td>
                        <button
                          type="button"
                          className="data-pemeriksaan-button-detail"
                          onClick={() => handleBukaDetail(item)}
                        >
                          <FileText size={14} />
                          Detail
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* PENGATURAN JUMLAH BARIS - DI BAWAH TABEL */}
        <div className="pemeriksaan-table-options">
          <div className="pemeriksaan-page-size">
            <label htmlFor="rowsPerPage">Tampilkan</label>

            <select
              id="rowsPerPage"
              value={rowsPerPage}
              onChange={(event) => setRowsPerPage(Number(event.target.value))}
            >
              {pilihanBaris.map((jumlah) => (
                <option key={jumlah} value={jumlah}>
                  {jumlah}
                </option>
              ))}
            </select>

            <span>baris per halaman</span>
          </div>

          <span className="pemeriksaan-total-filter">
            {laporanFiltered.length} laporan ditemukan
          </span>
        </div>

        {/* PAGINATION */}
        <div className="pemeriksaan-pagination">
          <div className="pemeriksaan-pagination-info">
            Menampilkan{" "}
            <strong>
              {laporanFiltered.length === 0 ? 0 : startIndex + 1}
              {"–"}
              {endIndex}
            </strong>{" "}
            dari <strong>{laporanFiltered.length}</strong> laporan
          </div>

          <div className="pemeriksaan-pagination-controls">
            {/* TOMBOL SEBELUMNYA */}
            <button
              type="button"
              className="pagination-arrow"
              onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
              disabled={currentPage === 1 || laporanFiltered.length === 0}
              aria-label="Halaman sebelumnya"
            >
              <ChevronLeft size={17} />
            </button>

            {/* NOMOR HALAMAN */}
            {getPageNumbers().map((page, index) =>
              page === "..." ? (
                <span key={`ellipsis-${index}`} className="pagination-ellipsis">
                  ...
                </span>
              ) : (
                <button
                  type="button"
                  key={page}
                  className={`pagination-number ${
                    currentPage === page ? "active" : ""
                  }`}
                  onClick={() => setCurrentPage(page)}
                  aria-current={currentPage === page ? "page" : undefined}
                >
                  {page}
                </button>
              ),
            )}

            {/* TOMBOL BERIKUTNYA */}
            <button
              type="button"
              className="pagination-arrow"
              onClick={() =>
                setCurrentPage((page) => Math.min(totalPages, page + 1))
              }
              disabled={
                currentPage === totalPages || laporanFiltered.length === 0
              }
              aria-label="Halaman berikutnya"
            >
              <ChevronRight size={17} />
            </button>
          </div>
        </div>
      </div>

      {/* MODAL DETAIL LAPORAN */}
      {laporanTerpilih && (
        <DetailPemeriksaan
          laporan={laporanTerpilih}
          user={user}
          catatanValidasi={catatanValidasi}
          setCatatanValidasi={setCatatanValidasi}
          validating={validating}
          onClose={handleTutupDetail}
          onValidasi={handleValidasi}
          formatTanggal={formatTanggal}
          formatTimestamp={formatTimestamp}
          formatNumber={formatNumber}
          getNumber={getNumber}
          getABJ={getABJ}
          getKodeLaporan={getKodeLaporan}
          getWilayah={getWilayah}
          getNamaKoordinator={getNamaKoordinator}
          getNomorHP={getNomorHP}
          getCellValue={getCellValue}
          renderStatus={renderStatus}
        />
      )}
    </div>
  );
}

export default DataPemeriksaan;
