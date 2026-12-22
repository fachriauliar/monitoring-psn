require("dotenv").config();

const { google } = require("googleapis");
const http = require("http");
const crypto = require("crypto");

// =====================================================
// KONFIGURASI GOOGLE OAUTH
// =====================================================

const PORT = 3001;
const HOST = "localhost";
const REDIRECT_URI = `http://${HOST}:${PORT}/oauth2callback`;

const CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET;

if (!CLIENT_ID || !CLIENT_SECRET) {
  console.error("Google Client ID atau Client Secret belum diisi.");
  process.exit(1);
}

const oauth2Client = new google.auth.OAuth2(
  CLIENT_ID,
  CLIENT_SECRET,
  REDIRECT_URI,
);

const state = crypto.randomBytes(32).toString("hex");

// =====================================================
// GENERATE AUTHORIZATION URL
// =====================================================

const authUrl = oauth2Client.generateAuthUrl({
  access_type: "offline",
  prompt: "consent",
  state,
  scope: [
    "https://www.googleapis.com/auth/spreadsheets",
    "https://www.googleapis.com/auth/drive",
  ],
});

// =====================================================
// CALLBACK SERVER
// =====================================================

let processing = false;

const server = http.createServer(async (req, res) => {
  const requestUrl = new URL(req.url, `http://${HOST}:${PORT}`);

  if (requestUrl.pathname !== "/oauth2callback") {
    res.writeHead(404);
    return res.end("Halaman tidak ditemukan.");
  }

  const code = requestUrl.searchParams.get("code");
  const receivedState = requestUrl.searchParams.get("state");
  const oauthError = requestUrl.searchParams.get("error");

  res.setHeader("Content-Type", "text/plain; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");

  if (oauthError) {
    res.writeHead(400);
    return res.end("Otorisasi Google dibatalkan atau gagal.");
  }

  if (!code || receivedState !== state) {
    res.writeHead(400);
    return res.end("Authorization code atau state tidak valid.");
  }

  if (processing) {
    res.writeHead(409);
    return res.end("Authorization code sedang atau sudah diproses.");
  }

  processing = true;

  try {
    const { tokens } = await oauth2Client.getToken(code);

    if (!tokens.refresh_token) {
      throw new Error("Google tidak memberikan refresh token.");
    }

    console.log("\n========================================");
    console.log("REFRESH TOKEN BARU");
    console.log("========================================\n");

    console.log(tokens.refresh_token);

    console.log("\n========================================");
    console.log("Salin token ke environment variable Vercel.");
    console.log("Jangan membagikan token kepada orang lain.");
    console.log("========================================\n");

    res.writeHead(200);
    res.end(
      "Otorisasi berhasil. Refresh token tersedia di terminal. " +
        "Silakan tutup halaman ini.",
    );
  } catch (error) {
    console.error("\nGagal mendapatkan refresh token:", error.message);

    res.writeHead(500);
    res.end("Gagal mendapatkan refresh token. Periksa terminal.");
  } finally {
    clearTimeout(timeout);
    server.close();
  }
});

// =====================================================
// BATAS WAKTU OTORISASI
// =====================================================

const timeout = setTimeout(
  () => {
    console.error("\nWaktu otorisasi habis. Jalankan ulang script.");
    server.close();
  },
  5 * 60 * 1000,
);

// =====================================================
// JALANKAN SERVER
// =====================================================

server.on("error", (error) => {
  clearTimeout(timeout);
  console.error("Gagal menjalankan callback server:", error.message);
  process.exitCode = 1;
});

server.listen(PORT, HOST, () => {
  console.log("\n========================================");
  console.log("GENERATE GOOGLE REFRESH TOKEN");
  console.log("========================================");

  console.log("\nRedirect URI:", REDIRECT_URI);
  console.log("\nBuka URL berikut di browser:\n");
  console.log(authUrl);

  console.log("\nMenunggu otorisasi Google...");
  console.log("Batas waktu: 5 menit.");
});
