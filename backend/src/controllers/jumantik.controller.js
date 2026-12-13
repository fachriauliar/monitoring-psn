const { pool, query } = require("../config/database");

// ======================================================
// QUERY DASAR DATA JUMANTIK
// ======================================================

const baseSelect = `
  SELECT
    j.id,
    'JMK-' || LPAD(j.id::text, 4, '0') AS kode_jumantik,
    j.jabatan,
    j.nama_lengkap,
    j.jenis_kelamin,
    j.nomor_hp,
    j.rt_id,
    rt.id_wilayah_rw AS rw_id,
    rt.nomor_rt,
    rw.nomor_rw,
    j.tanggal_bergabung,
    j.status,
    j.alamat_lengkap,
    j.keterangan,
    j.created_at,
    j.updated_at
  FROM jumantik j
  JOIN wilayah_rt rt
    ON rt.id_wilayah_rt = j.rt_id
  JOIN wilayah_rw rw
    ON rw.id_wilayah_rw = rt.id_wilayah_rw
`;

// ======================================================
// GET SELURUH DATA JUMANTIK
// ======================================================

const list = async (req, res, next) => {
  try {
    const { rows } = await query(`${baseSelect} ORDER BY j.nama_lengkap ASC`);

    return res.json({
      success: true,
      data: rows,
    });
  } catch (error) {
    console.error("ERROR LIST JUMANTIK:", error);
    next(error);
  }
};

// ======================================================
// GET DETAIL DATA JUMANTIK
// ======================================================

const detail = async (req, res, next) => {
  try {
    const { rows } = await query(`${baseSelect} WHERE j.id = $1`, [
      req.params.id,
    ]);

    if (!rows.length) {
      return res.status(404).json({
        success: false,
        message: "Data Jumantik tidak ditemukan.",
      });
    }

    return res.json({
      success: true,
      data: rows[0],
    });
  } catch (error) {
    console.error("ERROR DETAIL JUMANTIK:", error);
    next(error);
  }
};

// ======================================================
// VALIDASI DATA JUMANTIK
// ======================================================

const validatePayload = (body) => {
  const required = [
    "jabatan",
    "nama_lengkap",
    "jenis_kelamin",
    "rt_id",
    "rw_id",
    "nomor_hp",
    "tanggal_bergabung",
  ];

  const missing = required.filter(
    (key) =>
      body[key] === undefined ||
      body[key] === null ||
      String(body[key]).trim() === "",
  );

  if (missing.length) {
    return `Field wajib belum diisi: ${missing.join(", ")}.`;
  }

  if (!["Kader", "Koordinator"].includes(body.jabatan)) {
    return "Jabatan harus Kader atau Koordinator.";
  }

  if (!["Laki-laki", "Perempuan"].includes(body.jenis_kelamin)) {
    return "Jenis kelamin tidak valid.";
  }

  if (
    !Number.isInteger(Number(body.rt_id)) ||
    !Number.isInteger(Number(body.rw_id))
  ) {
    return "Wilayah RT atau RW tidak valid.";
  }

  const status = body.status || "Aktif";

  if (!["Aktif", "Nonaktif"].includes(status)) {
    return "Status harus Aktif atau Nonaktif.";
  }

  return null;
};

// ======================================================
// VALIDASI RT BERDASARKAN RW
// ======================================================

const ensureRtInRw = async (client, rtId, rwId) => {
  const { rows } = await client.query(
    `SELECT id_wilayah_rt
     FROM wilayah_rt
     WHERE id_wilayah_rt = $1
       AND id_wilayah_rw = $2`,
    [rtId, rwId],
  );

  return rows.length > 0;
};

// ======================================================
// TAMBAH DATA JUMANTIK
// ======================================================

const create = async (req, res, next) => {
  const validation = validatePayload(req.body);

  if (validation) {
    return res.status(400).json({
      success: false,
      message: validation,
    });
  }

  let client;

  try {
    client = await pool.connect();

    await client.query("BEGIN");

    const {
      rt_id,
      rw_id,
      jabatan,
      nama_lengkap,
      jenis_kelamin,
      nomor_hp,
      tanggal_bergabung,
      status = "Aktif",
      alamat_lengkap,
      keterangan,
    } = req.body;

    const validRt = await ensureRtInRw(client, rt_id, rw_id);

    if (!validRt) {
      await client.query("ROLLBACK");

      return res.status(400).json({
        success: false,
        message: "RT tidak sesuai dengan RW yang dipilih.",
      });
    }

    const result = await client.query(
      `INSERT INTO jumantik (
        jabatan,
        nama_lengkap,
        jenis_kelamin,
        rt_id,
        nomor_hp,
        tanggal_bergabung,
        status,
        alamat_lengkap,
        keterangan
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
      RETURNING id`,
      [
        jabatan,
        nama_lengkap.trim(),
        jenis_kelamin,
        rt_id,
        nomor_hp.trim(),
        tanggal_bergabung,
        status,
        alamat_lengkap || null,
        keterangan || null,
      ],
    );

    await client.query("COMMIT");

    return res.status(201).json({
      success: true,
      message: "Data Jumantik berhasil ditambahkan.",
      data: {
        id: result.rows[0].id,
      },
    });
  } catch (error) {
    if (client) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        console.error("ROLLBACK ERROR:", rollbackError.message);
      }
    }

    console.error("=================================");
    console.error("ERROR CREATE JUMANTIK");
    console.error("Message:", error.message);
    console.error("Code:", error.code);
    console.error("Detail:", error.detail);
    console.error("Table:", error.table);
    console.error("Column:", error.column);
    console.error("Constraint:", error.constraint);
    console.error("=================================");

    next(error);
  } finally {
    if (client) {
      client.release();
    }
  }
};

// ======================================================
// EDIT DATA JUMANTIK
// ======================================================

const update = async (req, res, next) => {
  const validation = validatePayload(req.body);

  if (validation) {
    return res.status(400).json({
      success: false,
      message: validation,
    });
  }

  let client;

  try {
    client = await pool.connect();

    await client.query("BEGIN");

    const {
      rt_id,
      rw_id,
      jabatan,
      nama_lengkap,
      jenis_kelamin,
      nomor_hp,
      tanggal_bergabung,
      status = "Aktif",
      alamat_lengkap,
      keterangan,
    } = req.body;

    const validRt = await ensureRtInRw(client, rt_id, rw_id);

    if (!validRt) {
      await client.query("ROLLBACK");

      return res.status(400).json({
        success: false,
        message: "RT tidak sesuai dengan RW yang dipilih.",
      });
    }

    const result = await client.query(
      `UPDATE jumantik
       SET
         jabatan = $1,
         nama_lengkap = $2,
         jenis_kelamin = $3,
         rt_id = $4,
         nomor_hp = $5,
         tanggal_bergabung = $6,
         status = $7,
         alamat_lengkap = $8,
         keterangan = $9,
         updated_at = NOW()
       WHERE id = $10
       RETURNING id`,
      [
        jabatan,
        nama_lengkap.trim(),
        jenis_kelamin,
        rt_id,
        nomor_hp.trim(),
        tanggal_bergabung,
        status,
        alamat_lengkap || null,
        keterangan || null,
        req.params.id,
      ],
    );

    if (!result.rowCount) {
      await client.query("ROLLBACK");

      return res.status(404).json({
        success: false,
        message: "Data Jumantik tidak ditemukan.",
      });
    }

    await client.query("COMMIT");

    return res.json({
      success: true,
      message: "Data Jumantik berhasil diperbarui.",
    });
  } catch (error) {
    if (client) {
      try {
        await client.query("ROLLBACK");
      } catch (rollbackError) {
        console.error("ROLLBACK ERROR:", rollbackError.message);
      }
    }

    console.error("ERROR UPDATE JUMANTIK:", error);
    next(error);
  } finally {
    if (client) {
      client.release();
    }
  }
};

// ======================================================
// HAPUS DATA JUMANTIK
// ======================================================

const remove = async (req, res, next) => {
  try {
    const result = await query("DELETE FROM jumantik WHERE id = $1", [
      req.params.id,
    ]);

    if (!result.rowCount) {
      return res.status(404).json({
        success: false,
        message: "Data Jumantik tidak ditemukan.",
      });
    }

    return res.json({
      success: true,
      message: "Data Jumantik berhasil dihapus.",
    });
  } catch (error) {
    console.error("ERROR DELETE JUMANTIK:", error);
    next(error);
  }
};

// ======================================================
// EXPORT CONTROLLER
// ======================================================

module.exports = {
  list,
  detail,
  create,
  update,
  remove,
};
