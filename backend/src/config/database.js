const { Pool } = require("pg");

const isNeon = Boolean(process.env.DATABASE_URL);

// Konfigurasi koneksi PostgreSQL.
const pool = new Pool(
  isNeon
    ? {
        connectionString: process.env.DATABASE_URL,
        ssl: {
          rejectUnauthorized: true,
        },
        max: 3,
        idleTimeoutMillis: 10000,
        connectionTimeoutMillis: 10000,
      }
    : {
        host: process.env.DB_HOST,
        port: Number(process.env.DB_PORT || 5432),
        database: process.env.DB_NAME,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        ssl:
          process.env.DB_SSL === "true" ? { rejectUnauthorized: false } : false,
        max: 3,
        idleTimeoutMillis: 10000,
        connectionTimeoutMillis: 5000,
      },
);

// Menangani kesalahan koneksi pada connection pool.
pool.on("error", (error) => {
  console.error("Unexpected PostgreSQL pool error:", error.message);
});

// Menjalankan query PostgreSQL.
async function query(text, params) {
  return pool.query(text, params);
}

module.exports = {
  pool,
  query,
};
