import { useState, useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { House, CheckCircle2, Bug, AlertTriangle } from "lucide-react";
import SectionTitle from "./SectionTitle";

function MapSection() {
  const mapRef = useRef(null);
  const mapInstance = useRef(null);
  const [selected, setSelected] = useState(null);
  const [rwData, setRwData] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const geojsonUrl =
    "https://gis-dpmptsp.jakarta.go.id/arcgis/rest/services/Hosted/ADMINISTRASI_AR_RW/FeatureServer/18/query?where=UPPER(wadmkd)%20LIKE%20%27%25SRENGSENG%20SAWAH%25%27&outFields=*&returnGeometry=true&outSR=4326&f=geojson";

  useEffect(() => {
    if (!mapRef.current || mapInstance.current) return;

    // INISIALISASI PETA
    const map = L.map(mapRef.current).setView([-6.35, 106.82], 13);

    mapInstance.current = map;

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap",
      maxZoom: 19,
    }).addTo(map);

    let rwLayer = null;
    let cancelled = false;

    // MEMUAT GEOJSON
    async function loadGeoJSON() {
      try {
        setLoading(true);
        setError("");

        const response = await fetch(geojsonUrl);

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}`);
        }

        const data = await response.json();

        if (data.error) {
          throw new Error(data.error.message);
        }

        if (!data.features || data.features.length === 0) {
          throw new Error("Data batas RW tidak ditemukan.");
        }

        if (cancelled) return;

        // MEMBUAT LAYER GEOJSON
        rwLayer = L.geoJSON(data, {
          style: {
            color: "#047857",
            weight: 2,
            fillColor: "#34d399",
            fillOpacity: 0.35,
          },

          onEachFeature: function (feature, layer) {
            const properties = feature.properties || {};

            const rw =
              String(properties.wadmrw || "-").replace(/^0+/, "") || "0";

            const kelurahan = properties.wadmkd || "-";
            const kecamatan = properties.wadmkc || "-";

            // POPUP INFORMASI RW
            const popupContent = document.createElement("div");
            popupContent.className = "popup-rw";

            const heading = document.createElement("h3");
            heading.textContent = `RW ${rw}`;

            const kelurahanText = document.createElement("p");
            kelurahanText.innerHTML = "<b>Kelurahan:</b> ";

            const kelurahanValue = document.createTextNode(kelurahan);
            kelurahanText.appendChild(kelurahanValue);

            const kecamatanText = document.createElement("p");
            kecamatanText.innerHTML = "<b>Kecamatan:</b> ";

            const kecamatanValue = document.createTextNode(kecamatan);
            kecamatanText.appendChild(kecamatanValue);

            popupContent.appendChild(heading);
            popupContent.appendChild(kelurahanText);
            popupContent.appendChild(kecamatanText);

            layer.bindPopup(popupContent);

            // PILIH RW KETIKA POLYGON DIKLIK
            layer.on("click", function () {
              setSelected(`RW ${rw}`);
            });

            // EFEK HOVER
            layer.on("mouseover", function () {
              layer.setStyle({
                color: "#92400e",
                fillColor: "#facc15",
                fillOpacity: 0.65,
                weight: 3,
              });
            });

            layer.on("mouseout", function () {
              rwLayer.resetStyle(layer);
            });
          },
        });

        if (cancelled) {
          rwLayer.remove();
          return;
        }

        rwLayer.addTo(map);

        // MENYESUAIKAN ZOOM PETA
        if (rwLayer.getBounds().isValid()) {
          map.fitBounds(rwLayer.getBounds(), {
            padding: [15, 15],
          });
        }

        // MENYIMPAN DATA RW
        setRwData(data.features);
      } catch (err) {
        if (!cancelled) {
          console.error("GeoJSON Error:", err);
          setError(err.message || "Gagal memuat data GeoJSON.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadGeoJSON();

    // CLEANUP
    return () => {
      cancelled = true;

      map.remove();
      mapInstance.current = null;
    };
  }, []);

  // DATA RW YANG DIPILIH
  const current = rwData.find((feature) => {
    const rw =
      String(feature.properties?.wadmrw || "-").replace(/^0+/, "") || "0";

    return `RW ${rw}` === selected;
  });

  const properties = current?.properties || {};

  return (
    <section className="section" id="peta">
      <SectionTitle
        title="Peta Sebaran Kondisi PSN"
        subtitle="Pantau kondisi wilayah berdasarkan hasil pemeriksaan jentik berkala."
      />

      <div className="map-layout">
        {/* PETA */}
        <div className="map-canvas">
          <div ref={mapRef} className="leaflet-map" />

          <div className="map-credit">Peta wilayah RW · OpenStreetMap</div>

          {loading && (
            <div className="map-status">Sedang memuat batas wilayah RW...</div>
          )}

          {error && (
            <div className="map-status map-error">
              Gagal memuat peta: {error}
            </div>
          )}
        </div>

        {/* INFORMASI SAMPING */}
        <div className="map-side">
          {/* LEGENDA */}
          <div className="legend">
            <b>Keterangan</b>

            <span>
              <i className="dot green-dot" />
              Kondisi Terkendali
            </span>

            <span>
              <i className="dot yellow-dot" />
              Perlu Pemantauan
            </span>

            <span>
              <i className="dot red-dot" />
              Perlu Penanganan
            </span>
          </div>

          {/* DETAIL WILAYAH */}
          <div className="area-detail">
            <span className="eyebrow">DETAIL WILAYAH</span>

            <h3>{selected || "Pilih Wilayah RW"}</h3>

            <div className="detail-row">
              <span>Rumah diperiksa</span>
              <b>{selected === "RW 003" ? "90" : "-"}</b>
            </div>

            <div className="detail-row">
              <span>Rumah positif jentik</span>
              <b>{selected === "RW 003" ? "9" : "-"}</b>
            </div>

            <div className="detail-row">
              <span>Angka Bebas Jentik</span>
              <b>{selected === "RW 003" ? "90,0%" : "-"}</b>
            </div>

            <button
              className="btn-primary full"
              onClick={() => {
                if (!selected) return;
                alert(`Detail ${selected}`);
              }}
              disabled={!selected}
            >
              Lihat Detail
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

export default MapSection;