const router = require("express").Router();

const authenticate = require("../middlewares/authenticate");
const authorize = require("../middlewares/authorize");
const requirePasswordChanged = require("../middlewares/requirePasswordChanged");

const {
  getLaporanPsn,
  syncLaporanPsn,
  validasiLaporanPsn,
  perbaikanDataLaporanPsn,
} = require("../controllers/laporanPsn.controller");

router.use(authenticate, requirePasswordChanged);

// Admin dan superadmin dapat melihat laporan
router.get("/", authorize("admin", "superadmin"), getLaporanPsn);

// Hanya admin yang dapat melakukan sinkronisasi
router.post("/sync", authorize("admin", "superadmin"), syncLaporanPsn);

// Hanya admin yang dapat melakukan validasi
router.post("/:id/validasi", authorize("admin"), validasiLaporanPsn);

// Hanya admin yang dapat melakukan perbaikan data
router.put("/:id/perbaikan", authorize("admin"), perbaikanDataLaporanPsn);

module.exports = router;
