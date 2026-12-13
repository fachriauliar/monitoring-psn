const express = require("express");

const router = express.Router();

// Middleware
const authenticate = require("../middlewares/authenticate");
const authorize = require("../middlewares/authorize");

// Controller
const controller = require("../controllers/jumantik.controller");

// ======================================================
// AUTENTIKASI
// Semua endpoint wajib login
// ======================================================

router.use(authenticate);

// ======================================================
// DATA JUMANTIK
// ======================================================

// GET seluruh data Jumantik
// Admin dan Superadmin
router.get("/", controller.list);

// GET detail Jumantik
// Admin dan Superadmin
router.get("/:id", controller.detail);

// POST tambah data Jumantik
// Hanya Admin
router.post("/", authorize("admin"), controller.create);

// PUT edit data Jumantik
// Hanya Admin
router.put("/:id", authorize("admin"), controller.update);

// DELETE data Jumantik
// Hanya Admin
router.delete("/:id", authorize("admin"), controller.remove);

module.exports = router;
