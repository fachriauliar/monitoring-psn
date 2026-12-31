const crypto = require("crypto");
const { pool } = require("../config/database");
const { getSheetData } = require("../config/googleSheets");

const {
  catatAktivitas,
  catatAktivitasAman,
  MODUL_AKTIVITAS,
  STATUS_AKTIVITAS,
} = require("../services/riwayatAktivitas.service");

// =====================================================
// KONSTANTA
// =====================================================

const COLUMN_COUNT = 27;
const BATCH_SIZE = 50;
const KODE_LOCK_ID = 20261205;
const TIME_ZONE = "Asia/Jakarta";
const TARGET_ABJ = 95;
const TOTAL_RW = 19;

const JENIS_LOKASI = [
  "rumah_tangga",
  "perkantoran",
  "pendidikan",
  "tempat_umum",
  "tempat_olahraga",
  "tpm",
  "kesehatan",
];

const FIELD_LOKASI = JENIS_LOKASI.map((item) => `jumlah_${item}_dikunjungi`);

const FIELD_JENTIK = JENIS_LOKASI.map((item) => `jumlah_jentik_${item}`);

const FIELD_ANGKA = [
  "jumlah_rt_diperiksa",
  "jumlah_jumantik_melapor",
  ...JENIS_LOKASI.flatMap((item) => [
    `jumlah_${item}_dikunjungi`,
    `jumlah_jentik_${item}`,
  ]),
  "jumlah_kontainer_diperiksa",
];

const FIELD_TOTAL = [
  "jumlah_dikunjungi_seluruhnya",
  "jumlah_jentik_seluruhnya",
];

const FIELD_PEMANTAUAN = [...FIELD_ANGKA, ...FIELD_TOTAL];

const FIELD_PERKEMBANGAN = [
  ...FIELD_TOTAL,
  "jumlah_kontainer_diperiksa",
  "jumlah_rt_diperiksa",
];

const DAFTAR_BULAN = {
  januari: 1,
  jan: 1,
  februari: 2,
  feb: 2,
  maret: 3,
  mar: 3,
  april: 4,
  apr: 4,
  mei: 5,
  juni: 6,
  jun: 6,
  juli: 7,
  jul: 7,
  agustus: 8,
  agu: 8,
  ags: 8,
  september: 9,
  sep: 9,
  oktober: 10,
  okt: 10,
  november: 11,
  nov: 11,
  desember: 12,
  des: 12,
};

const FORMAT_TANGGAL = new Intl.DateTimeFormat("en-CA", {
  timeZone: TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

// Sesuaikan nama konstanta dengan service riwayat aktivitas.
const MODUL_PSN = MODUL_AKTIVITAS.LAPORAN_PSN;

// =====================================================
// HELPER RESPONSE DAN TRANSAKSI
// =====================================================

function sendError(res, status, message) {
  return res.status(status).json({
    success: false,
    message,
  });
}

function createError(message, statusCode = 400) {
  return Object.assign(new Error(message), { statusCode });
}

function isValidId(value) {
  return (
    /^\d+$/.test(String(value ?? "")) &&
    BigInt(value) > 0n &&
    BigInt(value) <= 9223372036854775807n
  );
}

function cleanText(value) {
  return String(value ?? "").trim();
}

function nullableText(value) {
  return cleanText(value) || null;
}

function noCache(res) {
  res.set({
    "Cache-Control": "no-store, no-cache, must-revalidate",
    Pragma: "no-cache",
    Expires: "0",
  });
}

async function transaksi(callback) {
  const client = await pool.connect();
  let destroyConnection = false;

  try {
    await client.query("BEGIN");

    const result = await callback(client);

    await client.query("COMMIT");
    return result;
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {
      destroyConnection = true;
    }

    throw error;
  } finally {
    client.release(destroyConnection);
  }
}

// =====================================================
// HELPER RIWAYAT AKTIVITAS
// =====================================================

async function catatAktivitasPsn({
  req,
  aktivitas,
  keterangan,
  status = STATUS_AKTIVITAS.BERHASIL,
  idReferensi = null,
  client = null,
}) {
  const options = {
    req,
    modul: MODUL_PSN,
    aktivitas,
    keterangan,
    status,
    id_referensi: idReferensi,
  };

  if (client) {
    return catatAktivitas({ ...options, client });
  }

  return catatAktivitasAman(options);
}

async function catatGagalPsn(req, aktivitas, keterangan, id = null) {
  try {
    await catatAktivitasPsn({
      req,
      aktivitas,
      keterangan,
      status: STATUS_AKTIVITAS.GAGAL,
      idReferensi: isValidId(id) ? id : null,
    });
  } catch (error) {
    console.error("[PSN AUDIT]", error.code || "AUDIT_ERROR");
  }
}

async function gagalPsn(
  req,
  res,
  aktivitas,
  message,
  statusCode = 400,
  id = null,
) {
  await catatGagalPsn(req, aktivitas, message, id);
  return sendError(res, statusCode, message);
}

async function handleError(req, res, next, error, aktivitas, id = null) {
  const message = error.statusCode
    ? error.message
    : "Aktivitas gagal karena terjadi kesalahan pada sistem.";

  await catatGagalPsn(req, aktivitas, message, id);

  if (error.statusCode) {
    return sendError(res, error.statusCode, message);
  }

  return next(error);
}

// =====================================================
// PARSING DATA
// =====================================================

function parseCount(value) {
  if (value === null || value === undefined || value === "") return 0;

  const cleaned = String(value)
    .trim()
    .replace(/\s+/g, "")
    .replace(/rt|orang/gi, "")
    .replace(/[^\d]/g, "");

  const result = Number(cleaned);

  return Number.isFinite(result) ? result : 0;
}

function parsePercentage(value) {
  if (value === null || value === undefined || value === "") return null;

  let cleaned = String(value).trim().replace(/[%\s]/g, "");

  if (cleaned.includes(",")) {
    cleaned = cleaned.replace(/\./g, "").replace(",", ".");
  }

  const number = Number(cleaned);

  return Number.isFinite(number) && number >= 0 && number <= 100
    ? Number(number.toFixed(2))
    : null;
}

function validCalendarDate(year, month, day) {
  if (
    ![year, month, day].every(Number.isInteger) ||
    year < 2000 ||
    year > 2100 ||
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31
  ) {
    return null;
  }

  const date = new Date(Date.UTC(year, month - 1, day));

  return date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
    ? date
    : null;
}

function buildTimestamp(year, month, day, hour, minute, second) {
  if (
    !validCalendarDate(year, month, day) ||
    ![hour, minute, second].every(Number.isInteger) ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59 ||
    second < 0 ||
    second > 59
  ) {
    return null;
  }

  return new Date(Date.UTC(year, month - 1, day, hour - 7, minute, second));
}

function parseTimestamp(value) {
  const timestamp = cleanText(value);

  if (!timestamp) return null;

  // ISO dengan zona waktu eksplisit.
  if (/^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:?\d{2})$/i.test(timestamp)) {
    const date = new Date(timestamp);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  // ISO tanpa zona waktu dianggap sebagai waktu Jakarta.
  const iso = timestamp.match(
    /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?)?$/,
  );

  if (iso) {
    const date = buildTimestamp(
      Number(iso[1]),
      Number(iso[2]),
      Number(iso[3]),
      Number(iso[4] || 0),
      Number(iso[5] || 0),
      Number(iso[6] || 0),
    );

    if (date && iso[7]) {
      date.setUTCMilliseconds(Number(iso[7].padEnd(3, "0")));
    }

    return date;
  }

  const match = timestamp.match(
    /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?$/i,
  );

  if (!match) return null;

  const first = Number(match[1]);
  const second = Number(match[2]);
  const year = Number(match[3]);

  let hour = Number(match[4] || 0);

  const minute = Number(match[5] || 0);
  const secondValue = Number(match[6] || 0);
  const meridiem = match[7]?.toUpperCase();

  // Mempertahankan aturan tanggal sumber sebelumnya.
  const day = first > 12 ? first : second;
  const month = first > 12 ? second : first;

  if (meridiem === "PM" && hour < 12) hour += 12;
  else if (meridiem === "AM" && hour === 12) hour = 0;

  return buildTimestamp(year, month, day, hour, minute, secondValue);
}

function getTimestampDateKey(value) {
  if (!value) return null;

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return null;

  const parts = FORMAT_TANGGAL.formatToParts(date);
  const get = (type) => parts.find((part) => part.type === type)?.value;

  return `${get("year")}-${get("month")}-${get("day")}`;
}

function parseNomorRw(value) {
  const match = String(value || "").match(/\d+/);
  const nomor = Number(match?.[0]);

  return Number.isInteger(nomor) && nomor >= 1 && nomor <= 99 ? nomor : null;
}

function formatRw(nomor) {
  return `RW ${String(nomor).padStart(2, "0")}`;
}

function isEmptyRow(row) {
  return !row.some((value) => cleanText(value) !== "");
}

function createSourceId(timestampValue, row) {
  const identity = timestampValue
    ? `timestamp:${String(timestampValue).trim()}`
    : `row:${JSON.stringify(row)}`;

  return crypto.createHash("sha256").update(identity).digest("hex");
}

function formatKodeLaporan(tanggal, nomorUrut) {
  const [tahun, bulan, hari] = tanggal.split("-");

  return `PSN-${tahun}-${bulan}${hari}-${String(nomorUrut).padStart(3, "0")}`;
}

// =====================================================
// GENERATE KODE LAPORAN
// =====================================================

async function assignKodeLaporan(client, items) {
  // Dipanggil setelah transaction lock diperoleh di processBatch.

  const tanggalList = [
    ...new Set(
      items
        .map(({ data }) => getTimestampDateKey(data.timestamp_form))
        .filter(Boolean),
    ),
  ];

  if (!tanggalList.length) return items.map(() => null);

  const { rows } = await client.query(
    `
      SELECT id_sheet, kode_laporan,
        TO_CHAR(
          timestamp_form AT TIME ZONE 'Asia/Jakarta',
          'YYYY-MM-DD'
        ) AS tanggal_key
      FROM laporan_pemeriksaan
      WHERE (
        timestamp_form AT TIME ZONE 'Asia/Jakarta'
      )::date = ANY($1::date[])
    `,
    [tanggalList],
  );

  const maxUrutan = new Map();
  const existingCodes = new Map();

  for (const row of rows) {
    const tanggal = row.tanggal_key;

    if (!tanggal) continue;

    const [tahun, bulan, hari] = tanggal.split("-");
    const prefix = `PSN-${tahun}-${bulan}${hari}-`;
    const kode = cleanText(row.kode_laporan);

    if (kode) existingCodes.set(`${row.id_sheet}-${tanggal}`, kode);

    const match = kode.match(/^PSN-(\d{4})-(\d{4})-(\d+)$/);

    if (match && kode.startsWith(prefix)) {
      maxUrutan.set(
        tanggal,
        Math.max(maxUrutan.get(tanggal) || 0, Number(match[3])),
      );
    }
  }

  return items.map(({ data, idSheet }) => {
    const tanggal = getTimestampDateKey(data.timestamp_form);

    if (!tanggal) return null;

    const key = `${idSheet}-${tanggal}`;

    if (existingCodes.has(key)) return existingCodes.get(key);

    const nomor = (maxUrutan.get(tanggal) || 0) + 1;

    maxUrutan.set(tanggal, nomor);

    return formatKodeLaporan(tanggal, nomor);
  });
}

// =====================================================
// PEMETAAN GOOGLE SHEETS
// =====================================================

function mapSheetRow(row, headers) {
  const values = Array.from(
    { length: COLUMN_COUNT },
    (_, index) => row[index] ?? "",
  );

  const timestamp = parseTimestamp(values[0]);

  const angka = Object.fromEntries(
    FIELD_ANGKA.slice(0, -1).map((field, index) => [
      field,
      parseCount(values[index + 5]),
    ]),
  );

  return {
    id_respons_sumber: createSourceId(values[0], values),
    kode_laporan: null,
    timestamp_sumber: timestamp,
    timestamp_form: timestamp,

    nama_koordinator: cleanText(values[1]),
    no_hp_koordinator: nullableText(values[2]),
    tanggal_pelaksanaan: cleanText(values[3]),
    nomor_rw: parseNomorRw(values[4]),

    ...angka,

    jumlah_dikunjungi_seluruhnya: parseCount(values[21]),
    jumlah_jentik_seluruhnya: parseCount(values[22]),
    jumlah_kontainer_diperiksa: parseCount(values[23]),
    abj_persen: parsePercentage(values[24]),

    dokumentasi_kegiatan: nullableText(values[25]),
    kendala_lapangan: nullableText(values[26]),
    total_lokasi_positif: null,

    data_mentah: headers.map((header, index) => ({
      header: header || `Kolom ${index + 1}`,
      value: values[index] ?? "",
    })),
  };
}

// =====================================================
// QUERY PENYIMPANAN LAPORAN
// =====================================================

const REPORT_TYPES = {
  kode_laporan: "text",
  id_sheet: "bigint",
  id_wilayah_rw: "bigint",
  nama_koordinator: "text",
  no_hp_koordinator: "text",
  timestamp_form: "timestamptz",
  tanggal_pelaksanaan: "text",

  ...Object.fromEntries(FIELD_PEMANTAUAN.map((field) => [field, "integer"])),

  total_lokasi_positif: "integer",
  abj_persen: "numeric",
  dokumentasi_kegiatan: "text",
  kendala_lapangan: "text",
};

const REPORT_COLUMNS = Object.keys(REPORT_TYPES);

function makeReportPayload(data, idSheet, idWilayahRw) {
  return {
    ...Object.fromEntries(
      REPORT_COLUMNS.map((field) => [field, data[field] ?? null]),
    ),
    id_sheet: idSheet,
    id_wilayah_rw: idWilayahRw,
  };
}

// Memperbarui metadata sinkronisasi tanpa mengalokasikan ID baru.
const UPDATE_SHEET_BATCH_SQL = `
  UPDATE laporan_psn_sheet AS s
  SET status_sinkronisasi = 'berhasil',
      pesan_error = NULL,
      disinkronkan_at = NOW(),
      updated_at = NOW()
  FROM jsonb_to_recordset($1::jsonb) AS x(id_respons_sumber text)
  WHERE s.id_respons_sumber = x.id_respons_sumber
`;

// Hanya respons baru yang masuk ke INSERT; data mentah lama dipertahankan.
const INSERT_SHEET_BATCH_SQL = `
  INSERT INTO laporan_psn_sheet (
    id_respons_sumber, timestamp_sumber, data_mentah,
    status_sinkronisasi, pesan_error, disinkronkan_at, updated_at
  )
  SELECT
    x.id_respons_sumber, x.timestamp_sumber, x.data_mentah,
    'berhasil', NULL, NOW(), NOW()
  FROM jsonb_to_recordset($1::jsonb) AS x(
    id_respons_sumber text,
    timestamp_sumber timestamptz,
    data_mentah jsonb
  )
  WHERE NOT EXISTS (
    SELECT 1
    FROM laporan_psn_sheet AS s
    WHERE s.id_respons_sumber = x.id_respons_sumber
  )
  ON CONFLICT (id_respons_sumber) DO NOTHING
`;

// Mengambil ID asli dan memeriksa apakah laporan sudah tersedia.
const SELECT_SHEET_BATCH_SQL = `
  SELECT s.id_sheet, s.id_respons_sumber,
         (p.id_laporan IS NOT NULL) AS sudah_ada_laporan
  FROM laporan_psn_sheet AS s
  LEFT JOIN laporan_pemeriksaan AS p ON p.id_sheet = s.id_sheet
  WHERE s.id_respons_sumber = ANY($1::text[])
`;

// Hanya membuat laporan yang belum tersedia; tidak menimpa hasil perbaikan.
const INSERT_REPORT_BATCH_SQL = `
  INSERT INTO laporan_pemeriksaan (
    ${REPORT_COLUMNS.join(", ")}
  )
  SELECT
    ${REPORT_COLUMNS.map((field) => `x.${field}`).join(", ")}
  FROM jsonb_to_recordset($1::jsonb) AS x(
    ${Object.entries(REPORT_TYPES)
      .map(([field, type]) => `${field} ${type}`)
      .join(", ")}
  )
  WHERE NOT EXISTS (
    SELECT 1
    FROM laporan_pemeriksaan AS p
    WHERE p.id_sheet = x.id_sheet
  )
  ON CONFLICT (id_sheet) DO NOTHING
`;

// =====================================================
// GET SELURUH DATA LAPORAN PSN
// =====================================================

async function getLaporanPsn(req, res, next) {
  try {
    const result = await pool.query(`
      SELECT
        lp.*,
        lps.data_mentah,
        rw.nomor_rw,
        'RW ' || LPAD(rw.nomor_rw::text, 2, '0') AS wilayah_rw,
        perbaikan.id_perbaikan,
        perbaikan.diperbaiki_oleh,
        perbaikan.created_at AS diperbaiki_at,
        COALESCE(riwayat.riwayat_perbaikan, '[]'::jsonb)
          AS riwayat_perbaikan

      FROM laporan_pemeriksaan lp

      JOIN laporan_psn_sheet lps ON lps.id_sheet = lp.id_sheet

      LEFT JOIN wilayah_rw rw
        ON rw.id_wilayah_rw = lp.id_wilayah_rw

      LEFT JOIN LATERAL (
        SELECT id_perbaikan, diperbaiki_oleh, created_at
        FROM riwayat_perbaikan_laporan
        WHERE id_laporan = lp.id_laporan
        ORDER BY created_at DESC, id_perbaikan DESC
        LIMIT 1
      ) perbaikan ON TRUE

      LEFT JOIN LATERAL (
        SELECT jsonb_agg(
          jsonb_build_object(
            'id_perbaikan', id_perbaikan,
            'id_laporan', id_laporan,
            'data_sebelum', data_sebelum,
            'data_sesudah', data_sesudah,
            'diperbaiki_oleh', diperbaiki_oleh,
            'created_at', created_at
          )
          ORDER BY created_at ASC, id_perbaikan ASC
        ) AS riwayat_perbaikan
        FROM riwayat_perbaikan_laporan
        WHERE id_laporan = lp.id_laporan
      ) riwayat ON TRUE

      ORDER BY lp.timestamp_form DESC NULLS LAST, lp.id_laporan DESC
    `);

    return res.json({
      success: true,
      message: "Data laporan pemeriksaan PSN berhasil diambil.",
      data: result.rows,
      total: result.rowCount,
    });
  } catch (error) {
    return next(error);
  }
}

// =====================================================
// PENYIMPANAN BATCH GOOGLE SHEETS
// =====================================================

async function processBatch(batch, rwMap) {
  return transaksi(async (client) => {
    // Serialisasi batch sinkronisasi, termasuk pembuatan kode laporan.
    // Lock otomatis dilepas ketika COMMIT atau ROLLBACK.
    await client.query("SELECT pg_advisory_xact_lock($1::bigint)", [
      KODE_LOCK_ID,
    ]);

    const sheetPayload = batch.map(({ data }) => ({
      id_respons_sumber: data.id_respons_sumber,
      timestamp_sumber: data.timestamp_sumber,
      data_mentah: data.data_mentah,
    }));

    const sheetJson = JSON.stringify(sheetPayload);

    // Data lama hanya diperbarui metadata sinkronisasinya.
    await client.query(UPDATE_SHEET_BATCH_SQL, [sheetJson]);
    await client.query(INSERT_SHEET_BATCH_SQL, [sheetJson]);

    const sheetResult = await client.query(SELECT_SHEET_BATCH_SQL, [
      sheetPayload.map((item) => item.id_respons_sumber),
    ]);

    const sheetBySource = new Map(
      sheetResult.rows.map((row) => [row.id_respons_sumber, row]),
    );

    const items = [];

    for (const { data } of batch) {
      const sheet = sheetBySource.get(data.id_respons_sumber);
      const idWilayahRw = rwMap.get(data.nomor_rw);

      if (!sheet?.id_sheet) throw new Error("ID sheet tidak ditemukan.");
      if (!idWilayahRw) throw new Error("Data wilayah RW tidak ditemukan.");

      // Laporan lama tidak dibuat ulang dan tidak ditimpa.
      if (sheet.sudah_ada_laporan) continue;

      items.push({ data, idSheet: sheet.id_sheet, idWilayahRw });
    }

    // Tidak ada laporan baru: tidak perlu membuat kode atau INSERT laporan.
    if (!items.length) return 0;

    const daftarKode = await assignKodeLaporan(client, items);

    const reportPayload = items.map((item, index) =>
      makeReportPayload(
        { ...item.data, kode_laporan: daftarKode[index] },
        item.idSheet,
        item.idWilayahRw,
      ),
    );

    const result = await client.query(INSERT_REPORT_BATCH_SQL, [
      JSON.stringify(reportPayload),
    ]);

    return result.rowCount;
  });
}

// =====================================================
// SINKRONISASI GOOGLE SHEETS
// =====================================================

async function syncLaporanPsn(req, res, next) {
  const aktivitas = "Sinkronisasi Google Sheets";
  const startedAt = Date.now();

  let berhasilDisimpan = 0;
  let gagalDisimpan = 0;
  let laporanBaru = 0;
  let dilewati = 0;

  const daftarError = [];

  try {
    if (!process.env.GOOGLE_SHEETS_ID) {
      return await gagalPsn(
        req,
        res,
        aktivitas,
        "GOOGLE_SHEETS_ID belum dikonfigurasi.",
        500,
      );
    }

    const sheetData = await getSheetData();

    if (!sheetData || sheetData.length < 2) {
      return await gagalPsn(
        req,
        res,
        aktivitas,
        "Google Sheets belum memiliki data respons.",
      );
    }

    const [headers, ...rows] = sheetData;

    if (headers.length < COLUMN_COUNT) {
      return await gagalPsn(
        req,
        res,
        aktivitas,
        `Jumlah kolom Google Sheets tidak sesuai. Minimal ${COLUMN_COUNT} kolom diperlukan.`,
      );
    }

    const validBySource = new Map();

    function tambahError(sourceRows, pesan) {
      gagalDisimpan += sourceRows.length;

      for (const baris of sourceRows) {
        daftarError.push({ baris, pesan });
      }
    }

    // Validasi dan pemeriksaan duplikasi sumber.
    for (const [index, row] of rows.entries()) {
      const baris = index + 2;

      if (isEmptyRow(row)) {
        dilewati++;
        continue;
      }

      const data = mapSheetRow(row, headers);

      if (!data.timestamp_sumber || !data.nomor_rw) {
        tambahError(
          [baris],
          !data.timestamp_sumber
            ? "Timestamp respons tidak valid."
            : "Wilayah RW tidak valid.",
        );
        continue;
      }

      const existing = validBySource.get(data.id_respons_sumber);

      if (existing) {
        if (
          JSON.stringify(existing.data.data_mentah) !==
          JSON.stringify(data.data_mentah)
        ) {
          tambahError(
            [baris],
            "Timestamp sumber duplikat dengan isi berbeda. Data tidak diproses agar identitas respons tidak tertukar.",
          );
        } else {
          existing.sourceRows.push(baris);
        }

        continue;
      }

      validBySource.set(data.id_respons_sumber, {
        data,
        sourceRows: [baris],
      });
    }

    if (!validBySource.size) {
      await catatAktivitasPsn({
        req,
        aktivitas,
        keterangan:
          `Tidak ada data valid untuk disinkronkan. ` +
          `Dibaca: ${rows.length}, gagal: ${gagalDisimpan}, dilewati: ${dilewati}.`,
        status: gagalDisimpan
          ? STATUS_AKTIVITAS.GAGAL
          : STATUS_AKTIVITAS.BERHASIL,
      });

      return res.json({
        success: gagalDisimpan === 0,
        message: "Tidak ada data valid untuk disinkronkan.",
        data: {
          total_dibaca: rows.length,
          berhasil_disimpan: 0,
          gagal_disimpan: gagalDisimpan,
          dilewati,
          detail_error: daftarError,
        },
      });
    }

    // Mengambil referensi wilayah RW.
    const rwResult = await pool.query(
      "SELECT id_wilayah_rw, nomor_rw FROM wilayah_rw",
    );

    const rwMap = new Map(
      rwResult.rows.map((row) => [Number(row.nomor_rw), row.id_wilayah_rw]),
    );

    const readyItems = [];

    for (const item of validBySource.values()) {
      const nomorRw = item.data.nomor_rw;

      if (!rwMap.has(nomorRw)) {
        tambahError(
          item.sourceRows,
          `Data RW ${nomorRw} belum tersedia di tabel wilayah_rw.`,
        );
      } else {
        readyItems.push(item);
      }
    }

    // Penyimpanan per batch dengan fallback per baris.
    for (let start = 0; start < readyItems.length; start += BATCH_SIZE) {
      const batch = readyItems.slice(start, start + BATCH_SIZE);

      try {
        laporanBaru += await processBatch(batch, rwMap);

        berhasilDisimpan += batch.reduce(
          (total, item) => total + item.sourceRows.length,
          0,
        );
      } catch (batchError) {
        console.error(
          "[PSN SYNC] Batch gagal:",
          batchError.code || "BATCH_ERROR",
        );

        for (const item of batch) {
          try {
            laporanBaru += await processBatch([item], rwMap);
            berhasilDisimpan += item.sourceRows.length;
          } catch (rowError) {
            console.error(
              "[PSN SYNC] Baris gagal:",
              rowError.code || "ROW_ERROR",
            );

            tambahError(item.sourceRows, "Data gagal disimpan ke database.");
          }
        }
      }
    }

    const success = gagalDisimpan === 0;

    // Satu riwayat aktivitas untuk satu proses sinkronisasi.
    await catatAktivitasPsn({
      req,
      aktivitas,
      keterangan:
        `Sinkronisasi Google Sheets selesai. ` +
        `Dibaca: ${rows.length}, berhasil diproses: ${berhasilDisimpan}, ` +
        `laporan baru: ${laporanBaru}, gagal: ${gagalDisimpan}, ` +
        `dilewati: ${dilewati}.`,
      status: success ? STATUS_AKTIVITAS.BERHASIL : STATUS_AKTIVITAS.GAGAL,
    });

    console.log("[PSN SYNC]", {
      durasi_ms: Date.now() - startedAt,
      total_dibaca: rows.length,
      berhasil: berhasilDisimpan,
      laporan_baru: laporanBaru,
      gagal: gagalDisimpan,
      dilewati,
    });

    return res.json({
      success,
      message: success
        ? "Sinkronisasi Google Sheets berhasil."
        : "Sinkronisasi selesai dengan beberapa data gagal diproses.",
      data: {
        total_dibaca: rows.length,
        berhasil_disimpan: berhasilDisimpan,
        laporan_baru: laporanBaru,
        gagal_disimpan: gagalDisimpan,
        dilewati,
        jumlah_batch: Math.ceil(readyItems.length / BATCH_SIZE),
        ukuran_batch: BATCH_SIZE,
        detail_error: daftarError,
      },
    });
  } catch (error) {
    console.error("[PSN SYNC]", error.code || "SYNC_ERROR");

    await catatGagalPsn(
      req,
      aktivitas,
      `Sinkronisasi mengalami kesalahan sistem. ` +
        `Berhasil diproses sebelum kesalahan: ${berhasilDisimpan}. ` +
        `Laporan baru tersimpan: ${laporanBaru}.`,
    );

    return next(error);
  }
}

// =====================================================
// VALIDASI LAPORAN PSN
// =====================================================

async function validasiLaporanPsn(req, res, next) {
  const { id } = req.params;
  const { status_validasi, catatan_validasi } = req.body || {};

  let aktivitas = "Validasi Laporan PSN";

  const statusMap = {
    disetujui: "valid",
    tidak_disetujui: "perlu_perbaikan",
    valid: "valid",
    perlu_perbaikan: "perlu_perbaikan",
  };

  try {
    if (!isValidId(id)) {
      throw createError("ID laporan tidak valid.");
    }

    const status = statusMap[cleanText(status_validasi).toLowerCase()];

    if (!["valid", "perlu_perbaikan"].includes(status)) {
      throw createError("Status validasi tidak valid.");
    }

    const catatan = cleanText(catatan_validasi);

    if (status === "perlu_perbaikan" && !catatan) {
      throw createError("Catatan wajib diisi jika laporan perlu perbaikan.");
    }

    aktivitas =
      status === "valid"
        ? "Menyetujui Laporan PSN"
        : "Menandai Laporan Perlu Perbaikan";

    const data = await transaksi(async (client) => {
      const beforeResult = await client.query(
        `
          SELECT id_laporan, kode_laporan, status_validasi
          FROM laporan_pemeriksaan
          WHERE id_laporan = $1
          FOR UPDATE
        `,
        [id],
      );

      if (!beforeResult.rowCount) {
        throw createError("Laporan tidak ditemukan.", 404);
      }

      const sebelum = beforeResult.rows[0];

      const result = await client.query(
        `
          UPDATE laporan_pemeriksaan
          SET status_validasi = $1,
              catatan_validasi = $2,
              updated_at = NOW()
          WHERE id_laporan = $3
          RETURNING id_laporan, kode_laporan,
                    status_validasi, catatan_validasi
        `,
        [status, catatan || null, id],
      );

      const sesudah = result.rows[0];

      if (!sesudah) {
        throw new Error("Validasi laporan gagal disimpan.");
      }

      await catatAktivitasPsn({
        req,
        aktivitas,
        keterangan:
          `Memvalidasi laporan ${sesudah.kode_laporan || id}. ` +
          `Status sebelumnya: ${sebelum.status_validasi || "-"}. ` +
          `Status sekarang: ${sesudah.status_validasi}.`,
        idReferensi: id,
        client,
      });

      return sesudah;
    });

    return res.json({
      success: true,
      message:
        status === "valid"
          ? "Laporan berhasil disetujui."
          : "Laporan berhasil ditandai perlu perbaikan.",
      data,
    });
  } catch (error) {
    return handleError(req, res, next, error, aktivitas, id);
  }
}

// =====================================================
// PERBAIKAN DATA LAPORAN PSN
// =====================================================

async function perbaikanDataLaporanPsn(req, res, next) {
  const { id } = req.params;
  const data = req.body || {};
  const aktivitas = "Memperbaiki Data Laporan PSN";

  try {
    if (!isValidId(id)) {
      throw createError("ID laporan tidak valid.");
    }

    if (!cleanText(data.tanggal_pelaksanaan)) {
      throw createError("Tanggal pelaksanaan PSN wajib diisi.");
    }

    if (!cleanText(data.nama_koordinator_jumantik)) {
      throw createError("Nama koordinator Jumantik wajib diisi.");
    }

    const idPengguna = req.user?.id_pengguna;

    if (!isValidId(idPengguna)) {
      throw createError(
        "Identitas pengguna tidak valid. Silakan login kembali.",
        401,
      );
    }

    const nomorRw = parseNomorRw(data.wilayah_rw);

    if (!nomorRw) {
      throw createError("Wilayah RW tidak valid.");
    }

    const dataPerbaikan = {
      tanggal_pelaksanaan: cleanText(data.tanggal_pelaksanaan),
      nama_koordinator: cleanText(data.nama_koordinator_jumantik),
      no_hp_koordinator: nullableText(data.nomor_hp),
      dokumentasi_kegiatan: nullableText(data.dokumentasi_kegiatan),
      kendala_lapangan: nullableText(data.kendala_lapangan),
    };

    // Validasi seluruh field angka.
    for (const field of FIELD_ANGKA) {
      const value = data[field];
      const number = value === "" || value == null ? 0 : Number(value);

      if (!Number.isInteger(number) || number < 0 || number > 2147483647) {
        throw createError(
          `${field} harus berupa bilangan bulat tidak negatif dalam batas integer database.`,
        );
      }

      dataPerbaikan[field] = number;
    }

    dataPerbaikan.jumlah_dikunjungi_seluruhnya = FIELD_LOKASI.reduce(
      (total, field) => total + dataPerbaikan[field],
      0,
    );

    dataPerbaikan.jumlah_jentik_seluruhnya = FIELD_JENTIK.reduce(
      (total, field) => total + dataPerbaikan[field],
      0,
    );

    if (
      dataPerbaikan.jumlah_dikunjungi_seluruhnya > 2147483647 ||
      dataPerbaikan.jumlah_jentik_seluruhnya > 2147483647
    ) {
      throw createError("Jumlah keseluruhan melebihi batas integer database.");
    }

    const result = await transaksi(async (client) => {
      // Mengunci laporan agar tidak diperbarui secara bersamaan.
      const laporanResult = await client.query(
        `
          SELECT *
          FROM laporan_pemeriksaan
          WHERE id_laporan = $1
          FOR UPDATE
        `,
        [id],
      );

      if (!laporanResult.rowCount) {
        throw createError("Laporan tidak ditemukan.", 404);
      }

      const rwResult = await client.query(
        `
          SELECT id_wilayah_rw, nomor_rw
          FROM wilayah_rw
          WHERE nomor_rw = $1
          LIMIT 1
        `,
        [nomorRw],
      );

      if (!rwResult.rowCount) {
        throw createError(`Data RW ${nomorRw} tidak ditemukan.`);
      }

      dataPerbaikan.id_wilayah_rw = rwResult.rows[0].id_wilayah_rw;

      const dataSebelum = laporanResult.rows[0];
      const columns = Object.keys(dataPerbaikan);
      const values = Object.values(dataPerbaikan);

      const setClause = columns
        .map((column, index) => `${column} = $${index + 1}`)
        .join(", ");

      const updateResult = await client.query(
        `
          UPDATE laporan_pemeriksaan
          SET ${setClause}, updated_at = NOW()
          WHERE id_laporan = $${columns.length + 1}
          RETURNING *
        `,
        [...values, id],
      );

      if (updateResult.rowCount !== 1 || !updateResult.rows[0]) {
        throw new Error("Data laporan gagal diperbarui.");
      }

      const dataSesudah = updateResult.rows[0];

      // Riwayat perbaikan lama tetap dipertahankan.
      const riwayatResult = await client.query(
        `
          INSERT INTO riwayat_perbaikan_laporan (
            id_laporan, data_sebelum, data_sesudah, diperbaiki_oleh
          )
          VALUES ($1, $2::jsonb, $3::jsonb, $4)
          RETURNING id_perbaikan, id_laporan,
                    diperbaiki_oleh, created_at
        `,
        [
          id,
          JSON.stringify(dataSebelum),
          JSON.stringify(dataSesudah),
          idPengguna,
        ],
      );

      // Menghitung field yang benar-benar berubah.
      const perubahan = columns.filter(
        (field) =>
          String(dataSebelum[field] ?? "") !== String(dataSesudah[field] ?? ""),
      );

      // Riwayat aktivitas umum dipisahkan dari riwayat perbaikan.
      await catatAktivitasPsn({
        req,
        aktivitas,
        keterangan:
          `Memperbaiki laporan ${dataSesudah.kode_laporan || id} ` +
          `untuk ${formatRw(nomorRw)}. ` +
          `Jumlah field yang berubah: ${perubahan.length}. ` +
          `ID perbaikan: ${riwayatResult.rows[0].id_perbaikan}.`,
        idReferensi: id,
        client,
      });

      return {
        ...riwayatResult.rows[0],
        data_perbaikan: {
          ...dataPerbaikan,
          wilayah_rw: formatRw(nomorRw),
          ...dataSesudah,
        },
      };
    });

    return res.json({
      success: true,
      message: "Perbaikan data laporan berhasil disimpan.",
      data: result,
    });
  } catch (error) {
    return handleError(req, res, next, error, aktivitas, id);
  }
}

// =====================================================
// HELPER TANGGAL DAN PERIODE PUBLIK
// =====================================================

function tanggalPublik(value) {
  if (value === null || value === undefined || value === "") return null;

  if (value instanceof Date) return getTimestampDateKey(value);

  const text = cleanText(value)
    .toLowerCase()
    .replace(
      /^(senin|selasa|rabu|kamis|jumat|jum'at|sabtu|minggu|ahad)[,\s]+/i,
      "",
    );

  const iso = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:$|[ t])/);

  const numeric = text.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:$|\s)/);

  const written = text.match(/^(\d{1,2})\s+([a-z]+)\s+(\d{4})$/);

  let year, month, day;

  if (iso) {
    [, year, month, day] = iso.map(Number);
  } else if (numeric) {
    const first = Number(numeric[1]);
    const second = Number(numeric[2]);

    year = Number(numeric[3]);
    day = first > 12 ? first : second;
    month = first > 12 ? second : first;
  } else if (written) {
    day = Number(written[1]);
    month = DAFTAR_BULAN[written[2]];
    year = Number(written[3]);
  } else {
    return null;
  }

  return (
    validCalendarDate(year, month, day)?.toISOString().slice(0, 10) ?? null
  );
}

function tambahHariPublik(tanggal, jumlahHari) {
  const date = new Date(`${tanggal}T00:00:00Z`);

  date.setUTCDate(date.getUTCDate() + jumlahHari);

  return date.toISOString().slice(0, 10);
}

function getHariPublik(tanggal) {
  return new Date(`${tanggal}T00:00:00Z`).getUTCDay();
}

function getPeriodeAktifPublik(now = new Date()) {
  const hariIni = getTimestampDateKey(now);
  const mulai = tambahHariPublik(hariIni, -((getHariPublik(hariIni) + 2) % 7));

  return {
    mulai,
    akhir: tambahHariPublik(mulai, 6),
    hari_ini: hariIni,
  };
}

function getPeriodeLaporanPublik(tanggal) {
  const tanggalValid = tanggalPublik(tanggal);

  if (!tanggalValid) return null;

  const hari = getHariPublik(tanggalValid);

  // Pemeriksaan Kamis masuk periode Jumat berikutnya.
  return hari === 4
    ? tambahHariPublik(tanggalValid, 1)
    : tambahHariPublik(tanggalValid, -((hari + 2) % 7));
}

// =====================================================
// HELPER PERHITUNGAN ABJ PUBLIK
// =====================================================

function angkaPublik(value) {
  if (value == null || cleanText(value) === "") return null;

  const number = Number(value);

  return Number.isFinite(number) && number >= 0 ? number : null;
}

function abjPublik(value) {
  const number = angkaPublik(value);

  return number !== null && number <= 100 ? number : null;
}

function getStatusZonaPublik(abj) {
  const nilai = abjPublik(abj);

  if (nilai === null) return "kosong";
  if (nilai >= 98) return "aman";
  if (nilai >= TARGET_ABJ) return "waspada";

  return "rawan";
}

function hitungAbjPublik(laporan) {
  if (!Array.isArray(laporan) || !laporan.length) return null;

  if (laporan.length === 1) {
    return abjPublik(laporan[0].abj_persen);
  }

  let totalBobot = 0;
  let totalAbjTertimbang = 0;
  let totalAbj = 0;
  let jumlahBobotValid = 0;

  for (const item of laporan) {
    const abj = abjPublik(item.abj_persen);
    const bobot = angkaPublik(item.jumlah_dikunjungi_seluruhnya);

    if (abj === null) return null;

    totalAbj += abj;

    if (bobot !== null && bobot > 0) {
      totalBobot += bobot;
      totalAbjTertimbang += abj * bobot;
      jumlahBobotValid++;
    }
  }

  // Semua laporan memiliki bobot.
  if (jumlahBobotValid === laporan.length) {
    return totalAbjTertimbang / totalBobot;
  }

  // Seluruh laporan tidak memiliki bobot.
  if (totalBobot === 0) {
    return totalAbj / laporan.length;
  }

  // Sebagian laporan tidak memiliki bobot.
  return null;
}

function inisialisasiField(fields) {
  return Object.fromEntries(fields.map((field) => [field, null]));
}

function akumulasiField(target, source, fields) {
  for (const field of fields) {
    const value = angkaPublik(source[field]);

    if (value !== null) {
      target[field] = (target[field] ?? 0) + value;
    }
  }
}

function dataAbj(row) {
  return {
    abj_persen: row.abj_persen,
    jumlah_dikunjungi_seluruhnya: row.jumlah_dikunjungi_seluruhnya,
  };
}

// =====================================================
// QUERY LAPORAN VALID PUBLIK
// =====================================================

async function getLaporanValidPublik(fields) {
  const result = await pool.query(
    `
      SELECT
        lp.id_laporan,
        rw.nomor_rw,
        lp.tanggal_pelaksanaan,
        lp.abj_persen,
        ${fields.map((field) => `lp.${field}`).join(", ")}
      FROM laporan_pemeriksaan lp
      INNER JOIN wilayah_rw rw
        ON rw.id_wilayah_rw = lp.id_wilayah_rw
      WHERE lp.status_validasi = $1
      ORDER BY rw.nomor_rw ASC, lp.id_laporan ASC
    `,
    ["valid"],
  );

  return result.rows;
}

// =====================================================
// GET PEMANTAUAN PSN PUBLIK
// =====================================================

async function getPemantauanPublik(req, res, next) {
  noCache(res);

  try {
    const periodeAktif = getPeriodeAktifPublik();
    const periodeRequest = req.query.periode ?? periodeAktif.mulai;

    if (
      typeof periodeRequest !== "string" ||
      !/^\d{4}-\d{2}-\d{2}$/.test(periodeRequest)
    ) {
      return sendError(res, 400, "Format periode harus YYYY-MM-DD.");
    }

    const mulai = tanggalPublik(periodeRequest);

    if (!mulai || mulai !== periodeRequest) {
      return sendError(res, 400, "Tanggal periode tidak valid.");
    }

    if (getHariPublik(mulai) !== 5) {
      return sendError(res, 400, "Periode harus dimulai pada hari Jumat.");
    }

    if (mulai > periodeAktif.mulai) {
      return sendError(res, 400, "Periode tersebut belum dimulai.");
    }

    const akhir = tambahHariPublik(mulai, 6);
    const rows = await getLaporanValidPublik(FIELD_PEMANTAUAN);
    const groups = new Map();

    for (const row of rows) {
      const tanggal = tanggalPublik(row.tanggal_pelaksanaan);
      const nomorRw = parseNomorRw(row.nomor_rw);

      if (
        !tanggal ||
        !nomorRw ||
        tanggal > periodeAktif.hari_ini ||
        getPeriodeLaporanPublik(tanggal) !== mulai
      ) {
        continue;
      }

      const rw = String(nomorRw);

      if (!groups.has(rw)) {
        groups.set(rw, {
          rw,
          nomor_rw: nomorRw,
          wilayah_rw: formatRw(nomorRw),
          tanggal_pelaksanaan: tanggal,
          jumlah_laporan: 0,
          ...inisialisasiField(FIELD_PEMANTAUAN),
          daftarLaporan: [],
        });
      }

      const group = groups.get(rw);

      group.jumlah_laporan++;

      if (tanggal > group.tanggal_pelaksanaan) {
        group.tanggal_pelaksanaan = tanggal;
      }

      akumulasiField(group, row, FIELD_PEMANTAUAN);

      group.daftarLaporan.push(dataAbj(row));
    }

    const data = Array.from(groups.values())
      .map(({ daftarLaporan, ...item }) => {
        const abj = hitungAbjPublik(daftarLaporan);

        return {
          ...item,
          abj_persen: abj,
          status_zona: getStatusZonaPublik(abj),
          status_validasi: "valid",
          periode_mulai: mulai,
          periode_akhir: akhir,
        };
      })
      .sort((a, b) => a.nomor_rw - b.nomor_rw);

    return res.json({
      success: true,
      message: "Data pemantauan PSN berhasil diambil.",
      periode: {
        mulai,
        akhir,
        aktif: periodeAktif.mulai,
      },
      total: data.length,
      data,
    });
  } catch (error) {
    return next(error);
  }
}

// =====================================================
// GET PERKEMBANGAN ABJ PUBLIK
// =====================================================

async function getPerkembanganPublik(req, res, next) {
  noCache(res);

  try {
    const periodeAktif = getPeriodeAktifPublik();
    const rwParam = req.query.rw;

    let filterRw = null;

    if (rwParam !== undefined) {
      if (typeof rwParam !== "string") {
        return sendError(res, 400, "Parameter RW tidak valid.");
      }

      const value = rwParam.trim().toLowerCase();

      if (value !== "all") {
        if (!/^\d{1,2}$/.test(value)) {
          return sendError(res, 400, "Format nomor RW tidak valid.");
        }

        const nomor = Number(value);

        if (nomor < 1 || nomor > TOTAL_RW) {
          return sendError(res, 400, "Nomor RW harus antara 01 sampai 19.");
        }

        filterRw = nomor;
      }
    }

    const jumlahRwTarget = filterRw === null ? TOTAL_RW : 1;

    const labelWilayah = filterRw === null ? "Seluruh RW" : formatRw(filterRw);

    const rows = await getLaporanValidPublik(FIELD_PERKEMBANGAN);
    const periods = new Map();

    // Mengelompokkan laporan berdasarkan periode dan RW.
    for (const row of rows) {
      const nomorRw = parseNomorRw(row.nomor_rw);
      const tanggal = tanggalPublik(row.tanggal_pelaksanaan);

      if (
        !nomorRw ||
        nomorRw > TOTAL_RW ||
        (filterRw !== null && nomorRw !== filterRw) ||
        !tanggal ||
        tanggal > periodeAktif.hari_ini
      ) {
        continue;
      }

      const mulai = getPeriodeLaporanPublik(tanggal);

      if (!mulai || mulai > periodeAktif.mulai) continue;

      if (!periods.has(mulai)) {
        periods.set(mulai, {
          periode_mulai: mulai,
          periode_akhir: tambahHariPublik(mulai, 6),
          jumlah_laporan_valid: 0,
          ...inisialisasiField(FIELD_PERKEMBANGAN),
          daftarRw: new Map(),
        });
      }

      const period = periods.get(mulai);

      period.jumlah_laporan_valid++;

      akumulasiField(period, row, FIELD_PERKEMBANGAN);

      if (!period.daftarRw.has(nomorRw)) {
        period.daftarRw.set(nomorRw, []);
      }

      period.daftarRw.get(nomorRw).push(dataAbj(row));
    }

    // Menghitung rata-rata ABJ setiap periode.
    const data = Array.from(periods.values())
      .map(({ daftarRw, ...item }) => {
        const daftarAbj = Array.from(daftarRw.values())
          .map((laporan) => abjPublik(hitungAbjPublik(laporan)))
          .filter((abj) => abj !== null);

        const jumlahRwValid = daftarAbj.length;

        const rataRataAbj = jumlahRwValid
          ? daftarAbj.reduce((total, abj) => total + abj, 0) / jumlahRwValid
          : null;

        const statusTarget =
          rataRataAbj === null
            ? "kosong"
            : rataRataAbj >= TARGET_ABJ
              ? "tercapai"
              : "belum_tercapai";

        return {
          ...item,
          nomor_rw:
            filterRw === null ? null : String(filterRw).padStart(2, "0"),

          wilayah: labelWilayah,
          rata_rata_abj: rataRataAbj,
          target_abj: TARGET_ABJ,
          jumlah_rw_valid: jumlahRwValid,
          jumlah_rw_melapor: daftarRw.size,
          jumlah_rw_target: jumlahRwTarget,
          cakupan_lengkap: jumlahRwValid === jumlahRwTarget,
          status_target: statusTarget,
          periode_aktif: item.periode_mulai === periodeAktif.mulai,
        };
      })
      .sort((a, b) => a.periode_mulai.localeCompare(b.periode_mulai));

    return res.json({
      success: true,
      message: "Data perkembangan ABJ berhasil diambil.",
      filter: {
        rw: filterRw === null ? "all" : String(filterRw).padStart(2, "0"),

        wilayah: labelWilayah,
        jumlah_rw_target: jumlahRwTarget,
      },
      periode_aktif: {
        mulai: periodeAktif.mulai,
        akhir: periodeAktif.akhir,
      },
      target_abj: TARGET_ABJ,
      total: data.length,
      data,
    });
  } catch (error) {
    return next(error);
  }
}

// =====================================================
// EXPORT CONTROLLER
// =====================================================

module.exports = {
  tanggalPublik,
  getPeriodeLaporanPublik,
  hitungAbjPublik,
  getStatusZonaPublik,
  tambahHariPublik,
  getPemantauanPublik,
  getPerkembanganPublik,
  getLaporanPsn,
  syncLaporanPsn,
  validasiLaporanPsn,
  perbaikanDataLaporanPsn,
};
