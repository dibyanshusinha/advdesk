/**
 * Choose which advocates a search shows. This is deliberately not a ranking: everyone
 * in the same distance band is an equal fit, and whoever was shown least recently goes
 * first. Never add payment, popularity or response scores to the order.
 */
import { distanceKm, findPlace } from "./places.js";

export const SHOWN = 10;
// Look further away only while fewer than this many have been found.
const ENOUGH = 3;
const NEAR_KM = 50;
const WIDER_KM = 150;
const TOO_FAR = 3;

/**
 * candidates: verified advocates who handle this kind of case and are taking new ones,
 * as { id, lastShown, profile }.
 * Returns at most SHOWN of them, each with the city that matched and its distance, and
 * whether others fit as well.
 */
export function chooseAdvocates(candidates, place, random = Math.random) {
  const from = findPlace(place);
  const fitting = candidates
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
      return { ...candidate, ...nearest, band: band(nearest), tie: random() };
    })
    .sort(
      (a, b) => a.band - b.band || a.lastShown - b.lastShown || a.tie - b.tie,
    );
  const widest = Math.min(
    fitting[ENOUGH - 1]?.band ?? TOO_FAR - 1,
    TOO_FAR - 1,
  );
  const near = fitting.filter((candidate) => candidate.band <= widest);
  return { chosen: near.slice(0, SHOWN), more: near.length > SHOWN };
}

/** 0 near, 1 wider, 2 elsewhere in the state, TOO_FAR never shown. */
function band(nearest) {
  if (!nearest) return TOO_FAR;
  if (nearest.km <= NEAR_KM) return 0;
  if (nearest.km <= WIDER_KM) return 1;
  return nearest.sameState ? 2 : TOO_FAR;
}
