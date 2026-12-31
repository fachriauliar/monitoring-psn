require("dotenv").config();

const { google } = require("googleapis");
const http = require("http");
const crypto = require("crypto");

// Konfigurasi Google OAuth.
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

// Membuat URL otorisasi Google.
const authUrl = oauth2Client.generateAuthUrl({
  access_type: "offline",
  prompt: "consent",
  state,
  scope: [
    "https://www.googleapis.com/auth/spreadsheets.readonly",
    "https://www.googleapis.com/auth/drive.readonly",
  ],
});

// Menangani callback otorisasi Google.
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

    console.log("\nRefresh token baru:");
    console.log(tokens.refresh_token);
    console.log(
      "\nSimpan token pada environment variable dan jaga kerahasiaannya.",
    );

    res.writeHead(200);
    res.end(
      "Otorisasi berhasil. Refresh token tersedia di terminal. " +
        "Silakan tutup halaman ini.",
    );
  } catch (error) {
    console.error("Gagal mendapatkan refresh token:", error.message);

    res.writeHead(500);
    res.end("Gagal mendapatkan refresh token. Periksa terminal.");
  } finally {
    clearTimeout(timeout);
    server.close();
  }
});

// Batas waktu otorisasi selama lima menit.
const timeout = setTimeout(
  () => {
    console.error("Waktu otorisasi habis. Jalankan ulang script.");
    server.close();
  },
  5 * 60 * 1000,
);

// Menangani kesalahan callback server.
server.on("error", (error) => {
  clearTimeout(timeout);

  console.error("Gagal menjalankan callback server:", error.message);

  process.exitCode = 1;
});

// Menjalankan callback server.
server.listen(PORT, HOST, () => {
  console.log("Buka URL berikut untuk melakukan otorisasi Google:\n");
  console.log(authUrl);
  console.log("\nBatas waktu otorisasi: 5 menit.");
});
