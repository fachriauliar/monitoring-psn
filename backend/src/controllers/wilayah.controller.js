const fs = require("fs");
const path = require("path");

const { query, pool } = require("../config/database");

const {
  catatAktivitas,
  catatAktivitasAman,
  MODUL_AKTIVITAS,
  STATUS_AKTIVITAS,
} = require("../services/riwayatAktivitas.service");

// ======================================================
// KONSTANTA
// ======================================================

const MODUL = MODUL_AKTIVITAS.DATA_WILAYAH;

const GEOJSON_PATH = path.resolve(
  __dirname,
  "../../data/batas-rw-srengseng-sawah.geojson",
);

const FIELD_RW = [
  "nomor_rw",
  "nama_rw",
  "nama_ketua_rw",
  "telepon_ketua_rw",
  "alamat_sekretariat",
  "keterangan",
];

const FIELD_RT = [
  "nomor_rt",
  "nama_rt",
  "nama_ketua_rt",
  "telepon_ketua_rt",
  "jumlah_rumah",
  "alamat_wilayah",
  "keterangan",
];

const RW_COLUMNS = ["id_wilayah_rw", ...FIELD_RW, "created_at", "updated_at"];

const RT_COLUMNS = [
  "id_wilayah_rt",
  "id_wilayah_rw",
  ...FIELD_RT,
  "created_at",
  "updated_at",
];

const RW_SELECT = RW_COLUMNS.map((field) => `rw.${field}`).join(", ");

const RT_SELECT = RT_COLUMNS.map((field) => `rt.${field}`).join(", ");

const RT_JSON = RT_COLUMNS.filter(
  (field) => !["created_at", "updated_at"].includes(field),
)
  .map((field) => `'${field}', rt.${field}`)
  .join(", ");

// ======================================================
// HELPER RESPONSE DAN VALIDASI
// ======================================================

function createError(message, statusCode = 400) {
  return Object.assign(new Error(message), { statusCode });
}

function sendSuccess(res, data, message, status = 200) {
  return res.status(status).json({
    success: true,
    ...(message ? { message } : {}),
    ...(data !== undefined ? { data } : {}),
  });
}

function sendError(res, status, message) {
  return res.status(status).json({
    success: false,
    message,
  });
}

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function nullableText(value) {
  return normalizeText(value) || null;
}

function idValid(id) {
  const value = String(id ?? "");

  return (
    /^\d{1,19}$/.test(value) &&
    BigInt(value) > 0n &&
    BigInt(value) <= 9223372036854775807n
  );
}

function validateId(id, jenis = "wilayah") {
  if (!idValid(id)) {
    throw createError(`ID ${jenis} tidak valid.`);
  }

  return String(id);
}

function formatRw(nomor) {
  return `RW ${String(nomor).padStart(2, "0")}`;
}

function formatRt(nomor) {
  return `RT ${String(nomor).padStart(2, "0")}`;
}

function normalizeNomor(value) {
  if (!["string", "number"].includes(typeof value)) {
    return "";
  }

  return String(value).trim();
}

// ======================================================
// VALIDASI PAYLOAD RW DAN RT
// ======================================================

function validateRwPayload(body = {}) {
  const nomor = normalizeNomor(body.nomor_rw);
  const nama = normalizeText(body.nama_rw);

  if (!nomor || !nama) {
    throw createError("Nomor RW dan nama RW wajib diisi.");
  }

  const nomorRw = Number(nomor);

  if (
    !/^\d+$/.test(nomor) ||
    !Number.isSafeInteger(nomorRw) ||
    nomorRw < 1 ||
    nomorRw > 2147483647
  ) {
    throw createError("Nomor RW harus berupa bilangan bulat positif.");
  }

  return {
    nomor_rw: nomorRw,
    nama_rw: nama,
    nama_ketua_rw: nullableText(body.nama_ketua_rw),
    telepon_ketua_rw: nullableText(body.telepon_ketua_rw),
    alamat_sekretariat: nullableText(body.alamat_sekretariat),
    keterangan: nullableText(body.keterangan),
  };
}

function validateRtPayload(body = {}) {
  const nomor = normalizeNomor(body.nomor_rt);
  const nama = normalizeText(body.nama_rt);

  if (!nomor || !nama) {
    throw createError("Nomor RT dan nama RT wajib diisi.");
  }

  if (!/^\d+$/.test(nomor) || !/[1-9]/.test(nomor)) {
    throw createError("Nomor RT harus berupa bilangan bulat positif.");
  }

  const jumlah = body.jumlah_rumah;

  const jumlahRumah =
    jumlah == null || (typeof jumlah === "string" && !jumlah.trim())
      ? null
      : Number(jumlah);

  if (
    jumlahRumah !== null &&
    (!["string", "number"].includes(typeof jumlah) ||
      !Number.isInteger(jumlahRumah) ||
      jumlahRumah < 0 ||
      jumlahRumah > 2147483647)
  ) {
    throw createError(
      "Jumlah rumah harus berupa bilangan bulat nol atau lebih.",
    );
  }

  return {
    nomor_rt: nomor,
    nama_rt: nama,
    nama_ketua_rt: nullableText(body.nama_ketua_rt),
    telepon_ketua_rt: nullableText(body.telepon_ketua_rt),
    jumlah_rumah: jumlahRumah,
    alamat_wilayah: nullableText(body.alamat_wilayah),
    keterangan: nullableText(body.keterangan),
  };
}

// ======================================================
// HELPER TRANSAKSI DATABASE
// ======================================================

async function transaksi(callback) {
  const client = await pool.connect();

  let destroyConnection = false;
  let commitStarted = false;

  try {
    await client.query("BEGIN");

    const result = await callback(client);

    commitStarted = true;

    await client.query("COMMIT");

    return result;
  } catch (error) {
    if (commitStarted) {
      error.commitTidakPasti = true;
      destroyConnection = true;
    }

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

// ======================================================
// HELPER QUERY DATABASE
// ======================================================

async function ambilRw(database, id, lock = "") {
  const result = await database.query(
    `SELECT ${RW_COLUMNS.join(", ")}
     FROM wilayah_rw
     WHERE id_wilayah_rw = $1
     ${lock}`,
    [id],
  );

  if (!result.rowCount) {
    throw createError("Data RW tidak ditemukan.", 404);
  }

  return result.rows[0];
}

async function ambilRt(database, id, lock = "") {
  const result = await database.query(
    `SELECT ${RT_COLUMNS.join(", ")}
     FROM wilayah_rt
     WHERE id_wilayah_rt = $1
     ${lock}`,
    [id],
  );

  if (!result.rowCount) {
    throw createError("Data RT tidak ditemukan.", 404);
  }

  return result.rows[0];
}

async function insertData(client, table, data) {
  const fields = Object.keys(data);
  const values = Object.values(data);

  const placeholders = fields.map((_, index) => `$${index + 1}`).join(", ");

  const result = await client.query(
    `INSERT INTO ${table} (${fields.join(", ")})
     VALUES (${placeholders})
     RETURNING *`,
    values,
  );

  return result.rows[0];
}

async function updateData(client, table, idField, id, data) {
  const fields = Object.keys(data);
  const values = Object.values(data);

  const setClause = fields
    .map((field, index) => `${field} = $${index + 1}`)
    .join(", ");

  const result = await client.query(
    `UPDATE ${table}
     SET ${setClause}, updated_at = NOW()
     WHERE ${idField} = $${fields.length + 1}
     RETURNING *`,
    [...values, id],
  );

  if (!result.rowCount) {
    throw createError("Data wilayah tidak ditemukan.", 404);
  }

  return result.rows[0];
}

function getPerubahan(sebelum, sesudah, fields) {
  return fields.filter(
    (field) => String(sebelum[field] ?? "") !== String(sesudah[field] ?? ""),
  );
}

function formatPerubahan(perubahan) {
  return perubahan.length
    ? `Field yang berubah: ${perubahan.join(", ")}.`
    : "Tidak terdapat perubahan isi data.";
}

// ======================================================
// HELPER RIWAYAT AKTIVITAS
// ======================================================

async function catatAktivitasWilayah({
  req,
  aktivitas,
  keterangan,
  idReferensi = null,
  status = STATUS_AKTIVITAS.BERHASIL,
  client = null,
}) {
  const options = {
    req,
    modul: MODUL,
    aktivitas,
    keterangan,
    status,
    id_referensi: idValid(idReferensi) ? idReferensi : null,
  };

  return client
    ? catatAktivitas({ ...options, client })
    : catatAktivitasAman(options);
}

// ======================================================
// HELPER PENANGANAN ERROR
// ======================================================

async function handleError(
  req,
  res,
  next,
  error,
  aktivitas = null,
  idReferensi = null,
) {
  let statusCode = error.statusCode || 500;

  let message = error.statusCode
    ? error.message
    : "Terjadi kesalahan pada sistem.";

  switch (error.code) {
    case "23505":
      statusCode = 409;
      message = "Nomor RW atau nomor RT pada RW tersebut sudah digunakan.";
      break;

    case "23503":
      statusCode = 409;
      message = "Data wilayah masih memiliki relasi dengan data lain.";
      break;

    case "23514":
    case "22P02":
    case "22003":
    case "22001":
    case "23502":
      statusCode = 400;
      message = "Data yang dikirim tidak valid.";
      break;
  }

  if (aktivitas) {
    try {
      await catatAktivitasWilayah({
        req,
        aktivitas,
        keterangan: error.commitTidakPasti
          ? "Hasil penyimpanan transaksi belum dapat dipastikan."
          : message,
        idReferensi,
        status: error.commitTidakPasti
          ? STATUS_AKTIVITAS.SEBAGIAN
          : STATUS_AKTIVITAS.GAGAL,
      });
    } catch (auditError) {
      console.error("[WILAYAH AUDIT]", auditError.code || "AUDIT_ERROR");
    }
  }

  return statusCode !== 500 || error.statusCode
    ? sendError(res, statusCode, message)
    : next(error);
}

// ======================================================
// GET GEOJSON BATAS WILAYAH RW
// GET /api/wilayah/geojson
// ======================================================

function getGeoJSONWilayah(req, res, next) {
  try {
    if (!fs.existsSync(GEOJSON_PATH)) {
      return sendError(res, 404, "File GeoJSON batas wilayah tidak ditemukan.");
    }

    const fileContent = fs.readFileSync(GEOJSON_PATH, "utf8");

    const geoJSON = JSON.parse(fileContent);

    if (
      !geoJSON ||
      geoJSON.type !== "FeatureCollection" ||
      !Array.isArray(geoJSON.features) ||
      geoJSON.features.length === 0
    ) {
      return sendError(
        res,
        500,
        "Data GeoJSON batas wilayah tidak valid atau kosong.",
      );
    }

    // Mengirim FeatureCollection secara langsung
    // agar dapat digunakan oleh Leaflet L.geoJSON().
    res.set("Cache-Control", "public, max-age=86400");

    return res.status(200).json(geoJSON);
  } catch (error) {
    console.error("[GEOJSON WILAYAH]", error.message);

    if (error instanceof SyntaxError) {
      return sendError(res, 500, "Format file GeoJSON tidak dapat dibaca.");
    }

    return next(error);
  }
}

// ======================================================
// GET SELURUH DATA RW
// GET /api/wilayah/rw
// ======================================================

async function listRw(req, res, next) {
  try {
    const { rows } = await query(`
      SELECT
        ${RW_SELECT},
        COUNT(rt.id_wilayah_rt)::int AS jumlah_rt,

        COALESCE(
          json_agg(
            json_build_object(${RT_JSON})
            ORDER BY rt.nomor_rt
          ) FILTER (
            WHERE rt.id_wilayah_rt IS NOT NULL
          ),
          '[]'::json
        ) AS rt

      FROM wilayah_rw rw

      LEFT JOIN wilayah_rt rt
        ON rt.id_wilayah_rw = rw.id_wilayah_rw

      GROUP BY rw.id_wilayah_rw
      ORDER BY rw.nomor_rw
    `);

    return sendSuccess(res, rows);
  } catch (error) {
    return next(error);
  }
}

// ======================================================
// GET DETAIL RW
// GET /api/wilayah/rw/:id
// ======================================================

async function getRw(req, res, next) {
  try {
    const id = validateId(req.params.id, "RW");

    const result = await query(
      `SELECT
        ${RW_SELECT},
        COUNT(rt.id_wilayah_rt)::int AS jumlah_rt

       FROM wilayah_rw rw

       LEFT JOIN wilayah_rt rt
         ON rt.id_wilayah_rw = rw.id_wilayah_rw

       WHERE rw.id_wilayah_rw = $1
       GROUP BY rw.id_wilayah_rw`,
      [id],
    );

    if (!result.rowCount) {
      throw createError("Data RW tidak ditemukan.", 404);
    }

    return sendSuccess(res, result.rows[0]);
  } catch (error) {
    return handleError(req, res, next, error);
  }
}

// ======================================================
// GET SELURUH RT BERDASARKAN RW
// GET /api/wilayah/rw/:rwId/rt
// ======================================================

async function listRt(req, res, next) {
  try {
    const rwId = validateId(req.params.rwId, "RW");

    await ambilRw(pool, rwId);

    const { rows } = await query(
      `SELECT ${RT_COLUMNS.join(", ")}
       FROM wilayah_rt
       WHERE id_wilayah_rw = $1
       ORDER BY nomor_rt`,
      [rwId],
    );

    return sendSuccess(res, rows);
  } catch (error) {
    return handleError(req, res, next, error);
  }
}

// ======================================================
// GET DETAIL RT
// GET /api/wilayah/rt/:id
// ======================================================

async function getRt(req, res, next) {
  try {
    const id = validateId(req.params.id, "RT");

    const result = await query(
      `SELECT
        ${RT_SELECT},
        rw.nomor_rw,
        rw.nama_rw

       FROM wilayah_rt rt

       INNER JOIN wilayah_rw rw
         ON rw.id_wilayah_rw = rt.id_wilayah_rw

       WHERE rt.id_wilayah_rt = $1`,
      [id],
    );

    if (!result.rowCount) {
      throw createError("Data RT tidak ditemukan.", 404);
    }

    return sendSuccess(res, result.rows[0]);
  } catch (error) {
    return handleError(req, res, next, error);
  }
}

// ======================================================
// TAMBAH DATA RW
// POST /api/wilayah/rw
// ======================================================

async function createRw(req, res, next) {
  const aktivitas = "Menambahkan Data RW";

  try {
    const payload = validateRwPayload(req.body || {});

    const data = await transaksi(async (client) => {
      const rw = await insertData(client, "wilayah_rw", payload);

      await catatAktivitasWilayah({
        req,
        aktivitas,
        keterangan: `Menambahkan data ${formatRw(rw.nomor_rw)}.`,
        idReferensi: rw.id_wilayah_rw,
        client,
      });

      return {
        ...rw,
        jumlah_rt: 0,
        rt: [],
      };
    });

    return sendSuccess(res, data, "Data RW berhasil ditambahkan.", 201);
  } catch (error) {
    return handleError(req, res, next, error, aktivitas);
  }
}

// ======================================================
// EDIT DATA RW
// PUT /api/wilayah/rw/:id
// ======================================================

async function updateRw(req, res, next) {
  const { id } = req.params;
  const aktivitas = "Memperbarui Data RW";

  try {
    validateId(id, "RW");

    const payload = validateRwPayload(req.body || {});

    const data = await transaksi(async (client) => {
      const sebelum = await ambilRw(client, id, "FOR UPDATE");

      const sesudah = await updateData(
        client,
        "wilayah_rw",
        "id_wilayah_rw",
        id,
        payload,
      );

      const perubahan = getPerubahan(sebelum, sesudah, FIELD_RW);

      const wilayah =
        String(sebelum.nomor_rw) !== String(sesudah.nomor_rw)
          ? `${formatRw(sebelum.nomor_rw)} menjadi ${formatRw(sesudah.nomor_rw)}`
          : formatRw(sesudah.nomor_rw);

      await catatAktivitasWilayah({
        req,
        aktivitas,
        keterangan:
          `Memperbarui data ${wilayah}. ` + formatPerubahan(perubahan),
        idReferensi: id,
        client,
      });

      return sesudah;
    });

    return sendSuccess(res, data, "Data RW berhasil diperbarui.");
  } catch (error) {
    return handleError(req, res, next, error, aktivitas, id);
  }
}

// ======================================================
// HAPUS DATA RW
// DELETE /api/wilayah/rw/:id
// ======================================================

async function deleteRw(req, res, next) {
  const { id } = req.params;
  const aktivitas = "Menghapus Data RW";

  try {
    validateId(id, "RW");

    await transaksi(async (client) => {
      const rw = await ambilRw(client, id, "FOR UPDATE");

      // Mencegah penghapusan RW yang masih memiliki RT.
      const rt = await client.query(
        `SELECT 1
         FROM wilayah_rt
         WHERE id_wilayah_rw = $1
         LIMIT 1`,
        [id],
      );

      if (rt.rowCount) {
        throw createError(
          "RW tidak dapat dihapus karena masih memiliki data RT. Hapus data RT terlebih dahulu.",
          409,
        );
      }

      await client.query(
        `DELETE FROM wilayah_rw
         WHERE id_wilayah_rw = $1`,
        [id],
      );

      await catatAktivitasWilayah({
        req,
        aktivitas,
        keterangan: `Menghapus data ${formatRw(rw.nomor_rw)}.`,
        idReferensi: id,
        client,
      });
    });

    return sendSuccess(res, undefined, "Data RW berhasil dihapus.");
  } catch (error) {
    return handleError(req, res, next, error, aktivitas, id);
  }
}

// ======================================================
// TAMBAH DATA RT
// POST /api/wilayah/rw/:rwId/rt
// ======================================================

async function createRt(req, res, next) {
  const { rwId } = req.params;
  const aktivitas = "Menambahkan Data RT";

  try {
    validateId(rwId, "RW");

    const payload = validateRtPayload(req.body || {});

    const data = await transaksi(async (client) => {
      // Memastikan RW tersedia dan tidak sedang dihapus.
      const rw = await ambilRw(client, rwId, "FOR KEY SHARE");

      const rt = await insertData(client, "wilayah_rt", {
        id_wilayah_rw: rwId,
        ...payload,
      });

      await catatAktivitasWilayah({
        req,
        aktivitas,
        keterangan:
          `Menambahkan data ${formatRt(rt.nomor_rt)} ` +
          `pada ${formatRw(rw.nomor_rw)}.`,
        idReferensi: rt.id_wilayah_rt,
        client,
      });

      return rt;
    });

    return sendSuccess(res, data, "Data RT berhasil ditambahkan.", 201);
  } catch (error) {
    return handleError(req, res, next, error, aktivitas);
  }
}

// ======================================================
// EDIT DATA RT
// PUT /api/wilayah/rt/:id
// ======================================================

async function updateRt(req, res, next) {
  const { id } = req.params;
  const aktivitas = "Memperbarui Data RT";

  try {
    validateId(id, "RT");

    const payload = validateRtPayload(req.body || {});

    const data = await transaksi(async (client) => {
      const sebelum = await ambilRt(client, id, "FOR UPDATE");

      const rw = await ambilRw(client, sebelum.id_wilayah_rw);

      const sesudah = await updateData(
        client,
        "wilayah_rt",
        "id_wilayah_rt",
        id,
        payload,
      );

      const perubahan = getPerubahan(sebelum, sesudah, FIELD_RT);

      const wilayah =
        String(sebelum.nomor_rt) !== String(sesudah.nomor_rt)
          ? `${formatRt(sebelum.nomor_rt)} menjadi ${formatRt(sesudah.nomor_rt)}`
          : formatRt(sesudah.nomor_rt);

      await catatAktivitasWilayah({
        req,
        aktivitas,
        keterangan:
          `Memperbarui data ${wilayah} ` +
          `pada ${formatRw(rw.nomor_rw)}. ` +
          formatPerubahan(perubahan),
        idReferensi: id,
        client,
      });

      return sesudah;
    });

    return sendSuccess(res, data, "Data RT berhasil diperbarui.");
  } catch (error) {
    return handleError(req, res, next, error, aktivitas, id);
  }
}

// ======================================================
// HAPUS DATA RT
// DELETE /api/wilayah/rt/:id
// ======================================================

async function deleteRt(req, res, next) {
  const { id } = req.params;
  const aktivitas = "Menghapus Data RT";

  try {
    validateId(id, "RT");

    await transaksi(async (client) => {
      const rt = await ambilRt(client, id, "FOR UPDATE");

      const rw = await ambilRw(client, rt.id_wilayah_rw);

      await client.query(
        `DELETE FROM wilayah_rt
         WHERE id_wilayah_rt = $1`,
        [id],
      );

      await catatAktivitasWilayah({
        req,
        aktivitas,
        keterangan:
          `Menghapus data ${formatRt(rt.nomor_rt)} ` +
          `pada ${formatRw(rw.nomor_rw)}.`,
        idReferensi: id,
        client,
      });
    });

    return sendSuccess(res, undefined, "Data RT berhasil dihapus.");
  } catch (error) {
    return handleError(req, res, next, error, aktivitas, id);
  }
}

// ======================================================
// EXPORT CONTROLLER
// ======================================================

module.exports = {
  listRw,
  getRw,
  listRt,
  getRt,
  createRw,
  updateRw,
  deleteRw,
  createRt,
  updateRt,
  deleteRt,
  getGeoJSONWilayah,
};
