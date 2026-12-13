import {
  Bath,
  Package,
  Recycle,
  Sprout,
  Fish,
  ShieldCheck,
  Grid3X3,
  FlaskConical,
  Shirt,
} from "lucide-react";
import SectionTitle from "./SectionTitle";

function PencegahanDBD() {
  const langkahUtama = [
    {
      icon: <Bath size={32} />,
      nomor: "Langkah 1",
      judul: "MENGURAS",
      deskripsi:
        "Membersihkan dan menguras tempat penampungan air seperti bak mandi, drum air, tempayan, dan wadah penampungan air minum minimal 1 kali seminggu.",
      tips: "Sikat dinding dalam bak agar telur nyamuk yang menempel bisa terlepas.",
    },
    {
      icon: <Package size={32} />,
      nomor: "Langkah 2",
      judul: "MENUTUP",
      deskripsi:
        "Menutup rapat-rapat tempat-tempat penampungan air seperti tandon, gentong, dan drum air agar nyamuk tidak bisa masuk untuk bertelur.",
      tips: "Pastikan tidak ada celah terbuka pada penutup penampungan air.",
    },
    {
      icon: <Recycle size={32} />,
      nomor: "Langkah 3",
      judul: "MENDAUR ULANG",
      deskripsi:
        "Memanfaatkan kembali atau mendaur ulang barang bekas (botol plastik, ban bekas, kaleng) yang berpotensi menjadi genangan air hujan.",
      tips: "Pilah barang bekas yang masih dapat dimanfaatkan dan buang barang yang sudah tidak terpakai pada tempatnya.",
    },
  ];

  const langkahPlus = [
    {
      icon: <Sprout size={27} />,
      judul: "Tanaman Anti Nyamuk",
      deskripsi:
        "Menanam Serai, Lavender, Mint, atau Zodia di pekarangan rumah.",
      warna: "green",
    },
    {
      icon: <Fish size={27} />,
      judul: "Ikan Pemakan Jentik",
      deskripsi:
        "Memelihara ikan cupang atau ikan guppy di kolam/bak yang sulit dikuras.",
      warna: "blue",
    },
    {
      icon: <ShieldCheck size={27} />,
      judul: "Lotion & Anti Nyamuk",
      deskripsi:
        "Menggunakan repellent atau lotion anti nyamuk terutama pada pagi dan sore hari.",
      warna: "purple",
    },
    {
      icon: <Grid3X3 size={27} />,
      judul: "Kawat Kasa Ventilasi",
      deskripsi:
        "Memasang kawat kasa pada jendela dan ventilasi agar nyamuk tidak masuk rumah.",
      warna: "red",
    },
    {
      icon: <FlaskConical size={27} />,
      judul: "Bubuk Larvasida (Abate)",
      deskripsi:
        "Menggunakan larvasida sesuai petunjuk pada tempat penampungan air yang sulit dikuras.",
      warna: "teal",
    },
    {
      icon: <Shirt size={27} />,
      judul: "Hindari Pakaian Menggantung",
      deskripsi:
        "Tidak menggantung pakaian bekas pakai di dalam kamar terlalu lama.",
      warna: "yellow",
    },
  ];

  return (
    <section className="section prevention-section" id="pencegahan">
      <SectionTitle
        title="Langkah Pencegahan DBD"
        subtitle="Kenali langkah 3M Plus sebagai upaya sederhana untuk mencegah perkembangbiakan nyamuk dan menjaga lingkungan tetap sehat."
      />

      {/* TIGA LANGKAH UTAMA */}
      <div className="prevention-main-grid">
        {langkahUtama.map((item, index) => (
          <div className="prevention-main-card" key={index}>
            <div className="prevention-main-icon">{item.icon}</div>

            <span className="prevention-number">{item.nomor}</span>

            <h3>{item.judul}</h3>

            <p className="prevention-description">{item.deskripsi}</p>

            <div className="prevention-tip">
              <b>Tips :</b>
              <span>{item.tips}</span>
            </div>
          </div>
        ))}
      </div>

      {/* LANGKAH PLUS */}
      <div className="prevention-plus-panel">
        <h3>Langkah "PLUS" Mencegah Gigitan & Perkembangbiakan</h3>

        <div className="prevention-plus-grid">
          {langkahPlus.map((item, index) => (
            <div className="prevention-plus-card" key={index}>
              <div className={`prevention-plus-icon ${item.warna}`}>
                {item.icon}
              </div>

              <div className="prevention-plus-info">
                <h4>{item.judul}</h4>
                <p>{item.deskripsi}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

export default PencegahanDBD;