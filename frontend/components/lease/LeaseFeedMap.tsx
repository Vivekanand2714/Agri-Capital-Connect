"use client";

import { useEffect, useMemo } from "react";
import { CircleMarker, MapContainer, Polygon, TileLayer, useMap } from "react-leaflet";
import "leaflet/dist/leaflet.css";

type LeaseFeedMapProps = {
  locationName: string;
  polygonGeoJson: string;
  centerLat: number | null;
  centerLng: number | null;
};

const parsePolygonPoints = (polygonGeoJson: string): [number, number][] => {
  try {
    const parsed = JSON.parse(polygonGeoJson) as {
      type?: string;
      coordinates?: number[][][];
    };
    if (
      parsed.type !== "Polygon" ||
      !Array.isArray(parsed.coordinates) ||
      parsed.coordinates.length === 0
    ) {
      return [];
    }

    const ring = parsed.coordinates[0];
    if (!Array.isArray(ring)) {
      return [];
    }

    const points = ring
      .filter((point) => Array.isArray(point) && point.length === 2)
      .map(([lng, lat]) => [Number(lat), Number(lng)] as [number, number])
      .filter(([lat, lng]) => !Number.isNaN(lat) && !Number.isNaN(lng));

    if (points.length >= 2) {
      const [firstLat, firstLng] = points[0];
      const [lastLat, lastLng] = points[points.length - 1];
      if (firstLat === lastLat && firstLng === lastLng) {
        points.pop();
      }
    }

    return points;
  } catch {
    return [];
  }
};

function MapRecenter({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center);
  }, [center, map]);
  return null;
}

export default function LeaseFeedMap({
  locationName,
  polygonGeoJson,
  centerLat,
  centerLng,
}: LeaseFeedMapProps) {
  const polygonPoints = useMemo(() => parsePolygonPoints(polygonGeoJson), [polygonGeoJson]);

  const center = useMemo<[number, number]>(() => {
    if (centerLat !== null && centerLng !== null) {
      return [centerLat, centerLng];
    }
    if (polygonPoints.length > 0) {
      return polygonPoints[0];
    }
    return [20.5937, 78.9629];
  }, [centerLat, centerLng, polygonPoints]);

  return (
    <div className="overflow-hidden rounded-xl border border-[#1d3557]/15">
      <MapContainer center={center} zoom={13} style={{ height: "360px", width: "100%" }}>
        <MapRecenter center={center} />
        <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
        {polygonPoints.length > 0 && (
          <Polygon
            positions={polygonPoints}
            pathOptions={{ color: "#2d6a4f", fillColor: "#95d5b2", fillOpacity: 0.35 }}
          />
        )}
        <CircleMarker
          center={center}
          radius={7}
          pathOptions={{ color: "#1d3557", fillColor: "#1d3557", fillOpacity: 0.85 }}
        />
      </MapContainer>
      <p className="border-t border-[#1d3557]/10 bg-[#f8fbf5] px-3 py-2 text-xs text-[#1d3557]">
        {locationName}
      </p>
    </div>
  );
}
