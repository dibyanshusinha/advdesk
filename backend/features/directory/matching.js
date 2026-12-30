/**
 * Order the advocates who fit a search. Clients can browse all of them; when there are
 * many, a few are suggested first by a private score. The score uses facts about fit and
 * the administrator's boost, never payment, popularity or reviews.
 *
 * The page tells clients what decides the suggestions, most important first. Keep that
 * text (Results in FindPage.jsx) true when changing the points. Scores themselves go only
 * to the administrator.
 */
import { createHash } from "node:crypto";
import { distanceKm, findPlace } from "./places.js";

export const SUGGESTED = 3;
const NEAR_KM = 50;
const WIDER_KM = 150;
const TOO_FAR = 3;
// By band: within 50 km, within 150 km, elsewhere in the state.
const DISTANCE_POINTS = [30, 15, 0];
const BOOST_POINTS = 25;
// By number of practice areas: someone who does one thing is more focused on it.
const FOCUS_POINTS = [0, 20, 15, 10, 5];

/**
 * Everyone who fits, nearest band first, with { city, km, band, score }.
 * candidates: verified advocates who handle this kind of case and are taking new ones,
 * as { id, lastSuggested, boosted, profile }.
 */
export function whoFits(candidates, place) {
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
      const band = bandOf(nearest);
      return {
        ...candidate,
        city: nearest?.city,
        km: nearest?.km,
        band,
        score: score(candidate, band),
      };
    })
    .filter(({ band }) => band < TOO_FAR)
    .sort((a, b) => a.band - b.band);
}

function score({ profile, boosted }, band) {
  const distance = DISTANCE_POINTS[band] ?? 0;
  const boost = boosted ? BOOST_POINTS : 0;
  const focus = FOCUS_POINTS[profile.practices.length] ?? 0;
  return { distance, boost, focus, total: distance + boost + focus };
}

/**
 * The few to suggest first, or none when the whole list is short enough to read.
 * The best scores take all places but one, and equal scores take turns. The last place
 * goes to whoever without a boost has waited longest, whatever their score, so that new
 * advocates and freelancers are always seen.
 */
export function suggest(fitting, random = Math.random) {
  if (fitting.length <= SUGGESTED) return [];
  // Look further away only when too few are near.
  const widest = fitting[SUGGESTED - 1].band;
  const waiting = fitting
    .filter(({ band }) => band <= widest)
    .map((advocate) => ({ advocate, tie: random() }))
    .sort(
      (a, b) =>
        a.advocate.lastSuggested - b.advocate.lastSuggested || a.tie - b.tie,
    )
    .map(({ advocate }) => advocate);
  // Sorting is stable, so equal scores stay in order of waiting.
  const best = waiting
    .toSorted((a, b) => b.score.total - a.score.total)
    .slice(0, SUGGESTED - 1);
  const rest = waiting.filter((advocate) => !best.includes(advocate));
  return [...best, rest.find(({ boosted }) => !boosted) || rest[0]];
}

/**
 * Everyone else, nearest band first and shuffled within it. The seed keeps one client's
 * order the same from page to page while each new search gets another.
 */
export function shuffled(fitting, seed) {
  const place = ({ id }) =>
    createHash("sha256").update(`${seed}:${id}`).digest("hex");
  return fitting
    .map((advocate) => ({ advocate, place: place(advocate) }))
    .sort(
      (a, b) =>
        a.advocate.band - b.advocate.band || (a.place < b.place ? -1 : 1),
    )
    .map(({ advocate }) => advocate);
}

/** 0 near, 1 wider, 2 elsewhere in the state, TOO_FAR never shown. */
function bandOf(nearest) {
  if (!nearest) return TOO_FAR;
  if (nearest.km <= NEAR_KM) return 0;
  if (nearest.km <= WIDER_KM) return 1;
  return nearest.sameState ? 2 : TOO_FAR;
}
