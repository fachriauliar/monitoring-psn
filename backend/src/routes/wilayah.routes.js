const express = require("express");

const router = express.Router();

// Middleware
const authenticate = require("../middlewares/authenticate");
const authorize = require("../middlewares/authorize");

// Controller
const wilayahController = require("../controllers/wilayah.controller");

// ======================================================
// AUTENTIKASI
// Semua endpoint wajib login
// ======================================================

router.use(authenticate);

// ======================================================
// DATA RW
// ======================================================

// GET seluruh data RW
// Admin dan Superadmin
router.get("/rw", wilayahController.listRw);

// GET detail RW berdasarkan ID
// Admin dan Superadmin
router.get("/rw/:id", wilayahController.getRw);

// POST tambah data RW
// Hanya Admin
router.post("/rw", authorize("admin"), wilayahController.createRw);

// PUT edit data RW
// Hanya Admin
router.put("/rw/:id", authorize("admin"), wilayahController.updateRw);

// DELETE data RW
// Hanya Admin
router.delete("/rw/:id", authorize("admin"), wilayahController.deleteRw);

// ======================================================
// DATA RT
// ======================================================

// GET seluruh RT berdasarkan RW
// Admin dan Superadmin
router.get("/rw/:rwId/rt", wilayahController.listRt);

// GET detail RT berdasarkan ID
// Admin dan Superadmin
router.get("/rt/:id", wilayahController.getRt);

// POST tambah data RT ke RW tertentu
// Hanya Admin
router.post("/rw/:rwId/rt", authorize("admin"), wilayahController.createRt);

// PUT edit data RT
// Hanya Admin
router.put("/rt/:id", authorize("admin"), wilayahController.updateRt);

// DELETE data RT
// Hanya Admin
router.delete("/rt/:id", authorize("admin"), wilayahController.deleteRt);

// ======================================================
// EXPORT ROUTER
// ======================================================

module.exports = router;
