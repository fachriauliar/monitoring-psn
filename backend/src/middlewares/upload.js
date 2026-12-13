const multer = require("multer");
const path = require("path");
const fs = require("fs");

// =========================================================
// DIREKTORI PENYIMPANAN FOTO PROFIL
// =========================================================

const uploadDirectory = path.join(__dirname, "../../uploads/profiles");

// Buat folder otomatis jika belum tersedia
if (!fs.existsSync(uploadDirectory)) {
  fs.mkdirSync(uploadDirectory, {
    recursive: true,
  });
}

// =========================================================
// KONFIGURASI PENYIMPANAN
// =========================================================

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDirectory);
  },

  filename: (req, file, cb) => {
    const extension = path.extname(file.originalname).toLowerCase();

    const userId = req.user?.id_pengguna;

    if (!userId) {
      return cb(new Error("ID pengguna tidak ditemukan."));
    }

    const filename = `profile-${userId}-${Date.now()}${extension}`;

    cb(null, filename);
  },
});

// =========================================================
// VALIDASI FILE
// =========================================================

const allowedMimeTypes = ["image/jpeg", "image/jpg", "image/png", "image/webp"];

const fileFilter = (req, file, cb) => {
  if (!allowedMimeTypes.includes(file.mimetype)) {
    return cb(new Error("Format foto harus JPG, JPEG, PNG, atau WEBP."));
  }

  cb(null, true);
};

// =========================================================
// KONFIGURASI MULTER
// =========================================================

const upload = multer({
  storage,
  fileFilter,

  limits: {
    fileSize: 2 * 1024 * 1024,
    files: 1,
  },
});

module.exports = upload;
