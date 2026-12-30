// Mendaftarkan endpoint ekspor dan middleware keamanan.
const router = require("express").Router();
const authenticate = require("../middlewares/authenticate");
const authorize = require("../middlewares/authorize");
const requirePasswordChanged = require("../middlewares/requirePasswordChanged");
const {
  getMetadataEkspor,
  eksporData,
} = require("../controllers/ekspor.controller");

router.use(
  authenticate,
  requirePasswordChanged,
  authorize("admin", "superadmin"),
);
router.post("/:jenis/metadata", getMetadataEkspor);
router.post("/:jenis/file", eksporData);
module.exports = router;
