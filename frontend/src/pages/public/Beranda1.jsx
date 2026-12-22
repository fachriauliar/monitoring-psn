import { CircleHelp } from "lucide-react";

import Hero from "./sections/Hero";
import Profile from "./sections/Profile";
import MapSection from "./sections/MapSection";
import Progress from "./sections/Progress";
import PencegahanDBD from "./sections/PencegahanDBD";
import NewsSection from "./sections/NewsSection";
import Schedule from "./sections/Schedule";

import "../../assets/styles/beranda.css";

export default function Beranda() {
  return (
    <>
      <Hero />
      <Profile />
      <MapSection />
      <Progress />
      <PencegahanDBD />
      <NewsSection />
      <Schedule />

      <button
        className="help-fab"
        title="Bantuan"
        onClick={() =>
          alert("Prototype Monitoring PSN Kelurahan Srengseng Sawah")
        }
      >
        <CircleHelp size={20} />
      </button>
    </>
  );
}