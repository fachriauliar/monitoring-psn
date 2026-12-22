const express = require("express");
const router = express.Router();

const kontenController = require("../controllers/konten.controller");
const authenticate = require("../middlewares/authenticate");

// Public endpoint
router.get("/publik", kontenController.getKontenPublik);
router.get("/publik/:id", kontenController.getKontenPublikById);

// Private endpoint
router.use(authenticate);

// Read — Admin dan Superadmin
router.get("/", kontenController.getAllKonten);
router.get("/statistik", kontenController.getStatistik);
router.get("/:id", kontenController.getKontenById);

// Create, Update, Delete — Admin
router.post("/", kontenController.createKonten);
router.put("/:id", kontenController.updateKonten);
router.delete("/:id", kontenController.deleteKonten);

module.exports = router;
