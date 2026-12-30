/**
 * Indian towns with coordinates, for measuring how near an advocate practises.
 * places.json holds [name, latitude, longitude] from GeoNames (geonames.org, CC BY 4.0).
 */
import { readFileSync } from "node:fs";

const rows = JSON.parse(
  readFileSync(new URL("./places.json", import.meta.url), "utf8"),
);
const PLACES = new Map(
  rows.map(([name, latitude, longitude]) => [
    name,
    { name, state: name.split(", ")[1], latitude, longitude },
  ]),
);

export const placeNames = [...PLACES.keys()];
export const findPlace = (name) => PLACES.get(name);

const radians = (degrees) => (degrees * Math.PI) / 180;

/** Straight-line distance in kilometres. */
export function distanceKm(a, b) {
  const dLat = radians(b.latitude - a.latitude);
  const dLon = radians(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(radians(a.latitude)) *
      Math.cos(radians(b.latitude)) *
      Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}
