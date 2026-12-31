const { pool, query } = require("../config/database");

const {
  catatAktivitas,
  catatAktivitasAman,
  MODUL_AKTIVITAS,
  STATUS_AKTIVITAS,
} = require("../services/riwayatAktivitas.service");

// ======================================================
// QUERY DASAR DATA JUMANTIK
// ======================================================

const baseSelect = `
  SELECT
    j.id,
    'JMK-' || LPAD(j.id::text, GREATEST(4, LENGTH(j.id::text)), '0')
      AS kode_jumantik,
    j.jabatan,
    j.nama_lengkap,
    j.jenis_kelamin,
    j.nomor_hp,
    j.rt_id,
    j.rw_id,
    rt.nomor_rt,
    rw.nomor_rw,
    j.tanggal_bergabung,
    j.status,
    j.alamat_lengkap,
    j.keterangan,
    j.created_at,
    j.updated_at
  FROM jumantik j
  LEFT JOIN wilayah_rt rt
    ON rt.id_wilayah_rt = j.rt_id
    AND rt.id_wilayah_rw = j.rw_id
  JOIN wilayah_rw rw
    ON rw.id_wilayah_rw = j.rw_id
`;

// ======================================================
// HELPER VALIDASI ID
// ======================================================

const isValidId = (value) => {
  if (typeof value !== "string" && typeof value !== "number") {
    return false;
  }

  if (typeof value === "number" && !Number.isSafeInteger(value)) {
    return false;
  }

  const id = String(value).trim();

  if (!/^[1-9]\d{0,18}$/.test(id)) {
    return false;
  }

  return BigInt(id) <= 9223372036854775807n;
};

// ======================================================
// HELPER FORMAT KODE JUMANTIK
// ======================================================

const formatKodeJumantik = (id) => {
  return `JMK-${String(id).padStart(4, "0")}`;
};

// ======================================================
// HELPER VALIDASI TANGGAL
// ======================================================

const isValidDate = (value) => {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }

  const date = new Date(`${value}T00:00:00Z`);

  if (Number.isNaN(date.getTime())) {
    return false;
  }

  return date.toISOString().slice(0, 10) === value;
};

// ======================================================
// HELPER NORMALISASI DATA
// ======================================================

const normalizeText = (value) => {
  return typeof value === "string" ? value.trim() : "";
};

const normalizeOptionalText = (value) => {
  return normalizeText(value) || null;
};

// ======================================================
// HELPER PENCATATAN RIWAYAT AKTIVITAS JUMANTIK
// ======================================================

const catatAktivitasJumantik = async ({
  req,
  aktivitas,
  keterangan,
  status = STATUS_AKTIVITAS.BERHASIL,
  idReferensi = null,
  client = null,
}) => {
  const options = {
    req,
    modul: MODUL_AKTIVITAS.DATA_JUMANTIK,
    aktivitas,
    keterangan,
    status,
    id_referensi: idReferensi,
  };

  if (client) {
    return catatAktivitas({
      ...options,
      client,
    });
  }

  return catatAktivitasAman(options);
};

// ======================================================
// HELPER RESPONS AKTIVITAS GAGAL
// ======================================================

const sendAktivitasGagal = async ({
  req,
  res,
  statusCode = 400,
  aktivitas,
  message,
  keterangan,
  idReferensi = null,
}) => {
  await catatAktivitasJumantik({
    req,
    aktivitas,
    keterangan,
    status: STATUS_AKTIVITAS.GAGAL,
    idReferensi,
  });

  return res.status(statusCode).json({
    success: false,
    message,
  });
};

// ======================================================
// HELPER TRANSAKSI DATABASE
// ======================================================

const rollbackTransaction = async (client) => {
  if (!client) {
    return;
  }

  try {
    await client.query("ROLLBACK");
  } catch (error) {
    console.error("[JUMANTIK] ROLLBACK ERROR:", error.code || "ROLLBACK_ERROR");

    // Koneksi bermasalah tidak dikembalikan ke pool.
    client.release(true);

    return;
  }

  client.release();
};

// ======================================================
// GET SELURUH DATA JUMANTIK
// ======================================================

const list = async (req, res, next) => {
  try {
    const { rows } = await query(
      `
        ${baseSelect}

        ORDER BY
          j.nama_lengkap ASC,
          j.id ASC
      `,
    );

    return res.status(200).json({
      success: true,
      data: rows,
    });
  } catch (error) {
    console.error("[JUMANTIK] ERROR LIST:", error.code || "LIST_ERROR");

    return next(error);
  }
};

// ======================================================
// GET DETAIL DATA JUMANTIK
// ======================================================

const detail = async (req, res, next) => {
  try {
    const { id } = req.params;

    if (!isValidId(id)) {
      return res.status(400).json({
        success: false,
        message: "ID Jumantik tidak valid.",
      });
    }

    const { rows } = await query(
      `
        ${baseSelect}

        WHERE j.id = $1
      `,
      [id],
    );

    if (!rows.length) {
      return res.status(404).json({
        success: false,
        message: "Data Jumantik tidak ditemukan.",
      });
    }

    return res.status(200).json({
      success: true,
      data: rows[0],
    });
  } catch (error) {
    console.error("[JUMANTIK] ERROR DETAIL:", error.code || "DETAIL_ERROR");

    return next(error);
  }
};

// ======================================================
// VALIDASI DATA JUMANTIK
// ======================================================

const isEmptyRt = (value) =>
  value == null || (typeof value === "string" && value.trim() === "");

const validatePayload = (body) => {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return "Data Jumantik tidak valid.";
  }

  const required = [
    "jabatan",
    "nama_lengkap",
    "jenis_kelamin",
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

  const textFields = [
    "jabatan",
    "nama_lengkap",
    "jenis_kelamin",
    "nomor_hp",
    "tanggal_bergabung",
  ];

  for (const field of textFields) {
    if (typeof body[field] !== "string") {
      return `Field ${field} tidak valid.`;
    }
  }

  if (!["Kader", "Koordinator"].includes(body.jabatan)) {
    return "Jabatan harus Kader atau Koordinator.";
  }

  if (!["Laki-laki", "Perempuan"].includes(body.jenis_kelamin)) {
    return "Jenis kelamin tidak valid.";
  }

  if (!isValidId(body.rw_id)) {
    return "Wilayah RW tidak valid.";
  }

  if (!isEmptyRt(body.rt_id) && !isValidId(body.rt_id)) {
    return "Wilayah RT tidak valid.";
  }

  if (!isValidDate(body.tanggal_bergabung)) {
    return "Tanggal bergabung tidak valid.";
  }

  const status = body.status ?? "Aktif";

  if (!["Aktif", "Nonaktif"].includes(status)) {
    return "Status harus Aktif atau Nonaktif.";
  }

  const optionalFields = ["alamat_lengkap", "keterangan"];

  for (const field of optionalFields) {
    if (
      body[field] !== undefined &&
      body[field] !== null &&
      typeof body[field] !== "string"
    ) {
      return `Field ${field} tidak valid.`;
    }
  }

  return null;
};

// ======================================================
// NORMALISASI PAYLOAD DATA JUMANTIK
// ======================================================

const normalizePayload = (body) => {
  return {
    rt_id: isEmptyRt(body.rt_id) ? null : String(body.rt_id).trim(),
    rw_id: String(body.rw_id).trim(),
    jabatan: body.jabatan,
    nama_lengkap: normalizeText(body.nama_lengkap),
    jenis_kelamin: body.jenis_kelamin,
    nomor_hp: normalizeText(body.nomor_hp),
    tanggal_bergabung: body.tanggal_bergabung,
    status: body.status ?? "Aktif",
    alamat_lengkap: normalizeOptionalText(body.alamat_lengkap),
    keterangan: normalizeOptionalText(body.keterangan),
  };
};

// ======================================================
// VALIDASI RT BERDASARKAN RW
// ======================================================

const ensureRtInRw = async (client, rtId, rwId) => {
  // Jika RT kosong, cukup pastikan RW tersedia.
  if (rtId === null) {
    const { rows } = await client.query(
      `SELECT id_wilayah_rw, nomor_rw, NULL AS nomor_rt
       FROM wilayah_rw
       WHERE id_wilayah_rw = $1
       FOR SHARE`,
      [rwId],
    );

    return rows[0] || null;
  }

  const { rows } = await client.query(
    `
      SELECT
        rt.id_wilayah_rt,
        rt.nomor_rt,
        rw.id_wilayah_rw,
        rw.nomor_rw

      FROM wilayah_rt rt

      JOIN wilayah_rw rw
        ON rw.id_wilayah_rw = rt.id_wilayah_rw

      WHERE rt.id_wilayah_rt = $1
        AND rt.id_wilayah_rw = $2

      FOR SHARE OF rt, rw
    `,
    [rtId, rwId],
  );

  return rows[0] || null;
};

// ======================================================
// TAMBAH DATA JUMANTIK
// ======================================================

const create = async (req, res, next) => {
  let client = null;

  const aktivitas = "Menambahkan Data Jumantik";

  try {
    const validation = validatePayload(req.body);

    if (validation) {
      return await sendAktivitasGagal({
        req,
        res,
        aktivitas,
        message: validation,
        keterangan:
          "Penambahan data Jumantik gagal karena data yang dimasukkan tidak valid.",
      });
    }

    const {
      rt_id,
      rw_id,
      jabatan,
      nama_lengkap,
      jenis_kelamin,
      nomor_hp,
      tanggal_bergabung,
      status,
      alamat_lengkap,
      keterangan,
    } = normalizePayload(req.body);

    client = await pool.connect();

    await client.query("BEGIN");

    // Memastikan RT sesuai dengan RW yang dipilih.
    const wilayah = await ensureRtInRw(client, rt_id, rw_id);

    if (!wilayah) {
      await rollbackTransaction(client);

      client = null;

      return await sendAktivitasGagal({
        req,
        res,
        aktivitas,
        message:
          rt_id === null
            ? "Wilayah RW tidak ditemukan."
            : "RT tidak sesuai dengan RW yang dipilih.",
        keterangan:
          "Penambahan data Jumantik gagal karena wilayah tidak valid.",
      });
    }

    // Menyimpan data Jumantik.
    const result = await client.query(
      `
        INSERT INTO jumantik (
          jabatan,
          nama_lengkap,
          jenis_kelamin,
          rt_id,
          rw_id,
          nomor_hp,
          tanggal_bergabung,
          status,
          alamat_lengkap,
          keterangan
        )

        VALUES (
          $1,
          $2,
          $3,
          $4,
          $5,
          $6,
          $7,
          $8,
          $9,
          $10
        )

        RETURNING
          id,
          jabatan,
          status
      `,
      [
        jabatan,
        nama_lengkap,
        jenis_kelamin,
        rt_id,
        rw_id,
        nomor_hp,
        tanggal_bergabung,
        status,
        alamat_lengkap,
        keterangan,
      ],
    );

    const dataJumantik = result.rows[0];

    const kodeJumantik = formatKodeJumantik(dataJumantik.id);
    const namaWilayah =
      wilayah.nomor_rt == null
        ? `RW ${wilayah.nomor_rw} (tanpa RT)`
        : `RT ${wilayah.nomor_rt}/RW ${wilayah.nomor_rw}`;

    // Mencatat riwayat aktivitas dalam transaksi.
    await catatAktivitasJumantik({
      req,
      aktivitas,
      keterangan:
        `Menambahkan data Jumantik ${kodeJumantik} ` +
        `dengan jabatan ${dataJumantik.jabatan} ` +
        `di ${namaWilayah} ` +
        `dengan status ${dataJumantik.status}.`,
      status: STATUS_AKTIVITAS.BERHASIL,
      idReferensi: dataJumantik.id,
      client,
    });

    await client.query("COMMIT");

    client.release();
    client = null;

    return res.status(201).json({
      success: true,
      message: "Data Jumantik berhasil ditambahkan.",
      data: {
        id: dataJumantik.id,
      },
    });
  } catch (error) {
    if (client) {
      await rollbackTransaction(client);

      client = null;
    }

    // Mencatat kegagalan setelah transaksi dibatalkan.
    await catatAktivitasJumantik({
      req,
      aktivitas,
      keterangan:
        "Penambahan data Jumantik gagal karena terjadi kesalahan pada sistem.",
      status: STATUS_AKTIVITAS.GAGAL,
    });

    console.error("[JUMANTIK] ERROR CREATE:", error.code || "CREATE_ERROR");

    return next(error);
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
  let client = null;

  const aktivitas = "Memperbarui Data Jumantik";

  const { id } = req.params;

  try {
    if (!isValidId(id)) {
      return await sendAktivitasGagal({
        req,
        res,
        aktivitas,
        message: "ID Jumantik tidak valid.",
        keterangan: "Perubahan data Jumantik gagal karena ID tidak valid.",
      });
    }

    const validation = validatePayload(req.body);

    if (validation) {
      return await sendAktivitasGagal({
        req,
        res,
        aktivitas,
        message: validation,
        keterangan:
          `Perubahan data Jumantik ${formatKodeJumantik(id)} ` +
          "gagal karena data yang dimasukkan tidak valid.",
        idReferensi: id,
      });
    }

    const {
      rt_id,
      rw_id,
      jabatan,
      nama_lengkap,
      jenis_kelamin,
      nomor_hp,
      tanggal_bergabung,
      status,
      alamat_lengkap,
      keterangan,
    } = normalizePayload(req.body);

    client = await pool.connect();

    await client.query("BEGIN");

    // Memastikan RT sesuai dengan RW.
    const wilayah = await ensureRtInRw(client, rt_id, rw_id);

    if (!wilayah) {
      await rollbackTransaction(client);

      client = null;

      return await sendAktivitasGagal({
        req,
        res,
        aktivitas,
        message:
          rt_id === null
            ? "Wilayah RW tidak ditemukan."
            : "RT tidak sesuai dengan RW yang dipilih.",
        keterangan:
          `Perubahan data Jumantik ${formatKodeJumantik(id)} ` +
          "gagal karena wilayah tidak valid.",
        idReferensi: id,
      });
    }

    // Mengambil dan mengunci data sebelum perubahan.
    const beforeResult = await client.query(
      `
        SELECT
          id,
          jabatan,
          nama_lengkap,
          jenis_kelamin,
          rt_id,
          rw_id,
          nomor_hp,
          tanggal_bergabung::text AS tanggal_bergabung,
          status,
          alamat_lengkap,
          keterangan

        FROM jumantik

        WHERE id = $1

        FOR UPDATE
      `,
      [id],
    );

    if (!beforeResult.rowCount) {
      await rollbackTransaction(client);

      client = null;

      return await sendAktivitasGagal({
        req,
        res,
        statusCode: 404,
        aktivitas,
        message: "Data Jumantik tidak ditemukan.",
        keterangan:
          `Perubahan data Jumantik ${formatKodeJumantik(id)} ` +
          "gagal karena data tidak ditemukan.",
        idReferensi: id,
      });
    }

    const dataSebelum = beforeResult.rows[0];

    // Memperbarui data Jumantik.
    const result = await client.query(
      `
        UPDATE jumantik

        SET
          jabatan = $1,
          nama_lengkap = $2,
          jenis_kelamin = $3,
          rt_id = $4,
          rw_id = $5,
          nomor_hp = $6,
          tanggal_bergabung = $7,
          status = $8,
          alamat_lengkap = $9,
          keterangan = $10,
          updated_at = NOW()

        WHERE id = $11

        RETURNING
          id,
          jabatan,
          nama_lengkap,
          jenis_kelamin,
          rt_id,
          rw_id,
          nomor_hp,
          tanggal_bergabung::text AS tanggal_bergabung,
          status,
          alamat_lengkap,
          keterangan
      `,
      [
        jabatan,
        nama_lengkap,
        jenis_kelamin,
        rt_id,
        rw_id,
        nomor_hp,
        tanggal_bergabung,
        status,
        alamat_lengkap,
        keterangan,
        id,
      ],
    );

    const dataSesudah = result.rows[0];

    // Menentukan bagian data yang mengalami perubahan.
    const fieldPerubahan = {
      jabatan: "jabatan",
      nama_lengkap: "nama lengkap",
      jenis_kelamin: "jenis kelamin",
      rt_id: "wilayah RT",
      rw_id: "wilayah RW",
      nomor_hp: "nomor HP",
      tanggal_bergabung: "tanggal bergabung",
      status: "status",
      alamat_lengkap: "alamat lengkap",
      keterangan: "keterangan",
    };

    const perubahan = Object.entries(fieldPerubahan)
      .filter(([field]) => {
        const sebelum = String(dataSebelum[field] ?? "");

        const sesudah = String(dataSesudah[field] ?? "");

        return sebelum !== sesudah;
      })
      .map(([, label]) => label);

    const kodeJumantik = formatKodeJumantik(dataSesudah.id);

    let deskripsiAktivitas;

    if (perubahan.length > 0) {
      deskripsiAktivitas =
        `Memperbarui data Jumantik ${kodeJumantik}. ` +
        `Data yang diubah: ${perubahan.join(", ")}.`;
    } else {
      deskripsiAktivitas =
        `Menyimpan kembali data Jumantik ${kodeJumantik} ` +
        "tanpa perubahan isi data.";
    }

    // Menambahkan informasi perubahan status.
    if (dataSebelum.status !== dataSesudah.status) {
      deskripsiAktivitas +=
        ` Status berubah dari ${dataSebelum.status} ` +
        `menjadi ${dataSesudah.status}.`;
    }

    // Menambahkan informasi perpindahan wilayah.
    if (
      String(dataSebelum.rt_id ?? "") !== String(dataSesudah.rt_id ?? "") ||
      String(dataSebelum.rw_id ?? "") !== String(dataSesudah.rw_id ?? "")
    ) {
      const namaWilayah =
        wilayah.nomor_rt == null
          ? `RW ${wilayah.nomor_rw} (tanpa RT)`
          : `RT ${wilayah.nomor_rt}/RW ${wilayah.nomor_rw}`;

      deskripsiAktivitas += ` Wilayah baru: ${namaWilayah}.`;
    }

    // Mencatat riwayat aktivitas dalam transaksi.
    await catatAktivitasJumantik({
      req,
      aktivitas,
      keterangan: deskripsiAktivitas,
      status: STATUS_AKTIVITAS.BERHASIL,
      idReferensi: dataSesudah.id,
      client,
    });

    await client.query("COMMIT");

    client.release();
    client = null;

    return res.status(200).json({
      success: true,
      message: "Data Jumantik berhasil diperbarui.",
    });
  } catch (error) {
    if (client) {
      await rollbackTransaction(client);

      client = null;
    }

    await catatAktivitasJumantik({
      req,
      aktivitas,
      keterangan:
        "Perubahan data Jumantik gagal karena terjadi kesalahan pada sistem.",
      status: STATUS_AKTIVITAS.GAGAL,
      idReferensi: isValidId(id) ? id : null,
    });

    console.error("[JUMANTIK] ERROR UPDATE:", error.code || "UPDATE_ERROR");

    return next(error);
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
  let client = null;

  const aktivitas = "Menghapus Data Jumantik";

  const { id } = req.params;

  try {
    if (!isValidId(id)) {
      return await sendAktivitasGagal({
        req,
        res,
        aktivitas,
        message: "ID Jumantik tidak valid.",
        keterangan: "Penghapusan data Jumantik gagal karena ID tidak valid.",
      });
    }

    client = await pool.connect();

    await client.query("BEGIN");

    // Menghapus sekaligus mengambil identitas data.
    const result = await client.query(
      `
        DELETE FROM jumantik

        WHERE id = $1

        RETURNING
          id,
          jabatan,
          status
      `,
      [id],
    );

    if (!result.rowCount) {
      await rollbackTransaction(client);

      client = null;

      return await sendAktivitasGagal({
        req,
        res,
        statusCode: 404,
        aktivitas,
        message: "Data Jumantik tidak ditemukan.",
        keterangan:
          `Penghapusan data Jumantik ${formatKodeJumantik(id)} ` +
          "gagal karena data tidak ditemukan.",
        idReferensi: id,
      });
    }

    const dataJumantik = result.rows[0];

    const kodeJumantik = formatKodeJumantik(dataJumantik.id);

    // Mencatat riwayat sebelum transaksi disimpan.
    await catatAktivitasJumantik({
      req,
      aktivitas,
      keterangan:
        `Menghapus data Jumantik ${kodeJumantik} ` +
        `dengan jabatan ${dataJumantik.jabatan} ` +
        `dan status ${dataJumantik.status}.`,
      status: STATUS_AKTIVITAS.BERHASIL,
      idReferensi: dataJumantik.id,
      client,
    });

    await client.query("COMMIT");

    client.release();
    client = null;

    return res.status(200).json({
      success: true,
      message: "Data Jumantik berhasil dihapus.",
    });
  } catch (error) {
    if (client) {
      await rollbackTransaction(client);

      client = null;
    }

    await catatAktivitasJumantik({
      req,
      aktivitas,
      keterangan:
        "Penghapusan data Jumantik gagal karena terjadi kesalahan pada sistem.",
      status: STATUS_AKTIVITAS.GAGAL,
      idReferensi: isValidId(id) ? id : null,
    });

    console.error("[JUMANTIK] ERROR DELETE:", error.code || "DELETE_ERROR");

    return next(error);
  } finally {
    if (client) {
      client.release();
    }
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
