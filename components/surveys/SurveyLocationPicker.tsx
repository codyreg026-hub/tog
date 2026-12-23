"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Crosshair, MapPin, Search, Trash2 } from "lucide-react";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { COUNTY_MAP_CENTERS, KENYA_INITIAL_MAP_CENTER } from "@/lib/site-surveys";
import type { KENYA_COUNTIES } from "@/lib/site-surveys";
import type { SurveyCoordinateSource } from "@/lib/site-surveys";

const SurveyLocationMap = dynamic(
  () =>
    import("./SurveyLocationMap").then((module) => module.SurveyLocationMap),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[360px] items-center justify-center bg-slate-100 text-sm text-slate-500">
        Loading OpenStreetMap…
      </div>
    ),
  },
);

const nominatimResultsSchema = z.array(
  z
    .object({
      lat: z.string(),
      lon: z.string(),
      display_name: z.string(),
    })
    .passthrough(),
);

type Coordinates = {
  latitude: number | null;
  longitude: number | null;
  coordinateSource: SurveyCoordinateSource;
  gpsAccuracyMeters: number | null;
};

type County = (typeof KENYA_COUNTIES)[number];

const KENYA_BOUNDS = {
  minLatitude: -4.72,
  maxLatitude: 5.1,
  minLongitude: 33.8,
  maxLongitude: 42,
};

function isWithinKenya(latitude: number, longitude: number): boolean {
  return (
    latitude >= KENYA_BOUNDS.minLatitude &&
    latitude <= KENYA_BOUNDS.maxLatitude &&
    longitude >= KENYA_BOUNDS.minLongitude &&
    longitude <= KENYA_BOUNDS.maxLongitude
  );
}

function roundSix(value: number): number {
  return Number(value.toFixed(6));
}

export function SurveyLocationPicker({
  county,
  townOrEstate,
  coordinates,
  onMapPin,
  onGpsPin,
  onClearPin,
}: {
  county: County;
  townOrEstate: string;
  coordinates: Coordinates;
  onMapPin: (latitude: number, longitude: number) => void;
  onGpsPin: (latitude: number, longitude: number, accuracyMeters: number) => void;
  onClearPin: () => void;
}) {
  const [mapCenter, setMapCenter] = useState<[number, number]>(
    KENYA_INITIAL_MAP_CENTER,
  );
  const [mapZoom, setMapZoom] = useState(7);
  const [isSearching, setIsSearching] = useState(false);
  const [searchMessage, setSearchMessage] = useState("");
  const [locationError, setLocationError] = useState("");
  const lastSearchAt = useRef(0);

  useEffect(() => {
    setMapCenter(COUNTY_MAP_CENTERS[county]);
    setMapZoom(11);
  }, [county]);

  useEffect(() => {
    setSearchMessage("");
  }, [townOrEstate]);

  const position = useMemo(() => {
    if (coordinates.latitude === null || coordinates.longitude === null) {
      return null;
    }
    return {
      latitude: coordinates.latitude,
      longitude: coordinates.longitude,
    };
  }, [coordinates.latitude, coordinates.longitude]);

  async function locateTown() {
    const town = townOrEstate.trim();
    if (!town) {
      setLocationError("Enter a town or estate before searching the map.");
      return;
    }
    const waitMs = 1000 - (Date.now() - lastSearchAt.current);
    if (waitMs > 0) {
      setLocationError("Please wait a moment before searching OpenStreetMap again.");
      return;
    }

    setIsSearching(true);
    setLocationError("");
    setSearchMessage("");
    lastSearchAt.current = Date.now();
    try {
      const query = new URLSearchParams({
        format: "json",
        countrycodes: "ke",
        limit: "1",
        q: `${town}, ${county}, Kenya`,
      });
      const response = await fetch(
        `https://nominatim.openstreetmap.org/search?${query.toString()}`,
        {
          headers: {
            Accept: "application/json",
            "Accept-Language": "en",
          },
          cache: "no-store",
        },
      );
      if (!response.ok) {
        throw new Error(`OpenStreetMap search failed with HTTP ${response.status}.`);
      }
      const payload: unknown = await response.json();
      const result = nominatimResultsSchema.safeParse(payload);
      if (!result.success) {
        throw new Error("OpenStreetMap returned an invalid location result.");
      }
      const firstResult = result.data[0];
      if (!firstResult) {
        setSearchMessage("No matching place found. You can move the map and pin the site manually.");
        return;
      }
      const latitude = Number(firstResult.lat);
      const longitude = Number(firstResult.lon);
      if (
        !Number.isFinite(latitude) ||
        !Number.isFinite(longitude) ||
        !isWithinKenya(latitude, longitude)
      ) {
        setSearchMessage("No result within Kenya's coordinate bounds. Try a nearby town or estate.");
        return;
      }
      setMapCenter([latitude, longitude]);
      setMapZoom(16);
      setSearchMessage(`Map centered near ${firstResult.display_name}. Drop a pin on the exact site.`);
    } catch {
      console.error("OpenStreetMap place search failed.");
      setLocationError("We could not search OpenStreetMap right now. Move the map and pin the site manually.");
    } finally {
      setIsSearching(false);
    }
  }

  function useDeviceGps() {
    if (!navigator.geolocation) {
      setLocationError("This browser does not support device location.");
      return;
    }
    setLocationError("");
    setSearchMessage("");
    navigator.geolocation.getCurrentPosition(
      (positionResult) => {
        const latitude = positionResult.coords.latitude;
        const longitude = positionResult.coords.longitude;
        const accuracy = positionResult.coords.accuracy;
        if (
          !Number.isFinite(latitude) ||
          !Number.isFinite(longitude) ||
          !isWithinKenya(latitude, longitude)
        ) {
          setLocationError("Your device location is outside Kenya's supported coordinate bounds.");
          return;
        }
        if (!Number.isFinite(accuracy) || accuracy <= 0 || accuracy > 100_000) {
          setLocationError("GPS accuracy is too low to save. Drop a pin on the map instead.");
          return;
        }
        const roundedLatitude = roundSix(latitude);
        const roundedLongitude = roundSix(longitude);
        onGpsPin(roundedLatitude, roundedLongitude, Math.max(1, Math.round(accuracy)));
        setMapCenter([roundedLatitude, roundedLongitude]);
        setMapZoom(18);
      },
      (error) => {
        const message =
          error.code === error.PERMISSION_DENIED
            ? "Location access was declined. You can search or pin the site manually."
            : error.code === error.TIMEOUT
              ? "Device location timed out. Try again or pin the site manually."
              : "We could not determine your device location. Pin the site manually.";
        setLocationError(message);
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  function handleMapPin(latitude: number, longitude: number) {
    if (!isWithinKenya(latitude, longitude)) {
      setLocationError("Choose a map location within Kenya.");
      return;
    }
    setLocationError("");
    setSearchMessage("");
    onMapPin(roundSix(latitude), roundSix(longitude));
  }

  const hasPin =
    coordinates.latitude !== null && coordinates.longitude !== null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="font-semibold text-slate-900">Pin your exact site location</h3>
          <p className="mt-1 text-sm text-slate-600">
            County and place searches only move the map. A saved location requires
            a pin drop or device GPS.
          </p>
        </div>
        <Button
          className="border-brand-border text-brand-ink hover:bg-brand-soft"
          onClick={useDeviceGps}
          type="button"
          variant="outline"
        >
          <Crosshair aria-hidden="true" />
          Use My Exact Device GPS
        </Button>
      </div>

      <div className="flex flex-col gap-3 sm:flex-row">
        <Input
          aria-label="Town or estate to locate on the map"
          placeholder="Town or estate is taken from the site details"
          readOnly
          value={townOrEstate}
        />
        <Button
          className="shrink-0"
          disabled={isSearching || townOrEstate.trim().length === 0}
          onClick={() => void locateTown()}
          type="button"
          variant="outline"
        >
          <Search aria-hidden="true" />
          {isSearching ? "Locating…" : "Locate Town / Estate on Map"}
        </Button>
      </div>

      <div className="overflow-hidden rounded-xl border border-slate-200">
        <SurveyLocationMap
          center={mapCenter}
          onPositionChange={handleMapPin}
          position={position}
          zoom={mapZoom}
        />
      </div>
      <p className="text-xs text-slate-500">
        Map data ©{" "}
        <a
          className="underline underline-offset-2"
          href="https://www.openstreetmap.org/copyright"
          rel="noreferrer"
          target="_blank"
        >
          OpenStreetMap contributors
        </a>
        . Search uses OpenStreetMap Nominatim.
      </p>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
        <div className="flex min-w-0 items-start gap-3">
          <MapPin className="mt-0.5 size-4 shrink-0 text-brand-ink" aria-hidden="true" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900">
              {coordinates.coordinateSource === "GPS_DEVICE"
                ? "Device GPS location"
                : coordinates.coordinateSource === "MAP_PIN_SELECTED"
                  ? "Map pin selected"
                  : "Address only · location unverified"}
            </p>
            <p className="mt-1 break-all text-xs text-slate-600">
              {hasPin
                ? `${coordinates.latitude?.toFixed(6)}, ${coordinates.longitude?.toFixed(6)}`
                : "No coordinates will be saved unless you explicitly place a pin or use GPS."}
              {coordinates.coordinateSource === "GPS_DEVICE" &&
                coordinates.gpsAccuracyMeters !== null &&
                ` · ±${coordinates.gpsAccuracyMeters} m accuracy`}
            </p>
          </div>
        </div>
        <Button
          className="shrink-0 text-slate-700"
          onClick={onClearPin}
          type="button"
          variant="ghost"
        >
          <Trash2 aria-hidden="true" />
          Clear Pin (Address Only)
        </Button>
      </div>
      {(locationError || searchMessage) && (
        <p
          aria-live="polite"
          className={`text-sm ${locationError ? "text-rose-700" : "text-slate-600"}`}
        >
          {locationError || searchMessage}
        </p>
      )}
      <p className="text-xs leading-5 text-slate-500">
        A place search or county selection never becomes the saved site point.
        Confirm the exact roof location by clicking or dragging the pin.
      </p>
    </div>
  );
}
