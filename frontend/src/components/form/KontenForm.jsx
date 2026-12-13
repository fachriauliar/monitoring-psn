import { useEffect, useRef, useState } from "react";
import {
  X,
  Upload,
  Newspaper,
  BookOpen,
  Megaphone,
  Save,
  Image,
} from "lucide-react";

// ======================================================
// KONSTANTA
// ======================================================

const categories = [
  "Kegiatan PSN",
  "Informasi Wilayah",
  "Edukasi Kesehatan",
  "Pengumuman Kelurahan",
  "Lainnya",
];

const contentTypes = ["Berita", "Edukasi", "Pengumuman"];

const emptyForm = {
  type: "Berita",
  title: "",
  category: "Kegiatan PSN",
  image: "",
  summary: "",
  body: "",
  author: "",
  status: "Terbit",
};

// ======================================================
// HELPER
// ======================================================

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

const createInitialForm = (mode, data, user) => {
  if (mode === "edit" && data) {
    return {
      type: data.type || "Berita",
      title: data.title || "",
      category: data.category || "Lainnya",
      image: data.image || "",
      summary: data.summary || "",
      body: data.body || "",
      author: data.author || "",
      status: data.status || "Draf",
    };
  }

  return {
    ...emptyForm,
    author: user?.nama_lengkap || user?.nama || user?.username || "",
  };
};

// ======================================================
// BADGE
// ======================================================

const TypeBadge = ({ type }) => (
  <span className={`kelola-konten-type-badge ${String(type).toLowerCase()}`}>
    {type}
  </span>
);

const StatusBadge = ({ status }) => (
  <span
    className={`kelola-konten-status-badge ${String(status).toLowerCase()}`}
  >
    {status}
  </span>
);

// ======================================================
// KOMPONEN FORM KONTEN
// ======================================================

export default function KontenForm({
  mode,
  data = null,
  user = null,
  saving = false,
  error = "",
  onClose,
  onSubmit,
}) {
  const [form, setForm] = useState(() => createInitialForm(mode, data, user));

  const [imageName, setImageName] = useState("");

  const [formError, setFormError] = useState("");

  const fileInputRef = useRef(null);

  const isDetail = mode === "detail";
  const isEdit = mode === "edit";

  // ====================================================
  // RESET FORM SAAT MODE ATAU DATA BERUBAH
  // ====================================================

  useEffect(() => {
    setForm(createInitialForm(mode, data, user));
    setImageName("");
    setFormError("");

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }, [mode, data, user]);

  // ====================================================
  // UPDATE INPUT
  // ====================================================

  const updateForm = (event) => {
    const { name, value } = event.target;

    setForm((current) => ({
      ...current,
      [name]: value,
    }));

    setFormError("");
  };

  // ====================================================
  // UPLOAD GAMBAR
  // ====================================================

  const handleImageChange = (event) => {
    const file = event.target.files?.[0];

    if (!file) return;

    const allowedTypes = ["image/png", "image/jpeg", "image/webp"];

    if (!allowedTypes.includes(file.type)) {
      setFormError("Format gambar harus PNG, JPG, atau WEBP.");
      event.target.value = "";
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setFormError("Ukuran gambar maksimal 2 MB.");
      event.target.value = "";
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      setForm((current) => ({
        ...current,
        image: reader.result,
      }));

      setImageName(file.name);
      setFormError("");
    };

    reader.onerror = () => {
      setFormError("Gagal membaca file gambar.");
    };

    reader.readAsDataURL(file);
  };

  // ====================================================
  // VALIDASI FORM
  // ====================================================

  const validateForm = () => {
    if (!form.type) {
      return "Jenis konten wajib dipilih.";
    }

    if (!form.title.trim()) {
      return "Judul konten wajib diisi.";
    }

    if (!form.category) {
      return "Kategori wajib dipilih.";
    }

    if (!form.summary.trim()) {
      return "Ringkasan konten wajib diisi.";
    }

    if (!form.body.trim()) {
      return "Isi konten wajib diisi.";
    }

    if (!form.author.trim()) {
      return "Nama penulis wajib diisi.";
    }

    if (!form.status) {
      return "Status publikasi wajib dipilih.";
    }

    return null;
  };

  // ====================================================
  // SUBMIT FORM
  // ====================================================

  const handleSubmit = async (event) => {
    event.preventDefault();

    const validationError = validateForm();

    if (validationError) {
      setFormError(validationError);
      return;
    }

    setFormError("");

    await onSubmit({
      ...form,
      title: form.title.trim(),
      summary: form.summary.trim(),
      body: form.body.trim(),
      author: form.author.trim(),
    });
  };

  // ====================================================
  // MODAL DETAIL
  // ====================================================

  if (isDetail) {
    return (
      <div
        className="kelola-konten-modal-backdrop"
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) {
            onClose();
          }
        }}
      >
        <section
          className="kelola-konten-detail-modal"
          role="dialog"
          aria-modal="true"
          aria-labelledby="kelola-konten-detail-title"
        >
          <div className="kelola-konten-modal-header">
            <div>
              <h2 id="kelola-konten-detail-title">Pratinjau Detail Konten</h2>

              <p>Informasi lengkap konten</p>
            </div>

            <button
              type="button"
              className="kelola-konten-modal-close"
              onClick={onClose}
              aria-label="Tutup"
            >
              <X size={21} />
            </button>
          </div>

          <div className="kelola-konten-detail-body">
            {data?.image ? (
              <img
                className="kelola-konten-detail-image"
                src={data.image}
                alt={data.title}
              />
            ) : (
              <div className="kelola-konten-detail-image-placeholder">
                <Image size={42} />
              </div>
            )}

            <div className="kelola-konten-detail-meta">
              <TypeBadge type={data?.type} />

              <span className="kelola-konten-category-badge">
                {data?.category}
              </span>

              <StatusBadge status={data?.status} />
            </div>

            <h3>{data?.title}</h3>

            <div className="kelola-konten-detail-byline">
              <span>Penulis: {data?.author || "-"}</span>
              <span>{formatDate(data?.date)}</span>
            </div>

            <div className="kelola-konten-detail-summary">
              <strong>RINGKASAN:</strong>
              <p>{data?.summary || "-"}</p>
            </div>

            <div className="kelola-konten-detail-content">
              <span>ISI KONTEN LENGKAP:</span>
              <p>{data?.body || "-"}</p>
            </div>
          </div>

          <div className="kelola-konten-detail-footer">
            <button
              type="button"
              className="kelola-konten-button kelola-konten-button-light"
              onClick={onClose}
            >
              Tutup
            </button>
          </div>
        </section>
      </div>
    );
  }

  // ====================================================
  // MODAL TAMBAH DAN EDIT
  // ====================================================

  return (
    <div
      className="kelola-konten-modal-backdrop"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) {
          if (!saving) onClose();
        }
      }}
    >
      <section
        className="kelola-konten-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="kelola-konten-modal-title"
      >
        <div className="kelola-konten-modal-header">
          <div>
            <h2 id="kelola-konten-modal-title">
              {isEdit ? "Edit Konten" : "Tambah Konten"}
            </h2>

            <p>
              {isEdit
                ? "Perbarui informasi konten yang dipilih."
                : "Tambah data konten untuk publikasi informasi wilayah."}
            </p>
          </div>

          <button
            type="button"
            className="kelola-konten-modal-close"
            onClick={onClose}
            disabled={saving}
            aria-label="Tutup"
          >
            <X size={21} />
          </button>
        </div>

        <form className="kelola-konten-form" onSubmit={handleSubmit}>
          <div className="kelola-konten-form-body">
            {/* JENIS KONTEN */}

            <div className="kelola-konten-field">
              <label>
                Jenis konten <b>*</b>
              </label>

              <div className="kelola-konten-type-options">
                {contentTypes.map((type) => (
                  <label
                    key={type}
                    className={form.type === type ? "selected" : ""}
                  >
                    <input
                      type="radio"
                      name="type"
                      value={type}
                      checked={form.type === type}
                      onChange={updateForm}
                    />

                    {type === "Berita" ? (
                      <Newspaper size={16} />
                    ) : type === "Edukasi" ? (
                      <BookOpen size={16} />
                    ) : (
                      <Megaphone size={16} />
                    )}

                    {type}
                  </label>
                ))}
              </div>
            </div>

            {/* JUDUL */}

            <div className="kelola-konten-field">
              <label htmlFor="kelola-konten-title">
                Judul konten <b>*</b>
              </label>

              <input
                id="kelola-konten-title"
                name="title"
                value={form.title}
                onChange={updateForm}
                placeholder="Masukkan judul konten"
                required
              />
            </div>

            {/* KATEGORI */}

            <div className="kelola-konten-field">
              <label htmlFor="kelola-konten-category">
                Kategori <b>*</b>
              </label>

              <select
                id="kelola-konten-category"
                name="category"
                value={form.category}
                onChange={updateForm}
                required
              >
                {categories.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </div>

            {/* GAMBAR SAMPUL */}

            <div className="kelola-konten-field">
              <label>Gambar sampul</label>

              <input
                ref={fileInputRef}
                className="kelola-konten-file-input"
                type="file"
                accept="image/png,image/jpeg,image/webp"
                onChange={handleImageChange}
              />

              <button
                type="button"
                className="kelola-konten-upload-area"
                onClick={() => fileInputRef.current?.click()}
                disabled={saving}
              >
                {form.image ? (
                  <img
                    className="kelola-konten-upload-preview"
                    src={form.image}
                    alt="Preview gambar sampul"
                  />
                ) : (
                  <>
                    <Upload size={27} />
                    <strong>Klik untuk upload gambar sampul</strong>
                    <span>PNG, JPG atau WEBP (Maks. 2MB)</span>
                  </>
                )}
              </button>

              {imageName && (
                <div className="kelola-konten-file-name">{imageName}</div>
              )}
            </div>

            {/* RINGKASAN */}

            <div className="kelola-konten-field">
              <label htmlFor="kelola-konten-summary">
                Ringkasan konten <b>*</b>
              </label>

              <input
                id="kelola-konten-summary"
                name="summary"
                value={form.summary}
                onChange={updateForm}
                placeholder="Tulis ringkasan singkat konten"
                required
              />
            </div>

            {/* ISI KONTEN */}

            <div className="kelola-konten-field">
              <label htmlFor="kelola-konten-body">
                Isi konten lengkap <b>*</b>
              </label>

              <textarea
                id="kelola-konten-body"
                name="body"
                rows="6"
                value={form.body}
                onChange={updateForm}
                placeholder="Tuliskan isi berita, edukasi, atau pengumuman secara lengkap..."
                required
              />
            </div>

            {/* PENULIS DAN STATUS */}

            <div className="kelola-konten-form-bottom-grid">
              <div className="kelola-konten-field">
                <label htmlFor="kelola-konten-author">
                  Penulis <b>*</b>
                </label>

                <input
                  id="kelola-konten-author"
                  name="author"
                  value={form.author}
                  onChange={updateForm}
                  placeholder="Nama penulis"
                  required
                />
              </div>

              <div className="kelola-konten-field">
                <label>
                  Status publikasi <b>*</b>
                </label>

                <div className="kelola-konten-status-options">
                  <label>
                    <input
                      type="radio"
                      name="status"
                      value="Terbit"
                      checked={form.status === "Terbit"}
                      onChange={updateForm}
                    />
                    Terbit
                  </label>

                  <label>
                    <input
                      type="radio"
                      name="status"
                      value="Draf"
                      checked={form.status === "Draf"}
                      onChange={updateForm}
                    />
                    Draf
                  </label>
                </div>
              </div>
            </div>

            {/* ERROR */}

            {(formError || error) && (
              <div className="kelola-konten-form-error" role="alert">
                {formError || error}
              </div>
            )}
          </div>

          {/* TOMBOL */}

          <div className="kelola-konten-modal-actions">
            <button
              type="button"
              className="kelola-konten-button kelola-konten-button-light"
              onClick={onClose}
              disabled={saving}
            >
              Batal
            </button>

            <button
              type="submit"
              className="kelola-konten-button kelola-konten-button-primary"
              disabled={saving}
            >
              <Save size={17} />
              {saving
                ? "Menyimpan..."
                : isEdit
                  ? "Simpan Perubahan"
                  : "Simpan Konten"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
