// Mengatur validasi permintaan, otorisasi dan pemilihan format ekspor.
const { analisis } = require("../services/grafikEkspor.service");
const { configs, limit } = require("../config/ekspor.config");
const {
  date,
  prepareEkspor,
  susunDataEkspor,
  susunWilayah,
} = require("../services/ekspor.service");
const {
  sendExport,
  sendWilayah,
  sendPemeriksaan,
} = require("../services/formatEkspor.service");
const {
  sendDokumentasi,
  BATAS_DOKUMENTASI,
} = require("../services/dokumentasiEkspor.service");
const { catatAktivitasAman } = require("../services/riwayatAktivitas.service");

async function prosesEkspor(req, res, next, metadataOnly) {
  try {
    res.set("Cache-Control", "no-store");
    const jenis = req.params.jenis;
    if (!Object.hasOwn(configs, jenis))
      return res
        .status(404)
        .json({ success: false, message: "Jenis ekspor tidak tersedia." });
    const c = configs[jenis];
    if (c.super && req.user.role !== "superadmin")
      return res
        .status(403)
        .json({ success: false, message: "Akses ditolak." });
    const {
      filter = {},
      awal = "",
      akhir = "",
      format = jenis === "dokumentasi" ? "pdf" : "xlsx",
    } = req.body || {};
    if (
      !filter ||
      typeof filter !== "object" ||
      Array.isArray(filter) ||
      Object.keys(filter).some(
        (k) =>
          !Object.hasOwn(c.filters, k) ||
          !Array.isArray(filter[k]) ||
          filter[k].length > 1000 ||
          filter[k].some((v) => typeof v !== "string" || v.length > 500),
      ) ||
      [awal, akhir].some(
        (v) =>
          typeof v !== "string" ||
          (v && (!/^\d{4}-\d{2}-\d{2}$/.test(v) || date(v) !== v)),
      ) ||
      (awal && akhir && awal > akhir) ||
      !(
        jenis === "dokumentasi" ? ["pdf", "zip"] : ["xlsx", "pdf", "csv"]
      ).includes(format)
    )
      return res
        .status(400)
        .json({ success: false, message: "Filter tidak valid." });
    const { selected, metadata } = await prepareEkspor(jenis, c, {
      filter,
      awal,
      akhir,
    });
    const batas = jenis === "dokumentasi" ? BATAS_DOKUMENTASI : limit;
    if (metadataOnly)
      return res.json({ success: true, data: { ...metadata, limit: batas } });
    if (!selected.length || selected.length > batas)
      return res
        .status(400)
        .json({
          success: false,
          message: `Jumlah data harus 1–${batas.toLocaleString("id-ID")}.`,
        });
    const { headers, records } = susunDataEkspor(c, selected);
    const filename = `ekspor-${jenis}-${new Date().toISOString().slice(0, 10)}`;
    await catatAktivitasAman({
      req,
      modul: c.modul,
      aktivitas: "Permintaan Ekspor Data",
      keterangan: `${jenis}: ${selected.length} data, format ${format}`,
    });
    if (jenis === "dokumentasi")
      return await sendDokumentasi(
        res,
        format,
        selected,
        headers,
        records,
        filename,
        { awal, akhir },
      );
    if (jenis === "wilayah")
      return await sendWilayah(res, format, susunWilayah(selected), filename);
    // PDF pemeriksaan memiliki analisis visual; format lain tetap memakai tabel.
    if (jenis === "pemeriksaan" && format === "pdf")
      return await sendPemeriksaan(
        res,
        headers,
        records,
        filename,
        analisis(
          selected,
          filter,
          awal || metadata.awal,
          akhir || metadata.akhir,
        ),
      );
    return await sendExport(res, format, headers, records, filename, jenis);
  } catch (e) {
    if ([400, 413].includes(e.status))
      return res.status(e.status).json({ success: false, message: e.message });
    return next(e);
  }
}
function getMetadataEkspor(req, res, next) {
  return prosesEkspor(req, res, next, true);
}
function eksporData(req, res, next) {
  return prosesEkspor(req, res, next, false);
}
module.exports = { getMetadataEkspor, eksporData };
