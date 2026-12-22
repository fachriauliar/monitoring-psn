import { CircleHelp } from "lucide-react";
import Hero from "./sections/Hero";
import Profile from "./sections/ProfilKelurahanSection";
import MapSection from "./sections/MapSection";
import Progress from "./sections/Progress";
import PencegahanDBD from "./sections/PencegahanDBD";
import NewsSection from "./sections/NewsSection";
import Schedule from "./sections/Schedule";
import "../../assets/styles/beranda.css";
export default function Beranda() {
  return (
    <main className="psn-home">
      <Hero />
      <Profile />
      <MapSection />
      <Progress />
      <PencegahanDBD />
      <NewsSection />
      <Schedule />
      {/* Button Bahntuan
      <button
        type="button"
        className="help-fab"
        aria-label="Bantuan"
        title="Bantuan"
        onClick={() =>
          alert("Prototype Monitoring PSN Kelurahan Srengseng Sawah")
        }
      >
        <CircleHelp size={20} />
      </button>
      */}
    </main>
  );
}
