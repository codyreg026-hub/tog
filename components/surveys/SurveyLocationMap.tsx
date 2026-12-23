"use client";

import { useEffect, useRef } from "react";
import * as L from "leaflet";

type SurveyLocation = {
  latitude: number;
  longitude: number;
};

const markerSvg = encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="44" viewBox="0 0 32 44"><path d="M16 1C7.72 1 1 7.72 1 16c0 11 15 27 15 27s15-16 15-27C31 7.72 24.28 1 16 1Z" fill="#047857" stroke="#fff" stroke-width="2"/><circle cx="16" cy="16" r="5" fill="#fbbf24"/></svg>',
);
const surveyPinIcon = L.icon({
  iconUrl: `data:image/svg+xml;charset=UTF-8,${markerSvg}`,
  iconSize: [32, 44],
  iconAnchor: [16, 43],
});

export function SurveyLocationMap({
  center,
  zoom,
  position,
  onPositionChange,
}: {
  center: [number, number];
  zoom: number;
  position: SurveyLocation | null;
  onPositionChange: (latitude: number, longitude: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onPositionChangeRef = useRef(onPositionChange);
  const initialCenterRef = useRef(center);
  const positionLatitude = position?.latitude ?? null;
  const positionLongitude = position?.longitude ?? null;

  useEffect(() => {
    onPositionChangeRef.current = onPositionChange;
  }, [onPositionChange]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    const map = L.map(container).setView(initialCenterRef.current, 7);
    mapRef.current = map;
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);

    const handleMapClick = (event: L.LeafletMouseEvent) => {
      onPositionChangeRef.current(
        Number(event.latlng.lat.toFixed(6)),
        Number(event.latlng.lng.toFixed(6)),
      );
    };
    map.on("click", handleMapClick);
    const frame = requestAnimationFrame(() => map.invalidateSize());

    return () => {
      cancelAnimationFrame(frame);
      map.off("click", handleMapClick);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  useEffect(() => {
    mapRef.current?.setView(center, zoom, { animate: true });
  }, [center, zoom]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) {
      return;
    }
    if (positionLatitude === null || positionLongitude === null) {
      markerRef.current?.remove();
      markerRef.current = null;
      return;
    }

    const location: L.LatLngExpression = [
      positionLatitude,
      positionLongitude,
    ];
    if (markerRef.current) {
      markerRef.current.setLatLng(location);
    } else {
      const marker = L.marker(location, {
        icon: surveyPinIcon,
        draggable: true,
        title: "Selected solar survey location",
        alt: "Selected solar survey location pin",
      }).addTo(map);
      marker.on("dragend", () => {
        const selected = marker.getLatLng();
        onPositionChangeRef.current(
          Number(selected.lat.toFixed(6)),
          Number(selected.lng.toFixed(6)),
        );
      });
      markerRef.current = marker;
    }
    map.panTo(location, { animate: true });
  }, [positionLatitude, positionLongitude]);

  return (
    <div
      aria-label="OpenStreetMap site location picker. Click the map or drag the pin to select a location."
      className="h-[360px] w-full bg-slate-100"
      ref={containerRef}
      role="application"
    />
  );
}
