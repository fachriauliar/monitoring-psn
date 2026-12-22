require("dotenv").config();

const app = require("./app");
const { pool } = require("./src/config/database");

const PORT = Number(process.env.PORT || 3000);
const HOST = "0.0.0.0";

let server = null;
let isShuttingDown = false;

// Validasi environment
function validateEnvironment() {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL wajib diisi.");
  }

  try {
    const databaseUrl = new URL(process.env.DATABASE_URL);

    if (!["postgres:", "postgresql:"].includes(databaseUrl.protocol)) {
      throw new Error();
    }
  } catch {
    throw new Error("Format DATABASE_URL tidak valid.");
  }

  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error("JWT_SECRET wajib diisi dengan minimal 32 karakter.");
  }

  if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
    throw new Error("PORT tidak valid.");
  }
}

// Menjalankan server
async function startServer() {
  validateEnvironment();

  await pool.query("SELECT 1");

  console.log("PostgreSQL connected.");

  server = app.listen(PORT, HOST, () => {
    console.log(`Monitoring PSN API berjalan pada port ${PORT}.`);
    console.log(`Environment: ${process.env.NODE_ENV || "development"}`);
  });

  server.on("error", (error) => {
    console.error("HTTP SERVER ERROR:", error.message);
    shutdown("SERVER_ERROR", 1);
  });
}

// Menghentikan server dengan aman
async function shutdown(signal, exitCode = 0) {
  if (isShuttingDown) return;

  isShuttingDown = true;

  console.log(`\n${signal} diterima. Menghentikan server...`);

  const forceShutdown = setTimeout(() => {
    console.error("Batas waktu shutdown terlampaui.");
    process.exit(1);
  }, 10000);

  forceShutdown.unref();

  try {
    if (server?.listening) {
      await new Promise((resolve, reject) => {
        server.close((error) => {
          if (error) {
            return reject(error);
          }

          resolve();
        });
      });

      console.log("HTTP server berhasil dihentikan.");
    }

    await pool.end();

    console.log("Koneksi PostgreSQL berhasil ditutup.");

    clearTimeout(forceShutdown);

    process.exit(exitCode);
  } catch (error) {
    console.error("SHUTDOWN ERROR:", error.message);

    clearTimeout(forceShutdown);

    process.exit(1);
  }
}

// Process signals
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

process.on("uncaughtException", (error) => {
  console.error("UNCAUGHT EXCEPTION:", error);
  shutdown("UNCAUGHT_EXCEPTION", 1);
});

process.on("unhandledRejection", (reason) => {
  console.error("UNHANDLED REJECTION:", reason);
  shutdown("UNHANDLED_REJECTION", 1);
});

// Start application
startServer().catch((error) => {
  console.error("Gagal menjalankan server:", error.message);
  shutdown("STARTUP_ERROR", 1);
});
