// Konfigurasi query, kolom hasil ekspor, filter dan hak akses tiap halaman.
const rw = "'RW ' || LPAD(rw.nomor_rw::text,2,'0')";
const reports = `SELECT lp.kode_laporan,lp.jumlah_jentik_rumah_tangga,lp.jumlah_jentik_perkantoran,lp.jumlah_jentik_pendidikan,lp.jumlah_jentik_tempat_umum,lp.jumlah_jentik_tempat_olahraga,lp.jumlah_jentik_tpm,lp.jumlah_jentik_kesehatan,lp.tanggal_pelaksanaan,${rw} AS rw,lp.nama_koordinator,lp.jumlah_rt_diperiksa,lp.jumlah_jumantik_melapor,lp.jumlah_dikunjungi_seluruhnya,lp.jumlah_jentik_seluruhnya,lp.jumlah_kontainer_diperiksa,lp.abj_persen,lp.status_validasi,lp.dokumentasi_kegiatan FROM laporan_pemeriksaan lp JOIN wilayah_rw rw ON rw.id_wilayah_rw=lp.id_wilayah_rw`;
const metrics = {
  jumlah_rt_diperiksa: "RT diperiksa",
  jumlah_jumantik_melapor: "Jumantik melapor",
  jumlah_dikunjungi_seluruhnya: "Tempat diperiksa",
  jumlah_jentik_seluruhnya: "Positif jentik",
  jumlah_kontainer_diperiksa: "Kontainer diperiksa",
};
const configs = {
  pengguna: {
    super: true,
    sql: "SELECT nama_lengkap,nip,email,no_hp,jabatan,bagian,pangkat_golongan,role,status_akun,created_at,updated_at FROM pengguna",
    fields: {
      nama_lengkap: "Nama",
      nip: "NIP",
      email: "Email",
      no_hp: "Nomor HP",
      jabatan: "Jabatan",
      bagian: "Bagian",
      pangkat_golongan: "Pangkat",
      role: "Role",
      status_akun: "Status",
      created_at: "Waktu dibuat",
      updated_at: "Terakhir diperbarui",
    },
    filters: { role: "Role", status_akun: "Status" },
    modul: "data_pengguna",
  },
  jumantik: {
    sql: `SELECT j.nama_lengkap,j.jenis_kelamin,j.nomor_hp,j.jabatan,j.status,j.tanggal_bergabung,j.created_at,j.updated_at,${rw} AS rw,rt.nomor_rt AS rt FROM jumantik j LEFT JOIN wilayah_rt rt ON rt.id_wilayah_rt=j.rt_id AND rt.id_wilayah_rw=j.rw_id JOIN wilayah_rw rw ON rw.id_wilayah_rw=j.rw_id`,
    fields: {
      nama_lengkap: "Nama",
      jenis_kelamin: "Jenis kelamin",
      nomor_hp: "Nomor HP",
      rw: "RW",
      rt: "RT",
      jabatan: "Jabatan",
      tanggal_bergabung: "Tanggal bergabung",
      status: "Status",
      created_at: "Waktu dibuat",
      updated_at: "Terakhir diperbarui",
    },
    filters: {
      rw: "Wilayah RW",
      rt: "Wilayah RT",
      jabatan: "Jabatan",
      status: "Status",
    },
    modul: "data_jumantik",
  },
  wilayah: {
    sql: `SELECT ${rw} AS rw,rw.nama_ketua_rw,rw.telepon_ketua_rw,rt.nomor_rt AS rt,rt.nama_ketua_rt,rt.telepon_ketua_rt,rt.jumlah_rumah,rt.alamat_wilayah,rw.created_at AS rw_created_at,rw.updated_at AS rw_updated_at,rt.created_at AS rt_created_at,rt.updated_at AS rt_updated_at FROM wilayah_rw rw LEFT JOIN wilayah_rt rt ON rt.id_wilayah_rw=rw.id_wilayah_rw`,
    fields: {
      rw: "RW",
      nama_ketua_rw: "Ketua RW",
      telepon_ketua_rw: "Telepon RW",
      rt: "RT",
      nama_ketua_rt: "Ketua RT",
      telepon_ketua_rt: "Telepon RT",
      jumlah_rumah: "Jumlah rumah",
      alamat_wilayah: "Alamat",
    },
    filters: { rw: "Wilayah RW", rt: "Wilayah RT" },
    modul: "data_wilayah",
  },
  pemeriksaan: {
    sql: `SELECT laporan.*, lp.timestamp_form,
      (SELECT MAX(ra.created_at) FROM riwayat_aktivitas ra
       WHERE ra.id_referensi = lp.id_laporan::text
         AND ra.modul = 'laporan_psn' AND ra.status = 'berhasil'
         AND ((lp.status_validasi = 'valid' AND ra.aktivitas = 'Menyetujui Laporan PSN')
           OR (lp.status_validasi = 'perlu_perbaikan' AND ra.aktivitas = 'Menandai Laporan Perlu Perbaikan'))
      ) AS waktu_validasi
      FROM (${reports.replace("SELECT lp.kode_laporan", "SELECT lp.id_laporan, lp.kode_laporan")}) laporan
      JOIN laporan_pemeriksaan lp ON lp.id_laporan = laporan.id_laporan`,
    date: "tanggal_pelaksanaan",
    fields: {
      kode_laporan: "Kode laporan",
      timestamp_form: "Timestamp",
      tanggal_pelaksanaan: "Tanggal pemeriksaan",
      rw: "RW",
      nama_koordinator: "Koordinator",
      ...metrics,
      abj_persen: "ABJ (%)",
      kategori_abj: "Kategori ABJ",
      capaian_target: "Capaian target",
      status_validasi: "Status",
      waktu_validasi: "Waktu validasi",
    },
    filters: { rw: "Wilayah RW", status_validasi: "Status" },
    modul: "laporan_psn",
  },
  dokumentasi: {
    sql:
      reports.replace(
        "SELECT lp.kode_laporan",
        "SELECT lp.kode_laporan, to_jsonb(lp)->>'created_at' AS created_at, lp.updated_at",
      ) + " WHERE lp.status_validasi='valid'",
    docs: true,
    date: "periode",
    fields: {
      kode_laporan: "Kode laporan",
      tanggal_pelaksanaan: "Tanggal pemeriksaan",
      periode: "Periode mulai",
      rw: "RW",
      nama_koordinator: "Koordinator",
      dokumentasi_kegiatan: "Tautan dokumentasi",
      created_at: "Waktu dibuat",
      updated_at: "Terakhir diperbarui",
    },
    filters: { rw: "Wilayah RW" },
    modul: "laporan_psn",
  },
  konten: {
    sql: "SELECT judul_konten,jenis_konten,kategori,penulis,ringkasan,status_publikasi,tanggal_publikasi,created_at,updated_at FROM konten",
    date: "tanggal_publikasi",
    fields: {
      judul_konten: "Judul",
      jenis_konten: "Jenis",
      kategori: "Kategori",
      penulis: "Penulis",
      ringkasan: "Ringkasan",
      status_publikasi: "Status",
      tanggal_publikasi: "Tanggal publikasi",
      created_at: "Waktu dibuat",
      updated_at: "Terakhir diperbarui",
    },
    filters: {
      jenis_konten: "Jenis konten",
      kategori: "Kategori",
      status_publikasi: "Status",
    },
    modul: "manajemen_konten",
  },
};

const FIXED_OPTIONS = {
  pengguna: {
    status_akun: ["aktif", "nonaktif"],
    role: ["admin", "superadmin"],
  },
  jumantik: { status: ["Aktif", "Nonaktif"] },
  pemeriksaan: {
    status_validasi: ["belum_diperiksa", "valid", "perlu_perbaikan"],
  },
  konten: { status_publikasi: ["Terbit", "Draf"] },
};

module.exports = { configs, metrics, FIXED_OPTIONS, limit: 10000 };
