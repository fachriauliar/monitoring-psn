const express = require("express");
const router = express.Router();

const authenticate = require("../middlewares/authenticate");
const authorize = require("../middlewares/authorize");

const controller = require("../controllers/validasiLaporan.controller");

// Semua endpoint memerlukan login
router.use(authenticate);

// Admin dan Superadmin dapat melihat hasil analisis
router.get(
  "/:id",
  authorize("admin", "superadmin"),
  controller.getHasilValidasi,
);

// Melihat riwayat validasi
router.get(
  "/:id/riwayat-validasi",
  authorize("admin", "superadmin"),
  controller.getRiwayatValidasi,
);

// Melihat riwayat perbaikan data
router.get(
  "/:id/riwayat-perbaikan",
  authorize("admin", "superadmin"),
  controller.getRiwayatPerbaikan,
);

// Hanya Admin yang dapat menjalankan ulang analisis
router.post("/:id/analisis", authorize("admin"), controller.analisisOtomatis);

module.exports = router;
