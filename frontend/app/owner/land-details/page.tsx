"use client";

import dynamic from "next/dynamic";

const MapComponent = dynamic(() => import("@/components/MapComponent"), {
  ssr: false,
  loading: () => <p>Loading map...</p>,
});

export default function LandDetailsPage() {
  return (
    <div>
      <h1>Add Land</h1>
      <MapComponent lat={12.9716} lng={77.5946} />
    </div>
  );
}
