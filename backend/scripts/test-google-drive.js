require("dotenv").config();

const { google } = require("googleapis");
const { oauth2Client } = require("../src/config/googleSheets");
const { unduhFoto } = require("../src/services/dokumentasiEkspor.service");

async function main() {
  const url = process.argv[2];
  if (!url)
    throw new Error(
      'Jalankan: node scripts/test-google-drive.js "URL_FILE_GOOGLE_DRIVE"',
    );
  for (const key of [
    "GOOGLE_CLIENT_ID",
    "GOOGLE_CLIENT_SECRET",
    "GOOGLE_REFRESH_TOKEN",
  ]) {
    if (!process.env[key])
      throw new Error(`Environment variable ${key} belum diisi.`);
  }
  let tokenInfo;
  try {
    const { token } = await oauth2Client.getAccessToken();
    if (!token) throw new Error();
    tokenInfo = await oauth2Client.getTokenInfo(token);
  } catch {
    throw new Error(
      "Gagal memeriksa access token Google. Periksa konfigurasi OAuth dan refresh token.",
    );
  }
  const scopes = tokenInfo.scopes || [];
  const driveScope = scopes.some((s) =>
    [
      "https://www.googleapis.com/auth/drive",
      "https://www.googleapis.com/auth/drive.readonly",
      "https://www.googleapis.com/auth/drive.file",
    ].includes(s),
  );
  console.log("Autentikasi Google: berhasil.");
  console.log(
    `Scope membaca file Drive: ${driveScope ? "tersedia (akses file tetap harus diuji)" : "tidak tersedia"}.`,
  );
  const drive = google.drive({ version: "v3", auth: oauth2Client });
  const foto = await unduhFoto(drive, url, 3_500_000, "zip");
  console.log(
    `Unduhan dokumentasi: berhasil (${foto.ext.toUpperCase()}, ${foto.buffer.length} byte).`,
  );
  console.log(
    `Kompatibilitas PDF: ${["jpg", "png", "pdf"].includes(foto.ext) ? "didukung" : "gunakan ZIP untuk format asli"}.`,
  );
}
main().catch((error) => {
  console.error(`Pengujian gagal: ${error.message}`);
  process.exitCode = 1;
});
