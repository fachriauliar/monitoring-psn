import React, { useCallback, useEffect, useRef, useState } from "react";

import { UserRound, Save, RefreshCw, Camera, X } from "lucide-react";

import { useNavigate } from "react-router-dom";
import "../../assets/styles/Profile.css";

const API_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:3000"
).replace(/\/+$/, "");

const initialForm = {
  nama_lengkap: "",
  nip: "",
  email: "",
  no_hp: "",
  jabatan: "",
  bagian: "",
  pangkat_golongan: "",
};

function getErrorMessage(message, fallback) {
  if (Array.isArray(message)) {
    return message.join(", ");
  }

  return message || fallback;
}

// Mengubah path foto dari database menjadi URL lengkap.
function getFotoUrl(fotoProfil) {
  if (!fotoProfil) {
    return "";
  }

  if (/^https?:\/\//i.test(fotoProfil)) {
    return fotoProfil;
  }

  const normalizedPath = fotoProfil.startsWith("/")
    ? fotoProfil
    : `/${fotoProfil}`;

  return `${API_URL}${normalizedPath}`;
}

function Profile() {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);
  const previewUrlRef = useRef("");

  const [form, setForm] = useState(initialForm);

  const [role, setRole] = useState("");
  const [statusAkun, setStatusAkun] = useState("");

  const [fotoProfil, setFotoProfil] = useState("");
  const [fotoFile, setFotoFile] = useState(null);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const token = localStorage.getItem("token");

  // Membersihkan URL preview sementara.
  const clearPreviewUrl = useCallback(() => {
    if (previewUrlRef.current) {
      URL.revokeObjectURL(previewUrlRef.current);
      previewUrlRef.current = "";
    }
  }, []);

  // Mengambil data profil dari backend.
  const fetchProfile = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      setNotice("");

      if (!token) {
        navigate("/login", { replace: true });
        return;
      }

      const response = await fetch(`${API_URL}/api/profile`, {
        method: "GET",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const result = await response.json();

      if (response.status === 401) {
        localStorage.removeItem("token");
        localStorage.removeItem("user");

        navigate("/login", { replace: true });
        return;
      }

      if (!response.ok || !result.success) {
        throw new Error(
          getErrorMessage(result.message, "Gagal mengambil data profil."),
        );
      }

      const profile = result.data || {};

      setForm({
        nama_lengkap: profile.nama_lengkap || "",
        nip: profile.nip || "",
        email: profile.email || "",
        no_hp: profile.no_hp || "",
        jabatan: profile.jabatan || "",
        bagian: profile.bagian || "",
        pangkat_golongan: profile.pangkat_golongan || "",
      });

      setRole(profile.role || "");
      setStatusAkun(profile.status_akun || "");

      // Bersihkan preview lokal setelah data berhasil dimuat.
      clearPreviewUrl();

      setFotoFile(null);

      // Foto database menggunakan URL backend.
      setFotoProfil(getFotoUrl(profile.foto_profil));

      // Memperbarui data pengguna di localStorage.
      const currentUser = JSON.parse(localStorage.getItem("user") || "{}");

      localStorage.setItem(
        "user",
        JSON.stringify({
          ...currentUser,
          ...profile,
        }),
      );

      if (fileInputRef.current) {
        fileInputRef.current.value = "";
      }
    } catch (err) {
      setError(err.message || "Terjadi kesalahan saat mengambil profil.");
    } finally {
      setLoading(false);
    }
  }, [token, navigate, clearPreviewUrl]);

  useEffect(() => {
    fetchProfile();

    return () => {
      clearPreviewUrl();
    };
  }, [fetchProfile, clearPreviewUrl]);

  // Mengubah nilai input form.
  function handleChange(event) {
    const { name, value } = event.target;

    setForm((previousForm) => ({
      ...previousForm,
      [name]: value,
    }));

    setError("");
    setNotice("");
  }

  // Memilih foto profil.
  function handleFotoChange(event) {
    const file = event.target.files?.[0];

    if (!file) {
      return;
    }

    const allowedTypes = ["image/jpeg", "image/png", "image/webp"];

    if (!allowedTypes.includes(file.type)) {
      setError("Format foto harus JPG, JPEG, PNG, atau WEBP.");
      event.target.value = "";
      return;
    }

    if (file.size > 2 * 1024 * 1024) {
      setError("Ukuran foto maksimal 2 MB.");
      event.target.value = "";
      return;
    }

    // Bersihkan preview sebelumnya.
    clearPreviewUrl();

    const previewUrl = URL.createObjectURL(file);

    previewUrlRef.current = previewUrl;

    setFotoFile(file);
    setFotoProfil(previewUrl);

    setError("");
    setNotice("");
  }

  // Menghapus foto dari tampilan sementara.
  function handleHapusFoto() {
    clearPreviewUrl();

    setFotoFile(null);
    setFotoProfil("");

    setError("");
    setNotice("");

    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  // Menangani foto yang gagal dimuat.
  function handleFotoError() {
    console.error("Gagal memuat foto profil:", fotoProfil);

    setFotoProfil("");
  }

  // Menyimpan perubahan profil.
  async function handleSubmit(event) {
    event.preventDefault();

    setError("");
    setNotice("");

    if (!token) {
      navigate("/login", { replace: true });
      return;
    }

    if (!form.nama_lengkap.trim()) {
      setError("Nama lengkap wajib diisi.");
      return;
    }

    if (!form.email.trim()) {
      setError("Email wajib diisi.");
      return;
    }

    try {
      setSaving(true);

      const payload = new FormData();

      Object.entries(form).forEach(([key, value]) => {
        payload.append(key, value.trim());
      });

      if (fotoFile) {
        payload.append("foto_profil", fotoFile);
      }

      const response = await fetch(`${API_URL}/api/profile`, {
        method: "PUT",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: payload,
      });

      const result = await response.json();

      if (response.status === 401) {
        localStorage.removeItem("token");
        localStorage.removeItem("user");

        navigate("/login", { replace: true });
        return;
      }

      if (!response.ok || !result.success) {
        throw new Error(
          getErrorMessage(result.message, "Gagal memperbarui profil."),
        );
      }

      // Ambil kembali data terbaru dari database.
      await fetchProfile();

      setNotice(result.message || "Perubahan profil berhasil disimpan.");
    } catch (err) {
      setError(err.message || "Terjadi kesalahan saat menyimpan profil.");
    } finally {
      setSaving(false);
    }
  }

  // Mengubah role menjadi label.
  function getRoleLabel(value) {
    const roles = {
      admin: "ADMIN KELURAHAN",
      superadmin: "SUPERADMIN",
    };

    return roles[value] || "PENGGUNA";
  }

  return (
    <main className="profile-page">
      <div className="profile-page-heading">
        <div className="profile-heading-content">
          <div className="profile-heading-icon">
            <UserRound size={27} />
          </div>

          <div className="profile-heading-text">
            <h1>Profil Saya</h1>

            <p>Kelola informasi akun dan informasi kontak Anda.</p>
          </div>
        </div>
      </div>

      {error && (
        <div className="profile-notice error" role="alert">
          {error}
        </div>
      )}

      {loading ? (
        <div className="profile-panel profile-loading" role="status">
          <RefreshCw size={20} className="profile-loading-icon" />
          <span>Memuat informasi profil...</span>
        </div>
      ) : (
        <form className="profile-content-grid" onSubmit={handleSubmit}>
          {/* KARTU PROFIL */}
          <section className="profile-panel profile-panel-card">
            <div className="profile-avatar-wrapper">
              <div className="profile-avatar">
                {fotoProfil ? (
                  <img
                    key={fotoProfil}
                    src={fotoProfil}
                    alt="Foto profil"
                    className="profile-avatar-image"
                    onError={handleFotoError}
                  />
                ) : (
                  <UserRound size={68} />
                )}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="profile-photo-input"
                onChange={handleFotoChange}
                disabled={saving}
              />

              <button
                type="button"
                className="profile-photo-btn"
                onClick={() => fileInputRef.current?.click()}
                disabled={saving}
              >
                <Camera size={16} />
                Ubah Foto
              </button>

              {fotoProfil && (
                <button
                  type="button"
                  className="profile-photo-remove"
                  onClick={handleHapusFoto}
                  disabled={saving}
                  title="Hapus foto"
                  aria-label="Hapus foto profil"
                >
                  <X size={15} />
                </button>
              )}
            </div>

            <h2 className="profile-name">{form.nama_lengkap || "Pengguna"}</h2>

            <span className="profile-role">{getRoleLabel(role)}</span>

            <p className="profile-note">Email</p>

            <strong className="profile-readonly">{form.email || "-"}</strong>

            <p className="profile-note">Nomor Telepon</p>

            <strong className="profile-readonly">{form.no_hp || "-"}</strong>

            <p className="profile-note">Status Akun</p>

            <strong className="profile-readonly">{statusAkun || "-"}</strong>
          </section>

          {/* FORM INFORMASI PRIBADI */}
          <section className="profile-panel profile-panel-form">
            <div className="profile-panel-heading">
              <div>
                <h2>Informasi Pribadi</h2>

                <p className="profile-description">
                  Informasi ini digunakan sebagai identitas akun pada sistem
                  Monitoring PSN dan Jumantik.
                </p>
              </div>
            </div>

            <div className="profile-form-grid">
              <label>
                Nama Lengkap
                <input
                  type="text"
                  name="nama_lengkap"
                  value={form.nama_lengkap}
                  onChange={handleChange}
                  placeholder="Masukkan nama lengkap"
                  maxLength={150}
                  required
                  disabled={saving}
                />
              </label>

              <label>
                NIP
                <input
                  type="text"
                  name="nip"
                  value={form.nip}
                  onChange={handleChange}
                  placeholder="Masukkan NIP"
                  maxLength={30}
                  disabled={saving}
                />
              </label>

              <label>
                Email
                <input
                  type="email"
                  name="email"
                  value={form.email}
                  onChange={handleChange}
                  placeholder="Masukkan email"
                  maxLength={150}
                  required
                  disabled={saving}
                />
              </label>

              <label>
                Nomor Telepon
                <input
                  type="tel"
                  name="no_hp"
                  value={form.no_hp}
                  onChange={handleChange}
                  placeholder="Masukkan nomor telepon"
                  maxLength={25}
                  disabled={saving}
                />
              </label>

              <label>
                Jabatan
                <input
                  type="text"
                  name="jabatan"
                  value={form.jabatan}
                  onChange={handleChange}
                  placeholder="Masukkan jabatan"
                  maxLength={120}
                  disabled={saving}
                />
              </label>

              <label>
                Bagian
                <input
                  type="text"
                  name="bagian"
                  value={form.bagian}
                  onChange={handleChange}
                  placeholder="Masukkan bagian"
                  maxLength={120}
                  disabled={saving}
                />
              </label>

              <label className="profile-full">
                Pangkat / Golongan
                <input
                  type="text"
                  name="pangkat_golongan"
                  value={form.pangkat_golongan}
                  onChange={handleChange}
                  placeholder="Contoh: III/a"
                  maxLength={50}
                  disabled={saving}
                />
              </label>
            </div>

            {notice && (
              <div className="profile-notice" role="status">
                {notice}
              </div>
            )}

            <div className="profile-form-actions">
              <button
                type="button"
                className="profile-button profile-button-secondary"
                onClick={fetchProfile}
                disabled={saving || loading}
              >
                <RefreshCw size={16} />
                Muat Ulang
              </button>

              <button
                type="submit"
                className="profile-button profile-button-primary"
                disabled={saving}
              >
                <Save size={16} />

                {saving ? "Menyimpan..." : "Simpan Perubahan"}
              </button>
            </div>
          </section>
        </form>
      )}
    </main>
  );
}

export default Profile;
