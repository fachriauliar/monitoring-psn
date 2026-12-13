const { pool } = require("../config/database");

// =============================================
// KONFIGURASI KATEGORI
// =============================================

const kategoriKunjungan = [
  "jumlah_rumah_tangga_dikunjungi",
  "jumlah_perkantoran_dikunjungi",
  "jumlah_pendidikan_dikunjungi",
  "jumlah_tempat_umum_dikunjungi",
  "jumlah_tempat_olahraga_dikunjungi",
  "jumlah_tpm_dikunjungi",
  "jumlah_kesehatan_dikunjungi",
];

const kategoriJentik = [
  "jumlah_jentik_rumah_tangga",
  "jumlah_jentik_perkantoran",
  "jumlah_jentik_pendidikan",
  "jumlah_jentik_tempat_umum",
  "jumlah_jentik_tempat_olahraga",
  "jumlah_jentik_tpm",
  "jumlah_jentik_kesehatan",
];

const kolomNumerik = [
  "jumlah_rt_diperiksa",
  "jumlah_jumantik_melapor",
  ...kategoriKunjungan,
  ...kategoriJentik,
  "jumlah_dikunjungi_seluruhnya",
  "jumlah_jentik_seluruhnya",
  "jumlah_kontainer_diperiksa",
];

const kolomWajib = [
  "nama_koordinator",
  "tanggal_pelaksanaan",
  "id_wilayah_rw",
  "jumlah_rt_diperiksa",
  "jumlah_jumantik_melapor",
  ...kategoriKunjungan,
  ...kategoriJentik,
  "jumlah_dikunjungi_seluruhnya",
  "jumlah_jentik_seluruhnya",
  "jumlah_kontainer_diperiksa",
];

// Batas toleransi selisih tanggal
const BATAS_SELISIH_PERINGATAN = 7;
const BATAS_SELISIH_TIDAK_WAJAR = 14;

// =============================================
// HELPER ANGKA
// =============================================

function angka(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  const hasil = Number(value);

  return Number.isFinite(hasil) ? hasil : null;
}

// =============================================
// HELPER NILAI KOSONG
// =============================================

function kosong(value) {
  return (
    value === null ||
    value === undefined ||
    (typeof value === "string" && value.trim() === "")
  );
}

// =============================================
// HELPER MENGAMBIL NILAI DARI ALIAS KOLOM
// =============================================

function ambilNilai(laporan, namaKolom) {
  const alias = {
    wilayah_rw: ["wilayah_rw", "wilayah", "rw"],
    nama_koordinator: ["nama_koordinator", "nama_koordinator_jumantik"],
    timestamp_form: ["timestamp_form", "timestamp"],
  };

  const kandidat = [namaKolom, ...(alias[namaKolom] || [])];

  for (const kolom of kandidat) {
    if (
      Object.prototype.hasOwnProperty.call(laporan, kolom) &&
      !kosong(laporan[kolom])
    ) {
      return laporan[kolom];
    }
  }

  return null;
}

// =============================================
// PARSE TANGGAL
// =============================================

// Format utama sumber data: MM/DD/YYYY
// Mendukung juga YYYY-MM-DD dan Date object.

function parseTanggal(value) {
  if (!value) return null;

  // Jika sudah berupa Date object
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;

    return {
      tahun: value.getFullYear(),
      bulan: value.getMonth() + 1,
      hari: value.getDate(),
    };
  }

  const input = String(value).trim();

  let tahun;
  let bulan;
  let hari;

  // Format MM/DD/YYYY
  let match = input.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);

  if (match) {
    bulan = Number(match[1]);
    hari = Number(match[2]);
    tahun = Number(match[3]);
  } else {
    // Format YYYY-MM-DD
    match = input.match(/^(\d{4})-(\d{2})-(\d{2})$/);

    if (match) {
      tahun = Number(match[1]);
      bulan = Number(match[2]);
      hari = Number(match[3]);
    } else {
      return null;
    }
  }

  const tanggal = new Date(Date.UTC(tahun, bulan - 1, hari));

  if (
    tanggal.getUTCFullYear() !== tahun ||
    tanggal.getUTCMonth() !== bulan - 1 ||
    tanggal.getUTCDate() !== hari
  ) {
    return null;
  }

  return { tahun, bulan, hari };
}

// =============================================
// PARSE TIMESTAMP PENGIRIMAN
// =============================================

function parseTimestamp(value) {
  if (!value) return null;

  const tanggal = new Date(value);

  if (Number.isNaN(tanggal.getTime())) {
    return null;
  }

  // Ambil tanggal kalender berdasarkan Asia/Jakarta
  const bagian = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
    .format(tanggal)
    .split("-");

  return {
    tahun: Number(bagian[0]),
    bulan: Number(bagian[1]),
    hari: Number(bagian[2]),
  };
}

// =============================================
// FORMAT KUNCI TANGGAL
// =============================================

function formatKunciTanggal(tanggal) {
  if (!tanggal) return null;

  return [
    tanggal.tahun,
    String(tanggal.bulan).padStart(2, "0"),
    String(tanggal.hari).padStart(2, "0"),
  ].join("-");
}

// =============================================
// HITUNG SELISIH TANGGAL
// =============================================

function hitungSelisihHari(tanggalAwal, tanggalAkhir) {
  const awal = Date.UTC(
    tanggalAwal.tahun,
    tanggalAwal.bulan - 1,
    tanggalAwal.hari,
  );

  const akhir = Date.UTC(
    tanggalAkhir.tahun,
    tanggalAkhir.bulan - 1,
    tanggalAkhir.hari,
  );

  return Math.round((akhir - awal) / (1000 * 60 * 60 * 24));
}

// =============================================
// MEMBUAT OBJEK MASALAH
// =============================================

function buatMasalah(jenis, status, hasil, rekomendasi, tambahan = {}) {
  return {
    jenis,
    status,
    hasil_analisis: hasil,
    rekomendasi,
    ...tambahan,
  };
}

// =============================================
// VALIDASI TANGGAL PELAKSANAAN
// =============================================

async function validasiTanggal(laporan) {
  const masalah = [];

  const tanggalAsli = ambilNilai(laporan, "tanggal_pelaksanaan");

  const timestampAsli = ambilNilai(laporan, "timestamp_form");

  const tanggalPelaksanaan = parseTanggal(tanggalAsli);

  if (kosong(tanggalAsli)) {
    masalah.push(
      buatMasalah(
        "tanggal_pelaksanaan",
        "tidak_valid",
        "Tanggal pelaksanaan PSN belum diisi.",
        "Lengkapi tanggal pelaksanaan berdasarkan waktu kegiatan PSN yang sebenarnya.",
      ),
    );

    return masalah;
  }

  if (!tanggalPelaksanaan) {
    masalah.push(
      buatMasalah(
        "tanggal_pelaksanaan",
        "tidak_valid",
        "Format tanggal pelaksanaan tidak valid atau tidak dapat dikenali.",
        "Periksa kembali tanggal pelaksanaan. Sistem membaca format MM/DD/YYYY dari sumber data.",
      ),
    );

    return masalah;
  }

  const tanggalPengiriman = parseTimestamp(timestampAsli);

  if (!tanggalPengiriman) {
    masalah.push(
      buatMasalah(
        "tanggal_pengiriman",
        "perlu_diperiksa",
        "Waktu pengiriman laporan tidak tersedia atau tidak dapat dibaca sehingga selisih tanggal tidak dapat diperiksa.",
        "Pastikan kolom timestamp_form tersedia dan berisi waktu pengiriman laporan yang valid.",
      ),
    );

    return masalah;
  }

  const selisihHari = hitungSelisihHari(tanggalPelaksanaan, tanggalPengiriman);

  // Tanggal pelaksanaan setelah tanggal pengiriman
  if (selisihHari < 0) {
    masalah.push(
      buatMasalah(
        "tanggal_pengiriman",
        "tidak_sesuai",
        "Tanggal pelaksanaan PSN tercatat setelah waktu pengiriman laporan.",
        "Periksa kembali tanggal pelaksanaan dan waktu pengiriman laporan.",
        { selisih_hari: selisihHari },
      ),
    );
  } else if (selisihHari > BATAS_SELISIH_TIDAK_WAJAR) {
    masalah.push(
      buatMasalah(
        "tanggal_pengiriman",
        "tidak_valid",
        `Terdapat selisih ${selisihHari} hari antara tanggal pelaksanaan kegiatan dan waktu pengiriman laporan.`,
        "Pastikan tanggal pelaksanaan PSN sudah sesuai dengan kegiatan yang sebenarnya. Jika tanggal pelaksanaan sudah benar, periksa kembali waktu pengiriman laporan.",
        { selisih_hari: selisihHari },
      ),
    );
  } else if (selisihHari > BATAS_SELISIH_PERINGATAN) {
    masalah.push(
      buatMasalah(
        "tanggal_pengiriman",
        "perlu_diperiksa",
        `Tanggal pelaksanaan berbeda ${selisihHari} hari dari waktu pengiriman laporan.`,
        "Periksa kembali kesesuaian tanggal pelaksanaan dengan waktu pengiriman laporan.",
        { selisih_hari: selisihHari },
      ),
    );
  }

  return masalah;
}

// =============================================
// ANALISIS LAPORAN
// =============================================

async function analisisLaporan(laporan, client = pool) {
  const masalah = [];

  // 1. VALIDASI TANGGAL DAN SELISIH PENGIRIMAN
  const masalahTanggal = await validasiTanggal(laporan);

  masalah.push(...masalahTanggal);

  const tanggal = parseTanggal(ambilNilai(laporan, "tanggal_pelaksanaan"));

  // 2. DETEKSI KEMUNGKINAN DUPLIKAT
  const wilayahRW = ambilNilai(laporan, "wilayah_rw");

  if (tanggal && wilayahRW) {
    const tanggalKey = formatKunciTanggal(tanggal);

    // Cari laporan lain berdasarkan wilayah RW.
    // Tanggal dinormalisasi agar perbedaan format tidak
    // menyebabkan duplikat terlewat.
    const duplikat = await client.query(
      `SELECT id_laporan, tanggal_pelaksanaan
       FROM laporan_pemeriksaan
       WHERE LOWER(TRIM(wilayah_rw)) = LOWER(TRIM($1))
         AND id_laporan <> $2
       LIMIT 100`,
      [String(wilayahRW), laporan.id_laporan],
    );

    const laporanDuplikat = duplikat.rows.filter((item) => {
      const tanggalLain = parseTanggal(item.tanggal_pelaksanaan);

      return tanggalLain && formatKunciTanggal(tanggalLain) === tanggalKey;
    });

    if (laporanDuplikat.length > 0) {
      masalah.push(
        buatMasalah(
          "duplikasi",
          "perlu_diperiksa",
          `Ditemukan ${laporanDuplikat.length} laporan lain dengan wilayah ${wilayahRW} dan tanggal pelaksanaan yang sama.`,
          "Periksa laporan-laporan tersebut untuk memastikan apakah merupakan pengiriman ulang atau laporan dari kegiatan yang berbeda.",
          {
            laporan_terkait: laporanDuplikat.map((item) => item.id_laporan),
          },
        ),
      );
    }
  }

  // 3. VALIDASI TOTAL KUNJUNGAN
  const nilaiKunjungan = kategoriKunjungan.map((kolom) =>
    angka(laporan[kolom]),
  );

  const totalDilaporkan = angka(laporan.jumlah_dikunjungi_seluruhnya);

  if (
    nilaiKunjungan.every((nilai) => nilai !== null) &&
    totalDilaporkan !== null
  ) {
    const totalKunjungan = nilaiKunjungan.reduce(
      (total, nilai) => total + nilai,
      0,
    );

    if (totalDilaporkan !== totalKunjungan) {
      masalah.push(
        buatMasalah(
          "total_kunjungan",
          "tidak_sesuai",
          `Total kunjungan yang dilaporkan adalah ${totalDilaporkan}, sedangkan hasil penjumlahan seluruh kategori adalah ${totalKunjungan}.`,
          "Periksa kembali nilai total kunjungan dan sesuaikan dengan rincian setiap kategori.",
          {
            total_dilaporkan: totalDilaporkan,
            total_perhitungan: totalKunjungan,
            selisih: Math.abs(totalDilaporkan - totalKunjungan),
          },
        ),
      );
    }
  }

  // 4. VALIDASI TOTAL JENTIK
  const nilaiJentik = kategoriJentik.map((kolom) => angka(laporan[kolom]));

  const totalJentikDilaporkan = angka(laporan.jumlah_jentik_seluruhnya);

  if (
    nilaiJentik.every((nilai) => nilai !== null) &&
    totalJentikDilaporkan !== null
  ) {
    const totalJentik = nilaiJentik.reduce((total, nilai) => total + nilai, 0);

    if (totalJentikDilaporkan !== totalJentik) {
      masalah.push(
        buatMasalah(
          "total_jentik",
          "tidak_sesuai",
          `Total jentik yang dilaporkan adalah ${totalJentikDilaporkan}, sedangkan hasil penjumlahan seluruh kategori adalah ${totalJentik}.`,
          "Periksa kembali jumlah jentik pada setiap kategori dan sesuaikan total keseluruhan dengan hasil penjumlahan yang benar.",
          {
            total_dilaporkan: totalJentikDilaporkan,
            total_perhitungan: totalJentik,
            selisih: Math.abs(totalJentikDilaporkan - totalJentik),
          },
        ),
      );
    }
  }

  // 5. VALIDASI NILAI NUMERIK
  for (const kolom of kolomNumerik) {
    const nilai = laporan[kolom];

    if (kosong(nilai)) {
      continue;
    }

    const hasil = angka(nilai);

    if (hasil === null) {
      masalah.push(
        buatMasalah(
          "nilai_numerik",
          "tidak_valid",
          `Kolom ${kolom} memiliki nilai yang bukan angka.`,
          "Periksa kembali nilai pada kolom tersebut dan masukkan angka yang benar.",
          { kolom },
        ),
      );
    } else if (hasil < 0) {
      masalah.push(
        buatMasalah(
          "nilai_numerik",
          "tidak_valid",
          `Ditemukan nilai negatif (${hasil}) pada kolom ${kolom}.`,
          "Periksa kembali nilai yang dimasukkan dan sesuaikan dengan jumlah sebenarnya.",
          { kolom, nilai },
        ),
      );
    } else if (!Number.isInteger(hasil)) {
      masalah.push(
        buatMasalah(
          "nilai_numerik",
          "tidak_valid",
          `Ditemukan nilai desimal (${hasil}) pada kolom ${kolom}, padahal data jumlah harus berupa bilangan bulat.`,
          "Periksa kembali nilai tersebut dan masukkan jumlah dalam bilangan bulat.",
          { kolom, nilai },
        ),
      );
    }
  }

  // 6. VALIDASI KELENGKAPAN DATA
  const kolomKosong = kolomWajib.filter((kolom) => {
    const nilai = ambilNilai(laporan, kolom);

    return kosong(nilai);
  });

  if (kolomKosong.length > 0) {
    masalah.push(
      buatMasalah(
        "kelengkapan_data",
        "tidak_lengkap",
        `Ditemukan ${kolomKosong.length} kolom penting yang belum diisi: ${kolomKosong.join(", ")}.`,
        "Periksa kembali laporan dan lengkapi kolom yang masih kosong sesuai dengan data kegiatan PSN yang sebenarnya.",
        { kolom_kosong: kolomKosong },
      ),
    );
  }

  // 7. MENENTUKAN HASIL AKHIR
  const adaKesalahan = masalah.some(
    (item) =>
      item.status === "tidak_valid" ||
      item.status === "tidak_sesuai" ||
      item.status === "tidak_lengkap",
  );

  const adaPeringatan = masalah.some(
    (item) => item.status === "perlu_diperiksa",
  );

  let hasilValidasi = "valid";

  if (adaKesalahan) {
    hasilValidasi = "perlu_perbaikan";
  } else if (adaPeringatan) {
    hasilValidasi = "perlu_diperiksa";
  }

  return {
    hasil_validasi: hasilValidasi,
    jumlah_masalah: masalah.length,
    detail_masalah: masalah,
    pesan:
      masalah.length === 0
        ? "Tidak ditemukan masalah pada laporan ini. Seluruh pemeriksaan validasi otomatis telah terpenuhi dan data laporan dinyatakan sesuai dengan aturan pemeriksaan sistem."
        : null,
  };
}

// =============================================
// MENYIMPAN HASIL VALIDASI
// =============================================

async function simpanHasilValidasi(idLaporan, hasil) {
  const query = `
    INSERT INTO validasi_laporan (
      id_laporan,
      hasil_validasi,
      detail_masalah,
      waktu_validasi
    )
    VALUES ($1, $2, $3::jsonb, NOW())
    RETURNING *
  `;

  const result = await pool.query(query, [
    idLaporan,
    hasil.hasil_validasi,
    JSON.stringify(hasil.detail_masalah),
  ]);

  return result.rows[0];
}

// =============================================
// EXPORT
// =============================================

module.exports = {
  analisisLaporan,
  simpanHasilValidasi,
};
