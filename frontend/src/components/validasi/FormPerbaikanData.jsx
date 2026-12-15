import { useEffect, useState } from "react";

import {
  X,
  Save,
  FileEdit,
  Calendar,
  MapPin,
  User,
  Phone,
  Users,
  House,
  Building2,
  GraduationCap,
  Dumbbell,
  Utensils,
  BriefcaseMedical,
  ClipboardList,
  AlertCircle,
  FileText,
  CheckCircle2,
  LoaderCircle,
} from "lucide-react";

import { apiRequest } from "../../services/api";
import "../../assets/styles/FormPerbaikanData.css";

// =======================================================
// KATEGORI PEMERIKSAAN
// =======================================================

const KATEGORI = [
  {
    nama: "Rumah Tangga",
    jumlah: "jumlah_rumah_tangga_dikunjungi",
    jentik: "jumlah_jentik_rumah_tangga",
    icon: House,
  },
  {
    nama: "Perkantoran",
    jumlah: "jumlah_perkantoran_dikunjungi",
    jentik: "jumlah_jentik_perkantoran",
    icon: Building2,
  },
  {
    nama: "Sarana Pendidikan",
    jumlah: "jumlah_pendidikan_dikunjungi",
    jentik: "jumlah_jentik_pendidikan",
    icon: GraduationCap,
  },
  {
    nama: "Tempat Olahraga",
    jumlah: "jumlah_tempat_olahraga_dikunjungi",
    jentik: "jumlah_jentik_tempat_olahraga",
    icon: Dumbbell,
  },
  {
    nama: "Pengelolaan Makanan",
    jumlah: "jumlah_tpm_dikunjungi",
    jentik: "jumlah_jentik_tpm",
    icon: Utensils,
  },
  {
    nama: "Sarana Kesehatan",
    jumlah: "jumlah_kesehatan_dikunjungi",
    jentik: "jumlah_jentik_kesehatan",
    icon: BriefcaseMedical,
  },
  {
    nama: "Tempat Umum",
    jumlah: "jumlah_tempat_umum_dikunjungi",
    jentik: "jumlah_jentik_tempat_umum",
    icon: Users,
  },
];

// =======================================================
// DAFTAR FIELD FORM
// =======================================================

const FIELD_AWAL = [
  "tanggal_pelaksanaan",
  "wilayah_rw",
  "nama_koordinator_jumantik",
  "nomor_hp",
  "jumlah_rt_diperiksa",
  "jumlah_jumantik_melapor",
  ...KATEGORI.flatMap((kategori) => [kategori.jumlah, kategori.jentik]),
  "jumlah_kontainer_diperiksa",
  "dokumentasi_kegiatan",
  "kendala_lapangan",
];

const FIELD_ANGKA = FIELD_AWAL.filter((field) => field.startsWith("jumlah_"));

// =======================================================
// LABEL FIELD
// =======================================================

const LABEL_FIELD = {
  tanggal_pelaksanaan: "Tanggal Pelaksanaan PSN",
  wilayah_rw: "Wilayah RW",
  nama_koordinator_jumantik: "Nama Koordinator Jumantik",
  nomor_hp: "Nomor Telepon",
  jumlah_rt_diperiksa: "Jumlah RT yang Diperiksa",
  jumlah_jumantik_melapor: "Jumlah Jumantik yang Melapor",

  jumlah_rumah_tangga_dikunjungi: "Jumlah Rumah Tangga Dikunjungi",
  jumlah_jentik_rumah_tangga: "Jumlah Jentik Rumah Tangga",

  jumlah_perkantoran_dikunjungi: "Jumlah Perkantoran Dikunjungi",
  jumlah_jentik_perkantoran: "Jumlah Jentik Perkantoran",

  jumlah_pendidikan_dikunjungi: "Jumlah Sarana Pendidikan Dikunjungi",
  jumlah_jentik_pendidikan: "Jumlah Jentik Sarana Pendidikan",

  jumlah_tempat_olahraga_dikunjungi: "Jumlah Tempat Olahraga Dikunjungi",
  jumlah_jentik_tempat_olahraga: "Jumlah Jentik Tempat Olahraga",

  jumlah_tpm_dikunjungi: "Jumlah Tempat Pengelolaan Makanan Dikunjungi",
  jumlah_jentik_tpm: "Jumlah Jentik Tempat Pengelolaan Makanan",

  jumlah_kesehatan_dikunjungi: "Jumlah Sarana Kesehatan Dikunjungi",
  jumlah_jentik_kesehatan: "Jumlah Jentik Sarana Kesehatan",

  jumlah_tempat_umum_dikunjungi: "Jumlah Tempat Umum Dikunjungi",
  jumlah_jentik_tempat_umum: "Jumlah Jentik Tempat Umum",

  jumlah_kontainer_diperiksa: "Jumlah Kontainer Diperiksa",
};

// =======================================================
// ALIAS FIELD DATABASE DAN GOOGLE SHEETS
// =======================================================

const ALIAS_FIELD = {
  tanggal_pelaksanaan: [
    "tanggal_pelaksanaan",
    "tanggal_psn",
    "tanggal",
    "tanggal pelaksanaan psn",
    "tanggal pelaksanaan",
  ],

  wilayah_rw: [
    "wilayah_rw",
    "nomor_rw",
    "nama_rw",
    "nomor rw",
    "wilayah rw",
    "rw",
    "wilayah",
  ],

  nama_koordinator_jumantik: [
    "nama_koordinator_jumantik",
    "nama koordinator jumantik",
    "nama_koordinator",
    "nama koordinator",
    "nama_kordinator_jumantik",
    "nama petugas",
  ],

  nomor_hp: [
    "nomor_hp",
    "nomor hp",
    "nomor_telepon",
    "nomor telepon",
    "nomor_hp_koordinator",
    "no_hp_koordinator",
    "no hp koordinator",
    "no_hp",
    "no hp",
    "no_telepon",
    "no telepon",
  ],

  jumlah_rt_diperiksa: [
    "jumlah_rt_diperiksa",
    "jumlah rt diperiksa",
    "jumlah_rt_yang_diperiksa",
    "jumlah rt yang diperiksa",
  ],

  jumlah_jumantik_melapor: [
    "jumlah_jumantik_melapor",
    "jumlah jumantik yang melapor",
    "jumlah_jumantik_yang_melapor",
  ],

  dokumentasi_kegiatan: [
    "dokumentasi_kegiatan",
    "dokumentasi kegiatan",
    "link_dokumentasi",
    "link dokumentasi",
    "dokumentasi kegiatan psn",
  ],

  kendala_lapangan: [
    "kendala_lapangan",
    "kendala lapangan",
    "kendala di lapangan",
    "kendala",
  ],
};

// =======================================================
// HELPER NORMALISASI FIELD
// =======================================================

const normalizeField = (value) =>
  String(value ?? "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]/g, "");

const cleanValue = (value) => {
  if (value === undefined || value === null) {
    return "";
  }

  if (typeof value === "string") {
    return value.trim();
  }

  return value;
};

// =======================================================
// MENGAMBIL NILAI DARI OBJECT
// =======================================================

const getObjectValue = (source, aliases = []) => {
  if (!source || typeof source !== "object" || Array.isArray(source)) {
    return "";
  }

  const normalizedAliases = aliases.map(normalizeField);

  for (const [key, value] of Object.entries(source)) {
    if (!normalizedAliases.includes(normalizeField(key))) {
      continue;
    }

    const cleanedValue = cleanValue(value);

    if (cleanedValue !== "") {
      return cleanedValue;
    }
  }

  return "";
};

// =======================================================
// MENGAMBIL DATA MENTAH GOOGLE SHEETS
// =======================================================

const getRawDataValue = (laporan, aliases = []) => {
  if (!laporan) {
    return "";
  }

  const rawData = [
    ...(Array.isArray(laporan.data_mentah) ? laporan.data_mentah : []),

    ...(Array.isArray(laporan.raw_data) ? laporan.raw_data : []),
  ];

  const normalizedAliases = aliases.map(normalizeField);

  const item = rawData.find((entry) => {
    if (!entry || typeof entry !== "object") {
      return false;
    }

    return normalizedAliases.includes(normalizeField(entry.header));
  });

  return item ? cleanValue(item.value) : "";
};

// =======================================================
// MENGAMBIL FIELD LAPORAN
// =======================================================

const getFieldValue = (laporan, field) => {
  if (!laporan) {
    return "";
  }

  const aliases = ALIAS_FIELD[field] || [field];

  const sources = [laporan, laporan.data, laporan.form_data];

  for (const source of sources) {
    const value = getObjectValue(source, aliases);

    if (value !== "") {
      return value;
    }
  }

  return getRawDataValue(laporan, aliases);
};

// =======================================================
// FORMAT TANGGAL INPUT
// =======================================================

const formatDateInput = (value) => {
  if (!value) {
    return "";
  }

  const dateString = String(value).trim();

  if (/^\d{4}-\d{2}-\d{2}/.test(dateString)) {
    return dateString.slice(0, 10);
  }

  const usDate = dateString.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);

  if (usDate) {
    const [, month, day, year] = usDate;

    return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  }

  const dashDate = dateString.match(/^(\d{1,2})-(\d{1,2})-(\d{4})$/);

  if (dashDate) {
    const [, day, month, year] = dashDate;

    return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
  }

  return "";
};

// =======================================================
// NORMALISASI NILAI RW
// =======================================================

const formatWilayahRW = (value) => {
  if (value === null || value === undefined || value === "") {
    return "";
  }

  const text = String(value).trim();

  const match = text.match(/\d+/);

  return match ? `RW ${Number(match[0])}` : text;
};

// =======================================================
// MEMBUAT DATA FORM AWAL
// =======================================================

const createInitialFormData = (laporan) => {
  const initialData = {};

  FIELD_AWAL.forEach((field) => {
    let value = getFieldValue(laporan, field);

    if (FIELD_ANGKA.includes(field)) {
      if (value === "") {
        value = 0;
      } else {
        const number = Number(value);

        value = Number.isFinite(number) ? number : 0;
      }
    }

    if (field === "tanggal_pelaksanaan") {
      value = formatDateInput(value);
    }

    if (field === "wilayah_rw") {
      value = formatWilayahRW(value);
    }

    initialData[field] = value;
  });

  return initialData;
};

// =======================================================
// MEMBUAT PAYLOAD UNTUK BACKEND
// =======================================================

const createRepairPayload = (formData) => {
  const payload = {
    tanggal_pelaksanaan: formData.tanggal_pelaksanaan,

    wilayah_rw: formData.wilayah_rw,

    nama_koordinator_jumantik: String(
      formData.nama_koordinator_jumantik || "",
    ).trim(),

    nomor_hp: String(formData.nomor_hp || "").trim() || null,

    dokumentasi_kegiatan:
      String(formData.dokumentasi_kegiatan || "").trim() || null,

    kendala_lapangan: String(formData.kendala_lapangan || "").trim() || null,
  };

  FIELD_ANGKA.forEach((field) => {
    const value = formData[field];

    payload[field] =
      value === "" || value === null || value === undefined ? 0 : Number(value);
  });

  return payload;
};

// =======================================================
// KOMPONEN FORM PERBAIKAN DATA
// =======================================================

function FormPerbaikanData({ laporan, onClose, onSuccess }) {
  const [formData, setFormData] = useState(() =>
    createInitialFormData(laporan),
  );

  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  // =====================================================
  // MENGISI FORM DENGAN DATA LAPORAN
  // =====================================================

  useEffect(() => {
    if (!laporan) {
      return;
    }

    setFormData(createInitialFormData(laporan));
    setError("");
    setSuccessMessage("");
  }, [laporan]);

  // =====================================================
  // MENGUBAH INPUT
  // =====================================================

  const handleChange = (field, value) => {
    setFormData((previous) => ({
      ...previous,
      [field]: value,
    }));

    setError("");
    setSuccessMessage("");
  };

  // =====================================================
  // LABEL FIELD
  // =====================================================

  const getLabelField = (field) =>
    LABEL_FIELD[field] ||
    field.replaceAll("_", " ").replace(/\b\w/g, (char) => char.toUpperCase());

  // =====================================================
  // INPUT ANGKA
  // =====================================================

  const renderInput = (field) => (
    <div className="form-perbaikan-field" key={field}>
      <label htmlFor={`form-perbaikan-${field}`}>{getLabelField(field)}</label>

      <input
        id={`form-perbaikan-${field}`}
        type="number"
        min="0"
        step="1"
        inputMode="numeric"
        value={formData[field] ?? 0}
        onChange={(event) => {
          const value = event.target.value;

          handleChange(field, value === "" ? "" : Number(value));
        }}
        disabled={saving}
      />
    </div>
  );

  // =====================================================
  // VALIDASI FORM
  // =====================================================

  const validateForm = () => {
    if (!laporan?.id_laporan) {
      return "ID laporan tidak ditemukan.";
    }

    if (!formData.tanggal_pelaksanaan) {
      return "Tanggal pelaksanaan PSN wajib diisi.";
    }

    if (!String(formData.wilayah_rw || "").trim()) {
      return "Wilayah RW wajib diisi.";
    }

    const nomorRw = String(formData.wilayah_rw).match(/\d+/);

    if (!nomorRw || Number(nomorRw[0]) < 1 || Number(nomorRw[0]) > 99) {
      return "Wilayah RW harus berisi nomor RW yang valid.";
    }

    if (!String(formData.nama_koordinator_jumantik || "").trim()) {
      return "Nama Koordinator Jumantik wajib diisi.";
    }

    for (const field of FIELD_ANGKA) {
      const value = formData[field];

      if (value === "" || value === null || value === undefined) {
        return `${getLabelField(field)} wajib diisi.`;
      }

      if (!Number.isSafeInteger(Number(value)) || Number(value) < 0) {
        return `${getLabelField(field)} harus berupa bilangan bulat tidak negatif.`;
      }
    }

    return null;
  };

  // =====================================================
  // MENGIRIM PERBAIKAN KE BACKEND
  // =====================================================

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (saving) {
      return;
    }

    setError("");
    setSuccessMessage("");

    const validationError = validateForm();

    if (validationError) {
      setError(validationError);
      return;
    }

    const payload = createRepairPayload(formData);

    try {
      setSaving(true);

      // Hanya satu request PUT.
      const response = await apiRequest(
        `/api/laporan-psn/${laporan.id_laporan}/perbaikan`,
        {
          method: "PUT",
          body: payload,
        },
      );

      if (!response?.success) {
        throw new Error(response?.message || "Perbaikan data gagal disimpan.");
      }

      // Struktur respons backend:
      // response.data.data_perbaikan
      const laporanBaru = response?.data?.data_perbaikan;

      if (!laporanBaru || !laporanBaru.id_laporan) {
        throw new Error(
          "Respons berhasil diterima, tetapi data laporan terbaru tidak ditemukan.",
        );
      }

      setSuccessMessage(
        response.message || "Perbaikan data berhasil disimpan.",
      );

      // Kirim data terbaru ke DetailPemeriksaan.
      if (typeof onSuccess === "function") {
        await onSuccess(laporanBaru, response);
      }

      // Tutup form setelah callback selesai.
      onClose?.();
    } catch (err) {
      console.error("Gagal menyimpan perbaikan:", err);

      setError(
        err?.message || "Terjadi kesalahan saat menyimpan perbaikan data.",
      );
    } finally {
      setSaving(false);
    }
  };

  if (!laporan) {
    return null;
  }

  // =====================================================
  // TAMPILAN
  // =====================================================

  return (
    <div
      className="form-perbaikan-overlay"
      onClick={saving ? undefined : onClose}
    >
      <div
        className="form-perbaikan-modal"
        onClick={(event) => event.stopPropagation()}
      >
        {/* HEADER */}

        <div className="form-perbaikan-header">
          <div className="form-perbaikan-header-icon">
            <FileEdit size={25} />
          </div>

          <div className="form-perbaikan-header-content">
            <h2>Form Perbaikan Data</h2>

            <p>Perbaiki informasi laporan pemeriksaan PSN yang tidak sesuai.</p>

            <span>
              <FileText size={14} />
              Kode Laporan: {laporan.kode_laporan || laporan.id_laporan || "-"}
            </span>
          </div>

          <button
            type="button"
            className="form-perbaikan-close"
            onClick={onClose}
            disabled={saving}
            aria-label="Tutup form"
          >
            <X size={22} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="form-perbaikan-body">
            {/* ===========================================
                INFORMASI PELAKSANAAN
            =========================================== */}

            <section className="form-perbaikan-section">
              <div className="form-perbaikan-section-title">
                <ClipboardList size={21} />

                <div>
                  <h3>Informasi Pelaksanaan</h3>

                  <p>
                    Periksa dan perbaiki identitas serta informasi kegiatan PSN.
                  </p>
                </div>
              </div>

              <div className="form-perbaikan-grid">
                <div className="form-perbaikan-field">
                  <label htmlFor="form-perbaikan-tanggal">
                    <Calendar size={15} />
                    Tanggal Pelaksanaan PSN
                  </label>

                  <input
                    id="form-perbaikan-tanggal"
                    type="date"
                    value={formData.tanggal_pelaksanaan || ""}
                    onChange={(event) =>
                      handleChange("tanggal_pelaksanaan", event.target.value)
                    }
                    required
                    disabled={saving}
                  />
                </div>

                <div className="form-perbaikan-field">
                  <label htmlFor="form-perbaikan-wilayah">
                    <MapPin size={15} />
                    Wilayah RW
                  </label>

                  <input
                    id="form-perbaikan-wilayah"
                    type="text"
                    value={formData.wilayah_rw || ""}
                    onChange={(event) =>
                      handleChange("wilayah_rw", event.target.value)
                    }
                    placeholder="Contoh: RW 03"
                    required
                    disabled={saving}
                  />
                </div>

                <div className="form-perbaikan-field">
                  <label htmlFor="form-perbaikan-koordinator">
                    <User size={15} />
                    Nama Koordinator Jumantik
                  </label>

                  <input
                    id="form-perbaikan-koordinator"
                    type="text"
                    value={formData.nama_koordinator_jumantik || ""}
                    onChange={(event) =>
                      handleChange(
                        "nama_koordinator_jumantik",
                        event.target.value,
                      )
                    }
                    placeholder="Masukkan nama koordinator"
                    required
                    disabled={saving}
                  />
                </div>

                <div className="form-perbaikan-field">
                  <label htmlFor="form-perbaikan-nomor-hp">
                    <Phone size={15} />
                    Nomor Telepon
                  </label>

                  <input
                    id="form-perbaikan-nomor-hp"
                    type="tel"
                    value={formData.nomor_hp || ""}
                    onChange={(event) =>
                      handleChange("nomor_hp", event.target.value)
                    }
                    placeholder="Masukkan nomor telepon"
                    disabled={saving}
                  />
                </div>

                {renderInput("jumlah_rt_diperiksa")}
                {renderInput("jumlah_jumantik_melapor")}
              </div>
            </section>

            {/* ===========================================
                RINCIAN HASIL PEMERIKSAAN
            =========================================== */}

            <section className="form-perbaikan-section">
              <div className="form-perbaikan-section-title">
                <House size={21} />

                <div>
                  <h3>Rincian Hasil Pemeriksaan</h3>

                  <p>
                    Periksa kembali jumlah lokasi yang dikunjungi dan temuan
                    jentik.
                  </p>
                </div>
              </div>

              <div className="form-perbaikan-category-list">
                {KATEGORI.map((kategori) => {
                  const Icon = kategori.icon;

                  return (
                    <div
                      className="form-perbaikan-category"
                      key={kategori.nama}
                    >
                      <div className="form-perbaikan-category-header">
                        <div className="form-perbaikan-category-icon">
                          <Icon size={19} />
                        </div>

                        <strong>{kategori.nama}</strong>
                      </div>

                      <div className="form-perbaikan-grid">
                        {renderInput(kategori.jumlah)}
                        {renderInput(kategori.jentik)}
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="form-perbaikan-total">
                {renderInput("jumlah_kontainer_diperiksa")}
              </div>
            </section>

            {/* ===========================================
                DOKUMENTASI DAN KENDALA
            =========================================== */}

            <section className="form-perbaikan-section">
              <div className="form-perbaikan-section-title">
                <FileEdit size={21} />

                <div>
                  <h3>Dokumentasi dan Kendala</h3>

                  <p>Perbaiki tautan dokumentasi atau keterangan kegiatan.</p>
                </div>
              </div>

              <div className="form-perbaikan-field">
                <label htmlFor="form-perbaikan-dokumentasi">
                  Link Dokumentasi Kegiatan
                </label>

                <textarea
                  id="form-perbaikan-dokumentasi"
                  rows="3"
                  value={formData.dokumentasi_kegiatan || ""}
                  onChange={(event) =>
                    handleChange("dokumentasi_kegiatan", event.target.value)
                  }
                  placeholder="Masukkan link Google Drive. Pisahkan beberapa link dengan koma."
                  disabled={saving}
                />
              </div>

              <div className="form-perbaikan-field">
                <label htmlFor="form-perbaikan-kendala">
                  Kendala di Lapangan
                </label>

                <textarea
                  id="form-perbaikan-kendala"
                  rows="4"
                  value={formData.kendala_lapangan || ""}
                  onChange={(event) =>
                    handleChange("kendala_lapangan", event.target.value)
                  }
                  placeholder="Masukkan keterangan kendala di lapangan..."
                  disabled={saving}
                />
              </div>
            </section>

            {/* ===========================================
                PESAN ERROR
            =========================================== */}

            {error && (
              <div className="form-perbaikan-error">
                <AlertCircle size={19} />
                <span>{error}</span>
              </div>
            )}

            {/* ===========================================
                PESAN BERHASIL
            =========================================== */}

            {successMessage && (
              <div className="form-perbaikan-success">
                <CheckCircle2 size={19} />
                <span>{successMessage}</span>
              </div>
            )}
          </div>

          {/* FOOTER */}

          <div className="form-perbaikan-footer">
            <button
              type="button"
              className="form-perbaikan-button-cancel"
              onClick={onClose}
              disabled={saving}
            >
              Batal
            </button>

            <button
              type="submit"
              className="form-perbaikan-button-save"
              disabled={saving}
            >
              {saving ? (
                <>
                  <LoaderCircle size={18} className="animate-spin" />
                  Menyimpan...
                </>
              ) : (
                <>
                  <Save size={18} />
                  Simpan Perbaikan
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export default FormPerbaikanData;
