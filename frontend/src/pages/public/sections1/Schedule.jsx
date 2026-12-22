import {
  CalendarDays,
  CalendarCheck,
  ShieldCheck,
  Users,
} from "lucide-react";
import SectionTitle from "./SectionTitle";

function Schedule() {
  return (
    <section className="section" id="jadwal">
      <SectionTitle
        title="Jadwal dan Dokumentasi PSN"
        subtitle="Informasi jadwal rutin pelaksanaan PSN setiap Selasa dan Jumat, serta dokumentasi kegiatan pemberantasan sarang nyamuk di lingkungan Kelurahan Srengseng Sawah."
      />

      <div className="schedule-grid">
        <div className="schedule-card">
          <div className="card-head">
            <b>
              <CalendarDays size={17} /> Jadwal PSN
            </b>
            <span>Rutin</span>
          </div>

          <p className="schedule-description">
            Kegiatan Pemberantasan Sarang Nyamuk dilaksanakan secara rutin untuk
            meningkatkan pemantauan jentik dan menjaga kebersihan lingkungan di
            setiap wilayah.
          </p>

          <div className="schedule-days">
            <div className="schedule-day">
              <CalendarCheck size={24} />
              <b>Setiap Hari Selasa</b>
            </div>

            <div className="schedule-day">
              <CalendarCheck size={24} />
              <b>Setiap Hari Jumat</b>
            </div>
          </div>

          <div className="schedule-note">
            <ShieldCheck size={22} />
            <div>
              <b>Bersama Cegah DBD</b>
              <p>
                Lakukan pemeriksaan tempat penampungan air secara rutin dan jaga
                lingkungan tetap bersih untuk mencegah perkembangbiakan nyamuk.
                Ajak seluruh anggota keluarga dan masyarakat untuk berperan
                aktif menjaga lingkungan agar tetap sehat dan bebas dari jentik
                nyamuk.
              </p>
            </div>
          </div>
        </div>

        <div className="activity-card">
          <div className="card-head">
            <b>
              <Users size={17} /> Dokumentasi Kegiatan
            </b>
            <span>Galeri PSN</span>
          </div>

          <div className="activity-image">
            <img
              src="https://images.unsplash.com/photo-1594708767771-a7502209ff51?auto=format&fit=crop&w=1000&q=85"
              alt="Dokumentasi kegiatan PSN"
            />
            <div>
              <b>Kegiatan Jumantik Bersama Warga</b>
              <small>
                Kegiatan pemeriksaan dan pemberantasan sarang nyamuk
              </small>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export default Schedule;