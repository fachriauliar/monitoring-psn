import { CalendarDays, CalendarCheck, ShieldCheck, Users } from "lucide-react";
import SectionTitle from "./SectionTitle";
export default function Schedule() {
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
              <CalendarDays size={20} />
              Jadwal PSN
            </b>
            <span>Rutin</span>
          </div>

          <p className="schedule-description">
            Kegiatan Pemberantasan Sarang Nyamuk (PSN) dilaksanakan secara rutin
            dan berkelanjutan sebagai upaya strategis untuk meningkatkan
            efektivitas pemantauan jentik, memutus mata rantai penularan
            penyakit, serta menjaga kebersihan dan kesehatan lingkungan di
            setiap wilayah.
          </p>

          <div className="schedule-days">
            {["Selasa", "Jumat"].map((day) => (
              <div className="schedule-day" key={day}>
                <CalendarCheck size={26} />
                <b>Setiap Hari {day}</b>
              </div>
            ))}
          </div>

          <div className="schedule-note">
            <ShieldCheck size={26} />

            <div>
              <b>Bersama Cegah DBD</b>
              <p>
                Yuk, rutin periksa tempat penampungan air dan jaga kebersihan
                lingkungan sekitar agar nyamuk tidak memiliki kesempatan
                berkembang biak! Ajak seluruh anggota keluarga serta tetangga
                untuk ikut berperan aktif bersama-sama mewujudkan lingkungan
                yang bersih, sehat, dan bebas dari jentik nyamuk.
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
              loading="lazy"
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
