import { ArrowRight } from "lucide-react";
import fotoHeroSection from "../../../assets/images/Hero-Section.png";

function Hero() {
  return (
    <section className="hero" id="beranda">
      <div className="hero-copy">
        <span className="eyebrow">INFORMASI</span>
        <h1>Pemberantasan Sarang Nyamuk Bersama</h1>
        <p>
          Ajak keluarga dan warga sekitar untuk menjaga lingkungan tetap bersih,
          memantau jentik, dan mencegah penyebaran DBD mulai dari rumah.
        </p>
        <div className="hero-actions">
          <a className="btn-primary" href="#peta">
            Lihat Peta Sebaran <ArrowRight size={16} />
          </a>
          <a className="btn-outline" href="#jadwal">
            Jadwal Kegiatan PSN
          </a>
        </div>
      </div>
      <div className="hero-image">
        <img src={fotoHeroSection} alt="Ilustrasi pemeriksaan lingkungan" />
      </div>
    </section>
  );
}

export default Hero;