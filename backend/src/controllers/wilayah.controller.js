const { query } = require("../config/database");

// ======================================================
// HELPER RESPONSE ERROR
// ======================================================

function sendError(res, status, message) {
  return res.status(status).json({
    success: false,
    message,
  });
}

function handleDatabaseError(error, res, next) {
  if (error.code === "23505") {
    return sendError(
      res,
      409,
      "Nomor RW atau nomor RT pada RW tersebut sudah digunakan.",
    );
  }

  if (error.code === "23503") {
    return sendError(
      res,
      409,
      "Data wilayah masih memiliki relasi dengan data lain.",
    );
  }

  if (error.code === "23514" || error.code === "22P02") {
    return sendError(res, 400, "Data yang dikirim tidak valid.");
  }

  return next(error);
}

// ======================================================
// GET SELURUH DATA RW
// GET /api/wilayah/rw
// ======================================================

async function listRw(req, res, next) {
  try {
    const result = await query(`
      SELECT
        rw.id_wilayah_rw,
        rw.nomor_rw,
        rw.nama_rw,
        rw.nama_ketua_rw,
        rw.telepon_ketua_rw,
        rw.alamat_sekretariat,
        rw.keterangan,
        rw.created_at,
        rw.updated_at,

        COUNT(rt.id_wilayah_rt)::int AS jumlah_rt,

        COALESCE(
          json_agg(
            json_build_object(
              'id_wilayah_rt', rt.id_wilayah_rt,
              'id_wilayah_rw', rt.id_wilayah_rw,
              'nomor_rt', rt.nomor_rt,
              'nama_rt', rt.nama_rt,
              'nama_ketua_rt', rt.nama_ketua_rt,
              'telepon_ketua_rt', rt.telepon_ketua_rt,
              'jumlah_rumah', rt.jumlah_rumah,
              'alamat_wilayah', rt.alamat_wilayah,
              'keterangan', rt.keterangan
            )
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

    return res.json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    next(error);
  }
}

// ======================================================
// GET DETAIL RW
// GET /api/wilayah/rw/:id
// ======================================================

async function getRw(req, res, next) {
  try {
    const result = await query(
      `
        SELECT
          rw.id_wilayah_rw,
          rw.nomor_rw,
          rw.nama_rw,
          rw.nama_ketua_rw,
          rw.telepon_ketua_rw,
          rw.alamat_sekretariat,
          rw.keterangan,
          rw.created_at,
          rw.updated_at,

          COUNT(rt.id_wilayah_rt)::int AS jumlah_rt

        FROM wilayah_rw rw

        LEFT JOIN wilayah_rt rt
          ON rt.id_wilayah_rw = rw.id_wilayah_rw

        WHERE rw.id_wilayah_rw = $1

        GROUP BY rw.id_wilayah_rw
      `,
      [req.params.id],
    );

    if (!result.rowCount) {
      return sendError(res, 404, "Data RW tidak ditemukan.");
    }

    return res.json({
      success: true,
      data: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
}

// ======================================================
// GET SELURUH RT BERDASARKAN RW
// GET /api/wilayah/rw/:rwId/rt
// ======================================================

async function listRt(req, res, next) {
  try {
    const rw = await query(
      `
        SELECT id_wilayah_rw
        FROM wilayah_rw
        WHERE id_wilayah_rw = $1
      `,
      [req.params.rwId],
    );

    if (!rw.rowCount) {
      return sendError(res, 404, "Data RW tidak ditemukan.");
    }

    const result = await query(
      `
        SELECT
          id_wilayah_rt,
          id_wilayah_rw,
          nomor_rt,
          nama_rt,
          nama_ketua_rt,
          telepon_ketua_rt,
          jumlah_rumah,
          alamat_wilayah,
          keterangan,
          created_at,
          updated_at

        FROM wilayah_rt

        WHERE id_wilayah_rw = $1

        ORDER BY nomor_rt
      `,
      [req.params.rwId],
    );

    return res.json({
      success: true,
      data: result.rows,
    });
  } catch (error) {
    next(error);
  }
}

// ======================================================
// GET DETAIL RT
// GET /api/wilayah/rt/:id
// ======================================================

async function getRt(req, res, next) {
  try {
    const result = await query(
      `
        SELECT
          rt.id_wilayah_rt,
          rt.id_wilayah_rw,
          rt.nomor_rt,
          rt.nama_rt,
          rt.nama_ketua_rt,
          rt.telepon_ketua_rt,
          rt.jumlah_rumah,
          rt.alamat_wilayah,
          rt.keterangan,
          rt.created_at,
          rt.updated_at,

          rw.nomor_rw,
          rw.nama_rw

        FROM wilayah_rt rt

        INNER JOIN wilayah_rw rw
          ON rw.id_wilayah_rw = rt.id_wilayah_rw

        WHERE rt.id_wilayah_rt = $1
      `,
      [req.params.id],
    );

    if (!result.rowCount) {
      return sendError(res, 404, "Data RT tidak ditemukan.");
    }

    return res.json({
      success: true,
      data: result.rows[0],
    });
  } catch (error) {
    next(error);
  }
}

// ======================================================
// TAMBAH DATA RW
// POST /api/wilayah/rw
// ======================================================

async function createRw(req, res, next) {
  const {
    nomor_rw,
    nama_rw,
    nama_ketua_rw,
    telepon_ketua_rw,
    alamat_sekretariat,
    keterangan,
  } = req.body;

  if (
    nomor_rw === undefined ||
    nomor_rw === null ||
    String(nomor_rw).trim() === "" ||
    !String(nama_rw || "").trim()
  ) {
    return sendError(res, 400, "Nomor RW dan nama RW wajib diisi.");
  }

  try {
    const result = await query(
      `
        INSERT INTO wilayah_rw (
          nomor_rw,
          nama_rw,
          nama_ketua_rw,
          telepon_ketua_rw,
          alamat_sekretariat,
          keterangan
        )

        VALUES ($1, $2, $3, $4, $5, $6)

        RETURNING *
      `,
      [
        Number(nomor_rw),
        String(nama_rw).trim(),
        nama_ketua_rw || null,
        telepon_ketua_rw || null,
        alamat_sekretariat || null,
        keterangan || null,
      ],
    );

    return res.status(201).json({
      success: true,
      message: "Data RW berhasil ditambahkan.",
      data: {
        ...result.rows[0],
        jumlah_rt: 0,
        rt: [],
      },
    });
  } catch (error) {
    handleDatabaseError(error, res, next);
  }
}

// ======================================================
// EDIT DATA RW
// PUT /api/wilayah/rw/:id
// ======================================================

async function updateRw(req, res, next) {
  const {
    nomor_rw,
    nama_rw,
    nama_ketua_rw,
    telepon_ketua_rw,
    alamat_sekretariat,
    keterangan,
  } = req.body;

  if (
    nomor_rw === undefined ||
    nomor_rw === null ||
    String(nomor_rw).trim() === "" ||
    !String(nama_rw || "").trim()
  ) {
    return sendError(res, 400, "Nomor RW dan nama RW wajib diisi.");
  }

  try {
    const result = await query(
      `
        UPDATE wilayah_rw

        SET
          nomor_rw = $1,
          nama_rw = $2,
          nama_ketua_rw = $3,
          telepon_ketua_rw = $4,
          alamat_sekretariat = $5,
          keterangan = $6,
          updated_at = NOW()

        WHERE id_wilayah_rw = $7

        RETURNING *
      `,
      [
        Number(nomor_rw),
        String(nama_rw).trim(),
        nama_ketua_rw || null,
        telepon_ketua_rw || null,
        alamat_sekretariat || null,
        keterangan || null,
        req.params.id,
      ],
    );

    if (!result.rowCount) {
      return sendError(res, 404, "Data RW tidak ditemukan.");
    }

    return res.json({
      success: true,
      message: "Data RW berhasil diperbarui.",
      data: result.rows[0],
    });
  } catch (error) {
    handleDatabaseError(error, res, next);
  }
}

// ======================================================
// HAPUS DATA RW
// DELETE /api/wilayah/rw/:id
// ======================================================

async function deleteRw(req, res, next) {
  try {
    const result = await query(
      `
        DELETE FROM wilayah_rw

        WHERE id_wilayah_rw = $1

        RETURNING id_wilayah_rw
      `,
      [req.params.id],
    );

    if (!result.rowCount) {
      return sendError(res, 404, "Data RW tidak ditemukan.");
    }

    return res.json({
      success: true,
      message: "Data RW berhasil dihapus.",
    });
  } catch (error) {
    if (error.code === "23503") {
      return sendError(
        res,
        409,
        "RW tidak dapat dihapus karena masih memiliki data RT. Hapus data RT terlebih dahulu.",
      );
    }

    next(error);
  }
}

// ======================================================
// TAMBAH DATA RT
// POST /api/wilayah/rw/:rwId/rt
// ======================================================

async function createRt(req, res, next) {
  const {
    nomor_rt,
    nama_rt,
    nama_ketua_rt,
    telepon_ketua_rt,
    jumlah_rumah,
    alamat_wilayah,
    keterangan,
  } = req.body;

  if (!String(nomor_rt || "").trim() || !String(nama_rt || "").trim()) {
    return sendError(res, 400, "Nomor RT dan nama RT wajib diisi.");
  }

  const jumlahRumah =
    jumlah_rumah === "" || jumlah_rumah == null ? null : Number(jumlah_rumah);

  if (
    jumlahRumah !== null &&
    (!Number.isInteger(jumlahRumah) || jumlahRumah < 0)
  ) {
    return sendError(
      res,
      400,
      "Jumlah rumah harus berupa bilangan bulat nol atau lebih.",
    );
  }

  try {
    const result = await query(
      `
        INSERT INTO wilayah_rt (
          id_wilayah_rw,
          nomor_rt,
          nama_rt,
          nama_ketua_rt,
          telepon_ketua_rt,
          jumlah_rumah,
          alamat_wilayah,
          keterangan
        )

        VALUES ($1, $2, $3, $4, $5, $6, $7, $8)

        RETURNING *
      `,
      [
        req.params.rwId,
        String(nomor_rt).trim(),
        String(nama_rt).trim(),
        nama_ketua_rt || null,
        telepon_ketua_rt || null,
        jumlahRumah,
        alamat_wilayah || null,
        keterangan || null,
      ],
    );

    return res.status(201).json({
      success: true,
      message: "Data RT berhasil ditambahkan.",
      data: result.rows[0],
    });
  } catch (error) {
    handleDatabaseError(error, res, next);
  }
}

// ======================================================
// EDIT DATA RT
// PUT /api/wilayah/rt/:id
// ======================================================

async function updateRt(req, res, next) {
  const {
    nomor_rt,
    nama_rt,
    nama_ketua_rt,
    telepon_ketua_rt,
    jumlah_rumah,
    alamat_wilayah,
    keterangan,
  } = req.body;

  if (!String(nomor_rt || "").trim() || !String(nama_rt || "").trim()) {
    return sendError(res, 400, "Nomor RT dan nama RT wajib diisi.");
  }

  const jumlahRumah =
    jumlah_rumah === "" || jumlah_rumah == null ? null : Number(jumlah_rumah);

  if (
    jumlahRumah !== null &&
    (!Number.isInteger(jumlahRumah) || jumlahRumah < 0)
  ) {
    return sendError(
      res,
      400,
      "Jumlah rumah harus berupa bilangan bulat nol atau lebih.",
    );
  }

  try {
    const result = await query(
      `
        UPDATE wilayah_rt

        SET
          nomor_rt = $1,
          nama_rt = $2,
          nama_ketua_rt = $3,
          telepon_ketua_rt = $4,
          jumlah_rumah = $5,
          alamat_wilayah = $6,
          keterangan = $7,
          updated_at = NOW()

        WHERE id_wilayah_rt = $8

        RETURNING *
      `,
      [
        String(nomor_rt).trim(),
        String(nama_rt).trim(),
        nama_ketua_rt || null,
        telepon_ketua_rt || null,
        jumlahRumah,
        alamat_wilayah || null,
        keterangan || null,
        req.params.id,
      ],
    );

    if (!result.rowCount) {
      return sendError(res, 404, "Data RT tidak ditemukan.");
    }

    return res.json({
      success: true,
      message: "Data RT berhasil diperbarui.",
      data: result.rows[0],
    });
  } catch (error) {
    handleDatabaseError(error, res, next);
  }
}

// ======================================================
// HAPUS DATA RT
// DELETE /api/wilayah/rt/:id
// ======================================================

async function deleteRt(req, res, next) {
  try {
    const result = await query(
      `
        DELETE FROM wilayah_rt

        WHERE id_wilayah_rt = $1

        RETURNING id_wilayah_rt
      `,
      [req.params.id],
    );

    if (!result.rowCount) {
      return sendError(res, 404, "Data RT tidak ditemukan.");
    }

    return res.json({
      success: true,
      message: "Data RT berhasil dihapus.",
    });
  } catch (error) {
    next(error);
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
};
