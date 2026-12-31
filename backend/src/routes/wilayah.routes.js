const express = require("express");

const router = express.Router();

// Middleware
const authenticate = require("../middlewares/authenticate");
const authorize = require("../middlewares/authorize");

// Controller
const wilayahController = require("../controllers/wilayah.controller");

// ======================================================
// GEOJSON BATAS WILAYAH (PUBLIK)
// ======================================================

// GET GeoJSON batas wilayah RW
// Tidak memerlukan login
router.get("/geojson", wilayahController.getGeoJSONWilayah);

// ======================================================
// AUTENTIKASI
// Semua endpoint setelah ini wajib login
// ======================================================

router.use(authenticate);

// ======================================================
// DATA RW
// ======================================================

router.get("/rw", wilayahController.listRw);

router.get("/rw/:id", wilayahController.getRw);

router.post("/rw", authorize("admin"), wilayahController.createRw);

router.put("/rw/:id", authorize("admin"), wilayahController.updateRw);

router.delete("/rw/:id", authorize("admin"), wilayahController.deleteRw);

// ======================================================
// DATA RT
// ======================================================

router.get("/rw/:rwId/rt", wilayahController.listRt);

router.get("/rt/:id", wilayahController.getRt);

router.post("/rw/:rwId/rt", authorize("admin"), wilayahController.createRt);

router.put("/rt/:id", authorize("admin"), wilayahController.updateRt);

router.delete("/rt/:id", authorize("admin"), wilayahController.deleteRt);

// ======================================================
// EXPORT ROUTER
// ======================================================

module.exports = router;
