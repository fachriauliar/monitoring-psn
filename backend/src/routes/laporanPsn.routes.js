const router = require("express").Router();

const authenticate = require("../middlewares/authenticate");
const authorize = require("../middlewares/authorize");
const requirePasswordChanged = require("../middlewares/requirePasswordChanged");

const {
  getPemantauanPublik,
  getPerkembanganPublik,
  getLaporanPsn,
  syncLaporanPsn,
  validasiLaporanPsn,
  perbaikanDataLaporanPsn,
} = require("../controllers/laporanPsn.controller");

// Endpoint publik

router.get("/publik", getPemantauanPublik);

router.get("/publik/perkembangan", getPerkembanganPublik);

// Autentikasi

router.use(authenticate, requirePasswordChanged);

// Endpoint admin dan superadmin

router.get("/", authorize("admin", "superadmin"), getLaporanPsn);

router.post("/sync", authorize("admin", "superadmin"), syncLaporanPsn);

// Endpoint admin

router.post("/:id/validasi", authorize("admin"), validasiLaporanPsn);

router.put("/:id/perbaikan", authorize("admin"), perbaikanDataLaporanPsn);

module.exports = router;
