import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";

// Authentication
import Login from "./pages/auth/Login";
import UbahPassword from "./pages/auth/UbahPassword";

// Authentication Context
import { AuthProvider, useAuth } from "./contexts/AuthContext";
import ProtectedRoute from "./components/common/ProtectedRoute";

// Layouts
import PublicLayout from "./layouts/PublicLayout";
import AdminLayout from "./layouts/AdminLayout";
import SuperadminLayout from "./layouts/SuperadminLayout";

// Public
import Beranda from "./pages/public/Beranda";
import ProfilKelurahan from "./pages/public/ProfilKelurahan";
import PusatInformasi from "./pages/public/PusatInformasi";
import DetailInformasi from "./pages/public/DetailInformasi";
import PetaSebaran from "./pages/public/PetaSebaran";

// Admin Dashboard
import DashboardAdmin from "./pages/admin/AdminDashboard";

// Superadmin Dashboard
import DashboardSuperadmin from "./pages/superadmin/SuperadminDashboard";
import RiwayatAktivitas from "./pages/superadmin/riwayatAktivitas/RiwayatAktivitas"
// Profile
import Profile from "./pages/profile/Profile";

// Admin Pages
import DataPemeriksaan from "./pages/admin-superadmin/dataPemeriksaan/DataPemeriksaan";

// Superadmin Pages
import DataPengguna from "./pages/superadmin/dataPengguna/DataPengguna";
import FormPengguna from "./pages/superadmin/dataPengguna/FormPengguna";

import DataWilayah from "./pages/admin-superadmin/dataWilayah/DataWilayah";
import DataJumantik from "./pages/admin-superadmin/dataJumantik/DataJumantik";

import PetaSebaranAdmin from "./pages/admin-superadmin/petaSebaran/PetaSebaranAdmin"

import KelolaKonten from "./pages/admin-superadmin/kelolaKonten/KelolaKonten";

import Dokumentasi from "./pages/admin-superadmin/dokumentasi/Dokumentasi";
// Placeholder
import PlaceholderPage from "./pages/PlaceholderPage";

// =========================================================
// HALAMAN LOGIN
// =========================================================

function LoginRoute() {
  const { user, loading, isAuthenticated } = useAuth();

  if (loading) {
    return <div className="auth-loading">Memeriksa sesi pengguna...</div>;
  }

  if (isAuthenticated && user) {
    if (user.wajib_ubah_password) {
      return <Navigate to="/ubah-password" replace />;
    }

    return (
      <Navigate
        to={
          user.role === "superadmin"
            ? "/superadmin/dashboard"
            : "/admin/dashboard"
        }
        replace
      />
    );
  }

  return <Login />;
}

// =========================================================
// HALAMAN UBAH PASSWORD
// =========================================================

function PasswordRoute() {
  return (
    <ProtectedRoute allowPasswordChange>
      <UbahPassword />
    </ProtectedRoute>
  );
}

// =========================================================
// ROUTING UTAMA
// =========================================================

function AppRoutes() {
  return (
    <Routes>
      {/* Authentication */}
      <Route path="/login" element={<LoginRoute />} />
      <Route path="/ubah-password" element={<PasswordRoute />} />

      {/* Public */}
      <Route element={<PublicLayout />}>
        <Route path="/" element={<Beranda />} />

        <Route path="/profil-kelurahan" element={<ProfilKelurahan />} />

        <Route path="/informasi" element={<PusatInformasi />} />
        <Route path="/informasi/:id" element={<DetailInformasi />} />

        <Route path="/peta-sebaran" element={<PetaSebaran />} />
      </Route>

      {/* ================================================= */}
      {/* ADMIN KELURAHAN */}
      {/* ================================================= */}

      <Route
        path="/admin"
        element={
          <ProtectedRoute allowedRoles={["admin"]}>
            <AdminLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="/admin/dashboard" replace />} />

        <Route path="dashboard" element={<DashboardAdmin />} />

        <Route path="profil" element={<Profile />} />

        <Route path="wilayah" element={<DataWilayah />} />

        <Route path="jumantik" element={<DataJumantik />} />

        <Route path="data-pemeriksaan" element={<DataPemeriksaan />} />

        <Route path="peta-sebaran" element={<PetaSebaranAdmin />} />

        <Route path="dokumentasi" element={<Dokumentasi />} />

        <Route
          path="jadwal"
          element={
            <PlaceholderPage
              title="Jadwal PSN"
              description="Halaman ini digunakan untuk mengelola dan melihat jadwal pelaksanaan kegiatan Pemberantasan Sarang Nyamuk (PSN) di setiap wilayah."
            />
          }
        />

        <Route path="kelola-konten" element={<KelolaKonten />} />

        <Route
          path="pengumuman"
          element={
            <PlaceholderPage
              title="Pengumuman"
              description="Halaman ini digunakan untuk membuat dan mengelola pengumuman terkait kegiatan PSN, jadwal pemeriksaan, dan informasi penting lainnya."
            />
          }
        />

        <Route
          path="laporan"
          element={
            <PlaceholderPage
              title="Laporan"
              description="Halaman ini digunakan untuk melihat dan mengelola laporan hasil pemeriksaan PSN berdasarkan periode dan wilayah."
            />
          }
        />
      </Route>

      {/* ================================================= */}
      {/* SUPERADMIN */}
      {/* ================================================= */}

      <Route
        path="/superadmin"
        element={
          <ProtectedRoute allowedRoles={["superadmin"]}>
            <SuperadminLayout />
          </ProtectedRoute>
        }
      >
        <Route
          index
          element={<Navigate to="/superadmin/dashboard" replace />}
        />

        <Route path="dashboard" element={<DashboardSuperadmin />} />

        <Route path="profil" element={<Profile />} />

        <Route path="data-pengguna" element={<DataPengguna />} />

        <Route path="pengguna/tambah" element={<FormPengguna />} />

        <Route path="pengguna/:id/edit" element={<FormPengguna />} />

        <Route path="jumantik" element={<DataJumantik />} />

        <Route path="wilayah" element={<DataWilayah />} />

        <Route path="data-pemeriksaan" element={<DataPemeriksaan />} />

        <Route path="peta-sebaran" element={<PetaSebaranAdmin />} />

        <Route path="dokumentasi" element={<Dokumentasi />} />

        <Route path="riwayat-aktivitas" element={<RiwayatAktivitas />} />

        <Route
          path="rekapitulasi"
          element={
            <PlaceholderPage
              title="Rekapitulasi Pemeriksaan"
              description="Halaman ini digunakan untuk melihat rekapitulasi hasil pemeriksaan PSN secara mingguan dan bulanan, termasuk perhitungan Angka Bebas Jentik (ABJ)."
            />
          }
        />

        <Route
          path="evaluasi"
          element={
            <PlaceholderPage
              title="Evaluasi Tindak Lanjut"
              description="Halaman ini digunakan untuk memantau dan mengevaluasi tindak lanjut terhadap hasil pemeriksaan yang menemukan jentik di wilayah tertentu."
            />
          }
        />

        <Route
          path="wilayah-perhatian"
          element={
            <PlaceholderPage
              title="Wilayah Perhatian"
              description="Halaman ini digunakan untuk mengidentifikasi wilayah yang membutuhkan perhatian berdasarkan hasil pemeriksaan dan indikator Angka Bebas Jentik (ABJ)."
            />
          }
        />

        <Route
          path="laporan"
          element={
            <PlaceholderPage
              title="Laporan"
              description="Halaman ini digunakan untuk melihat laporan monitoring PSN, membandingkan hasil pemeriksaan antarwilayah, dan memantau perkembangan kegiatan."
            />
          }
        />

        <Route path="kelola-konten" element={<KelolaKonten />} />
      </Route>

      {/* Halaman tidak ditemukan */}
      <Route
        path="*"
        element={
          <div className="auth-loading">
            <h2>404 - Halaman Tidak Ditemukan</h2>
            <a href="/">Kembali ke Beranda</a>
          </div>
        }
      />
    </Routes>
  );
}

// =========================================================
// ROOT APP
// =========================================================

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}
