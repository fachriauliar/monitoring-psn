const router = require("express").Router();

const authenticate = require("../middlewares/authenticate");

const authorize = require("../middlewares/authorize");

const requirePasswordChanged = require("../middlewares/requirePasswordChanged");

const {
  getRiwayatAktivitas,
  getStatistikAktivitas,
  getDetailAktivitas,
  getFilterAktivitas,
  eksporRiwayatAktivitas,
  getMetadataEkspor,
} = require("../controllers/riwayatAktivitas.controller");

// =====================================================
// MIDDLEWARE
// =====================================================

router.use((req, res, next) => {
  res.set({
    "Cache-Control": "no-store, no-cache, must-revalidate",

    Pragma: "no-cache",

    Expires: "0",
  });

  next();
});

router.use(authenticate, requirePasswordChanged, authorize("superadmin"));

// =====================================================
// ROUTES RIWAYAT AKTIVITAS
// =====================================================

// Daftar aktivitas, filter, pengurutan, dan pagination.
router.get("/", getRiwayatAktivitas);

// Statistik aktivitas.
router.get("/statistik", getStatistikAktivitas);

// Pilihan modul, aktivitas, role, status, dan urutan.
router.get("/filter", getFilterAktivitas);

// Ekspor CSV berdasarkan filter dan pengurutan.
router.get("/ekspor/metadata", getMetadataEkspor);
router.get("/ekspor", eksporRiwayatAktivitas);

// Detail aktivitas berdasarkan ID.
router.get("/:id", getDetailAktivitas);

// =====================================================
// EXPORT ROUTER
// =====================================================

module.exports = router;
