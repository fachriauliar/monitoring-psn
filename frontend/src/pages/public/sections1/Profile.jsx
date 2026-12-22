import { House, MapPin, Users, Map } from "lucide-react";
import fotoKelurahan from "../../../assets/images/Kelurahan-Srengseng-Sawah.png";
import SectionTitle from "./SectionTitle";
import Stat from "./Stat";

function Profile() {
  return (
    <section className="section" id="profil">
      <SectionTitle title="Profil Kelurahan" />

      <div className="profile-grid">
        {/* Card Profil */}
        <div className="profile-main">
          <img
            className="office-img"
            src={fotoKelurahan}
            alt="Foto Kelurahan Srengseng Sawah"
          />

          <article className="profile-card">
            <span className="eyebrow">JAKARTA SELATAN</span>

            <h2>
              Kelurahan
              <br />
              <em>Srengseng Sawah</em>
            </h2>

            <p>
              Kelurahan Srengseng Sawah merupakan salah satu wilayah
              administratif di Kecamatan Jagakarsa, Jakarta Selatan. Dengan
              lingkungan yang asri dan dukungan masyarakat yang aktif, kelurahan
              terus berupaya meningkatkan kualitas pelayanan publik serta
              menjaga kebersihan lingkungan. Melalui kegiatan pemantauan jentik
              secara rutin, edukasi, dan kerja sama dengan kader Jumantik,
              diharapkan tercipta lingkungan yang bersih, sehat, nyaman, dan
              bebas dari perkembangbiakan nyamuk.
            </p>

            <button
              className="btn-primary full"
              onClick={() =>
                alert(
                  "Informasi profil kelurahan akan ditampilkan di halaman detail.",
                )
              }
            >
              Selengkapnya
            </button>
          </article>
        </div>

        {/* Statistik */}
        <div className="mini-stats">
          <Stat color="blue" label="Jumlah RT" value="156" icon={<House />} />

          <Stat color="red" label="Jumlah RW" value="19" icon={<MapPin />} />

          <Stat
            color="yellow"
            label="Jumlah Penduduk"
            value="74.736 Jiwa"
            icon={<Users />}
          />

          <Stat
            color="green"
            label="Luas Wilayah"
            value="674,70 Ha"
            icon={<Map />}
          />
        </div>
      </div>
    </section>
  );
}

export default Profile;