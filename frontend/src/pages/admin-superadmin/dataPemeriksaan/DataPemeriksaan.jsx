import TombolEkspor from "../../../components/common/TombolEkspor";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import DetailPemeriksaan from "../../../components/validasi/DetailPemeriksaan";
import { useAuth } from "../../../contexts/AuthContext";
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
import { apiRequest } from "../../../services/api";
import "./DataPemeriksaan.css";

const getIdLaporan = (item) => item?.id_laporan ?? null;
const getTimestampValue = (item) => {
  if (!item?.timestamp_form) return 0;
  const timestamp = new Date(item.timestamp_form).getTime();
  return Number.isFinite(timestamp) ? timestamp : 0;
};
const getRawValue = (item, index) => {
  const cell = item?.raw_data?.[index];
  const value = typeof cell === "object" && cell !== null ? cell.value : cell;
  return value === null || value === undefined || value === ""
    ? "-"
    : String(value).trim();
};
const getCellValue = (item, field) => {
  const value = item?.[field];
  return value === null || value === undefined || value === ""
    ? "-"
    : String(value).trim();
};
const getWilayah = (item) =>
  String(
    item?.wilayah_rw || item?.nama_rw || item?.wilayah || getRawValue(item, 4),
  );
// Menyamakan nomor RW dari database dan data mentah.
const getNomorRW = (item) => {
  for (const value of [item?.nomor_rw, getWilayah(item)]) {
    const match = String(value ?? "")
      .trim()
      .match(/^(?:RW\s*)?0*(\d+)$/i);
    if (match && Number(match[1]) > 0) return String(Number(match[1]));
  }
  return "";
};
const getNamaKoordinator = (item) => getCellValue(item, "nama_koordinator");
const getNomorHP = (item) => getCellValue(item, "no_hp_koordinator");
const getTanggal = (item) => getCellValue(item, "tanggal_pelaksanaan");
function formatTanggal(value) {
  if (!value || value === "-") return "-";
  const tanggal = String(value).trim();
  let tahun, bulan, hari;
  if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(tanggal)) {
    [bulan, hari, tahun] = tanggal.split("/").map(Number);
  } else if (/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
    [tahun, bulan, hari] = tanggal.split("-").map(Number);
  } else return tanggal;
  const date = new Date(tahun, bulan - 1, hari);
  if (
    Number.isNaN(date.getTime()) ||
    date.getDate() !== hari ||
    date.getMonth() + 1 !== bulan
  )
    return tanggal;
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
const getNumber = (item, field) => {
  const value = item?.[field];
  if (value === null || value === undefined || value === "") return 0;
  const number = Number(
    String(value)
      .replace(",", ".")
      .replace(/[^\d.-]/g, ""),
  );
  return Number.isFinite(number) ? number : 0;
};
const formatNumber = (value) => Number(value || 0).toLocaleString("id-ID");
const getABJValue = (item) => {
  const value = item?.abj_persen;
  if (value === null || value === undefined || value === "") return null;
  const number = Number(String(value).replace(",", "."));
  return Number.isFinite(number) ? number : null;
};
const getABJ = (item) => {
  const number = getABJValue(item);
  return number === null
    ? "-"
    : `${number.toLocaleString("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 2 })}%`;
};
const getKodeLaporan = (item) => item?.kode_laporan || "-";
const getStatusLabel = (status) => {
  const value = String(status || "")
    .trim()
    .toLowerCase();
  if (["valid", "disetujui", "approved"].includes(value)) return "Disetujui";
  if (
    [
      "perlu_perbaikan",
      "tidak_disetujui",
      "tidak disetujui",
      "ditolak",
      "rejected",
    ].includes(value)
  )
    return "Tidak Disetujui";
  return "Menunggu Validasi";
};
const renderStatus = (status) => {
  const value = getStatusLabel(status);
  const className =
    value === "Disetujui"
      ? "status-disetujui"
      : value === "Tidak Disetujui"
        ? "status-tidak-disetujui"
        : "status-menunggu";
  return <span className={`status-badge ${className}`}>{value}</span>;
};
const sortByLatestTimestamp = (data) =>
  [...data].sort(
    (a, b) =>
      getTimestampValue(b) - getTimestampValue(a) ||
      Number(b.id_laporan || 0) - Number(a.id_laporan || 0),
  );
const getSortValue = (item, key) => {
  switch (key) {
    case "nomor":
      return Number(getIdLaporan(item)) || 0;
    case "tanggal": {
      const value = getTanggal(item);
      if (/^\d{4}-\d{2}-\d{2}$/.test(value))
        return new Date(`${value}T00:00:00`).getTime();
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
const pilihanBaris = [10, 25, 50, 75, 100];
const kolom = [
  ["No.", "nomor"],
  ["Tanggal", "tanggal"],
  ["Wilayah", "wilayah"],
  ["Nama Koordinator Jumantik", "koordinator"],
  ["Jumlah Tempat Dikunjungi", "dikunjungi"],
  ["Jumlah Jentik", "jentik"],
  ["ABJ", "abj"],
  ["Status", "status"],
];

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
  const [filterWilayah, setFilterWilayah] = useState("");
  const [filterStatus, setFilterStatus] = useState("Semua Status");
  const [laporanTerpilih, setLaporanTerpilih] = useState(null);
  const [catatanValidasi, setCatatanValidasi] = useState("");
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);
  const [sortConfig, setSortConfig] = useState({ key: "", direction: "desc" });

  const handleUnauthorized = useCallback(() => {
    logout();
    navigate("/login", { replace: true });
  }, [logout, navigate]);
  const normalizeLaporan = useCallback((item) => {
    let rawData = item?.data_mentah || item?.raw_data || [];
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
  }, []);
  const fetchLaporan = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const result = await apiRequest("/api/laporan-psn");
      const data = Array.isArray(result.data)
        ? result.data.map(normalizeLaporan)
        : [];
      const dataSorted = sortByLatestTimestamp(data);
      setLaporan(dataSorted);
      return dataSorted;
    } catch (err) {
      if (err.status === 401) {
        handleUnauthorized();
        return [];
      }
      setError(err.message || "Gagal mengambil data laporan.");
      return [];
    } finally {
      setLoading(false);
    }
  }, [handleUnauthorized, normalizeLaporan]);
  useEffect(() => {
    fetchLaporan();
  }, [fetchLaporan]);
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
        `${result.message || "Sinkronisasi berhasil."} Total dibaca: ${data.total_dibaca ?? 0}, berhasil disimpan: ${data.berhasil_disimpan ?? 0}, dilewati: ${data.dilewati ?? 0}.`,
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
  const handleBukaDetail = (item) => {
    setLaporanTerpilih(normalizeLaporan(item));
    setCatatanValidasi(item.catatan_validasi || "");
    setError("");
    setNotice("");
  };
  const handleTutupDetail = () => {
    setLaporanTerpilih(null);
    setCatatanValidasi("");
  };
  const handlePerbaikanBerhasil = async (laporanBaru) => {
    if (!laporanBaru?.id_laporan) {
      setError("Data laporan hasil perbaikan tidak ditemukan.");
      return;
    }
    const idLaporan = String(laporanBaru.id_laporan);
    setLaporan((previous) =>
      sortByLatestTimestamp(
        previous.map((item) =>
          String(item.id_laporan) === idLaporan
            ? normalizeLaporan({ ...item, ...laporanBaru })
            : item,
        ),
      ),
    );
    const updateDetail = (previous) =>
      !previous || String(previous.id_laporan) !== idLaporan
        ? previous
        : normalizeLaporan({ ...previous, ...laporanBaru });
    setLaporanTerpilih(updateDetail);
    setNotice("Data laporan pemeriksaan berhasil diperbarui.");
    setError("");
    const dataTerbaru = await fetchLaporan();
    const laporanDatabase = dataTerbaru.find(
      (item) => String(item.id_laporan) === idLaporan,
    );
    if (laporanDatabase) setLaporanTerpilih(laporanDatabase);
    else setLaporanTerpilih(updateDetail);
  };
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
      await apiRequest(
        `/api/laporan-psn/${encodeURIComponent(idLaporan)}/validasi`,
        {
          method: "POST",
          body: {
            status_validasi: status,
            catatan_validasi: catatanValidasi.trim(),
          },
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
  const pilihanWilayah = useMemo(() => {
    return [...new Set(laporan.map(getNomorRW).filter(Boolean))].sort(
      (a, b) => Number(a) - Number(b),
    );
  }, [laporan]);

  const laporanFiltered = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    return laporan.filter(
      (item) =>
        [
          getNamaKoordinator(item),
          getWilayah(item),
          formatTanggal(getTanggal(item)),
          getKodeLaporan(item),
        ].some((value) => value.toLowerCase().includes(keyword)) &&
        (!filterWilayah || getNomorRW(item) === filterWilayah) &&
        (filterStatus === "Semua Status" ||
          getStatusLabel(item.status_validasi) === filterStatus),
    );
  }, [laporan, search, filterStatus, filterWilayah]);
  const laporanSorted = useMemo(() => {
    if (!sortConfig.key) return sortByLatestTimestamp(laporanFiltered);
    return [...laporanFiltered].sort((a, b) => {
      const valueA = getSortValue(a, sortConfig.key),
        valueB = getSortValue(b, sortConfig.key);
      const comparison =
        typeof valueA === "number" && typeof valueB === "number"
          ? valueA - valueB
          : String(valueA).localeCompare(String(valueB), "id", {
              numeric: true,
              sensitivity: "base",
            });
      return comparison === 0
        ? getTimestampValue(b) - getTimestampValue(a)
        : sortConfig.direction === "asc"
          ? comparison
          : -comparison;
    });
  }, [laporanFiltered, sortConfig]);
  const handleSort = (key) => {
    setSortConfig((previous) => ({
      key,
      direction:
        previous.key === key && previous.direction === "asc" ? "desc" : "asc",
    }));
    setCurrentPage(1);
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
  useEffect(() => {
    setCurrentPage(1);
  }, [search, filterStatus, filterWilayah, rowsPerPage]);
  const totalPages = Math.max(1, Math.ceil(laporanSorted.length / rowsPerPage));
  useEffect(() => {
    if (currentPage > totalPages) setCurrentPage(totalPages);
  }, [currentPage, totalPages]);
  const startIndex = (currentPage - 1) * rowsPerPage;
  const endIndex = Math.min(startIndex + rowsPerPage, laporanSorted.length);
  const laporanPerHalaman = laporanSorted.slice(startIndex, endIndex);
  const getPageNumbers = () => {
    if (totalPages <= 7)
      return Array.from({ length: totalPages }, (_, index) => index + 1);
    const pages = [1];
    if (currentPage > 3) pages.push("...");
    for (
      let page = Math.max(2, currentPage - 1);
      page <= Math.min(totalPages - 1, currentPage + 1);
      page++
    )
      pages.push(page);
    if (currentPage < totalPages - 2) pages.push("...");
    pages.push(totalPages);
    return pages;
  };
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

  return (
    <div className="data-pemeriksaan">
      <div className="pemeriksaan-page-heading">
        <div className="pemeriksaan-heading-content">
          <div className="pemeriksaan-heading-icon">
            <ClipboardList size={27} />
          </div>
          <div className="pemeriksaan-heading-text">
            <h1>Validasi Data Laporan PSN</h1>
            <p>
              Periksa dan validasi laporan pemeriksaan PSN yang dikirim oleh
              Koordinator Jumantik.
            </p>
          </div>
        </div>
      <TombolEkspor jenis="pemeriksaan" title="Monitoring Pemeriksaan PSN" />
      </div>
      <div className="pemeriksaan-statistik">
        {[
          ["total", "Total Laporan", ClipboardList],
          ["menunggu", "Menunggu Validasi", Clock],
          ["disetujui", "Disetujui", ShieldCheck],
          ["perbaikan", "Tidak Disetujui", AlertCircle],
        ].map(([key, label, Icon]) => (
          <div className="statistik-card" key={key}>
            <div className={`statistik-icon ${key}`}>
              <Icon size={24} />
            </div>
            <div>
              <span>{label}</span>
              <strong>{statistik[key]}</strong>
            </div>
          </div>
        ))}
      </div>
      <div className="pemeriksaan-container">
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
        {notice && (
          <div className="pemeriksaan-notice">
            <FileSpreadsheet size={18} />
            <span>{notice}</span>
            <button type="button" onClick={() => setNotice("")}>
              ×
            </button>
          </div>
        )}
        {error && (
          <div className="pemeriksaan-error">
            <span>{error}</span>
            <button type="button" onClick={() => setError("")}>
              ×
            </button>
          </div>
        )}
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
            aria-label="Filter wilayah RW"
            value={filterWilayah}
            onChange={(event) => setFilterWilayah(event.target.value)}
          >
            <option value="">Semua RW</option>
            {pilihanWilayah.map((nomor) => (
              <option key={nomor} value={nomor}>
                RW {nomor.padStart(2, "0")}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter status validasi"
            value={filterStatus}
            onChange={(event) => setFilterStatus(event.target.value)}
          >
            <option>Semua Status</option>
            <option>Menunggu Validasi</option>
            <option>Disetujui</option>
            <option>Tidak Disetujui</option>
          </select>
        </div>
        {/* TABEL DESKTOP */}
        <div className="pemeriksaan-table-wrapper">
          <table className="pemeriksaan-table">
            <thead>
              <tr>
                {kolom.map(([label, key]) => (
                  <th key={key}>{renderSortButton(label, key)}</th>
                ))}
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
                laporanPerHalaman.map((item, index) => (
                  <tr
                    key={getIdLaporan(item) ?? `laporan-${startIndex + index}`}
                  >
                    <td>{startIndex + index + 1}</td>
                    <td>{formatTanggal(getTanggal(item))}</td>
                    <td>{getWilayah(item)}</td>
                    <td className="nama-koordinator">
                      {getNamaKoordinator(item)}
                    </td>
                    <td>
                      {formatNumber(
                        getNumber(item, "jumlah_dikunjungi_seluruhnya"),
                      )}
                    </td>
                    <td className="jumlah-jentik">
                      {formatNumber(
                        getNumber(item, "jumlah_jentik_seluruhnya"),
                      )}
                    </td>
                    <td className="nilai-abj">{getABJ(item)}</td>
                    <td>{renderStatus(item.status_validasi)}</td>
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
                ))
              )}
            </tbody>
          </table>
        </div>
        {/* CARD TABLET DAN MOBILE */}
        <div className="pemeriksaan-mobile">
          <div className="pemeriksaan-mobile-sort">
            <label htmlFor="pemeriksaan-mobile-sort">Urutkan</label>
            <select
              id="pemeriksaan-mobile-sort"
              value={sortConfig.key}
              onChange={(event) => {
                const key = event.target.value;
                setSortConfig({ key, direction: key ? "asc" : "desc" });
                setCurrentPage(1);
              }}
            >
              <option value="">Terbaru</option>
              {kolom.map(([label, key]) => (
                <option key={key} value={key}>
                  {key === "nomor" ? "Nomor" : label}
                </option>
              ))}
            </select>
            <button
              type="button"
              className="pemeriksaan-mobile-sort-direction"
              disabled={!sortConfig.key}
              onClick={() => {
                setSortConfig((previous) => ({
                  ...previous,
                  direction: previous.direction === "asc" ? "desc" : "asc",
                }));
                setCurrentPage(1);
              }}
              aria-label="Ubah arah pengurutan"
            >
              {sortConfig.direction === "asc" ? (
                <ChevronUp size={17} />
              ) : (
                <ChevronDown size={17} />
              )}
            </button>
          </div>
          <div className="pemeriksaan-mobile-list">
            {loading ? (
              <div className="pemeriksaan-mobile-empty" role="status">
                <RefreshCw size={23} className="sync-spinning" />
                <span>Memuat data pemeriksaan...</span>
              </div>
            ) : laporanPerHalaman.length === 0 ? (
              <div className="pemeriksaan-mobile-empty">
                <ClipboardList size={27} />
                <span>Tidak ada laporan pemeriksaan yang ditemukan.</span>
              </div>
            ) : (
              laporanPerHalaman.map((item, index) => (
                <article
                  key={getIdLaporan(item) ?? `mobile-${startIndex + index}`}
                  className="pemeriksaan-mobile-card"
                >
                  <div className="pemeriksaan-mobile-card-header">
                    <div className="pemeriksaan-mobile-identity">
                      <strong className="pemeriksaan-mobile-code">
                        {getKodeLaporan(item)}
                      </strong>
                    </div>
                    <div className="pemeriksaan-mobile-status">
                      {renderStatus(item.status_validasi)}
                    </div>
                  </div>
                  <div className="pemeriksaan-mobile-grid">
                    <div className="pemeriksaan-mobile-field">
                      <span>Tanggal Pemeriksaan</span>
                      <strong>{formatTanggal(getTanggal(item))}</strong>
                    </div>
                    <div className="pemeriksaan-mobile-field">
                      <span>Wilayah</span>
                      <strong className="pemeriksaan-mobile-rw">
                        {getWilayah(item)}
                      </strong>
                    </div>
                    <div className="pemeriksaan-mobile-field">
                      <span>Nama Koordinator Jumantik</span>
                      <strong>{getNamaKoordinator(item)}</strong>
                    </div>
                    <div className="pemeriksaan-mobile-field">
                      <span>Jumlah RT Diperiksa</span>
                      <strong>
                        {formatNumber(getNumber(item, "jumlah_rt_diperiksa"))}{" "}
                        RT
                      </strong>
                    </div>
                    <div className="pemeriksaan-mobile-field">
                      <span>Jumlah Tempat Dikunjungi</span>
                      <strong>
                        {formatNumber(
                          getNumber(item, "jumlah_dikunjungi_seluruhnya"),
                        )}
                      </strong>
                    </div>
                    <div className="pemeriksaan-mobile-field">
                      <span>Jumlah Jentik</span>
                      <strong className="pemeriksaan-mobile-jentik">
                        {formatNumber(
                          getNumber(item, "jumlah_jentik_seluruhnya"),
                        )}
                      </strong>
                    </div>
                  </div>
                  <div className="pemeriksaan-mobile-card-footer">
                    <div className="pemeriksaan-mobile-abj">
                      <span>Angka Bebas Jentik (ABJ)</span>
                      <strong>{getABJ(item)}</strong>
                    </div>
                    <button
                      type="button"
                      className="data-pemeriksaan-button-detail"
                      onClick={() => handleBukaDetail(item)}
                    >
                      <FileText size={15} />
                      <span>Lihat Detail</span>
                    </button>
                  </div>
                </article>
              ))
            )}
          </div>
        </div>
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
            <button
              type="button"
              className="pagination-arrow"
              onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
              disabled={currentPage === 1 || laporanFiltered.length === 0}
              aria-label="Halaman sebelumnya"
            >
              <ChevronLeft size={17} />
            </button>
            {getPageNumbers().map((page, index) =>
              page === "..." ? (
                <span key={`ellipsis-${index}`} className="pagination-ellipsis">
                  ...
                </span>
              ) : (
                <button
                  type="button"
                  key={page}
                  className={`pagination-number ${currentPage === page ? "active" : ""}`}
                  onClick={() => setCurrentPage(page)}
                  aria-current={currentPage === page ? "page" : undefined}
                >
                  {page}
                </button>
              ),
            )}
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
      {laporanTerpilih && (
        <DetailPemeriksaan
          laporan={laporanTerpilih}
          user={user}
          catatanValidasi={catatanValidasi}
          setCatatanValidasi={setCatatanValidasi}
          validating={validating}
          onClose={handleTutupDetail}
          onValidasi={handleValidasi}
          onPerbaikanBerhasil={handlePerbaikanBerhasil}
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
