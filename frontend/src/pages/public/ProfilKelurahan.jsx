import { Award, Layers3 } from "lucide-react";
import "../../assets/styles/ProfilKelurahan.css";

import fotoKelurahan from "../../assets/images/Kelurahan-Srengseng-Sawah.png";

const dataAdministratif = [
  { label: "Kecamatan", value: "Jagakarsa" },
  { label: "Kota Administrasi", value: "Jakarta Selatan" },
  { label: "Kode Pos", value: "12640" },
  { label: "Jumlah Rukun Warga", value: "19 RW" },
  { label: "Jumlah Rukun Tetangga", value: "156 RT" },
];

const batasWilayah = [
  { label: "Sebelah Utara", value: "Kel. Lenteng Agung" },
  { label: "Sebelah Timur", value: "Sungai Ciliwung / Pasar Rebo" },
  { label: "Sebelah Selatan", value: "Kota Depok (Beji / Cimanggis)" },
  { label: "Sebelah Barat", value: "Kel. Cipedak & Kel. Jagakarsa" },
];

const misiKelurahan = [
  "Mengoptimalkan gerakan 1 Rumah 1 Jumantik di seluruh RW/RT.",
  "Menyajikan keterbukaan data pemantauan jentik secara berkala.",
  "Meningkatkan edukasi 3M Plus kepada warga dan institusi pendidikan.",
];

export default function ProfilKelurahan() {
  return (
    <main className="profil-page">
      <div className="profil-container">
        {/* Banner profil kelurahan */}
        <section className="profil-banner">
          <div className="profil-banner-content">
            <h1>Profil Kelurahan Srengseng Sawah</h1>
            <p>
              Kecamatan Jagakarsa, Kota Administrasi Jakarta Selatan — Wilayah
              Asri, Berbudaya Betawi, dan Berkomitmen Mewujudkan Lingkungan
              Sehat Bebas Jentik.
            </p>
          </div>
        </section>

        {/* Konten utama profil */}
        <div className="profil-grid">
          {/* Kolom kiri: foto dan deskripsi */}
          <article className="profil-card profil-about">
            <div className="profil-image-wrapper">
              <img
                src={fotoKelurahan}
                alt="Kantor Kelurahan Srengseng Sawah"
                className="profil-image"
                loading="eager"
              />
            </div>

            <div className="profil-about-content">
              <h2>Tentang Kelurahan Srengseng Sawah</h2>

              <p>
                Kelurahan Srengseng Sawah merupakan salah satu kelurahan terluas
                dan paling asri di Kecamatan Jagakarsa, Kota Administrasi
                Jakarta Selatan. Wilayah ini dikenal luas sebagai kawasan
                pelestarian cagar budaya Perkampungan Budaya Betawi Setu Babakan
                sekaligus menjadi sentra pendidikan tinggi dengan keberadaan
                Universitas Pancasila dan Politeknik Negeri Media Kreatif yang
                menghadirkan dinamika aktivitas masyarakat yang beragam setiap
                harinya.
              </p>

              <p>
                Dengan karakteristik geografis yang memiliki banyak ruang
                terbuka hijau, kawasan perairan situ atau danau, serta
                permukiman warga dan hunian mahasiswa yang cukup padat,
                pengelolaan kebersihan lingkungan menjadi tantangan sekaligus
                perhatian bersama. Kondisi curah hujan dan banyaknya titik
                potensial genangan air menuntut kewaspadaan berkelanjutan guna
                mencegah perkembangbiakan nyamuk pembawa penyakit Demam Berdarah
                Dengue (DBD).
              </p>

              <p>
                Oleh karena itu, Pemerintah Kelurahan Srengseng Sawah
                menempatkan program{" "}
                <strong>Pemberantasan Sarang Nyamuk (PSN)</strong> serta
                pemberdayaan <strong>Kader Jumantik</strong> di seluruh RW dan
                RT sebagai prioritas utama kesehatan masyarakat. Melalui
                pemantauan rutin mingguan, edukasi gerakan 3M Plus, dan
                keterbukaan data sebaran wilayah bagi warga, kelurahan terus
                berkomitmen mewujudkan lingkungan yang bersih, sehat, dan bebas
                jentik.
              </p>
            </div>
          </article>

          {/* Kolom kanan: informasi kelurahan */}
          <aside className="profil-sidebar">
            {/* Data administratif */}
            <section className="profil-card profil-info-card">
              <h2>Data Administratif Wilayah</h2>

              <dl className="profil-data-list">
                {dataAdministratif.map((item) => (
                  <div className="profil-data-row" key={item.label}>
                    <dt>{item.label}</dt>
                    <dd>{item.value}</dd>
                  </div>
                ))}
              </dl>
            </section>

            {/* Batas wilayah */}
            <section className="profil-card profil-info-card">
              <h2>Batas Wilayah Kelurahan</h2>

              <dl className="profil-data-list profil-boundary-list">
                {batasWilayah.map((item) => (
                  <div className="profil-data-row" key={item.label}>
                    <dt>{item.label}</dt>
                    <dd>{item.value}</dd>
                  </div>
                ))}
              </dl>
            </section>

            {/* Visi pelayanan */}
            <section className="profil-card profil-info-card">
              <h2 className="profil-icon-heading">
                <Award size={21} strokeWidth={1.8} />
                Visi Pelayanan
              </h2>

              <p className="profil-vision-text">
                “Terwujudnya Kelurahan Srengseng Sawah yang Sehat, Asri, Tertib,
                dan Berbudaya melalui Pelayanan Publik yang Transparan serta
                Partisipasi Aktif Masyarakat.”
              </p>
            </section>

            {/* Misi kesehatan lingkungan */}
            <section className="profil-card profil-info-card">
              <h2 className="profil-icon-heading">
                <Layers3 size={21} strokeWidth={1.8} />
                Misi Utama Kesehatan Lingkungan
              </h2>

              <ol className="profil-mission-list">
                {misiKelurahan.map((misi) => (
                  <li key={misi}>{misi}</li>
                ))}
              </ol>
            </section>
          </aside>
        </div>
      </div>
    </main>
  );
}
