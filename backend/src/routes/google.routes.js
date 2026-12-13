const express = require("express");
const crypto = require("crypto");
const { oauth2Client } = require("../config/googleSheets");

const router = express.Router();

// Menyimpan state sementara untuk mencegah CSRF
const pendingStates = new Map();

// =========================================================
// GET /api/google/auth
// Memulai autentikasi Google
// =========================================================

router.get("/auth", (req, res) => {
  try {
    const state = crypto.randomBytes(32).toString("hex");

    pendingStates.set(state, Date.now());

    const authUrl = oauth2Client.generateAuthUrl({
      access_type: "offline",
      prompt: "consent",
      scope: ["https://www.googleapis.com/auth/spreadsheets.readonly"],
      state,
    });

    res.redirect(authUrl);
  } catch (error) {
    console.error("Google Auth Error:", error.message);

    res.status(500).send("Gagal memulai autentikasi Google.");
  }
});

// =========================================================
// GET /api/google/callback
// Menerima authorization code dari Google
// =========================================================

router.get("/callback", async (req, res) => {
  try {
    const { code, state, error } = req.query;

    if (error) {
      return res.status(400).send(`Autentikasi Google ditolak: ${error}`);
    }

    if (!code || !state || !pendingStates.has(state)) {
      return res.status(400).send("Authorization code atau state tidak valid.");
    }

    const createdAt = pendingStates.get(state);
    pendingStates.delete(state);

    // State hanya berlaku selama 10 menit
    if (Date.now() - createdAt > 10 * 60 * 1000) {
      return res
        .status(400)
        .send("Sesi autentikasi kedaluwarsa. Silakan ulangi.");
    }

    const { tokens } = await oauth2Client.getToken(code);

    if (!tokens.refresh_token) {
      return res
        .status(400)
        .send(
          "Google tidak memberikan refresh token. Ulangi autentikasi dengan persetujuan baru.",
        );
    }

    // Simpan token pada client agar bisa langsung digunakan
    oauth2Client.setCredentials(tokens);

    // Tampilkan refresh token hanya di terminal backend
    console.log("\n======================================");
    console.log("GOOGLE OAUTH BERHASIL");
    console.log("======================================");
    console.log("Refresh Token:");
    console.log(tokens.refresh_token);
    console.log("======================================\n");

    res.send(`
      <h2>Autentikasi Google Berhasil!</h2>
      <p>Refresh token sudah diperoleh.</p>
      <p>Silakan periksa terminal backend dan simpan token ke file .env.</p>
      <p>Jangan bagikan token tersebut kepada orang lain.</p>
    `);
  } catch (error) {
    console.error(
      "Google Callback Error:",
      error.response?.data || error.message,
    );

    res
      .status(500)
      .send(
        "Gagal menyelesaikan autentikasi Google. Periksa terminal backend.",
      );
  }
});

module.exports = router;
