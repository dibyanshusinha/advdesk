/**
 * Choose which advocates a search shows. This is deliberately not a ranking: everyone
 * in the same distance band is an equal fit, and whoever was shown least recently goes
 * first. Never add payment, popularity or response scores to the order.
 */
import { distanceKm, findPlace } from "./places.js";

export const SHOWN = 3;
const NEAR_KM = 50;
const WIDER_KM = 150;

/**
 * candidates: verified advocates who handle this kind of case and are taking new ones,
 * as { id, lastShown, profile }.
 * Returns at most SHOWN of them, each with the city that matched and its distance.
 */
export function chooseAdvocates(candidates, place, random = Math.random) {
  const from = findPlace(place);
  return candidates
    .map((candidate) => {
      const [nearest] = candidate.profile.cities
        .map(findPlace)
        .filter(Boolean)
        .map((city) => ({
          city: city.name,
          km: Math.round(distanceKm(from, city)),
          sameState: city.state === from.state,
        }))
        .sort((a, b) => a.km - b.km);
      return { ...candidate, ...nearest, band: band(nearest) };
    })
    .filter((candidate) => candidate.band < 3)
    .map((candidate) => ({ candidate, tie: random() }))
    .sort(
      (a, b) =>
        a.candidate.band - b.candidate.band ||
        a.candidate.lastShown - b.candidate.lastShown ||
        a.tie - b.tie,
    )
    .slice(0, SHOWN)
    .map(({ candidate }) => candidate);
}

/** 0 near, 1 wider, 2 elsewhere in the state, 3 too far to show. */
function band(nearest) {
  if (!nearest) return 3;
  if (nearest.km <= NEAR_KM) return 0;
  if (nearest.km <= WIDER_KM) return 1;
  return nearest.sameState ? 2 : 3;
}
