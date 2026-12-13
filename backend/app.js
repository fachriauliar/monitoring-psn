require("dotenv").config();

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const path = require("path");

// =========================================================
// DATABASE CONFIGURATION
// =========================================================

const dbUrl = process.env.DATABASE_URL;

console.log("DATABASE_URL tersedia:", Boolean(dbUrl));

if (dbUrl) {
  console.log("Database hostname:", new URL(dbUrl).hostname);
}

// =========================================================
// ROUTES
// =========================================================

const authRoutes = require("./src/routes/auth.routes");
const dashboardRoutes = require("./src/routes/dashboard.routes");
const profileRoutes = require("./src/routes/profile.routes");
const penggunaRoutes = require("./src/routes/pengguna.routes");

const laporanPsnRoutes = require("./src/routes/laporanPsn.routes");
const validasiLaporanRoutes = require("./src/routes/validasiLaporan.routes");
const googleRoutes = require("./src/routes/google.routes");

const wilayahRoutes = require("./src/routes/wilayah.routes");
const jumantikRoutes = require("./src/routes/jumantik.routes");
const kontenRoutes = require("./src/routes/konten.routes");

const { notFound, errorHandler } = require("./src/middlewares/errorHandler");

// =========================================================
// INITIALIZE EXPRESS
// =========================================================

const app = express();

// Trust proxy untuk deployment.
app.set("trust proxy", 1);

app.disable("x-powered-by");

// =========================================================
// SECURITY & MIDDLEWARE
// =========================================================

app.use(
  helmet({
    crossOriginResourcePolicy: {
      policy: "cross-origin",
    },

    // Mengizinkan gambar dari backend dimuat
    // oleh frontend pada origin berbeda.
    crossOriginEmbedderPolicy: false,
  }),
);

app.use(
  cors({
    origin: (process.env.CLIENT_URL || "http://localhost:5173")
      .split(",")
      .map((item) => item.trim()),
    credentials: false,
  }),
);

app.use(express.json({ limit: "1mb" }));

app.use(express.urlencoded({ extended: true }));

// =========================================================
// STATIC FILES - PROFILE PHOTOS
// =========================================================

const uploadDirectory = path.join(__dirname, "uploads");

app.use(
  "/uploads",
  express.static(uploadDirectory, {
    dotfiles: "deny",
    index: false,
    maxAge: "1d",
  }),
);

// =========================================================
// HEALTH CHECK
// GET /api/health
// =========================================================

app.get("/api/health", (req, res) => {
  res.json({
    success: true,
    message: "Monitoring PSN API aktif.",
  });
});

// =========================================================
// API ROUTES
// =========================================================

// Authentication
app.use("/api/auth", authRoutes);

// Dashboard
app.use("/api/dashboard", dashboardRoutes);

// Profile
app.use("/api/profile", profileRoutes);

// Manajemen Pengguna
app.use("/api/pengguna", penggunaRoutes);

// Laporan PSN
app.use("/api/laporan-psn", laporanPsnRoutes);

// Validasi Laporan
app.use("/api/validasi-laporan", validasiLaporanRoutes);

// Google Integration
app.use("/api/google", googleRoutes);

// Manajemen Data Wilayah
app.use("/api/wilayah", wilayahRoutes);

// Manajemen Data Jumantik
app.use("/api/jumantik", jumantikRoutes);

// Kelola Konten
app.use("/api/konten", kontenRoutes);

// =========================================================
// ERROR HANDLING
// =========================================================

app.use(notFound);

app.use(errorHandler);

// =========================================================
// EXPORT APP
// =========================================================

module.exports = app;
