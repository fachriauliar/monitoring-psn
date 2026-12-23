require("dotenv").config();

const { google } = require("googleapis");

async function testGoogleOAuth() {
  try {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
    const refreshToken = process.env.GOOGLE_REFRESH_TOKEN;
    const redirectUri = process.env.GOOGLE_REDIRECT_URI;

    console.log("========== GOOGLE OAUTH TEST ==========");

    console.log("Client ID:", clientId || "KOSONG");
    console.log("Client Secret:", clientSecret ? "TERISI" : "KOSONG");
    console.log("Refresh Token:", refreshToken ? "TERISI" : "KOSONG");
    console.log("Redirect URI:", redirectUri || "KOSONG");

    if (!clientId || !clientSecret || !refreshToken) {
      throw new Error("Konfigurasi Google OAuth belum lengkap.");
    }

    const oauth2Client = new google.auth.OAuth2(
      clientId,
      clientSecret,
      redirectUri,
    );

    oauth2Client.setCredentials({
      refresh_token: refreshToken,
    });

    const { token } = await oauth2Client.getAccessToken();

    if (!token) {
      throw new Error("Access token tidak diberikan oleh Google.");
    }

    console.log("\nSTATUS: BERHASIL");
    console.log("Google OAuth Client valid.");
    console.log("Refresh token valid.");
    console.log("Access token berhasil diperoleh.");
  } catch (error) {
    const data = error.response?.data;

    console.error("\nSTATUS: GAGAL");
    console.error("Error:", data?.error || error.message);
    console.error("Description:", data?.error_description || "-");

    process.exitCode = 1;
  }
}

testGoogleOAuth();
