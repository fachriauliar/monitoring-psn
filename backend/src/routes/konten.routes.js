
const express = require("express");
const router = express.Router();

const kontenController = require("../controllers/konten.controller");
const authenticate = require("../middlewares/authenticate");

// =========================================
// PUBLIC ENDPOINT
// Tidak memerlukan login
// =========================================

// GET konten yang sudah diterbitkan
router.get("/publik", kontenController.getKontenPublik);

// =========================================
// PRIVATE ENDPOINT
// Semua endpoint berikut wajib login
// =========================================

router.use(authenticate);

// GET semua konten
router.get("/", kontenController.getAllKonten);

// GET statistik
router.get("/statistik", kontenController.getStatistik);

// GET detail
router.get("/:id", kontenController.getKontenById);

// POST tambah konten
router.post("/", kontenController.createKonten);

// PUT edit konten
router.put("/:id", kontenController.updateKonten);

// DELETE hapus konten
router.delete("/:id", kontenController.deleteKonten);

module.exports = router;
