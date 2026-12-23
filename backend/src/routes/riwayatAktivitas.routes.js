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

router.get("/", getRiwayatAktivitas);

router.get("/statistik", getStatistikAktivitas);

router.get("/filter", getFilterAktivitas);

router.get("/ekspor", eksporRiwayatAktivitas);

router.get("/:id", getDetailAktivitas);

// =====================================================
// EXPORT ROUTER
// =====================================================

module.exports = router;
