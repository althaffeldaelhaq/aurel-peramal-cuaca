"use client";

import { useEffect } from "react";
import L from "leaflet";
import {
  MapContainer,
  Marker,
  Popup,
  TileLayer,
  useMap,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";

// Import the exact same exported types used by WebcamsExplorer.
// This is a type-only import, so it does not create a runtime circular import.
import type { Webcam, WebcamDestination } from "./WebcamsExplorer";

type Props = {
  cameras: Webcam[];
  destination: WebcamDestination | null;
  onSelect: (id: number) => void;
};

const cameraIcon = L.divIcon({
  className: "webcam-map-marker",
  html: `
    <div style="
      width: 18px;
      height: 18px;
      border: 3px solid #ffffff;
      border-radius: 50%;
      background: #0284c7;
      box-shadow: 0 2px 9px rgba(0, 0, 0, 0.35);
    "></div>
  `,
  iconSize: [18, 18],
  iconAnchor: [9, 9],
});

function getDestinationCoordinates(
  destination: WebcamDestination | null,
): L.LatLngTuple | null {
  if (!destination) return null;

  const latitude = destination.latitude ?? destination.lat;
  const longitude = destination.longitude ?? destination.lon;

  if (
    typeof latitude !== "number" ||
    typeof longitude !== "number" ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null;
  }

  return [latitude, longitude];
}

function getCameraCoordinates(camera: Webcam): L.LatLngTuple | null {
  const latitude = camera.location?.latitude;
  const longitude = camera.location?.longitude;

  if (
    typeof latitude !== "number" ||
    typeof longitude !== "number" ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude) ||
    latitude < -90 ||
    latitude > 90 ||
    longitude < -180 ||
    longitude > 180
  ) {
    return null;
  }

  return [latitude, longitude];
}

function MapUpdater({
  cameras,
  destination,
}: {
  cameras: Webcam[];
  destination: WebcamDestination | null;
}) {
  const map = useMap();

  useEffect(() => {
    const destinationCoordinates = getDestinationCoordinates(destination);

    if (destinationCoordinates) {
      map.setView(destinationCoordinates, 7);
      return;
    }

    const cameraCoordinates = cameras
      .map(getCameraCoordinates)
      .filter((coordinates): coordinates is L.LatLngTuple => coordinates !== null);

    if (cameraCoordinates.length === 0) {
      map.setView([20, 0], 2);
      return;
    }

    if (cameraCoordinates.length === 1) {
      map.setView(cameraCoordinates[0], 8);
      return;
    }

    map.fitBounds(L.latLngBounds(cameraCoordinates), {
      padding: [35, 35],
      maxZoom: 8,
    });
  }, [map, cameras, destination]);

  return null;
}

export default function CameraMap({
  cameras,
  destination,
  onSelect,
}: Props) {
  return (
    <div className="overflow-hidden rounded-3xl border border-slate-200 bg-white">
      <MapContainer
        center={[20, 0]}
        zoom={2}
        scrollWheelZoom
        style={{ width: "100%", height: "450px" }}
      >
        <TileLayer
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        />

        <MapUpdater cameras={cameras} destination={destination} />

        {cameras.map((camera) => {
          const position = getCameraCoordinates(camera);
          if (!position) return null;

          return (
            <Marker
              key={camera.webcamId}
              position={position}
              icon={cameraIcon}
              eventHandlers={{
                click: () => onSelect(camera.webcamId),
              }}
            >
              <Popup>
                <div className="min-w-40">
                  <strong>{camera.title}</strong>

                  <p className="mt-1 text-xs text-slate-500">
                    {[camera.location?.city, camera.location?.country]
                      .filter(Boolean)
                      .join(", ") || "Location unavailable"}
                  </p>

                  <button
                    type="button"
                    onClick={() => onSelect(camera.webcamId)}
                    className="mt-2 rounded-lg bg-sky-600 px-3 py-2 text-xs font-semibold text-white hover:bg-sky-700"
                  >
                    View camera
                  </button>
                </div>
              </Popup>
            </Marker>
          );
        })}
      </MapContainer>
    </div>
  );
}