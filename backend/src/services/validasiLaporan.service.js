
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
  "total_lokasi_positif",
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

// =============================================
// KONFIGURASI TANGGAL
// =============================================

const BATAS_SELISIH_PERINGATAN = 7;
const BATAS_SELISIH_TIDAK_WAJAR = 14;

// =============================================
// HELPER ANGKA
// =============================================

function angka(value) {
  if (value === null || value === undefined || value === "") {
    return null;
  }

  if (typeof value === "number") {
    return Number.isFinite(value) ? value : null;
  }

  if (typeof value !== "string") {
    return null;
  }

  const input = value.trim();

  if (!/^-?\d+(\.\d+)?$/.test(input)) {
    return null;
  }

  const hasil = Number(input);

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
// HELPER MENGAMBIL NILAI
// =============================================

function ambilNilai(laporan, namaKolom) {
  const alias = {
    nama_koordinator: [
      "nama_koordinator",
      "nama_koordinator_jumantik",
    ],
    timestamp_form: [
      "timestamp_form",
      "timestamp",
    ],
  };

  const kandidat = [
    namaKolom,
    ...(alias[namaKolom] || []),
  ];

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
// PARSE TANGGAL PELAKSANAAN
// =============================================

// Format yang didukung:
// MM/DD/YYYY
// YYYY-MM-DD
// Date object

function parseTanggal(value) {
  if (!value) return null;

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

  let match = input.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);

  if (match) {
    bulan = Number(match[1]);
    hari = Number(match[2]);
    tahun = Number(match[3]);
  } else {
    match = input.match(/^(\d{4})-(\d{2})-(\d{2})$/);

    if (match) {
      tahun = Number(match[1]);
      bulan = Number(match[2]);
      hari = Number(match[3]);
    } else {
      return null;
    }
  }

  const tanggal = new Date(
    Date.UTC(tahun, bulan - 1, hari),
  );

  if (
    tanggal.getUTCFullYear() !== tahun ||
    tanggal.getUTCMonth() !== bulan - 1 ||
    tanggal.getUTCDate() !== hari
  ) {
    return null;
  }

  return {
    tahun,
    bulan,
    hari,
  };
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

  const bagian = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(tanggal);

  const nilai = {};

  for (const item of bagian) {
    if (item.type !== "literal") {
      nilai[item.type] = Number(item.value);
    }
  }

  return {
    tahun: nilai.year,
    bulan: nilai.month,
    hari: nilai.day,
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

  return Math.round(
    (akhir - awal) / (1000 * 60 * 60 * 24),
  );
}

// =============================================
// MEMBUAT OBJEK MASALAH
// =============================================

function buatMasalah(
  jenis,
  status,
  hasil,
  rekomendasi,
  tambahan = {},
) {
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

function validasiTanggal(laporan) {
  const masalah = [];

  const tanggalAsli = ambilNilai(
    laporan,
    "tanggal_pelaksanaan",
  );

  const timestampAsli = ambilNilai(
    laporan,
    "timestamp_form",
  );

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
        "Periksa kembali tanggal pelaksanaan. Sistem membaca format MM/DD/YYYY atau YYYY-MM-DD.",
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
        "Pastikan timestamp_form tersedia dan berisi waktu pengiriman laporan yang valid.",
      ),
    );

    return masalah;
  }

  const selisihHari = hitungSelisihHari(
    tanggalPelaksanaan,
    tanggalPengiriman,
  );

  if (selisihHari < 0) {
    masalah.push(
      buatMasalah(
        "tanggal_pengiriman",
        "tidak_sesuai",
        "Tanggal pelaksanaan PSN tercatat setelah waktu pengiriman laporan.",
        "Periksa kembali tanggal pelaksanaan dan waktu pengiriman laporan.",
        {
          selisih_hari: selisihHari,
        },
      ),
    );
  } else if (selisihHari > BATAS_SELISIH_TIDAK_WAJAR) {
    masalah.push(
      buatMasalah(
        "tanggal_pengiriman",
        "perlu_diperiksa",
        `Terdapat selisih ${selisihHari} hari antara tanggal pelaksanaan kegiatan dan waktu pengiriman laporan.`,
        "Periksa kembali tanggal pelaksanaan dan waktu pengiriman. Keterlambatan pengiriman tidak otomatis berarti laporan tidak valid.",
        {
          selisih_hari: selisihHari,
        },
      ),
    );
  } else if (selisihHari > BATAS_SELISIH_PERINGATAN) {
    masalah.push(
      buatMasalah(
        "tanggal_pengiriman",
        "perlu_diperiksa",
        `Tanggal pelaksanaan berbeda ${selisihHari} hari dari waktu pengiriman laporan.`,
        "Periksa kembali kesesuaian tanggal pelaksanaan dengan waktu pengiriman laporan.",
        {
          selisih_hari: selisihHari,
        },
      ),
    );
  }

  return masalah;
}

// =============================================
// DETEKSI KEMUNGKINAN DUPLIKAT
// =============================================

async function deteksiDuplikasi(laporan, client) {
  const masalah = [];

  const idWilayahRW = angka(laporan.id_wilayah_rw);

  const tanggal = parseTanggal(
    laporan.tanggal_pelaksanaan,
  );

  if (
    idWilayahRW === null ||
    !Number.isInteger(idWilayahRW) ||
    !tanggal
  ) {
    return masalah;
  }

  const duplikat = await client.query(
    `SELECT
       lp.id_laporan,
       lp.tanggal_pelaksanaan,
       wr.nomor_rw
     FROM laporan_pemeriksaan lp
     JOIN wilayah_rw wr
       ON wr.id_wilayah_rw = lp.id_wilayah_rw
     WHERE lp.id_wilayah_rw = $1
       AND lp.id_laporan <> $2`,
    [
      idWilayahRW,
      laporan.id_laporan,
    ],
  );

  const tanggalKey = formatKunciTanggal(tanggal);

  const laporanTerkait = duplikat.rows.filter((item) => {
    const tanggalLain = parseTanggal(
      item.tanggal_pelaksanaan,
    );

    return (
      tanggalLain &&
      formatKunciTanggal(tanggalLain) === tanggalKey
    );
  });

  if (laporanTerkait.length > 0) {
    const nomorRW = laporanTerkait[0].nomor_rw;

    masalah.push(
      buatMasalah(
        "duplikasi",
        "perlu_diperiksa",
        `Ditemukan ${laporanTerkait.length} laporan lain dari RW ${nomorRW} dengan tanggal pelaksanaan yang sama.`,
        "Periksa laporan-laporan tersebut untuk memastikan apakah merupakan pengiriman ulang atau laporan dari kegiatan yang berbeda.",
        {
          laporan_terkait: laporanTerkait.map(
            (item) => item.id_laporan,
          ),
          id_wilayah_rw: idWilayahRW,
          nomor_rw: nomorRW,
          tanggal_pelaksanaan: tanggalKey,
        },
      ),
    );
  }

  return masalah;
}

// =============================================
// VALIDASI KESESUAIAN TOTAL
// =============================================

function validasiTotal(
  laporan,
  kategori,
  kolomTotal,
  jenisMasalah,
  namaTotal,
) {
  const masalah = [];

  const nilaiKategori = kategori.map((kolom) =>
    angka(laporan[kolom]),
  );

  const totalDilaporkan = angka(laporan[kolomTotal]);

  // Tidak menghitung total jika ada nilai yang tidak terbaca.
  if (
    !nilaiKategori.every((nilai) => nilai !== null) ||
    totalDilaporkan === null
  ) {
    return masalah;
  }

  const totalPerhitungan = nilaiKategori.reduce(
    (total, nilai) => total + nilai,
    0,
  );

  if (totalDilaporkan !== totalPerhitungan) {
    masalah.push(
      buatMasalah(
        jenisMasalah,
        "tidak_sesuai",
        `${namaTotal} yang dilaporkan adalah ${totalDilaporkan}, sedangkan hasil penjumlahan seluruh kategori adalah ${totalPerhitungan}.`,
        `Periksa kembali nilai ${namaTotal.toLowerCase()} dan sesuaikan dengan rincian setiap kategori.`,
        {
          total_dilaporkan: totalDilaporkan,
          total_perhitungan: totalPerhitungan,
          selisih: Math.abs(
            totalDilaporkan - totalPerhitungan,
          ),
        },
      ),
    );
  }

  return masalah;
}

// =============================================
// VALIDASI NILAI NUMERIK
// =============================================

function validasiNumerik(laporan) {
  const masalah = [];

  for (const kolom of kolomNumerik) {
    const nilai = laporan[kolom];

    // Kolom opsional boleh kosong.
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
          {
            kolom,
            nilai,
          },
        ),
      );

      continue;
    }

    if (hasil < 0) {
      masalah.push(
        buatMasalah(
          "nilai_numerik",
          "tidak_valid",
          `Ditemukan nilai negatif (${hasil}) pada kolom ${kolom}.`,
          "Periksa kembali nilai yang dimasukkan dan sesuaikan dengan jumlah sebenarnya.",
          {
            kolom,
            nilai: hasil,
          },
        ),
      );

      continue;
    }

    if (!Number.isInteger(hasil)) {
      masalah.push(
        buatMasalah(
          "nilai_numerik",
          "tidak_valid",
          `Ditemukan nilai desimal (${hasil}) pada kolom ${kolom}, padahal data jumlah harus berupa bilangan bulat.`,
          "Periksa kembali nilai tersebut dan masukkan jumlah dalam bilangan bulat.",
          {
            kolom,
            nilai: hasil,
          },
        ),
      );
    }
  }

  // ABJ boleh memiliki angka desimal.
  const abj = angka(laporan.abj_persen);

  if (abj !== null && (abj < 0 || abj > 100)) {
    masalah.push(
      buatMasalah(
        "nilai_abj",
        "tidak_valid",
        `Nilai ABJ sebesar ${abj}% berada di luar rentang 0 sampai 100%.`,
        "Periksa kembali perhitungan Angka Bebas Jentik.",
        {
          kolom: "abj_persen",
          nilai: abj,
        },
      ),
    );
  }

  return masalah;
}

// =============================================
// VALIDASI KELENGKAPAN DATA
// =============================================

function validasiKelengkapan(laporan) {
  const masalah = [];

  const kolomKosong = kolomWajib.filter((kolom) => {
    return kosong(ambilNilai(laporan, kolom));
  });

  if (kolomKosong.length > 0) {
    masalah.push(
      buatMasalah(
        "kelengkapan_data",
        "tidak_lengkap",
        `Ditemukan ${kolomKosong.length} kolom penting yang belum diisi: ${kolomKosong.join(", ")}.`,
        "Periksa kembali laporan dan lengkapi kolom yang masih kosong sesuai dengan data kegiatan PSN yang sebenarnya.",
        {
          kolom_kosong: kolomKosong,
        },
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

  // 1. Validasi tanggal pelaksanaan dan pengiriman.
  masalah.push(
    ...validasiTanggal(laporan),
  );

  // 2. Deteksi kemungkinan laporan duplikat.
  const masalahDuplikasi = await deteksiDuplikasi(
    laporan,
    client,
  );

  masalah.push(...masalahDuplikasi);

  // 3. Validasi total kunjungan.
  masalah.push(
    ...validasiTotal(
      laporan,
      kategoriKunjungan,
      "jumlah_dikunjungi_seluruhnya",
      "total_kunjungan",
      "Total kunjungan",
    ),
  );

  // 4. Validasi total jentik.
  masalah.push(
    ...validasiTotal(
      laporan,
      kategoriJentik,
      "jumlah_jentik_seluruhnya",
      "total_jentik",
      "Total jentik",
    ),
  );

  // 5. Validasi nilai numerik.
  masalah.push(
    ...validasiNumerik(laporan),
  );

  // 6. Validasi kelengkapan data.
  masalah.push(
    ...validasiKelengkapan(laporan),
  );

  // 7. Menentukan hasil analisis.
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
        ? "Tidak ditemukan masalah pada laporan ini. Seluruh pemeriksaan validasi otomatis telah terpenuhi."
        : null,
  };
}

// =============================================
// MENYIMPAN HASIL VALIDASI
// =============================================

async function simpanHasilValidasi(
  idLaporan,
  hasil,
  client = pool,
) {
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

  const result = await client.query(query, [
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
