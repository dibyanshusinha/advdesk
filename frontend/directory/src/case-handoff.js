/**
 * What the interview app passes on from a prepared matter, in the part of the address
 * after "#", which browsers never send to a server. It is moved out of the address into
 * this tab's storage, so that it does not stay in the browser's history.
 */
const KEY = "advdesk-case-handoff";

export function readHandoff(options) {
  const given = new URLSearchParams(location.hash.split("?")[1]);
  if (given.size) {
    const handoff = {
      practice: given.get("practice") || "",
      place: given.get("place") || "",
      note: (given.get("note") || "").slice(0, options.maxNote),
      avoid: (given.get("avoid") || "").replace(/;\s*/g, "\n").slice(0, 500),
    };
    sessionStorage.setItem(KEY, JSON.stringify(handoff));
    history.replaceState(null, "", "#case");
  }
  const kept = JSON.parse(sessionStorage.getItem(KEY) || "null");
  return (
    kept && {
      ...kept,
      // The matter is written by a model or edited by hand; accept only real choices.
      practice: options.practices.includes(kept.practice) ? kept.practice : "",
      place: findPlace(options.places, kept.place),
    }
  );
}

function findPlace(places, text) {
  const wanted = text.trim().toLowerCase();
  return places.find((name) => name.toLowerCase() === wanted) || "";
}
