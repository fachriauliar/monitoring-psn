const router = require("express").Router();

const authenticate = require("../middlewares/authenticate");
const authorize = require("../middlewares/authorize");
const requirePasswordChanged = require("../middlewares/requirePasswordChanged");

const {
  getLaporanPsn,
  syncLaporanPsn,
  validasiLaporanPsn,
} = require("../controllers/laporanPsn.controller");

router.use(authenticate, requirePasswordChanged);

// Admin dan superadmin dapat melihat laporan
router.get("/", authorize("admin", "superadmin"), getLaporanPsn);

// Hanya admin yang dapat melakukan sinkronisasi
router.post("/sync", authorize("admin"), syncLaporanPsn);

// Hanya admin yang dapat melakukan validasi
router.post("/:id/validasi", authorize("admin"), validasiLaporanPsn);

module.exports = router;
