"use client";

import { useEffect } from "react";
import {
  CircleMarker,
  MapContainer,
  Polygon,
  Polyline,
  TileLayer,
  useMap,
  useMapEvents,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";

type LandPolygonMapProps = {
  mapCenter: [number, number];
  points: [number, number][];
  isPolygonClosed: boolean;
  onAddPoint: (point: [number, number]) => void;
};

function MapRecenter({ center }: { center: [number, number] }) {
  const map = useMap();
  useEffect(() => {
    map.setView(center);
  }, [center, map]);
  return null;
}

function MapPointCapture({
  onAddPoint,
  disabled,
}: {
  onAddPoint: (point: [number, number]) => void;
  disabled: boolean;
}) {
  useMapEvents({
    click(event) {
      if (!disabled) {
        onAddPoint([event.latlng.lat, event.latlng.lng]);
      }
    },
  });
  return null;
}

export default function LandPolygonMap({
  mapCenter,
  points,
  isPolygonClosed,
  onAddPoint,
}: LandPolygonMapProps) {
  const polygonPreviewPoints =
    isPolygonClosed && points.length >= 3 ? points : [];

  return (
    <MapContainer center={mapCenter} zoom={13} style={{ height: "420px", width: "100%" }}>
      <MapRecenter center={mapCenter} />
      <TileLayer url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
      <MapPointCapture onAddPoint={onAddPoint} disabled={isPolygonClosed} />
      {points.map((point, index) => (
        <CircleMarker
          key={`${point[0]}-${point[1]}-${index}`}
          center={point}
          radius={6}
          pathOptions={{ color: "#2d6a4f", fillColor: "#2d6a4f", fillOpacity: 0.8 }}
        />
      ))}
      {points.length >= 2 && <Polyline positions={points} pathOptions={{ color: "#264653", weight: 3 }} />}
      {polygonPreviewPoints.length > 0 && (
        <Polygon
          positions={polygonPreviewPoints}
          pathOptions={{ color: "#2d6a4f", fillColor: "#95d5b2", fillOpacity: 0.35 }}
        />
      )}
    </MapContainer>
  );
}
