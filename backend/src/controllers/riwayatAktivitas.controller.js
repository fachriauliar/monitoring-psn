const { pool } = require("../config/database");

const {
  ALLOWED_MODUL,
  ALLOWED_STATUS,
  ALLOWED_ROLES,
} = require("../services/riwayatAktivitas.service");

// =====================================================
// KONFIGURASI
// =====================================================

const TIME_ZONE = "Asia/Jakarta";

const DEFAULT_PAGE = 1;
const DEFAULT_LIMIT = 10;
const MAX_LIMIT = 100;
const MAX_EXPORT = 10000;

const LABEL_MODUL = {
  autentikasi: "Autentikasi",
  dashboard: "Dashboard",
  laporan_psn: "Laporan PSN",
  validasi_laporan: "Validasi Laporan",
  data_jumantik: "Data Jumantik",
  data_wilayah: "Data Wilayah",
  data_pengguna: "Data Pengguna",
  manajemen_konten: "Manajemen Konten",
  profil: "Profil",
  riwayat_aktivitas: "Riwayat Aktivitas",
  sistem: "Sistem",
};

const LABEL_ROLE = {
  admin: "Admin",
  superadmin: "Superadmin",
  sistem: "Sistem",
  tidak_dikenal: "Tidak Dikenal",
};

const LABEL_STATUS = {
  berhasil: "Berhasil",
  gagal: "Gagal",
  sebagian: "Sebagian",
};

const PILIHAN_URUTAN = [
  {
    value: "terbaru",
    label: "Terbaru dahulu",
  },
  {
    value: "terlama",
    label: "Terlama dahulu",
  },
];

const SELECT_COLUMNS = `
  ra.id_aktivitas,
  ra.id_pengguna,
  ra.nama_pengguna,
  ra.role,
  ra.modul,
  ra.aktivitas,
  ra.keterangan,
  ra.status,
  ra.id_referensi,
  ra.created_at
`;

// =====================================================
// HELPER RESPONSE
// =====================================================

function sendError(res, status, message) {
  return res.status(status).json({
    success: false,
    message,
  });
}

function validationError(message) {
  const error = new Error(message);

  error.statusCode = 400;

  return error;
}

function handleError(error, res, next) {
  if (error.statusCode === 400) {
    return sendError(res, 400, error.message);
  }

  return next(error);
}

// =====================================================
// HELPER VALIDASI
// =====================================================

function isValidId(value) {
  if (typeof value !== "string" || !/^[1-9]\d{0,18}$/.test(value)) {
    return false;
  }

  return BigInt(value) <= 9223372036854775807n;
}

function normalizeQuery(value, field, maxLength = 150) {
  if (value === undefined || value === null) {
    return "";
  }

  if (typeof value !== "string") {
    throw validationError(`Parameter ${field} tidak valid.`);
  }

  const result = value.trim();

  if (result.length > maxLength || /[\u0000-\u001F\u007F]/.test(result)) {
    throw validationError(`Parameter ${field} tidak valid.`);
  }

  return result;
}

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const year = Number(value.slice(0, 4));

  if (year < 2000 || year > 2100) {
    return false;
  }

  const date = new Date(`${value}T00:00:00Z`);

  if (Number.isNaN(date.getTime())) {
    return false;
  }

  return date.toISOString().slice(0, 10) === value;
}

function parsePositiveInteger(value, defaultValue, field, maximum) {
  if (value === undefined) {
    return defaultValue;
  }

  if (typeof value !== "string" || !/^[1-9]\d*$/.test(value)) {
    throw validationError(
      `Parameter ${field} harus berupa bilangan bulat positif.`,
    );
  }

  const number = Number(value);

  if (!Number.isSafeInteger(number) || number > maximum) {
    throw validationError(`Parameter ${field} maksimal ${maximum}.`);
  }

  return number;
}

// =====================================================
// HELPER PAGINATION
// =====================================================

function getPagination(query) {
  const page = parsePositiveInteger(query.page, DEFAULT_PAGE, "page", 1000000);

  const limit = parsePositiveInteger(
    query.limit,
    DEFAULT_LIMIT,
    "limit",
    MAX_LIMIT,
  );

  return {
    page,
    limit,
    offset: (page - 1) * limit,
  };
}

// =====================================================
// HELPER PENGURUTAN
// =====================================================

function getUrutan(query = {}) {
  const urutan =
    normalizeQuery(query.urutan, "urutan", 10).toLowerCase() || "terbaru";

  if (!["terbaru", "terlama"].includes(urutan)) {
    throw validationError("Urutan harus terbaru atau terlama.");
  }

  const arahUrutan = urutan === "terlama" ? "ASC" : "DESC";

  return {
    urutan,
    arahUrutan,
  };
}

// =====================================================
// HELPER FILTER DATA
// =====================================================

function buildFilters(query = {}) {
  const conditions = [];
  const values = [];

  const search = normalizeQuery(query.search, "search");

  const aktivitas = normalizeQuery(query.aktivitas, "aktivitas", 100);

  const modul = normalizeQuery(query.modul, "modul", 50).toLowerCase();

  const role = normalizeQuery(query.role, "role", 30).toLowerCase();

  const status = normalizeQuery(query.status, "status", 20).toLowerCase();

  const idPengguna = normalizeQuery(query.id_pengguna, "id_pengguna", 19);

  const tanggalMulai = normalizeQuery(query.tanggal_mulai, "tanggal_mulai", 10);

  const tanggalAkhir = normalizeQuery(query.tanggal_akhir, "tanggal_akhir", 10);

  const { urutan, arahUrutan } = getUrutan(query);

  // Pencarian aktivitas.
  if (search) {
    const escapedSearch = search.replace(/[\\%_]/g, "\\$&");

    values.push(`%${escapedSearch}%`);

    const index = values.length;

    conditions.push(`
      (
        ra.nama_pengguna ILIKE $${index}

        OR ra.aktivitas ILIKE $${index}

        OR ra.modul ILIKE $${index}

        OR COALESCE(
          ra.keterangan,
          ''
        ) ILIKE $${index}
      )
    `);
  }

  // Filter modul aktivitas.
  if (modul && modul !== "all") {
    if (!ALLOWED_MODUL.includes(modul)) {
      throw validationError("Filter modul tidak valid.");
    }

    values.push(modul);

    conditions.push(`ra.modul = $${values.length}`);
  }

  // Filter jenis aktivitas spesifik.
  if (aktivitas) {
    values.push(aktivitas);

    conditions.push(`ra.aktivitas = $${values.length}`);
  }

  // Filter role pengguna.
  if (role && role !== "all") {
    if (!ALLOWED_ROLES.includes(role)) {
      throw validationError("Filter role tidak valid.");
    }

    values.push(role);

    conditions.push(`ra.role = $${values.length}`);
  }

  // Filter status aktivitas.
  if (status && status !== "all") {
    if (!ALLOWED_STATUS.includes(status)) {
      throw validationError("Filter status tidak valid.");
    }

    values.push(status);

    conditions.push(`ra.status = $${values.length}`);
  }

  // Filter pengguna tertentu.
  if (idPengguna && idPengguna !== "all") {
    if (!isValidId(idPengguna)) {
      throw validationError("ID pengguna tidak valid.");
    }

    values.push(idPengguna);

    conditions.push(`ra.id_pengguna = $${values.length}`);
  }

  // Validasi tanggal mulai.
  if (tanggalMulai && !isValidDate(tanggalMulai)) {
    throw validationError("Tanggal mulai tidak valid. Gunakan YYYY-MM-DD.");
  }

  // Validasi tanggal akhir.
  if (tanggalAkhir && !isValidDate(tanggalAkhir)) {
    throw validationError("Tanggal akhir tidak valid. Gunakan YYYY-MM-DD.");
  }

  // Validasi rentang tanggal.
  if (tanggalMulai && tanggalAkhir && tanggalMulai > tanggalAkhir) {
    throw validationError("Tanggal mulai tidak boleh melebihi tanggal akhir.");
  }

  // Filter awal tanggal berdasarkan WIB.
  if (tanggalMulai) {
    values.push(tanggalMulai);

    conditions.push(`
      ra.created_at >= (
        $${values.length}::date::timestamp
        AT TIME ZONE 'Asia/Jakarta'
      )
    `);
  }

  // Filter akhir tanggal mencakup seluruh hari.
  if (tanggalAkhir) {
    values.push(tanggalAkhir);

    conditions.push(`
      ra.created_at < (
        ($${values.length}::date + 1)::timestamp
        AT TIME ZONE 'Asia/Jakarta'
      )
    `);
  }

  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";

  return {
    where,
    values,
    arahUrutan,

    filter: {
      search,
      modul: modul || "all",
      aktivitas: aktivitas || null,
      role: role || "all",
      status: status || "all",
      id_pengguna: idPengguna || "all",
      tanggal_mulai: tanggalMulai || null,
      tanggal_akhir: tanggalAkhir || null,
      urutan,
    },
  };
}

// =====================================================
// HELPER FORMAT DATA
// =====================================================

function formatWaktu(value) {
  if (!value) {
    return null;
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  return (
    new Intl.DateTimeFormat("id-ID", {
      timeZone: TIME_ZONE,
      day: "2-digit",
      month: "long",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hourCycle: "h23",
    }).format(date) + " WIB"
  );
}

function formatAktivitas(row) {
  return {
    id_aktivitas: row.id_aktivitas,

    id_pengguna: row.id_pengguna,

    nama_pengguna: row.nama_pengguna,

    role: row.role,

    label_role: LABEL_ROLE[row.role] || row.role,

    modul: row.modul,

    label_modul: LABEL_MODUL[row.modul] || row.modul,

    aktivitas: row.aktivitas,

    keterangan: row.keterangan,

    status: row.status,

    label_status: LABEL_STATUS[row.status] || row.status,

    id_referensi: row.id_referensi,

    created_at: row.created_at,

    waktu_aktivitas: formatWaktu(row.created_at),
  };
}

// =====================================================
// GET DAFTAR RIWAYAT AKTIVITAS
// GET /api/riwayat-aktivitas
// =====================================================

async function getRiwayatAktivitas(req, res, next) {
  let client;

  try {
    const { page, limit, offset } = getPagination(req.query);

    const { where, values, filter, arahUrutan } = buildFilters(req.query);

    client = await pool.connect();

    // Total dan daftar menggunakan snapshot yang sama.
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");

    const countResult = await client.query(
      `
        SELECT
          COUNT(*)::bigint AS total

        FROM riwayat_aktivitas ra

        ${where}
      `,
      values,
    );

    // Pengurutan dilakukan sebelum pagination.
    const result = await client.query(
      `
        SELECT
          ${SELECT_COLUMNS}

        FROM riwayat_aktivitas ra

        ${where}

        ORDER BY
          ra.created_at ${arahUrutan},
          ra.id_aktivitas ${arahUrutan}

        LIMIT $${values.length + 1}

        OFFSET $${values.length + 2}
      `,
      [...values, limit, offset],
    );

    await client.query("COMMIT");

    const total = Number(countResult.rows[0].total);

    const data = result.rows.map(formatAktivitas);

    return res.status(200).json({
      success: true,

      message: "Riwayat aktivitas berhasil diambil.",

      data,

      filter,

      pagination: {
        page,

        limit,

        total,

        total_pages: Math.ceil(total / limit),

        has_next: page * limit < total,

        has_previous: page > 1,
      },
    });
  } catch (error) {
    if (client) {
      await client.query("ROLLBACK").catch(() => {});
    }

    return handleError(error, res, next);
  } finally {
    if (client) {
      client.release();
    }
  }
}

// =====================================================
// GET STATISTIK RIWAYAT AKTIVITAS
// GET /api/riwayat-aktivitas/statistik
// =====================================================

async function getStatistikAktivitas(req, res, next) {
  try {
    const { where, values, filter } = buildFilters(req.query);

    const result = await pool.query(
      `
        SELECT
          COUNT(*)::bigint
            AS total_aktivitas,

          COUNT(*) FILTER (
            WHERE ra.created_at >= (
              (
                NOW() AT TIME ZONE 'Asia/Jakarta'
              )::date::timestamp
              AT TIME ZONE 'Asia/Jakarta'
            )

            AND ra.created_at < (
              (
                (
                  NOW() AT TIME ZONE 'Asia/Jakarta'
                )::date + 1
              )::timestamp
              AT TIME ZONE 'Asia/Jakarta'
            )
          )::bigint AS aktivitas_hari_ini,

          COUNT(*) FILTER (
            WHERE ra.status = 'berhasil'
          )::bigint AS aktivitas_berhasil,

          COUNT(*) FILTER (
            WHERE ra.status = 'gagal'
          )::bigint AS aktivitas_gagal,

          COUNT(*) FILTER (
            WHERE ra.status = 'sebagian'
          )::bigint AS aktivitas_sebagian,

          COUNT(*) FILTER (
            WHERE ra.role = 'admin'
          )::bigint AS aktivitas_admin,

          COUNT(*) FILTER (
            WHERE ra.role = 'superadmin'
          )::bigint AS aktivitas_superadmin,

          COUNT(
            DISTINCT ra.id_pengguna
          )::bigint AS pengguna_aktif,

          MAX(ra.created_at)
            AS aktivitas_terakhir

        FROM riwayat_aktivitas ra

        ${where}
      `,
      values,
    );

    const row = result.rows[0];

    const data = {
      total_aktivitas: Number(row.total_aktivitas),

      aktivitas_hari_ini: Number(row.aktivitas_hari_ini),

      aktivitas_berhasil: Number(row.aktivitas_berhasil),

      aktivitas_gagal: Number(row.aktivitas_gagal),

      aktivitas_sebagian: Number(row.aktivitas_sebagian),

      aktivitas_admin: Number(row.aktivitas_admin),

      aktivitas_superadmin: Number(row.aktivitas_superadmin),

      pengguna_aktif: Number(row.pengguna_aktif),

      aktivitas_terakhir: row.aktivitas_terakhir,

      waktu_aktivitas_terakhir: formatWaktu(row.aktivitas_terakhir),
    };

    return res.status(200).json({
      success: true,

      message: "Statistik riwayat aktivitas berhasil diambil.",

      data,

      filter,

      timezone: TIME_ZONE,
    });
  } catch (error) {
    return handleError(error, res, next);
  }
}

// =====================================================
// GET DETAIL RIWAYAT AKTIVITAS
// GET /api/riwayat-aktivitas/:id
// =====================================================

async function getDetailAktivitas(req, res, next) {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return sendError(res, 400, "ID aktivitas tidak valid.");
    }

    const result = await pool.query(
      `
        SELECT
          ${SELECT_COLUMNS}

        FROM riwayat_aktivitas ra

        WHERE ra.id_aktivitas = $1

        LIMIT 1
      `,
      [id],
    );

    if (!result.rowCount) {
      return sendError(res, 404, "Riwayat aktivitas tidak ditemukan.");
    }

    return res.status(200).json({
      success: true,

      message: "Detail aktivitas berhasil diambil.",

      data: formatAktivitas(result.rows[0]),
    });
  } catch (error) {
    return next(error);
  }
}

// =====================================================
// GET PILIHAN FILTER
// GET /api/riwayat-aktivitas/filter
// =====================================================

async function getFilterAktivitas(req, res, next) {
  try {
    const modul = normalizeQuery(req.query.modul, "modul", 50).toLowerCase();

    if (modul && modul !== "all" && !ALLOWED_MODUL.includes(modul)) {
      throw validationError("Filter modul tidak valid.");
    }

    const values = modul && modul !== "all" ? [modul] : [];

    // Mengambil jenis aktivitas asli dari database.
    const result = await pool.query(
      `
        SELECT DISTINCT
          ra.aktivitas

        FROM riwayat_aktivitas ra

        WHERE ra.aktivitas IS NOT NULL

        AND BTRIM(ra.aktivitas) <> ''

        ${values.length ? "AND ra.modul = $1" : ""}

        ORDER BY
          ra.aktivitas ASC
      `,
      values,
    );

    const pilihanAktivitas = result.rows.map((item) => ({
      value: item.aktivitas,
      label: item.aktivitas,
    }));

    const pilihanModul = ALLOWED_MODUL.map((value) => ({
      value,
      label: LABEL_MODUL[value] || value,
    }));

    const pilihanRole = ALLOWED_ROLES.map((value) => ({
      value,
      label: LABEL_ROLE[value] || value,
    }));

    const pilihanStatus = ALLOWED_STATUS.map((value) => ({
      value,
      label: LABEL_STATUS[value] || value,
    }));

    return res.status(200).json({
      success: true,

      message: "Pilihan filter aktivitas berhasil diambil.",

      data: {
        modul: pilihanModul,

        aktivitas: pilihanAktivitas,

        role: pilihanRole,

        status: pilihanStatus,

        urutan: PILIHAN_URUTAN,
      },
    });
  } catch (error) {
    return handleError(error, res, next);
  }
}

// =====================================================
// HELPER EXPORT CSV
// =====================================================

function escapeCsv(value) {
  let text = String(value ?? "");

  // Mencegah formula injection pada Excel.
  if (/^[\s\uFEFF]*[=+\-@]/.test(text) || /^[\t\r\n]/.test(text)) {
    text = `'${text}`;
  }

  return `"${text.replace(/"/g, '""')}"`;
}

function getTanggalFile() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const get = (type) => parts.find((part) => part.type === type)?.value;

  return [get("year"), get("month"), get("day")].join("-");
}

// =====================================================
// EXPORT RIWAYAT AKTIVITAS
// GET /api/riwayat-aktivitas/ekspor
// =====================================================

// Filter ekspor independen; parameter berulang menggunakan nama jamak.
function buildExportFilters(query) {
  const base = buildFilters(query);
  const conditions = base.where ? [base.where.slice(6)] : [];
  for (const [key, column, allowed, max] of [
    ["moduls", "modul", ALLOWED_MODUL, 50],
    ["aktivitas_list", "aktivitas", null, 100],
    ["roles", "role", ALLOWED_ROLES, 30],
    ["statuses", "status", ALLOWED_STATUS, 20],
  ]) {
    if (query[key] === undefined) continue;
    const raw = Array.isArray(query[key]) ? query[key] : [query[key]];
    if (raw.length > 500)
      throw validationError("Terlalu banyak pilihan filter.");
    const list = [...new Set(raw.map((v) => normalizeQuery(v, key, max)))];
    if (list.some((v) => !v || (allowed && !allowed.includes(v))))
      throw validationError("Filter ekspor tidak valid.");
    base.values.push(list);
    conditions.push(`ra.${column} = ANY($${base.values.length}::text[])`);
  }
  return {
    ...base,
    where: conditions.length ? `WHERE ${conditions.join(" AND ")}` : "",
  };
}

async function getMetadataEkspor(req, res, next) {
  try {
    const { where, values } = buildExportFilters(req.query);
    const result = await pool.query(
      `SELECT COUNT(*)::int AS total,
      TO_CHAR(MIN(created_at) AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD') AS awal,
      TO_CHAR(MAX(created_at) AT TIME ZONE 'Asia/Jakarta', 'YYYY-MM-DD') AS akhir
      FROM riwayat_aktivitas ra ${where}`,
      values,
    );
    const options = await pool.query(
      "SELECT DISTINCT modul, aktivitas FROM riwayat_aktivitas WHERE aktivitas IS NOT NULL AND BTRIM(aktivitas) <> '' ORDER BY modul, aktivitas",
    );
    const labels = (list, map) =>
      list.map((value) => ({ value, label: map[value] || value }));
    res.json({
      success: true,
      data: {
        ...result.rows[0],
        limit: MAX_EXPORT,
        modul: labels(ALLOWED_MODUL, LABEL_MODUL),
        role: labels(ALLOWED_ROLES, LABEL_ROLE),
        status: labels(ALLOWED_STATUS, LABEL_STATUS),
        aktivitas: options.rows,
      },
    });
  } catch (error) {
    return handleError(error, res, next);
  }
}

async function eksporRiwayatAktivitas(req, res, next) {
  try {
    const { where, values, arahUrutan } = buildExportFilters(req.query);

    // Ekspor seluruh data berdasarkan filter,
    // bukan hanya data pada halaman aktif.
    const result = await pool.query(
      `
        SELECT
          ${SELECT_COLUMNS}

        FROM riwayat_aktivitas ra

        ${where}

        ORDER BY
          ra.created_at ${arahUrutan},
          ra.id_aktivitas ${arahUrutan}

        LIMIT $${values.length + 1}
      `,
      [...values, MAX_EXPORT + 1],
    );

    if (result.rowCount > MAX_EXPORT) {
      return sendError(
        res,
        400,
        "Jumlah data ekspor melebihi 10.000 aktivitas. Silakan persempit filter tanggal.",
      );
    }

    const headers = [
      "No",
      "ID Aktivitas",
      "Waktu Aktivitas",
      "Nama Pengguna",
      "Role",
      "Modul",
      "Aktivitas",
      "Keterangan",
      "Status",
      "ID Referensi",
    ];

    const records = result.rows.map((row, index) => {
      const item = formatAktivitas(row);

      return [
        index + 1,
        item.id_aktivitas,
        item.waktu_aktivitas,
        item.nama_pengguna,
        item.label_role,
        item.label_modul,
        item.aktivitas,
        item.keterangan,
        item.label_status,
        item.id_referensi,
      ];
    });

    const format = req.query.format || "csv";
    if (!["csv", "xlsx", "pdf"].includes(format))
      throw validationError("Format ekspor tidak valid.");
    if (format !== "csv")
      return require("../services/formatEkspor.service").sendExport(
        res,
        format,
        headers,
        records,
        `riwayat-aktivitas-${getTanggalFile()}`,
      );
    const csv = [headers, ...records]
      .map((row) => row.map(escapeCsv).join(","))
      .join("\r\n");

    const filename = `riwayat-aktivitas-${getTanggalFile()}.csv`;

    res.set({
      "Content-Type": "text/csv; charset=utf-8",

      "Content-Disposition": `attachment; filename="${filename}"`,

      "Cache-Control": "no-store",
    });

    // BOM agar karakter UTF-8 terbaca di Excel.
    return res.status(200).send("\uFEFF" + csv);
  } catch (error) {
    return handleError(error, res, next);
  }
}

// =====================================================
// EXPORT CONTROLLER
// =====================================================

module.exports = {
  getRiwayatAktivitas,
  getStatistikAktivitas,
  getDetailAktivitas,
  getFilterAktivitas,
  eksporRiwayatAktivitas,
  getMetadataEkspor,
};
