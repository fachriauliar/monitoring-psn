require("dotenv").config();

const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const path = require("path");

// Database configuration
const dbUrl = process.env.DATABASE_URL;

console.log("DATABASE_URL tersedia:", Boolean(dbUrl));

if (dbUrl) {
  try {
    console.log("Database hostname:", new URL(dbUrl).hostname);
  } catch {
    console.error("Format DATABASE_URL tidak valid.");
  }
}

// Routes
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
const riwayatAktivitasRoutes = require("./src/routes/riwayatAktivitas.routes");

const { notFound, errorHandler } = require("./src/middlewares/errorHandler");

// Initialize Express
const app = express();

app.set("trust proxy", 1);
app.disable("x-powered-by");

// Security
app.use(
  helmet({
    crossOriginResourcePolicy: {
      policy: "cross-origin",
    },
    crossOriginEmbedderPolicy: false,
  }),
);

// CORS
const allowedOrigins = (process.env.CLIENT_URL || "http://localhost:5173")
  .split(",")
  .map((item) => item.trim())
  .filter(Boolean);

app.use(
  cors({
    origin: allowedOrigins,
    credentials: false,
  }),
);

// Body parser
const defaultJsonParser = express.json({
  limit: "1mb",
});

const kontenJsonParser = express.json({
  limit: "5mb",
});

app.use((req, res, next) => {
  const isKontenRequest =
    req.path === "/api/konten" || req.path.startsWith("/api/konten/");

  if (isKontenRequest) {
    return kontenJsonParser(req, res, next);
  }

  return defaultJsonParser(req, res, next);
});

app.use(
  express.urlencoded({
    extended: true,
    limit: "100kb",
  }),
);

// Static files
const uploadDirectory = path.join(__dirname, "uploads");

app.use(
  "/uploads",
  express.static(uploadDirectory, {
    dotfiles: "deny",
    index: false,
    maxAge: "1d",
  }),
);

// Health check
app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Monitoring PSN API aktif.",
  });
});

// API routes
app.use("/api/auth", authRoutes);
app.use("/api/dashboard", dashboardRoutes);
app.use("/api/profile", profileRoutes);
app.use("/api/pengguna", penggunaRoutes);

app.use("/api/laporan-psn", laporanPsnRoutes);
app.use("/api/validasi-laporan", validasiLaporanRoutes);
app.use("/api/google", googleRoutes);

app.use("/api/wilayah", wilayahRoutes);
app.use("/api/jumantik", jumantikRoutes);
app.use("/api/konten", kontenRoutes);

app.use("/api/riwayat-aktivitas", riwayatAktivitasRoutes);
app.use("/api/ekspor", require("./src/routes/ekspor.routes"));

// Error handling
app.use(notFound);
app.use(errorHandler);

module.exports = app;
