const API_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:3000"
).replace(/\/+$/, "");

const TOKEN_KEY = "token";

// =========================================================
// API ERROR
// =========================================================

class ApiError extends Error {
  constructor(message, status, data = null) {
    super(message);

    this.name = "ApiError";
    this.status = status;
    this.data = data;
  }
}

// =========================================================
// API REQUEST
// =========================================================

export async function apiRequest(path, options = {}) {
  const { auth = true, token, headers = {}, body, ...restOptions } = options;

  const requestHeaders = {
    Accept: "application/json",
    ...headers,
  };

  const isFormData =
    typeof FormData !== "undefined" && body instanceof FormData;

  let requestBody = body;

  // Mengatur format body request
  if (body !== undefined && body !== null && !isFormData) {
    requestHeaders["Content-Type"] = "application/json";

    if (typeof body !== "string") {
      requestBody = JSON.stringify(body);
    }
  }

  // Mengambil token autentikasi
  const accessToken =
    token ??
    (typeof localStorage !== "undefined"
      ? localStorage.getItem(TOKEN_KEY)
      : null);

  // Menambahkan Authorization Header
  if (auth && accessToken) {
    requestHeaders.Authorization = `Bearer ${accessToken}`;
  }

  let response;

  // Mengirim request ke backend
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...restOptions,
      method: restOptions.method || "GET",
      headers: requestHeaders,
      body: requestBody,
    });
  } catch {
    throw new ApiError(
      "Tidak dapat terhubung ke server. Periksa koneksi dan server backend.",
      0,
    );
  }

  // Membaca response JSON
  let result = null;

  try {
    result = await response.json();
  } catch {
    result = null;
  }

  // Menangani response error
  if (!response.ok || result?.success === false) {
    throw new ApiError(
      result?.message || "Terjadi kesalahan saat menghubungi server.",
      response.status,
      result,
    );
  }

  return result;
}

// =========================================================
// AUTHENTICATION API
// =========================================================

export const authApi = {
  // Login pengguna
  login(email, password) {
    return apiRequest("/api/auth/login", {
      method: "POST",
      auth: false,
      body: {
        email,
        password,
      },
    });
  },

  // Mengambil data pengguna yang sedang login
  me() {
    return apiRequest("/api/auth/me");
  },

  // Mengubah password pengguna
  changePassword(data) {
    return apiRequest("/api/auth/change-password", {
      method: "PATCH",
      body: data,
    });
  },
};

// =========================================================
// VALIDASI LAPORAN PSN
// =========================================================

// Mengambil hasil validasi laporan
export const getHasilValidasi = (id) => {
  return apiRequest(`/api/validasi-laporan/${id}`);
};

// Menjalankan analisis laporan
export const jalankanAnalisisLaporan = (id) => {
  return apiRequest(`/api/validasi-laporan/${id}/analisis`, {
    method: "POST",
  });
};

// Mengambil riwayat validasi laporan
export const getRiwayatValidasi = (id) => {
  return apiRequest(`/api/validasi-laporan/${id}/riwayat-validasi`);
};

// Mengambil riwayat koreksi laporan
export const getRiwayatKoreksi = (id) => {
  return apiRequest(`/api/validasi-laporan/${id}/riwayat-koreksi`);
};

// =========================================================
// EXPORT
// =========================================================

export { API_URL, ApiError };
