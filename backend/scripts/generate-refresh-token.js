
require("dotenv").config();

const { google } = require("googleapis");
const readline = require("readline");

const oauth2Client = new google.auth.OAuth2(
  process.env.GOOGLE_CLIENT_ID,
  process.env.GOOGLE_CLIENT_SECRET,
  process.env.GOOGLE_REDIRECT_URI
);

const authUrl = oauth2Client.generateAuthUrl({
  access_type: "offline",
  prompt: "consent",
  scope: [
    "https://www.googleapis.com/auth/spreadsheets",
    "https://www.googleapis.com/auth/drive"
  ],
});

console.log("\nBuka URL berikut di browser:\n");
console.log(authUrl);

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout,
});

rl.question("\nMasukkan authorization code: ", async (code) => {
  try {
    const { tokens } = await oauth2Client.getToken(code);

    console.log("\nRefresh Token baru:\n");
    console.log(tokens.refresh_token || "Refresh token tidak diberikan.");

  } catch (error) {
    console.error("Gagal mendapatkan token:", error.message);
  } finally {
    rl.close();
  }
});
