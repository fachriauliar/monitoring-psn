const express = require("express");
const router = express.Router();

const profileController = require("../controllers/profile.controller");
const authenticate = require("../middlewares/authenticate");
const upload = require("../middlewares/upload");

router.get("/", authenticate, profileController.getProfile);

router.put(
  "/",
  authenticate,
  upload.single("foto_profil"),
  profileController.updateProfile,
);

module.exports = router;
