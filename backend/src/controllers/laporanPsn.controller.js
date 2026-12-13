const crypto = require("crypto");
const { pool } = require("../config/database");
const { getSheetData } = require("../config/googleSheets");

const COLUMN_COUNT = 27;
const BATCH_SIZE = 50;
const KODE_LOCK_ID = 20261205;

const TIME_ZONE = "Asia/Jakarta";

// ======================================================
// HELPER: PARSING DATA
// ======================================================

function parseCount(value) {
  if (value === null || value === undefined || value === "") {
    return 0;
  }

  const cleanedValue = String(value)
    .trim()
    .replace(/\s+/g, "")
    .replace(/rt|orang/gi, "")
    .replace(/[^\d]/g, "");

  const result = Number(cleanedValue);

  return Number.isFinite(result) ? result : 0;
}

function parsePercentage(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  let cleaned = String(value).trim().replace(/%/g, "").replace(/\s/g, "");

  if (cleaned.includes(",")) {
    cleaned = cleaned.replace(/\./g, "").replace(",", ".");
  }

  const number = Number(cleaned);

  if (!Number.isFinite(number) || number < 0 || number > 100) {
    return null;
  }

  return Number(number.toFixed(2));
}

// ======================================================
// HELPER: PARSING TIMESTAMP
// Timestamp tanpa timezone dianggap sebagai waktu Jakarta.
// ======================================================

function buildTimestamp(year, month, day, hour, minute, second) {
  if (
    !Number.isInteger(year) ||
    year < 2000 ||
    year > 2100 ||
    !Number.isInteger(month) ||
    month < 1 ||
    month > 12 ||
    !Number.isInteger(day) ||
    day < 1 ||
    day > 31 ||
    !Number.isInteger(hour) ||
    hour < 0 ||
    hour > 23 ||
    !Number.isInteger(minute) ||
    minute < 0 ||
    minute > 59 ||
    !Number.isInteger(second) ||
    second < 0 ||
    second > 59
  ) {
    return null;
  }

  // Validasi kalender menggunakan UTC.
  const calendarDate = new Date(Date.UTC(year, month - 1, day));

  if (
    calendarDate.getUTCFullYear() !== year ||
    calendarDate.getUTCMonth() !== month - 1 ||
    calendarDate.getUTCDate() !== day
  ) {
    return null;
  }

  // Jakarta menggunakan UTC+7.
  // Konversi waktu lokal Jakarta menjadi waktu UTC.
  const date = new Date(
    Date.UTC(year, month - 1, day, hour - 7, minute, second),
  );

  return Number.isNaN(date.getTime()) ? null : date;
}

function parseTimestamp(value) {
  if (!value) return null;

  const timestamp = String(value).trim();

  if (!timestamp) return null;

  // Format ISO dengan timezone, misalnya:
  // 2026-12-11T15:25:33+07:00
  // 2026-12-11T08:25:33.000Z
  if (/^\d{4}-\d{2}-\d{2}T/.test(timestamp)) {
    const date = new Date(timestamp);

    return Number.isNaN(date.getTime()) ? null : date;
  }

  // Format YYYY-MM-DD HH:mm:ss
  const isoMatch = timestamp.match(
    /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/,
  );

  if (isoMatch) {
    return buildTimestamp(
      Number(isoMatch[1]),
      Number(isoMatch[2]),
      Number(isoMatch[3]),
      Number(isoMatch[4] || 0),
      Number(isoMatch[5] || 0),
      Number(isoMatch[6] || 0),
    );
  }

  // Format MM/DD/YYYY atau DD/MM/YYYY dengan waktu.
  // Contoh: 11/12/2026 15:25:33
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

  let day;
  let month;

  if (first > 12) {
    day = first;
    month = second;
  } else {
    // Timestamp Google Sheets pada contoh menggunakan MM/DD/YYYY.
    month = first;
    day = second;
  }

  if (meridiem === "PM" && hour < 12) {
    hour += 12;
  } else if (meridiem === "AM" && hour === 12) {
    hour = 0;
  }

  return buildTimestamp(year, month, day, hour, minute, secondValue);
}

// ======================================================
// HELPER: TANGGAL BERDASARKAN TIMESTAMP
// ======================================================

function getTimestampDateKey(value) {
  if (!value) return null;

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return null;
  }

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const get = (type) => parts.find((part) => part.type === type)?.value;

  return `${get("year")}-${get("month")}-${get("day")}`;
}

// ======================================================
// HELPER: DATA WILAYAH DAN IDENTITAS
// ======================================================

function parseNomorRw(value) {
  const match = String(value || "").match(/\d+/);

  if (!match) return null;

  const nomor = Number(match[0]);

  return Number.isInteger(nomor) && nomor >= 1 && nomor <= 99 ? nomor : null;
}

function isEmptyRow(row) {
  return !row.some((value) => String(value ?? "").trim() !== "");
}

function createSourceId(timestampValue, row) {
  const identity = timestampValue
    ? `timestamp:${String(timestampValue).trim()}`
    : `row:${JSON.stringify(row)}`;

  return crypto.createHash("sha256").update(identity).digest("hex");
}

// ======================================================
// HELPER: FORMAT KODE LAPORAN
// Format: PSN-TAHUN-BULANTANGGAL-NOMOR URUT
// Berdasarkan timestamp formulir.
// ======================================================

function formatKodeLaporan(tanggal, nomorUrut) {
  const [tahun, bulan, hari] = tanggal.split("-");

  const urutan = String(nomorUrut).padStart(3, "0");

  return `PSN-${tahun}-${bulan}${hari}-${urutan}`;
}

// ======================================================
// HELPER: MEMBUAT NOMOR URUT KODE LAPORAN
// ======================================================

async function assignKodeLaporan(client, items) {
  await client.query("SELECT pg_advisory_xact_lock($1::bigint)", [
    KODE_LOCK_ID,
  ]);

  const tanggalList = [
    ...new Set(
      items
        .map((item) => getTimestampDateKey(item.data.timestamp_form))
        .filter(Boolean),
    ),
  ];

  if (tanggalList.length === 0) {
    return items.map(() => null);
  }

  const existingResult = await client.query(
    `
      SELECT
        id_sheet,
        kode_laporan,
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

  for (const row of existingResult.rows) {
    const tanggal = row.tanggal_key;

    if (!tanggal) continue;

    const [tahun, bulan, hari] = tanggal.split("-");

    const prefix = `PSN-${tahun}-${bulan}${hari}-`;

    const match = String(row.kode_laporan || "").match(
      /^PSN-(\d{4})-(\d{4})-(\d+)$/,
    );

    if (match && row.kode_laporan.startsWith(prefix)) {
      const nomor = Number(match[3]);

      maxUrutan.set(tanggal, Math.max(maxUrutan.get(tanggal) || 0, nomor));

      existingCodes.set(`${row.id_sheet}-${tanggal}`, row.kode_laporan);
    }
  }

  return items.map((item) => {
    const tanggal = getTimestampDateKey(item.data.timestamp_form);

    const idSheet = item.idSheet;
    const existingKey = `${idSheet}-${tanggal}`;

    // Pertahankan kode lama untuk laporan yang sama.
    if (existingCodes.has(existingKey)) {
      return existingCodes.get(existingKey);
    }

    const nomorBaru = (maxUrutan.get(tanggal) || 0) + 1;

    maxUrutan.set(tanggal, nomorBaru);

    return formatKodeLaporan(tanggal, nomorBaru);
  });
}

// ======================================================
// HELPER: FORMAT PERSENTASE
// ======================================================

function formatPersentaseIndonesia(value) {
  if (value === null || value === undefined || value === "") {
    return "";
  }

  let cleanedValue = String(value)
    .trim()
    .toLowerCase()
    .replace(/persen|petsen/gi, "")
    .replace(/[%℅]/g, "")
    .replace(/\s+/g, "")
    .replace(/'/g, ".");

  cleanedValue = cleanedValue.replace(",", ".");

  if (!/^\d+(\.\d+)?$/.test(cleanedValue)) {
    return String(value);
  }

  return `${cleanedValue.replace(".", ",")}%`;
}

// ======================================================
// HELPER: MEMETAKAN BARIS GOOGLE SHEETS
// ======================================================

function mapSheetRow(row, headers) {
  const values = Array.from(
    { length: COLUMN_COUNT },
    (_, index) => row[index] ?? "",
  );

  const rawData = headers.map((header, index) => ({
    header: header || `Kolom ${index + 1}`,
    value: values[index],
  }));

  const timestamp = parseTimestamp(values[0]);

  // Tanggal pelaksanaan disimpan sebagai teks asli.
  // Tidak diparsing dan tidak dikoreksi.
  const tanggalPelaksanaan = String(values[3] ?? "");

  const nomorRw = parseNomorRw(values[4]);

  const sourceId = createSourceId(values[0], values);

  return {
    id_respons_sumber: sourceId,
    kode_laporan: null,

    timestamp_sumber: timestamp,
    timestamp_form: timestamp,

    tanggal_pelaksanaan: tanggalPelaksanaan,

    nomor_rw: nomorRw,

    nama_koordinator: String(values[1] || "").trim(),
    no_hp_koordinator: String(values[2] || "").trim(),

    jumlah_rt_diperiksa: parseCount(values[5]),
    jumlah_jumantik_melapor: parseCount(values[6]),

    jumlah_rumah_tangga_dikunjungi: parseCount(values[7]),
    jumlah_jentik_rumah_tangga: parseCount(values[8]),

    jumlah_perkantoran_dikunjungi: parseCount(values[9]),
    jumlah_jentik_perkantoran: parseCount(values[10]),

    jumlah_pendidikan_dikunjungi: parseCount(values[11]),
    jumlah_jentik_pendidikan: parseCount(values[12]),

    jumlah_tempat_umum_dikunjungi: parseCount(values[13]),
    jumlah_jentik_tempat_umum: parseCount(values[14]),

    jumlah_tempat_olahraga_dikunjungi: parseCount(values[15]),
    jumlah_jentik_tempat_olahraga: parseCount(values[16]),

    jumlah_tpm_dikunjungi: parseCount(values[17]),
    jumlah_jentik_tpm: parseCount(values[18]),

    jumlah_kesehatan_dikunjungi: parseCount(values[19]),
    jumlah_jentik_kesehatan: parseCount(values[20]),

    jumlah_dikunjungi_seluruhnya: parseCount(values[21]),
    jumlah_jentik_seluruhnya: parseCount(values[22]),

    jumlah_kontainer_diperiksa: parseCount(values[23]),
    abj_persen: parsePercentage(values[24]),

    dokumentasi_kegiatan: String(values[25] || "").trim() || null,
    kendala_lapangan: String(values[26] || "").trim() || null,

    total_lokasi_positif: null,
    data_mentah: rawData,
  };
}

// ======================================================
// GET LAPORAN DARI DATABASE
// ======================================================

async function getLaporanPsn(req, res, next) {
  try {
    const result = await pool.query(`
      SELECT
        lp.id_laporan,
        lp.kode_laporan,
        lp.id_sheet,
        lp.id_wilayah_rw,

        lp.nama_koordinator,
        lp.no_hp_koordinator,

        lp.timestamp_form,
        lp.tanggal_pelaksanaan,

        lp.jumlah_rt_diperiksa,
        lp.jumlah_jumantik_melapor,

        lp.jumlah_rumah_tangga_dikunjungi,
        lp.jumlah_jentik_rumah_tangga,

        lp.jumlah_perkantoran_dikunjungi,
        lp.jumlah_jentik_perkantoran,

        lp.jumlah_pendidikan_dikunjungi,
        lp.jumlah_jentik_pendidikan,

        lp.jumlah_tempat_umum_dikunjungi,
        lp.jumlah_jentik_tempat_umum,

        lp.jumlah_tempat_olahraga_dikunjungi,
        lp.jumlah_jentik_tempat_olahraga,

        lp.jumlah_tpm_dikunjungi,
        lp.jumlah_jentik_tpm,

        lp.jumlah_kesehatan_dikunjungi,
        lp.jumlah_jentik_kesehatan,

        lp.jumlah_dikunjungi_seluruhnya,
        lp.jumlah_jentik_seluruhnya,
        lp.jumlah_kontainer_diperiksa,

        lp.total_lokasi_positif,
        lp.abj_persen,

        lp.dokumentasi_kegiatan,
        lp.kendala_lapangan,

        lp.status_validasi,
        lp.catatan_validasi,

        lp.created_at,
        lps.data_mentah

      FROM laporan_pemeriksaan lp

      JOIN laporan_psn_sheet lps
        ON lp.id_sheet = lps.id_sheet

      ORDER BY
        lp.timestamp_form DESC NULLS LAST,
        lp.id_laporan DESC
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

// ======================================================
// SQL: UPSERT DATA GOOGLE SHEETS
// ======================================================

const UPSERT_SHEET_BATCH_SQL = `
  INSERT INTO laporan_psn_sheet (
    id_respons_sumber,
    timestamp_sumber,
    data_mentah,
    status_sinkronisasi,
    pesan_error,
    disinkronkan_at,
    updated_at
  )
  SELECT
    x.id_respons_sumber,
    x.timestamp_sumber,
    x.data_mentah,
    'berhasil',
    NULL,
    NOW(),
    NOW()

  FROM jsonb_to_recordset($1::jsonb) AS x(
    id_respons_sumber text,
    timestamp_sumber timestamptz,
    data_mentah jsonb
  )

  ON CONFLICT (id_respons_sumber)
  DO UPDATE SET
    timestamp_sumber = EXCLUDED.timestamp_sumber,
    data_mentah = EXCLUDED.data_mentah,
    status_sinkronisasi = 'berhasil',
    pesan_error = NULL,
    disinkronkan_at = NOW(),
    updated_at = NOW()

  RETURNING id_sheet, id_respons_sumber
`;

// ======================================================
// SQL: UPSERT DATA LAPORAN PEMERIKSAAN
// ======================================================

const UPSERT_REPORT_BATCH_SQL = `
  INSERT INTO laporan_pemeriksaan (
    kode_laporan,
    id_sheet,
    id_wilayah_rw,
    nama_koordinator,
    no_hp_koordinator,
    timestamp_form,
    tanggal_pelaksanaan,

    jumlah_rt_diperiksa,
    jumlah_jumantik_melapor,

    jumlah_rumah_tangga_dikunjungi,
    jumlah_jentik_rumah_tangga,

    jumlah_perkantoran_dikunjungi,
    jumlah_jentik_perkantoran,

    jumlah_pendidikan_dikunjungi,
    jumlah_jentik_pendidikan,

    jumlah_tempat_umum_dikunjungi,
    jumlah_jentik_tempat_umum,

    jumlah_tempat_olahraga_dikunjungi,
    jumlah_jentik_tempat_olahraga,

    jumlah_tpm_dikunjungi,
    jumlah_jentik_tpm,

    jumlah_kesehatan_dikunjungi,
    jumlah_jentik_kesehatan,

    jumlah_dikunjungi_seluruhnya,
    jumlah_jentik_seluruhnya,

    jumlah_kontainer_diperiksa,
    total_lokasi_positif,
    abj_persen,

    dokumentasi_kegiatan,
    kendala_lapangan
  )

  SELECT
    x.kode_laporan,
    x.id_sheet,
    x.id_wilayah_rw,
    x.nama_koordinator,
    x.no_hp_koordinator,
    x.timestamp_form,
    x.tanggal_pelaksanaan,

    x.jumlah_rt_diperiksa,
    x.jumlah_jumantik_melapor,

    x.jumlah_rumah_tangga_dikunjungi,
    x.jumlah_jentik_rumah_tangga,

    x.jumlah_perkantoran_dikunjungi,
    x.jumlah_jentik_perkantoran,

    x.jumlah_pendidikan_dikunjungi,
    x.jumlah_jentik_pendidikan,

    x.jumlah_tempat_umum_dikunjungi,
    x.jumlah_jentik_tempat_umum,

    x.jumlah_tempat_olahraga_dikunjungi,
    x.jumlah_jentik_tempat_olahraga,

    x.jumlah_tpm_dikunjungi,
    x.jumlah_jentik_tpm,

    x.jumlah_kesehatan_dikunjungi,
    x.jumlah_jentik_kesehatan,

    x.jumlah_dikunjungi_seluruhnya,
    x.jumlah_jentik_seluruhnya,

    x.jumlah_kontainer_diperiksa,
    x.total_lokasi_positif,
    x.abj_persen,

    x.dokumentasi_kegiatan,
    x.kendala_lapangan

  FROM jsonb_to_recordset($1::jsonb) AS x(
    kode_laporan text,
    id_sheet bigint,
    id_wilayah_rw bigint,
    nama_koordinator text,
    no_hp_koordinator text,
    timestamp_form timestamptz,
    tanggal_pelaksanaan text,

    jumlah_rt_diperiksa integer,
    jumlah_jumantik_melapor integer,

    jumlah_rumah_tangga_dikunjungi integer,
    jumlah_jentik_rumah_tangga integer,

    jumlah_perkantoran_dikunjungi integer,
    jumlah_jentik_perkantoran integer,

    jumlah_pendidikan_dikunjungi integer,
    jumlah_jentik_pendidikan integer,

    jumlah_tempat_umum_dikunjungi integer,
    jumlah_jentik_tempat_umum integer,

    jumlah_tempat_olahraga_dikunjungi integer,
    jumlah_jentik_tempat_olahraga integer,

    jumlah_tpm_dikunjungi integer,
    jumlah_jentik_tpm integer,

    jumlah_kesehatan_dikunjungi integer,
    jumlah_jentik_kesehatan integer,

    jumlah_dikunjungi_seluruhnya integer,
    jumlah_jentik_seluruhnya integer,

    jumlah_kontainer_diperiksa integer,
    total_lokasi_positif integer,
    abj_persen numeric,

    dokumentasi_kegiatan text,
    kendala_lapangan text
  )

  ON CONFLICT (id_sheet)
  DO UPDATE SET
    kode_laporan = EXCLUDED.kode_laporan,
    id_wilayah_rw = EXCLUDED.id_wilayah_rw,
    nama_koordinator = EXCLUDED.nama_koordinator,
    no_hp_koordinator = EXCLUDED.no_hp_koordinator,
    timestamp_form = EXCLUDED.timestamp_form,
    tanggal_pelaksanaan = EXCLUDED.tanggal_pelaksanaan,

    jumlah_rt_diperiksa = EXCLUDED.jumlah_rt_diperiksa,
    jumlah_jumantik_melapor = EXCLUDED.jumlah_jumantik_melapor,

    jumlah_rumah_tangga_dikunjungi = EXCLUDED.jumlah_rumah_tangga_dikunjungi,
    jumlah_jentik_rumah_tangga = EXCLUDED.jumlah_jentik_rumah_tangga,

    jumlah_perkantoran_dikunjungi = EXCLUDED.jumlah_perkantoran_dikunjungi,
    jumlah_jentik_perkantoran = EXCLUDED.jumlah_jentik_perkantoran,

    jumlah_pendidikan_dikunjungi = EXCLUDED.jumlah_pendidikan_dikunjungi,
    jumlah_jentik_pendidikan = EXCLUDED.jumlah_jentik_pendidikan,

    jumlah_tempat_umum_dikunjungi = EXCLUDED.jumlah_tempat_umum_dikunjungi,
    jumlah_jentik_tempat_umum = EXCLUDED.jumlah_jentik_tempat_umum,

    jumlah_tempat_olahraga_dikunjungi = EXCLUDED.jumlah_tempat_olahraga_dikunjungi,
    jumlah_jentik_tempat_olahraga = EXCLUDED.jumlah_jentik_tempat_olahraga,

    jumlah_tpm_dikunjungi = EXCLUDED.jumlah_tpm_dikunjungi,
    jumlah_jentik_tpm = EXCLUDED.jumlah_jentik_tpm,

    jumlah_kesehatan_dikunjungi = EXCLUDED.jumlah_kesehatan_dikunjungi,
    jumlah_jentik_kesehatan = EXCLUDED.jumlah_jentik_kesehatan,

    jumlah_dikunjungi_seluruhnya = EXCLUDED.jumlah_dikunjungi_seluruhnya,
    jumlah_jentik_seluruhnya = EXCLUDED.jumlah_jentik_seluruhnya,

    jumlah_kontainer_diperiksa = EXCLUDED.jumlah_kontainer_diperiksa,
    abj_persen = EXCLUDED.abj_persen,

    dokumentasi_kegiatan = EXCLUDED.dokumentasi_kegiatan,
    kendala_lapangan = EXCLUDED.kendala_lapangan,

    updated_at = NOW()
`;

// ======================================================
// HELPER: MEMBUAT PAYLOAD LAPORAN
// ======================================================

function makeReportPayload(data, idSheet, idWilayahRw) {
  return {
    kode_laporan: data.kode_laporan,
    id_sheet: idSheet,
    id_wilayah_rw: idWilayahRw,

    nama_koordinator: data.nama_koordinator,
    no_hp_koordinator: data.no_hp_koordinator || null,

    timestamp_form: data.timestamp_form,
    tanggal_pelaksanaan: data.tanggal_pelaksanaan,

    jumlah_rt_diperiksa: data.jumlah_rt_diperiksa,
    jumlah_jumantik_melapor: data.jumlah_jumantik_melapor,

    jumlah_rumah_tangga_dikunjungi: data.jumlah_rumah_tangga_dikunjungi,

    jumlah_jentik_rumah_tangga: data.jumlah_jentik_rumah_tangga,

    jumlah_perkantoran_dikunjungi: data.jumlah_perkantoran_dikunjungi,

    jumlah_jentik_perkantoran: data.jumlah_jentik_perkantoran,

    jumlah_pendidikan_dikunjungi: data.jumlah_pendidikan_dikunjungi,

    jumlah_jentik_pendidikan: data.jumlah_jentik_pendidikan,

    jumlah_tempat_umum_dikunjungi: data.jumlah_tempat_umum_dikunjungi,

    jumlah_jentik_tempat_umum: data.jumlah_jentik_tempat_umum,

    jumlah_tempat_olahraga_dikunjungi: data.jumlah_tempat_olahraga_dikunjungi,

    jumlah_jentik_tempat_olahraga: data.jumlah_jentik_tempat_olahraga,

    jumlah_tpm_dikunjungi: data.jumlah_tpm_dikunjungi,
    jumlah_jentik_tpm: data.jumlah_jentik_tpm,

    jumlah_kesehatan_dikunjungi: data.jumlah_kesehatan_dikunjungi,

    jumlah_jentik_kesehatan: data.jumlah_jentik_kesehatan,

    jumlah_dikunjungi_seluruhnya: data.jumlah_dikunjungi_seluruhnya,

    jumlah_jentik_seluruhnya: data.jumlah_jentik_seluruhnya,

    jumlah_kontainer_diperiksa: data.jumlah_kontainer_diperiksa,

    total_lokasi_positif: data.total_lokasi_positif,
    abj_persen: data.abj_persen,

    dokumentasi_kegiatan: data.dokumentasi_kegiatan,
    kendala_lapangan: data.kendala_lapangan,
  };
}

// ======================================================
// SIMPAN SATU DATA JIKA BATCH GAGAL
// ======================================================

async function saveSingleRow(client, item, idWilayahRw) {
  await client.query("BEGIN");

  try {
    const sheetResult = await client.query(
      `
        INSERT INTO laporan_psn_sheet (
          id_respons_sumber,
          timestamp_sumber,
          data_mentah,
          status_sinkronisasi,
          pesan_error,
          disinkronkan_at,
          updated_at
        )
        VALUES ($1, $2, $3::jsonb, 'berhasil', NULL, NOW(), NOW())

        ON CONFLICT (id_respons_sumber)
        DO UPDATE SET
          timestamp_sumber = EXCLUDED.timestamp_sumber,
          data_mentah = EXCLUDED.data_mentah,
          status_sinkronisasi = 'berhasil',
          pesan_error = NULL,
          disinkronkan_at = NOW(),
          updated_at = NOW()

        RETURNING id_sheet
      `,
      [
        item.data.id_respons_sumber,
        item.data.timestamp_sumber,
        JSON.stringify(item.data.data_mentah),
      ],
    );

    const idSheet = sheetResult.rows[0].id_sheet;

    const [kodeLaporan] = await assignKodeLaporan(client, [
      {
        data: item.data,
        idSheet,
      },
    ]);

    const report = makeReportPayload(
      {
        ...item.data,
        kode_laporan: kodeLaporan,
      },
      idSheet,
      idWilayahRw,
    );

    const columns = Object.keys(report);
    const placeholders = columns.map((_, index) => `$${index + 1}`);

    const values = Object.values(report);

    const updateColumns = columns
      .filter(
        (column) => !["id_sheet", "total_lokasi_positif"].includes(column),
      )
      .map((column) => `${column} = EXCLUDED.${column}`)
      .join(", ");

    await client.query(
      `
        INSERT INTO laporan_pemeriksaan (${columns.join(", ")})
        VALUES (${placeholders.join(", ")})

        ON CONFLICT (id_sheet)
        DO UPDATE SET
          ${updateColumns},
          updated_at = NOW()
      `,
      values,
    );

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  }
}

// ======================================================
// PROSES DATA SECARA BATCH
// ======================================================

async function processBatch(client, batch, rwMap) {
  await client.query("BEGIN");

  try {
    const sheetPayload = batch.map(({ data }) => ({
      id_respons_sumber: data.id_respons_sumber,
      timestamp_sumber: data.timestamp_sumber,
      data_mentah: data.data_mentah,
    }));

    const sheetResult = await client.query(UPSERT_SHEET_BATCH_SQL, [
      JSON.stringify(sheetPayload),
    ]);

    const idSheetBySource = new Map(
      sheetResult.rows.map((row) => [row.id_respons_sumber, row.id_sheet]),
    );

    const batchWithIds = batch.map(({ data }) => {
      const idSheet = idSheetBySource.get(data.id_respons_sumber);

      if (!idSheet) {
        throw new Error(
          `ID sheet untuk sumber ${data.id_respons_sumber} tidak ditemukan.`,
        );
      }

      const idWilayahRw = rwMap.get(data.nomor_rw);

      if (!idWilayahRw) {
        throw new Error(
          `Data RW ${data.nomor_rw} belum tersedia di tabel wilayah_rw.`,
        );
      }

      return {
        data,
        idSheet,
        idWilayahRw,
      };
    });

    // Kode laporan berdasarkan timestamp formulir.
    const daftarKode = await assignKodeLaporan(client, batchWithIds);

    const reportPayload = batchWithIds.map((item, index) => {
      return makeReportPayload(
        {
          ...item.data,
          kode_laporan: daftarKode[index],
        },
        item.idSheet,
        item.idWilayahRw,
      );
    });

    await client.query(UPSERT_REPORT_BATCH_SQL, [
      JSON.stringify(reportPayload),
    ]);

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  }
}

// ======================================================
// SINKRONISASI GOOGLE SHEETS KE DATABASE
// ======================================================

async function syncLaporanPsn(req, res, next) {
  if (!process.env.GOOGLE_SHEETS_ID) {
    return res.status(500).json({
      success: false,
      message: "GOOGLE_SHEETS_ID belum dikonfigurasi.",
    });
  }

  let client;

  const syncStartedAt = Date.now();

  try {
    console.log("[PSN SYNC] Memulai sinkronisasi Google Sheets.");

    const sheetStartedAt = Date.now();
    const sheetData = await getSheetData();

    console.log(
      `[PSN SYNC] Google Sheets selesai dibaca dalam ${
        Date.now() - sheetStartedAt
      } ms.`,
    );

    if (!sheetData || sheetData.length < 2) {
      return res.status(400).json({
        success: false,
        message: "Google Sheets belum memiliki data respons.",
      });
    }

    const headers = sheetData[0];

    if (headers.length < COLUMN_COUNT) {
      return res.status(400).json({
        success: false,
        message:
          `Jumlah kolom Google Sheets tidak sesuai. ` +
          `Minimal ${COLUMN_COUNT} kolom diperlukan.`,
      });
    }

    const rows = sheetData.slice(1);
    const daftarError = [];

    let dilewati = 0;
    let berhasilDisimpan = 0;
    let gagalDisimpan = 0;

    // Validasi dan menghilangkan duplikasi data.
    const validBySource = new Map();

    for (let index = 0; index < rows.length; index += 1) {
      const row = rows[index];

      if (isEmptyRow(row)) {
        dilewati += 1;
        continue;
      }

      const data = mapSheetRow(row, headers);

      let pesanValidasi = null;

      // Timestamp wajib valid.
      if (!data.timestamp_sumber) {
        pesanValidasi = "Timestamp respons tidak valid.";
      } else if (!data.nomor_rw) {
        pesanValidasi = "Wilayah RW tidak valid.";
      }

      // Tanggal pelaksanaan tidak divalidasi.
      // Nilai aslinya tetap disimpan.

      if (pesanValidasi) {
        gagalDisimpan += 1;

        daftarError.push({
          baris: index + 2,
          pesan: pesanValidasi,
        });

        continue;
      }

      const existing = validBySource.get(data.id_respons_sumber);

      const sourceRows = existing
        ? [...existing.sourceRows, index + 2]
        : [index + 2];

      validBySource.set(data.id_respons_sumber, {
        data,
        sourceRows,
      });
    }

    // Tidak ada data valid.
    if (validBySource.size === 0) {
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

    // Koneksi database.
    const dbConnectStartedAt = Date.now();

    client = await pool.connect();

    console.log(
      `[PSN SYNC] Koneksi PostgreSQL didapat dalam ${
        Date.now() - dbConnectStartedAt
      } ms.`,
    );

    // Ambil daftar RW.
    const rwStartedAt = Date.now();

    const rwResult = await client.query(
      "SELECT id_wilayah_rw, nomor_rw FROM wilayah_rw",
    );

    console.log(
      `[PSN SYNC] Data RW selesai dibaca dalam ${Date.now() - rwStartedAt} ms.`,
    );

    const rwMap = new Map(
      rwResult.rows.map((row) => [Number(row.nomor_rw), row.id_wilayah_rw]),
    );

    // Pisahkan data yang RW-nya tersedia.
    const validItems = Array.from(validBySource.values());
    const readyItems = [];

    for (const item of validItems) {
      const nomorRw = item.data.nomor_rw;

      if (!rwMap.has(nomorRw)) {
        gagalDisimpan += item.sourceRows.length;

        for (const baris of item.sourceRows) {
          daftarError.push({
            baris,
            pesan:
              `Data RW ${nomorRw} belum tersedia ` + "di tabel wilayah_rw.",
          });
        }
      } else {
        readyItems.push(item);
      }
    }

    // Proses batch.
    for (let start = 0; start < readyItems.length; start += BATCH_SIZE) {
      const batch = readyItems.slice(start, start + BATCH_SIZE);

      const batchNumber = Math.floor(start / BATCH_SIZE) + 1;
      const totalBatch = Math.ceil(readyItems.length / BATCH_SIZE);

      const batchStartedAt = Date.now();

      console.log(
        `[PSN SYNC] Memproses batch ${batchNumber}/${totalBatch} ` +
          `(${batch.length} data).`,
      );

      try {
        await processBatch(client, batch, rwMap);

        berhasilDisimpan += batch.reduce(
          (total, item) => total + item.sourceRows.length,
          0,
        );

        console.log(
          `[PSN SYNC] Batch ${batchNumber} selesai dalam ${
            Date.now() - batchStartedAt
          } ms.`,
        );
      } catch (batchError) {
        console.error(
          `[PSN SYNC] Batch ${batchNumber} gagal setelah ${
            Date.now() - batchStartedAt
          } ms. Mencoba penyimpanan per baris:`,
          batchError.message,
        );

        // Jika batch gagal, simpan satu per satu.
        for (const item of batch) {
          try {
            await saveSingleRow(client, item, rwMap.get(item.data.nomor_rw));

            berhasilDisimpan += item.sourceRows.length;
          } catch (rowError) {
            gagalDisimpan += item.sourceRows.length;

            for (const baris of item.sourceRows) {
              daftarError.push({
                baris,
                pesan: rowError.message,
              });
            }
          }
        }
      }
    }

    console.log(
      `[PSN SYNC] Selesai dalam ${
        Date.now() - syncStartedAt
      } ms. Berhasil: ${berhasilDisimpan}, ` +
        `gagal: ${gagalDisimpan}, dilewati: ${dilewati}.`,
    );

    return res.json({
      success: gagalDisimpan === 0,

      message:
        gagalDisimpan === 0
          ? "Sinkronisasi Google Sheets berhasil."
          : "Sinkronisasi selesai dengan beberapa data gagal diproses.",

      data: {
        total_dibaca: rows.length,
        berhasil_disimpan: berhasilDisimpan,
        gagal_disimpan: gagalDisimpan,
        dilewati,

        jumlah_batch: Math.ceil(readyItems.length / BATCH_SIZE),

        ukuran_batch: BATCH_SIZE,
        detail_error: daftarError,
      },
    });
  } catch (error) {
    console.error("[PSN SYNC] Terjadi kesalahan:", error);

    return next(error);
  } finally {
    if (client) {
      client.release();
    }
  }
}

// ======================================================
// VALIDASI LAPORAN PSN
// ======================================================

async function validasiLaporanPsn(req, res, next) {
  const { id } = req.params;

  const { status_validasi, catatan_validasi } = req.body || {};

  const statusMap = {
    disetujui: "valid",
    tidak_disetujui: "perlu_perbaikan",
  };

  try {
    if (!id || !/^\d+$/.test(String(id))) {
      return res.status(400).json({
        success: false,
        message: "ID laporan tidak valid.",
      });
    }

    const status =
      statusMap[
        String(status_validasi || "")
          .trim()
          .toLowerCase()
      ];

    if (!status) {
      return res.status(400).json({
        success: false,
        message: "Status validasi tidak valid.",
      });
    }

    const catatan = String(catatan_validasi || "").trim();

    if (status === "perlu_perbaikan" && !catatan) {
      return res.status(400).json({
        success: false,
        message: "Catatan wajib diisi jika laporan perlu perbaikan.",
      });
    }

    const result = await pool.query(
      `
        UPDATE laporan_pemeriksaan
        SET
          status_validasi = $1,
          catatan_validasi = $2,
          updated_at = NOW()
        WHERE id_laporan = $3
        RETURNING
          id_laporan,
          kode_laporan,
          status_validasi,
          catatan_validasi
      `,
      [status, catatan || null, id],
    );

    if (result.rowCount === 0) {
      return res.status(404).json({
        success: false,
        message: "Laporan tidak ditemukan.",
      });
    }

    return res.json({
      success: true,
      message:
        status === "valid"
          ? "Laporan berhasil disetujui."
          : "Laporan berhasil ditandai perlu perbaikan.",
      data: result.rows[0],
    });
  } catch (error) {
    return next(error);
  }
}

// ======================================================
// EXPORT CONTROLLER
// ======================================================

module.exports = {
  getLaporanPsn,
  syncLaporanPsn,
  validasiLaporanPsn,
};
