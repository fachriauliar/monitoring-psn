import { useState, useEffect, useRef, useMemo } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import SectionTitle from "./SectionTitle";
import { apiRequest } from "../../../services/api";

/* Endpoint GeoJSON dari backend */

const GEOJSON_ENDPOINT = "/api/wilayah/geojson";

/* Pengaturan warna zona ABJ */

const STATUS_ABJ = {
  aman: {
    label: "Zona Aman",
    color: "#168b46",
    fillColor: "#34d399",
    className: "aman",
  },

  waspada: {
    label: "Zona Waspada",
    color: "#ca8a04",
    fillColor: "#facc15",
    className: "waspada",
  },

  rawan: {
    label: "Zona Rawan",
    color: "#dc2626",
    fillColor: "#f87171",
    className: "rawan",
  },

  kosong: {
    label: "Belum Ada Data",
    color: "#64748b",
    fillColor: "#cbd5e1",
    className: "kosong",
  },
};

/* Pengaturan opacity polygon */

const MAP_OPACITY = {
  normal: 0.6,
  hover: 0.8,
  selected: 1.0,
  filterMatch: 0.75,
  filterMismatch: 0.4,
};

/* Pengaturan ketebalan garis polygon */

const MAP_WEIGHT = {
  normal: 2,
  hover: 3,
  selected: 3,
};

const LEGEND = [
  {
    ...STATUS_ABJ.aman,
    description: "Zona Aman (98–100%)",
  },
  {
    ...STATUS_ABJ.waspada,
    description: "Zona Waspada (95–<98%)",
  },
  {
    ...STATUS_ABJ.rawan,
    description: "Zona Rawan (<95%)",
  },
  {
    ...STATUS_ABJ.kosong,
    description: "Belum Ada Data",
  },
];

const EMPTY_ROWS = {};

const DATE_FORMAT = new Intl.DateTimeFormat("id-ID", {
  dateStyle: "medium",
  timeZone: "UTC",
});

/* Normalisasi nomor RW */

function normalize(value) {
  const text = String(value ?? "")
    .trim()
    .replace(/^RW\s*/i, "")
    .trim();

  if (!/^\d+$/.test(text)) {
    return "";
  }

  const number = Number(text);

  return number > 0 ? String(number) : "";
}

/* Menentukan status berdasarkan ABJ */

function zone(value) {
  if (value == null || String(value).trim() === "") {
    return STATUS_ABJ.kosong;
  }

  const abj = Number(value);

  if (!Number.isFinite(abj) || abj < 0 || abj > 100) {
    return STATUS_ABJ.kosong;
  }

  if (abj >= 98) {
    return STATUS_ABJ.aman;
  }

  if (abj >= 95) {
    return STATUS_ABJ.waspada;
  }

  return STATUS_ABJ.rawan;
}

/* Menentukan periode aktif Jumat–Kamis */

function friday() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());

  const get = (key) => parts.find((part) => part.type === key).value;

  const date = new Date(
    `${get("year")}-${get("month")}-${get("day")}T00:00:00Z`,
  );

  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 2) % 7));

  return date.toISOString().slice(0, 10);
}

/* Format periode */

function formatPeriod(period) {
  const start = new Date(`${period}T00:00:00Z`);
  const end = new Date(start);

  end.setUTCDate(end.getUTCDate() + 6);

  return `${DATE_FORMAT.format(start)} – ${DATE_FORMAT.format(end)}`;
}

/* Format angka */

function formatNumber(value) {
  if (value == null || String(value).trim() === "") {
    return "—";
  }

  const number = Number(value);

  if (!Number.isFinite(number)) {
    return "—";
  }

  return number.toLocaleString("id-ID", {
    maximumFractionDigits: 2,
  });
}

/* Format persentase */

function formatPercentage(value) {
  if (zone(value).className === "kosong") {
    return "—";
  }

  return `${Number(value).toLocaleString("id-ID", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}%`;
}

/* Style polygon berdasarkan status ABJ */

function getPolygonStyle(feature, rows, selectedRW, hoveredRW) {
  const rw = normalize(feature?.properties?.wadmrw);
  const status = zone(rows[rw]?.abj_persen);

  const isSelected = rw !== "" && rw === selectedRW;
  const isHovered = rw !== "" && rw === hoveredRW;

  let fillOpacity = MAP_OPACITY.normal;
  let weight = MAP_WEIGHT.normal;

  if (isSelected) {
    fillOpacity = MAP_OPACITY.selected;
    weight = MAP_WEIGHT.selected;
  } else if (isHovered) {
    fillOpacity = MAP_OPACITY.hover;
    weight = MAP_WEIGHT.hover;
  }

  return {
    color: status.color,
    fillColor: status.fillColor,
    fillOpacity,
    weight,
    opacity: 1,
  };
}

export default function MapSection() {
  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const layerRef = useRef(null);

  const dataRef = useRef(EMPTY_ROWS);
  const selectedRef = useRef(null);
  const hoveredRef = useRef(null);

  const [selected, setSelected] = useState(null);

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [dataLoading, setDataLoading] = useState(true);
  const [dataError, setDataError] = useState("");

  const [period, setPeriod] = useState(friday);
  const [snapshot, setSnapshot] = useState(null);

  const rows = useMemo(() => {
    return snapshot?.period === period ? snapshot.rows : EMPTY_ROWS;
  }, [snapshot, period]);

  const selectedRow = rows[selected];
  const selectedStatus = zone(selectedRow?.abj_persen);

  /* Memantau pergantian periode */

  useEffect(() => {
    const tick = () => {
      setPeriod(friday());
    };

    const timer = setInterval(tick, 1000);

    window.addEventListener("focus", tick);
    document.addEventListener("visibilitychange", tick);

    return () => {
      clearInterval(timer);

      window.removeEventListener("focus", tick);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);

  /* Mengambil data PSN dari backend */

  useEffect(() => {
    let active = true;
    let busy = false;

    setDataLoading(true);
    setDataError("");

    async function loadData() {
      if (busy || !active) {
        return;
      }

      busy = true;

      try {
        const result = await apiRequest(
          `/api/laporan-psn/publik?periode=${encodeURIComponent(period)}`,
          {
            method: "GET",
          },
        );

        if (!result?.success || !Array.isArray(result.data)) {
          throw new Error(result?.message || "Data PSN tidak valid.");
        }

        const mappedRows = Object.fromEntries(
          result.data
            .map((row) => [normalize(row.nomor_rw), row])
            .filter(([rw]) => rw !== ""),
        );

        if (active) {
          setSnapshot({
            period,
            rows: mappedRows,
          });

          setDataError("");
        }
      } catch (err) {
        if (active) {
          setDataError(err.message || "Gagal memuat data PSN.");
        }
      } finally {
        busy = false;

        if (active) {
          setDataLoading(false);
        }
      }
    }

    loadData();

    const timer = setInterval(loadData, 30000);

    const refresh = () => {
      if (!document.hidden && friday() === period) {
        loadData();
      }
    };

    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", refresh);

    return () => {
      active = false;

      clearInterval(timer);

      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [period]);

  /* Memperbarui warna ketika data atau wilayah terpilih berubah */

  useEffect(() => {
    dataRef.current = rows;
    selectedRef.current = selected;

    if (!layerRef.current) {
      return;
    }

    layerRef.current.eachLayer((polygon) => {
      const rw = normalize(polygon.feature?.properties?.wadmrw);

      polygon.setStyle(
        getPolygonStyle(
          polygon.feature,
          dataRef.current,
          selectedRef.current,
          hoveredRef.current,
        ),
      );

      if (rw !== "" && rw === selectedRef.current) {
        polygon.bringToFront();
      }
    });
  }, [rows, selected]);

  /* Inisialisasi peta Leaflet */

  useEffect(() => {
    if (!mapContainerRef.current) {
      return;
    }

    let active = true;

    setLoading(true);
    setError("");

    const map = L.map(mapContainerRef.current, {
      minZoom: 14,
      maxZoom: 18,
      scrollWheelZoom: false,
      doubleClickZoom: false,
      boxZoom: false,
      maxBoundsViscosity: 1,
    }).setView([-6.35, 106.82], 14);

    mapRef.current = map;

    /* Basemap OpenStreetMap */

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
      noWrap: true,
    }).addTo(map);

    /* Memantau perubahan ukuran container */

    const observer = new ResizeObserver(() => {
      map.invalidateSize({
        pan: false,
      });
    });

    observer.observe(mapContainerRef.current);

    /* Memperbarui style polygon */

    const updatePolygonStyles = () => {
      if (!layerRef.current) {
        return;
      }

      layerRef.current.eachLayer((polygon) => {
        polygon.setStyle(
          getPolygonStyle(
            polygon.feature,
            dataRef.current,
            selectedRef.current,
            hoveredRef.current,
          ),
        );
      });
    };

    /* Mengambil GeoJSON dari backend */

    async function loadMap() {
      try {
        const data = await apiRequest(GEOJSON_ENDPOINT, {
          method: "GET",
        });

        if (!active) {
          return;
        }

        if (
          !data ||
          data.type !== "FeatureCollection" ||
          !Array.isArray(data.features) ||
          data.features.length === 0
        ) {
          throw new Error("Data batas RW tidak ditemukan atau tidak valid.");
        }

        /* Membuat layer GeoJSON */

        const layer = L.geoJSON(data, {
          style: (feature) =>
            getPolygonStyle(
              feature,
              dataRef.current,
              selectedRef.current,
              hoveredRef.current,
            ),

          onEachFeature(feature, polygon) {
            const rw = normalize(feature.properties?.wadmrw);

            if (!rw) {
              return;
            }

            /* Ketika wilayah dipilih */

            polygon.on("click", () => {
              selectedRef.current = rw;

              setSelected(rw);

              updatePolygonStyles();

              polygon.bringToFront();
            });

            /* Ketika kursor berada di wilayah */

            polygon.on("mouseover", () => {
              hoveredRef.current = rw;

              updatePolygonStyles();

              polygon.bringToFront();
            });

            /* Ketika kursor meninggalkan wilayah */

            polygon.on("mouseout", () => {
              if (hoveredRef.current === rw) {
                hoveredRef.current = null;
              }

              updatePolygonStyles();

              layerRef.current?.eachLayer((selectedPolygon) => {
                const polygonRW = normalize(
                  selectedPolygon.feature?.properties?.wadmrw,
                );

                if (polygonRW === selectedRef.current) {
                  selectedPolygon.bringToFront();
                }
              });
            });
          },
        }).addTo(map);

        if (!active) {
          map.removeLayer(layer);
          return;
        }

        layerRef.current = layer;

        /* Menyesuaikan tampilan peta dengan batas wilayah */

        const bounds = layer.getBounds();

        if (bounds.isValid()) {
          map.fitBounds(bounds, {
            padding: [20, 20],
            maxZoom: 16,
          });

          map.setMinZoom(map.getZoom());

          map.setMaxBounds(bounds.pad(0.2));
        } else {
          throw new Error("Batas koordinat wilayah tidak valid.");
        }
      } catch (err) {
        if (active) {
          setError(err.message || "Gagal memuat peta wilayah.");
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    loadMap();

    /* Membersihkan instance Leaflet */

    return () => {
      active = false;

      observer.disconnect();

      layerRef.current = null;
      mapRef.current = null;

      hoveredRef.current = null;

      map.remove();
    };
  }, []);

  /* Informasi wilayah terpilih */

  const detailRows = [
    {
      label: "Rumah diperiksa",
      value: formatNumber(selectedRow?.jumlah_rumah_tangga_dikunjungi),
    },
    {
      label: "Rumah positif jentik",
      value: formatNumber(selectedRow?.jumlah_jentik_rumah_tangga),
    },
    {
      label: "Angka Bebas Jentik",
      value: formatPercentage(selectedRow?.abj_persen),
      color: selected ? selectedStatus.color : undefined,
    },
    {
      label: "Kondisi",
      value: selected ? selectedStatus.label : "—",
      color: selected ? selectedStatus.color : undefined,
    },
  ];

  return (
    <section className="section" id="peta">
      <SectionTitle
        title="Peta Sebaran Kondisi PSN"
        subtitle="Pantau kondisi wilayah berdasarkan hasil pemeriksaan jentik berkala."
      />

      <div className="map-layout">
        <div className="map-canvas">
          <div
            ref={mapContainerRef}
            className="leaflet-map"
            aria-label="Peta wilayah RW"
          />

          {(loading || dataLoading) && (
            <div className="map-status" role="status">
              Memuat peta dan data PSN...
            </div>
          )}

          {(error || dataError) && (
            <div className="map-status map-error" role="alert">
              {error || dataError}
            </div>
          )}
        </div>

        <aside className="map-side">
          <div className="legend">
            <b>Keterangan</b>

            {LEGEND.map((status) => (
              <span key={status.className}>
                <i
                  className="dot"
                  style={{
                    backgroundColor: status.color,
                  }}
                />

                {status.description}
              </span>
            ))}

            <small>Periode {formatPeriod(period)}</small>
          </div>

          <div className="area-detail">
            <span className="eyebrow">DETAIL WILAYAH</span>

            <h3>
              {selected
                ? `RW ${selected.padStart(2, "0")}`
                : "Pilih Wilayah RW"}
            </h3>

            {detailRows.map((item) => (
              <div className="detail-row" key={item.label}>
                <span>{item.label}</span>

                <b
                  style={{
                    color: item.color,
                  }}
                >
                  {item.value}
                </b>
              </div>
            ))}

            <a className="btn-primary full" href="/peta-sebaran">
              Lihat Peta Lengkap
            </a>
          </div>
        </aside>
      </div>
    </section>
  );
}
