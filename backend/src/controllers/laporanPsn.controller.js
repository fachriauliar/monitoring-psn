
const crypto = require("crypto");
const { pool } = require("../config/database");
const { getSheetData } = require("../config/googleSheets");

const COLUMN_COUNT = 27;
const BATCH_SIZE = 50;
const KODE_LOCK_ID = 20261205;
const TIME_ZONE = "Asia/Jakarta";

const FIELD_ANGKA = [
  "jumlah_rt_diperiksa",
  "jumlah_jumantik_melapor",
  "jumlah_rumah_tangga_dikunjungi",
  "jumlah_jentik_rumah_tangga",
  "jumlah_perkantoran_dikunjungi",
  "jumlah_jentik_perkantoran",
  "jumlah_pendidikan_dikunjungi",
  "jumlah_jentik_pendidikan",
  "jumlah_tempat_umum_dikunjungi",
  "jumlah_jentik_tempat_umum",
  "jumlah_tempat_olahraga_dikunjungi",
  "jumlah_jentik_tempat_olahraga",
  "jumlah_tpm_dikunjungi",
  "jumlah_jentik_tpm",
  "jumlah_kesehatan_dikunjungi",
  "jumlah_jentik_kesehatan",
  "jumlah_kontainer_diperiksa",
];

const FIELD_LOKASI = [
  "jumlah_rumah_tangga_dikunjungi",
  "jumlah_perkantoran_dikunjungi",
  "jumlah_pendidikan_dikunjungi",
  "jumlah_tempat_umum_dikunjungi",
  "jumlah_tempat_olahraga_dikunjungi",
  "jumlah_tpm_dikunjungi",
  "jumlah_kesehatan_dikunjungi",
];

const FIELD_JENTIK = [
  "jumlah_jentik_rumah_tangga",
  "jumlah_jentik_perkantoran",
  "jumlah_jentik_pendidikan",
  "jumlah_jentik_tempat_umum",
  "jumlah_jentik_tempat_olahraga",
  "jumlah_jentik_tpm",
  "jumlah_jentik_kesehatan",
];

// =====================================================
// PARSING DATA
// =====================================================

function parseCount(value) {
  if (value === null || value === undefined || value === "") {
    return 0;
  }

  const cleaned = String(value)
    .trim()
    .replace(/\s+/g, "")
    .replace(/rt|orang/gi, "")
    .replace(/[^\d]/g, "");

  const result = Number(cleaned);

  return Number.isFinite(result) ? result : 0;
}

function parsePercentage(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  let cleaned = String(value)
    .trim()
    .replace(/%/g, "")
    .replace(/\s/g, "");

  if (cleaned.includes(",")) {
    cleaned = cleaned.replace(/\./g, "").replace(",", ".");
  }

  const number = Number(cleaned);

  if (!Number.isFinite(number) || number < 0 || number > 100) {
    return null;
  }

  return Number(number.toFixed(2));
}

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

  const calendarDate = new Date(Date.UTC(year, month - 1, day));

  if (
    calendarDate.getUTCFullYear() !== year ||
    calendarDate.getUTCMonth() !== month - 1 ||
    calendarDate.getUTCDate() !== day
  ) {
    return null;
  }

  // Waktu sumber dianggap sebagai waktu lokal Asia/Jakarta (UTC+7).
  const date = new Date(
    Date.UTC(year, month - 1, day, hour - 7, minute, second)
  );

  return Number.isNaN(date.getTime()) ? null : date;
}

function parseTimestamp(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const timestamp = String(value).trim();

  if (!timestamp) {
    return null;
  }

  // ISO timestamp dengan zona waktu eksplisit.
  if (
    /^\d{4}-\d{2}-\d{2}T.*(?:Z|[+-]\d{2}:?\d{2})$/i.test(timestamp)
  ) {
    const date = new Date(timestamp);

    return Number.isNaN(date.getTime()) ? null : date;
  }

  // ISO tanpa zona waktu dianggap sebagai waktu lokal Jakarta.
  const isoMatch = timestamp.match(
    /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?)?$/
  );

  if (isoMatch) {
    const date = buildTimestamp(
      Number(isoMatch[1]),
      Number(isoMatch[2]),
      Number(isoMatch[3]),
      Number(isoMatch[4] || 0),
      Number(isoMatch[5] || 0),
      Number(isoMatch[6] || 0)
    );

    if (date && isoMatch[7]) {
      date.setUTCMilliseconds(
        Number(isoMatch[7].padEnd(3, "0"))
      );
    }

    return date;
  }

  // Format tanggal dengan garis miring atau strip.
  const match = timestamp.match(
    /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?$/i
  );

  if (!match) {
    return null;
  }

  const first = Number(match[1]);
  const second = Number(match[2]);
  const year = Number(match[3]);

  let hour = Number(match[4] || 0);
  const minute = Number(match[5] || 0);
  const secondValue = Number(match[6] || 0);
  const meridiem = match[7]?.toUpperCase();

  // Aturan sumber awal:
  // Angka pertama > 12 berarti DD/MM.
  // Selain itu dianggap MM/DD.
  const day = first > 12 ? first : second;
  const month = first > 12 ? second : first;

  if (meridiem === "PM" && hour < 12) {
    hour += 12;
  } else if (meridiem === "AM" && hour === 12) {
    hour = 0;
  }

  return buildTimestamp(
    year,
    month,
    day,
    hour,
    minute,
    secondValue
  );
}

function getTimestampDateKey(value) {
  if (!value) {
    return null;
  }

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

  const get = (type) =>
    parts.find((part) => part.type === type)?.value;

  return `${get("year")}-${get("month")}-${get("day")}`;
}

function parseNomorRw(value) {
  const match = String(value || "").match(/\d+/);

  if (!match) {
    return null;
  }

  const nomor = Number(match[0]);

  return Number.isInteger(nomor) && nomor >= 1 && nomor <= 99
    ? nomor
    : null;
}

function isEmptyRow(row) {
  return !row.some(
    (value) => String(value ?? "").trim() !== ""
  );
}

function createSourceId(timestampValue, row) {
  const identity = timestampValue
    ? `timestamp:${String(timestampValue).trim()}`
    : `row:${JSON.stringify(row)}`;

  return crypto
    .createHash("sha256")
    .update(identity)
    .digest("hex");
}

function formatKodeLaporan(tanggal, nomorUrut) {
  const [tahun, bulan, hari] = tanggal.split("-");
  const urutan = String(nomorUrut).padStart(3, "0");

  return `PSN-${tahun}-${bulan}${hari}-${urutan}`;
}

// =====================================================
// GENERATE KODE LAPORAN
// =====================================================

async function assignKodeLaporan(client, items) {
  await client.query(
    "SELECT pg_advisory_xact_lock($1::bigint)",
    [KODE_LOCK_ID]
  );

  const tanggalList = [
    ...new Set(
      items
        .map((item) =>
          getTimestampDateKey(item.data.timestamp_form)
        )
        .filter(Boolean)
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
    [tanggalList]
  );

  const maxUrutan = new Map();
  const existingCodes = new Map();

  for (const row of existingResult.rows) {
    const tanggal = row.tanggal_key;

    if (!tanggal) {
      continue;
    }

    const [tahun, bulan, hari] = tanggal.split("-");
    const prefix = `PSN-${tahun}-${bulan}${hari}-`;

    const kodeLaporan = String(row.kode_laporan || "").trim();

    if (kodeLaporan) {
      existingCodes.set(
        `${row.id_sheet}-${tanggal}`,
        kodeLaporan
      );
    }

    const match = kodeLaporan.match(
      /^PSN-(\d{4})-(\d{4})-(\d+)$/
    );

    if (match && kodeLaporan.startsWith(prefix)) {
      const nomor = Number(match[3]);

      maxUrutan.set(
        tanggal,
        Math.max(maxUrutan.get(tanggal) || 0, nomor)
      );
    }
  }

  return items.map((item) => {
    const tanggal = getTimestampDateKey(
      item.data.timestamp_form
    );

    if (!tanggal) {
      return null;
    }

    const existingKey = `${item.idSheet}-${tanggal}`;

    if (existingCodes.has(existingKey)) {
      return existingCodes.get(existingKey);
    }

    const nomorBaru = (maxUrutan.get(tanggal) || 0) + 1;

    maxUrutan.set(tanggal, nomorBaru);

    return formatKodeLaporan(tanggal, nomorBaru);
  });
}

// =====================================================
// PEMETAAN GOOGLE SHEETS
// =====================================================

function mapSheetRow(row, headers) {
  const values = Array.from(
    { length: COLUMN_COUNT },
    (_, index) => row[index] ?? ""
  );

  const rawData = headers.map((header, index) => ({
    header: header || `Kolom ${index + 1}`,
    value: values[index] ?? "",
  }));

  const timestamp = parseTimestamp(values[0]);

  return {
    id_respons_sumber: createSourceId(values[0], values),
    kode_laporan: null,
    timestamp_sumber: timestamp,
    timestamp_form: timestamp,

    tanggal_pelaksanaan: String(values[3] ?? "").trim(),
    nomor_rw: parseNomorRw(values[4]),

    nama_koordinator: String(values[1] || "").trim(),
    no_hp_koordinator: String(values[2] || "").trim() || null,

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

function makeReportPayload(data, idSheet, idWilayahRw) {
  return {
    kode_laporan: data.kode_laporan,
    id_sheet: idSheet,
    id_wilayah_rw: idWilayahRw,

    nama_koordinator: data.nama_koordinator,
    no_hp_koordinator: data.no_hp_koordinator,

    timestamp_form: data.timestamp_form,
    tanggal_pelaksanaan: data.tanggal_pelaksanaan,

    jumlah_rt_diperiksa: data.jumlah_rt_diperiksa,
    jumlah_jumantik_melapor: data.jumlah_jumantik_melapor,

    jumlah_rumah_tangga_dikunjungi:
      data.jumlah_rumah_tangga_dikunjungi,
    jumlah_jentik_rumah_tangga:
      data.jumlah_jentik_rumah_tangga,

    jumlah_perkantoran_dikunjungi:
      data.jumlah_perkantoran_dikunjungi,
    jumlah_jentik_perkantoran:
      data.jumlah_jentik_perkantoran,

    jumlah_pendidikan_dikunjungi:
      data.jumlah_pendidikan_dikunjungi,
    jumlah_jentik_pendidikan:
      data.jumlah_jentik_pendidikan,

    jumlah_tempat_umum_dikunjungi:
      data.jumlah_tempat_umum_dikunjungi,
    jumlah_jentik_tempat_umum:
      data.jumlah_jentik_tempat_umum,

    jumlah_tempat_olahraga_dikunjungi:
      data.jumlah_tempat_olahraga_dikunjungi,
    jumlah_jentik_tempat_olahraga:
      data.jumlah_jentik_tempat_olahraga,

    jumlah_tpm_dikunjungi: data.jumlah_tpm_dikunjungi,
    jumlah_jentik_tpm: data.jumlah_jentik_tpm,

    jumlah_kesehatan_dikunjungi:
      data.jumlah_kesehatan_dikunjungi,
    jumlah_jentik_kesehatan:
      data.jumlah_jentik_kesehatan,

    jumlah_dikunjungi_seluruhnya:
      data.jumlah_dikunjungi_seluruhnya,
    jumlah_jentik_seluruhnya:
      data.jumlah_jentik_seluruhnya,

    jumlah_kontainer_diperiksa:
      data.jumlah_kontainer_diperiksa,

    total_lokasi_positif: data.total_lokasi_positif,
    abj_persen: data.abj_persen,

    dokumentasi_kegiatan: data.dokumentasi_kegiatan,
    kendala_lapangan: data.kendala_lapangan,
  };
}

// =====================================================
// MENGAMBIL DATA LAPORAN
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

        COALESCE(
          riwayat.riwayat_perbaikan,
          '[]'::jsonb
        ) AS riwayat_perbaikan

      FROM laporan_pemeriksaan lp

      JOIN laporan_psn_sheet lps
        ON lps.id_sheet = lp.id_sheet

      LEFT JOIN wilayah_rw rw
        ON rw.id_wilayah_rw = lp.id_wilayah_rw

      LEFT JOIN LATERAL (
        SELECT
          id_perbaikan,
          diperbaiki_oleh,
          created_at
        FROM riwayat_perbaikan_laporan
        WHERE id_laporan = lp.id_laporan
        ORDER BY created_at DESC, id_perbaikan DESC
        LIMIT 1
      ) perbaikan ON TRUE

      LEFT JOIN LATERAL (
        SELECT
          jsonb_agg(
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

// =====================================================
// QUERY SINKRONISASI GOOGLE SHEETS
// =====================================================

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
    status_sinkronisasi = 'berhasil',
    pesan_error = NULL,
    disinkronkan_at = NOW(),
    updated_at = NOW()
  RETURNING id_sheet, id_respons_sumber
`;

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
  ON CONFLICT (id_sheet) DO NOTHING
`;

// =====================================================
// PENYIMPANAN PER BARIS
// =====================================================

async function saveSingleRow(client, item, idWilayahRw) {
  await client.query("BEGIN");

  try {
    const sheetResult = await client.query(
      UPSERT_SHEET_BATCH_SQL,
      [
        JSON.stringify([
          {
            id_respons_sumber: item.data.id_respons_sumber,
            timestamp_sumber: item.data.timestamp_sumber,
            data_mentah: item.data.data_mentah,
          },
        ]),
      ]
    );

    const idSheet = sheetResult.rows[0]?.id_sheet;

    if (!idSheet) {
      throw new Error("ID sheet tidak berhasil diperoleh.");
    }

    const [kodeLaporan] = await assignKodeLaporan(client, [
      { data: item.data, idSheet },
    ]);

    const report = makeReportPayload(
      { ...item.data, kode_laporan: kodeLaporan },
      idSheet,
      idWilayahRw
    );

    const columns = Object.keys(report);
    const values = Object.values(report);
    const placeholders = columns.map(
      (_, index) => `$${index + 1}`
    );

    await client.query(
      `
        INSERT INTO laporan_pemeriksaan (${columns.join(", ")})
        VALUES (${placeholders.join(", ")})
        ON CONFLICT (id_sheet) DO NOTHING
      `,
      values
    );

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  }
}

// =====================================================
// PROSES BATCH
// =====================================================

async function processBatch(client, batch, rwMap) {
  await client.query("BEGIN");

  try {
    const sheetPayload = batch.map(({ data }) => ({
      id_respons_sumber: data.id_respons_sumber,
      timestamp_sumber: data.timestamp_sumber,
      data_mentah: data.data_mentah,
    }));

    const sheetResult = await client.query(
      UPSERT_SHEET_BATCH_SQL,
      [JSON.stringify(sheetPayload)]
    );

    const idSheetBySource = new Map(
      sheetResult.rows.map((row) => [
        row.id_respons_sumber,
        row.id_sheet,
      ])
    );

    const batchWithIds = batch.map(({ data }) => {
      const idSheet = idSheetBySource.get(
        data.id_respons_sumber
      );

      if (!idSheet) {
        throw new Error(
          `ID sheet untuk sumber ${data.id_respons_sumber} tidak ditemukan.`
        );
      }

      const idWilayahRw = rwMap.get(data.nomor_rw);

      if (!idWilayahRw) {
        throw new Error(
          `Data RW ${data.nomor_rw} belum tersedia di tabel wilayah_rw.`
        );
      }

      return { data, idSheet, idWilayahRw };
    });

    const daftarKode = await assignKodeLaporan(
      client,
      batchWithIds
    );

    const reportPayload = batchWithIds.map((item, index) =>
      makeReportPayload(
        {
          ...item.data,
          kode_laporan: daftarKode[index],
        },
        item.idSheet,
        item.idWilayahRw
      )
    );

    await client.query(
      UPSERT_REPORT_BATCH_SQL,
      [JSON.stringify(reportPayload)]
    );

    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  }
}

// =====================================================
// SINKRONISASI GOOGLE SHEETS
// =====================================================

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
    console.log(
      "[PSN SYNC] Memulai sinkronisasi Google Sheets."
    );

    const sheetStartedAt = Date.now();
    const sheetData = await getSheetData();

    console.log(
      `[PSN SYNC] Google Sheets selesai dibaca dalam ${
        Date.now() - sheetStartedAt
      } ms.`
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
        message: `Jumlah kolom Google Sheets tidak sesuai. Minimal ${COLUMN_COUNT} kolom diperlukan.`,
      });
    }

    const rows = sheetData.slice(1);
    const daftarError = [];

    let dilewati = 0;
    let berhasilDisimpan = 0;
    let gagalDisimpan = 0;

    const validBySource = new Map();

    for (let index = 0; index < rows.length; index += 1) {
      const row = rows[index];

      if (isEmptyRow(row)) {
        dilewati += 1;
        continue;
      }

      const data = mapSheetRow(row, headers);
      let pesanValidasi = null;

      if (!data.timestamp_sumber) {
        pesanValidasi = "Timestamp respons tidak valid.";
      } else if (!data.nomor_rw) {
        pesanValidasi = "Wilayah RW tidak valid.";
      }

      if (pesanValidasi) {
        gagalDisimpan += 1;

        daftarError.push({
          baris: index + 2,
          pesan: pesanValidasi,
        });

        continue;
      }

      const existing = validBySource.get(
        data.id_respons_sumber
      );

      if (existing) {
        const existingRaw = JSON.stringify(
          existing.data.data_mentah
        );

        const incomingRaw = JSON.stringify(data.data_mentah);

        if (existingRaw !== incomingRaw) {
          gagalDisimpan += 1;

          daftarError.push({
            baris: index + 2,
            pesan:
              "Timestamp sumber duplikat dengan isi berbeda. Data tidak diproses agar identitas respons tidak tertukar.",
          });

          continue;
        }

        existing.sourceRows.push(index + 2);
        continue;
      }

      validBySource.set(data.id_respons_sumber, {
        data,
        sourceRows: [index + 2],
      });
    }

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

    const dbConnectStartedAt = Date.now();
    client = await pool.connect();

    console.log(
      `[PSN SYNC] Koneksi PostgreSQL didapat dalam ${
        Date.now() - dbConnectStartedAt
      } ms.`
    );

    const rwStartedAt = Date.now();

    const rwResult = await client.query(
      "SELECT id_wilayah_rw, nomor_rw FROM wilayah_rw"
    );

    console.log(
      `[PSN SYNC] Data RW selesai dibaca dalam ${
        Date.now() - rwStartedAt
      } ms.`
    );

    const rwMap = new Map(
      rwResult.rows.map((row) => [
        Number(row.nomor_rw),
        row.id_wilayah_rw,
      ])
    );

    const validItems = Array.from(validBySource.values());
    const readyItems = [];

    for (const item of validItems) {
      const nomorRw = item.data.nomor_rw;

      if (!rwMap.has(nomorRw)) {
        gagalDisimpan += item.sourceRows.length;

        for (const baris of item.sourceRows) {
          daftarError.push({
            baris,
            pesan: `Data RW ${nomorRw} belum tersedia di tabel wilayah_rw.`,
          });
        }
      } else {
        readyItems.push(item);
      }
    }

    for (
      let start = 0;
      start < readyItems.length;
      start += BATCH_SIZE
    ) {
      const batch = readyItems.slice(
        start,
        start + BATCH_SIZE
      );

      const batchNumber =
        Math.floor(start / BATCH_SIZE) + 1;

      const totalBatch = Math.ceil(
        readyItems.length / BATCH_SIZE
      );

      const batchStartedAt = Date.now();

      console.log(
        `[PSN SYNC] Memproses batch ${batchNumber}/${totalBatch} (${batch.length} data).`
      );

      try {
        await processBatch(client, batch, rwMap);

        berhasilDisimpan += batch.reduce(
          (total, item) =>
            total + item.sourceRows.length,
          0
        );

        console.log(
          `[PSN SYNC] Batch ${batchNumber} selesai dalam ${
            Date.now() - batchStartedAt
          } ms.`
        );
      } catch (batchError) {
        console.error(
          `[PSN SYNC] Batch ${batchNumber} gagal. Mencoba penyimpanan per baris:`,
          batchError.message
        );

        for (const item of batch) {
          try {
            await saveSingleRow(
              client,
              item,
              rwMap.get(item.data.nomor_rw)
            );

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
      } ms. Berhasil: ${berhasilDisimpan}, gagal: ${gagalDisimpan}, dilewati: ${dilewati}.`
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
        jumlah_batch: Math.ceil(
          readyItems.length / BATCH_SIZE
        ),
        ukuran_batch: BATCH_SIZE,
        detail_error: daftarError,
      },
    });
  } catch (error) {
    console.error(
      "[PSN SYNC] Terjadi kesalahan:",
      error
    );

    return next(error);
  } finally {
    if (client) {
      client.release();
    }
  }
}

// =====================================================
// VALIDASI LAPORAN
// =====================================================

async function validasiLaporanPsn(req, res, next) {
  const { id } = req.params;
  const { status_validasi, catatan_validasi } =
    req.body || {};

  const statusMap = {
    disetujui: "valid",
    tidak_disetujui: "perlu_perbaikan",
    valid: "valid",
    perlu_perbaikan: "perlu_perbaikan",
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

    const catatan = String(
      catatan_validasi || ""
    ).trim();

    if (status === "perlu_perbaikan" && !catatan) {
      return res.status(400).json({
        success: false,
        message:
          "Catatan wajib diisi jika laporan perlu perbaikan.",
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
      [status, catatan || null, id]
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

// =====================================================
// PERBAIKAN DATA LAPORAN
// =====================================================

async function perbaikanDataLaporanPsn(req, res, next) {
  const { id } = req.params;
  const data = req.body || {};

  if (!/^\d+$/.test(String(id || ""))) {
    return res.status(400).json({
      success: false,
      message: "ID laporan tidak valid.",
    });
  }

  if (!String(data.tanggal_pelaksanaan || "").trim()) {
    return res.status(400).json({
      success: false,
      message: "Tanggal pelaksanaan PSN wajib diisi.",
    });
  }

  if (!String(data.nama_koordinator_jumantik || "").trim()) {
    return res.status(400).json({
      success: false,
      message: "Nama koordinator Jumantik wajib diisi.",
    });
  }

  const idPengguna = req.user?.id_pengguna;

  if (!idPengguna || !/^\d+$/.test(String(idPengguna))) {
    return res.status(401).json({
      success: false,
      message:
        "Identitas pengguna tidak valid. Silakan login kembali.",
    });
  }

  const nomorRw = parseNomorRw(data.wilayah_rw);

  if (!nomorRw) {
    return res.status(400).json({
      success: false,
      message: "Wilayah RW tidak valid.",
    });
  }

  const dataPerbaikan = {
    tanggal_pelaksanaan: String(
      data.tanggal_pelaksanaan
    ).trim(),

    nama_koordinator: String(
      data.nama_koordinator_jumantik
    ).trim(),

    no_hp_koordinator:
      String(data.nomor_hp || "").trim() || null,

    dokumentasi_kegiatan:
      String(data.dokumentasi_kegiatan || "").trim() ||
      null,

    kendala_lapangan:
      String(data.kendala_lapangan || "").trim() || null,
  };

  for (const field of FIELD_ANGKA) {
    const value = data[field];

    if (
      value === "" ||
      value === null ||
      value === undefined
    ) {
      dataPerbaikan[field] = 0;
      continue;
    }

    const number = Number(value);

    if (!Number.isInteger(number) || number < 0) {
      return res.status(400).json({
        success: false,
        message: `${field} harus berupa bilangan bulat tidak negatif.`,
      });
    }

    dataPerbaikan[field] = number;
  }

  dataPerbaikan.jumlah_dikunjungi_seluruhnya =
    FIELD_LOKASI.reduce(
      (total, field) => total + dataPerbaikan[field],
      0
    );

  dataPerbaikan.jumlah_jentik_seluruhnya =
    FIELD_JENTIK.reduce(
      (total, field) => total + dataPerbaikan[field],
      0
    );

  let client;

  try {
    client = await pool.connect();

    await client.query("BEGIN");

    const laporanResult = await client.query(
      `
        SELECT *
        FROM laporan_pemeriksaan
        WHERE id_laporan = $1
        FOR UPDATE
      `,
      [id]
    );

    if (laporanResult.rowCount === 0) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        success: false,
        message: "Laporan tidak ditemukan.",
      });
    }

    const rwResult = await client.query(
      `
        SELECT id_wilayah_rw, nomor_rw
        FROM wilayah_rw
        WHERE nomor_rw = $1
        LIMIT 1
      `,
      [nomorRw]
    );

    if (rwResult.rowCount === 0) {
      await client.query("ROLLBACK");

      return res.status(400).json({
        success: false,
        message: `Data RW ${nomorRw} tidak ditemukan.`,
      });
    }

    dataPerbaikan.id_wilayah_rw =
      rwResult.rows[0].id_wilayah_rw;

    dataPerbaikan.wilayah_rw =
      `RW ${String(nomorRw).padStart(2, "0")}`;

    const dataSebelum = laporanResult.rows[0];

    const updateFields = {
      id_wilayah_rw: dataPerbaikan.id_wilayah_rw,

      tanggal_pelaksanaan:
        dataPerbaikan.tanggal_pelaksanaan,

      nama_koordinator:
        dataPerbaikan.nama_koordinator,

      no_hp_koordinator:
        dataPerbaikan.no_hp_koordinator,

      dokumentasi_kegiatan:
        dataPerbaikan.dokumentasi_kegiatan,

      kendala_lapangan:
        dataPerbaikan.kendala_lapangan,

      jumlah_rt_diperiksa:
        dataPerbaikan.jumlah_rt_diperiksa,

      jumlah_jumantik_melapor:
        dataPerbaikan.jumlah_jumantik_melapor,

      jumlah_rumah_tangga_dikunjungi:
        dataPerbaikan.jumlah_rumah_tangga_dikunjungi,

      jumlah_jentik_rumah_tangga:
        dataPerbaikan.jumlah_jentik_rumah_tangga,

      jumlah_perkantoran_dikunjungi:
        dataPerbaikan.jumlah_perkantoran_dikunjungi,

      jumlah_jentik_perkantoran:
        dataPerbaikan.jumlah_jentik_perkantoran,

      jumlah_pendidikan_dikunjungi:
        dataPerbaikan.jumlah_pendidikan_dikunjungi,

      jumlah_jentik_pendidikan:
        dataPerbaikan.jumlah_jentik_pendidikan,

      jumlah_tempat_umum_dikunjungi:
        dataPerbaikan.jumlah_tempat_umum_dikunjungi,

      jumlah_jentik_tempat_umum:
        dataPerbaikan.jumlah_jentik_tempat_umum,

      jumlah_tempat_olahraga_dikunjungi:
        dataPerbaikan.jumlah_tempat_olahraga_dikunjungi,

      jumlah_jentik_tempat_olahraga:
        dataPerbaikan.jumlah_jentik_tempat_olahraga,

      jumlah_tpm_dikunjungi:
        dataPerbaikan.jumlah_tpm_dikunjungi,

      jumlah_jentik_tpm:
        dataPerbaikan.jumlah_jentik_tpm,

      jumlah_kesehatan_dikunjungi:
        dataPerbaikan.jumlah_kesehatan_dikunjungi,

      jumlah_jentik_kesehatan:
        dataPerbaikan.jumlah_jentik_kesehatan,

      jumlah_dikunjungi_seluruhnya:
        dataPerbaikan.jumlah_dikunjungi_seluruhnya,

      jumlah_jentik_seluruhnya:
        dataPerbaikan.jumlah_jentik_seluruhnya,

      jumlah_kontainer_diperiksa:
        dataPerbaikan.jumlah_kontainer_diperiksa,
    };

    const columns = Object.keys(updateFields);
    const values = Object.values(updateFields);

    const setClause = columns
      .map(
        (column, index) =>
          `${column} = $${index + 1}`
      )
      .join(", ");

    const updateResult = await client.query(
      `
        UPDATE laporan_pemeriksaan
        SET
          ${setClause},
          updated_at = NOW()
        WHERE id_laporan = $${columns.length + 1}
        RETURNING *
      `,
      [...values, id]
    );

    if (
      updateResult.rowCount !== 1 ||
      !updateResult.rows[0]
    ) {
      throw new Error(
        "Data laporan gagal diperbarui. Transaksi dibatalkan."
      );
    }

    const dataSesudah = updateResult.rows[0];

    // Riwayat selalu ditambahkan dalam transaksi yang sama.
    const insertResult = await client.query(
      `
        INSERT INTO riwayat_perbaikan_laporan (
          id_laporan,
          data_sebelum,
          data_sesudah,
          diperbaiki_oleh
        )
        VALUES ($1, $2::jsonb, $3::jsonb, $4)
        RETURNING
          id_perbaikan,
          id_laporan,
          diperbaiki_oleh,
          created_at
      `,
      [
        id,
        JSON.stringify(dataSebelum),
        JSON.stringify(dataSesudah),
        idPengguna,
      ]
    );

    await client.query("COMMIT");

    return res.json({
      success: true,
      message: "Perbaikan data laporan berhasil disimpan.",
      data: {
        ...insertResult.rows[0],
        data_perbaikan: {
          ...dataPerbaikan,
          ...dataSesudah,
        },
      },
    });
  } catch (error) {
    if (client) {
      await client.query("ROLLBACK").catch(() => {});
    }

    return next(error);
  } finally {
    if (client) {
      client.release();
    }
  }
}

// =====================================================
// EXPORT CONTROLLER
// =====================================================

module.exports = {
  getLaporanPsn,
  syncLaporanPsn,
  validasiLaporanPsn,
  perbaikanDataLaporanPsn,
};
