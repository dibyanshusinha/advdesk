/** Advocate signup, verification and the client's search, through the HTTP API. */
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import request from "supertest";
import { createDirectoryStore } from "../../db/advocate-directory.js";
import { openLocal } from "../../db/directory-database.js";
import {
  TEST_PASSWORD,
  addTestAdvocates,
  countTestAdvocates,
  removeTestAdvocates,
} from "../features/directory/test-advocates.js";
import { maskContact } from "../../frontend/src/shared/mask.js";
import {
  advocateLink,
  shortMatter,
} from "../../frontend/src/shared/advocate-link.js";
import { shuffled, suggest, whoFits } from "../features/directory/matching.js";
import { isAvoided } from "../features/directory/avoid.js";
import {
  PRACTICES,
  initials,
  yearsSince,
} from "../features/directory/profile.js";

const { createDirectoryApp, directoryConfig } =
  await import("../directory-app.js");

const ADMIN_KEY = "a-long-test-admin-key";
const PASSWORD = "correct horse battery";
const details = {
  name: "Asha Example",
  phone: "+91 98765 43210",
  email: "office@example.test",
  address: "12 Court Road, Ranchi",
  enrolmentNumber: "JH/123/2009",
  enrolmentDate: "2009-08-14",
  council: "Jharkhand",
  barAssociation: "Ranchi District Bar Association",
  qualifications: "BA, LLB",
  practices: ["Criminal defence"],
  cities: ["Ranchi, Jharkhand"],
};
const ranchi = { practice: "Criminal defence", place: "Ranchi, Jharkhand" };

const LOCAL = { port: 3003, adminKey: ADMIN_KEY };

async function setup(t, config = LOCAL) {
  const clock = { now: Date.now() };
  const app = await createDirectoryApp({
    config,
    database: await openLocal("memory://"),
    now: () => clock.now,
  });
  t.after(() => app.locals.close());
  const call = (method, path, { token, body } = {}) => {
    const sent = request(app)[method](`/api${path}`);
    sent.set("Host", "127.0.0.1:3003");
    if (token) sent.set("Authorization", `Bearer ${token}`);
    return sent.send(body);
  };
  const signUp = async (email, role = "advocate") => {
    const done = await call("post", "/sign-up", {
      body: { email, role, password: PASSWORD },
    });
    assert.equal(done.status, 200);
    // Tests create many accounts; stay under the limit of 20 an hour.
    clock.now += 200_000;
    return done.body.token;
  };
  const save = (token, changes = {}) =>
    call("put", "/me/profile", {
      token,
      body: { profile: { ...details, ...changes }, declaration: true },
    });
  const admin = (
    await call("post", "/admin/sign-in", { body: { key: ADMIN_KEY } })
  ).body.token;
  const review = async (name, decision = "verify", overrides = {}) => {
    const { profiles } = (
      await call("get", "/admin/profiles", { token: admin })
    ).body;
    const { id, version } = profiles.find(({ data }) => data.name === name);
    return call("post", `/admin/profiles/${id}/review`, {
      token: admin,
      body: { decision, version, note: "Checked on the roll", ...overrides },
    });
  };
  // Clients see no names, so tests look up who is who with the administrator's list.
  const names = new Map();
  const named = async (advocates) => {
    // The administrator's session ends when a test moves the clock by days.
    if (advocates.some(({ id }) => !names.has(id))) {
      const list = await call("get", "/admin/profiles", { token: admin });
      for (const { id, data } of list.body.profiles) names.set(id, data.name);
    }
    return advocates.map((one) => ({ ...one, name: names.get(one.id) }));
  };
  const page = async (body = ranchi) => {
    const found = (await call("post", "/search", { body })).body;
    if (!found.others) return found;
    return {
      ...found,
      suggested: await named(found.suggested),
      others: await named(found.others),
    };
  };
  const search = async (body) => {
    const { suggested, others } = await page(body);
    return [...suggested, ...others];
  };
  /** A verified advocate; returns their token. */
  const verified = async (name, changes = {}) => {
    const token = await signUp(`${name.toLowerCase()}@example.test`);
    const saved = await save(token, {
      name,
      enrolmentNumber: `JH/${name.length}${name.charCodeAt(0)}/2009`,
      ...changes,
    });
    assert.equal(saved.status, 200);
    assert.equal((await review(name)).status, 200);
    return token;
  };
  return {
    app,
    call,
    clock,
    signUp,
    save,
    review,
    page,
    named,
    search,
    verified,
    admin,
  };
}

test("a profile is shown only after the administrator verifies it", async (t) => {
  const { call, signUp, save, review, search } = await setup(t);
  const token = await signUp("asha@example.test");
  const saved = await save(token);
  assert.equal(saved.body.profile.status, "pending");
  assert.deepEqual(await search(), []);
  assert.equal((await review("Asha Example")).status, 200);
  assert.equal((await search())[0].name, "Asha Example");
  const found = await call("post", "/search", { body: ranchi });
  const [shown] = [...found.body.suggested, ...found.body.others];
  assert.equal(shown.initials, "A. E.");
  assert.equal(initials("Adv. Ravi Kumar sharma"), "R. S.");
  assert.equal(initials("Advaita"), "A.");
  assert.deepEqual(shown.near, { city: "Ranchi, Jharkhand", km: 0 });
  // Neither who it is, contact details, the private sign-in email nor any order or popularity signal is published.
  assert.deepEqual(
    Object.keys(shown).sort(),
    [
      "checkedOn",
      "id",
      "initials",
      "near",
      "practices",
      "qualifications",
      "years",
    ].sort(),
  );
  assert.ok(!JSON.stringify(shown).includes("asha@example.test"));
});

test("changing checked details hides the profile; changing the rest does not", async (t) => {
  const { verified, save, search } = await setup(t);
  const token = await verified("Asha");
  const same = { name: "Asha", enrolmentNumber: "JH/465/2009" };
  let saved = await save(token, { ...same, phone: "0651 2345678" });
  assert.equal(saved.body.profile.status, "verified");
  assert.equal((await search()).length, 1);
  saved = await save(token, { ...same, address: "The best lawyer in Ranchi" });
  assert.equal(saved.body.profile.status, "pending");
  assert.deepEqual(await search(), []);
});

test("a returned profile tells the advocate why and can be submitted again", async (t) => {
  const { call, signUp, save, review } = await setup(t);
  const token = await signUp("asha@example.test");
  await save(token);
  await review("Asha Example", "return", { note: "The date does not match" });
  const { profile } = (await call("get", "/me", { token })).body;
  assert.equal(profile.status, "returned");
  assert.equal(profile.note, "The date does not match");
  assert.equal((await save(token)).body.profile.status, "pending");
});

test("a review applies only to the version the administrator read", async (t) => {
  const { call, signUp, save, admin, search } = await setup(t);
  const token = await signUp("asha@example.test");
  await save(token);
  const { profiles } = (await call("get", "/admin/profiles", { token: admin }))
    .body;
  await save(token, { name: "Somebody Else" });
  const late = await call("post", `/admin/profiles/${profiles[0].id}/review`, {
    token: admin,
    body: {
      decision: "verify",
      version: profiles[0].version,
      note: "Checked on the roll",
    },
  });
  assert.equal(late.status, 409);
  assert.deepEqual(await search(), []);
});

test("one enrolment number can be verified only once, however it is typed", async (t) => {
  const { signUp, save, review, search } = await setup(t);
  await save(await signUp("one@example.test"), { name: "One" });
  await save(await signUp("two@example.test"), {
    name: "Two",
    enrolmentNumber: "jh 123-2009",
  });
  assert.equal((await review("Two")).status, 200);
  assert.equal((await review("One")).status, 409);
  assert.deepEqual(
    (await search()).map(({ name }) => name),
    ["Two"],
  );
});

test("only the administrator can read or review profiles", async (t) => {
  const { call, signUp } = await setup(t);
  const token = await signUp("asha@example.test");
  assert.equal((await call("get", "/admin/profiles")).status, 401);
  assert.equal((await call("get", "/admin/profiles", { token })).status, 403);
  const body = { decision: "verify", version: 1, note: "Let me in please" };
  const attempt = await call("post", "/admin/profiles/1/review", {
    token,
    body,
  });
  assert.equal(attempt.status, 403);
});

test("an advocate who stops taking cases is skipped until they resume", async (t) => {
  const { call, search, verified } = await setup(t);
  const token = await verified("Asha");
  await verified("Bimal");
  const take = (takingCases) =>
    call("put", "/me/taking-cases", { token, body: { takingCases } });
  const names = async () => (await search()).map(({ name }) => name).sort();
  await take(false);
  assert.deepEqual(await names(), ["Bimal"]);
  await take(true);
  assert.deepEqual(await names(), ["Asha", "Bimal"]);
});

const advocateIn = (id, city, { practices = ["A", "B"], ...more } = {}) => ({
  id,
  lastSuggested: 0,
  boosted: false,
  ...more,
  profile: { cities: [city], practices },
});
const near = ["Ranchi, Jharkhand", "Khunti, Jharkhand"];
const ids = (advocates) => advocates.map(({ id }) => id);

test("everyone who fits is listed, nearest first and in a new order each search", () => {
  const all = Array.from({ length: 12 }, (_, id) => advocateIn(id, near[0]));
  const fitting = whoFits(
    [
      advocateIn("mumbai", "Mumbai, Maharashtra"),
      advocateIn("dumka", "Dumka, Jharkhand"),
      advocateIn("dhanbad", "Dhanbad, Jharkhand"),
      ...all,
    ],
    near[0],
  );
  const one = ids(shuffled(fitting, "one"));
  assert.deepEqual(one.slice(-2), ["dhanbad", "dumka"]);
  assert.deepEqual(
    one.slice(0, 12).toSorted((a, b) => a - b),
    ids(all),
  );
  assert.deepEqual(ids(shuffled(fitting, "one")), one);
  assert.notDeepEqual(ids(shuffled(fitting, "two")), one);
});

test("the score counts distance, then the boost, then focus", () => {
  const fitting = whoFits(
    [
      advocateIn("near", near[0]),
      advocateIn("khunti", near[1]),
      advocateIn("focused", near[0], { practices: ["A"] }),
      advocateIn("boosted", near[0], { boosted: true }),
      advocateIn("far", "Dhanbad, Jharkhand", { boosted: true }),
    ],
    near[0],
  );
  // Khunti is within 50 km of Ranchi, so it is just as near.
  assert.deepEqual(
    Object.fromEntries(fitting.map(({ id, score }) => [id, score.total])),
    { near: 45, khunti: 45, focused: 50, boosted: 70, far: 55 },
  );
  const suggested = ids(suggest(fitting));
  assert.deepEqual(suggested.slice(0, 2), ["boosted", "focused"]);
  // Enough are near, so a boost does not bring in someone further away.
  assert.ok(["near", "khunti"].includes(suggested[2]));
  assert.deepEqual(suggest(fitting.slice(0, 3)), []);
});

test("one suggested place always goes round everyone without a boost", () => {
  const all = Array.from({ length: 12 }, (_, id) =>
    advocateIn(id, near[0], { boosted: id < 4 }),
  );
  const turns = all.map(() => 0);
  for (let search = 1; search <= 32; search++) {
    const suggested = suggest(whoFits(all, near[0]));
    assert.deepEqual(
      suggested.map(({ boosted }) => boosted),
      [true, true, false],
    );
    for (const { id } of suggested) {
      turns[id]++;
      all[id].lastSuggested = search;
    }
  }
  assert.deepEqual(turns, [...Array(4).fill(16), ...Array(8).fill(4)]);
});

test("a client can page through every advocate once", async (t) => {
  const { call, page, verified } = await setup(t);
  const names = Array.from({ length: 25 }, (_, i) => `Person${i}`);
  for (const [i, name] of names.entries())
    await verified(name, { enrolmentNumber: `JH/${1000 + i}/2009` });
  const first = await page();
  assert.equal(first.total, 25);
  assert.equal(first.suggested.length, 3);
  assert.equal(first.others.length, 20);
  const second = await page({ ...ranchi, cursor: first.next });
  assert.equal(second.next, null);
  assert.deepEqual(second.suggested, []);
  const seen = [...first.suggested, ...first.others, ...second.others];
  assert.deepEqual(seen.map(({ name }) => name).toSorted(), names.toSorted());
  const refused = await call("post", "/search", {
    body: { ...ranchi, cursor: "nonsense" },
  });
  assert.equal(refused.status, 400);
});

test("the administrator can boost a verified advocate until a date", async (t) => {
  const { call, clock, page, signUp, save, verified, admin } = await setup(t);
  const token = await verified("Asha");
  for (const name of ["Bb", "Ccc", "Dddd", "Eeeee"]) await verified(name);
  await save(await signUp("new@example.test"), { name: "Waiting" });
  const profiles = async () =>
    (await call("get", "/admin/profiles", { token: admin })).body.profiles;
  const boost = async (name, days, as = admin) => {
    const { id } = (await profiles()).find(({ data }) => data.name === name);
    return call("put", `/admin/profiles/${id}/boost`, {
      token: as,
      body: { days, note: "New to the city" },
    });
  };
  const alwaysFirst = async () => {
    for (let i = 0; i < 6; i++) {
      clock.now += 1000;
      if ((await page()).suggested[0].name !== "Asha") return false;
    }
    return true;
  };
  assert.equal((await boost("Asha", 7, token)).status, 403);
  assert.equal((await boost("Waiting", 7)).status, 409);
  assert.equal((await boost("Asha", 7)).status, 200);
  assert.equal(await alwaysFirst(), true);
  // Neither clients nor the advocate can tell from the data who is boosted, or a score.
  const me = (await call("get", "/me", { token })).body;
  assert.ok(!/boost|score/i.test(JSON.stringify([await page(), me])));
  const body = ranchi;
  const { scores } = (
    await call("post", "/admin/scores", { token: admin, body })
  ).body;
  assert.equal(scores[0].name, "Asha");
  assert.deepEqual(scores[0].score, {
    distance: 30,
    boost: 25,
    focus: 20,
    total: 75,
  });
  const denied = await call("post", "/admin/scores", { token, body });
  assert.equal(denied.status, 403);
  const asha = (await profiles()).find(({ data }) => data.name === "Asha");
  assert.equal(asha.reviews[0].decision, "boost");
  assert.equal(asha.reviews[0].note, "New to the city");
  await boost("Asha", 0);
  assert.equal(await alwaysFirst(), false);
  await boost("Asha", 7);
  clock.now += 8 * 24 * 3_600_000;
  assert.equal(await alwaysFirst(), false);
});

test("clients can ask for a minimum number of years since enrolment", async (t) => {
  const { call, search, verified } = await setup(t);
  await verified("Asha");
  await verified("Bimal", {
    enrolmentDate: new Date().toISOString().slice(0, 10),
  });
  const names = async (minYears) =>
    (await search({ ...ranchi, minYears })).map(({ name }) => name).sort();
  assert.deepEqual(await names(0), ["Asha", "Bimal"]);
  assert.deepEqual(await names(5), ["Asha"]);
  const refused = await call("post", "/search", {
    body: { ...ranchi, minYears: 7 },
  });
  assert.equal(refused.status, 400);
  assert.equal(yearsSince("2009-08-14", Date.parse("2026-08-13")), 16);
  assert.equal(yearsSince("2009-08-14", Date.parse("2026-08-14")), 17);
});

const DAY = 24 * 3_600_000;
const proposal = {
  approach: "Apply for bail first, then answer the notice.",
  fee: 15000,
  covers: "Drafting and three hearings",
  otherCosts: "Court fees, about 500 rupees",
  time: "2 to 4 months",
  fair: true,
  terms: true,
};
/** A client's case and the calls that act on it. */
async function openCase(
  { call, page, named, signUp },
  note = "Bail needed after an arrest today",
  avoid,
) {
  const token = await signUp("client@example.test", "client");
  assert.equal(
    (
      await call("post", "/case", {
        token,
        body: {
          ...ranchi,
          note,
          name: "Client Example",
          phone: "98765 00000",
          avoid,
          consent: true,
        },
      })
    ).status,
    200,
  );
  const act = (method, path = "", body) =>
    call(method, `/case${path}`, { token, body });
  const found = await page();
  const idOf = (name) =>
    [...found.suggested, ...found.others].find(
      (advocate) => advocate.name === name,
    ).id;
  return {
    token,
    act,
    ask: (name) => act("post", "/requests", { advocateId: idOf(name) }),
    requests: async () => {
      const { requests } = (await act("get")).body;
      const advocates = await named(requests.map(({ advocate }) => advocate));
      return requests.map((one, i) => ({ ...one, advocate: advocates[i] }));
    },
  };
}
const otherSide = {
  otherSide: "Ravi Example",
  stage: "With the police",
};
const inbox = async (call, token) =>
  (await call("get", "/me/requests", { token })).body.requests;

test("contact details are exchanged only once a client chooses an advocate who accepted", async (t) => {
  const context = await setup(t);
  const { call, clock, verified, admin } = context;
  const asha = await verified("Asha");
  const bimal = await verified("Bimal");
  const client = await openCase(context);
  assert.equal((await client.ask("Asha")).status, 200);
  assert.equal((await client.ask("Bimal")).status, 200);
  assert.equal((await client.ask("Asha")).status, 409);

  const [waiting] = await inbox(call, asha);
  assert.equal(waiting.status, "waiting");
  assert.equal(waiting.note, "Bail needed after an arrest today");
  const answer = (token, id, sent) =>
    call("post", `/me/requests/${id}/answer`, {
      token,
      body: { proposal: sent },
    });
  const choose = (id, at) =>
    client.act("post", `/requests/${id}/choose`, { at, ...otherSide });
  // Someone else's request cannot be answered.
  assert.equal((await answer(bimal, waiting.id, proposal)).status, 409);
  const early = await choose(waiting.id, 0);
  assert.equal(early.status, 409);
  assert.equal((await answer(asha, waiting.id, proposal)).status, 200);

  const private_ = /Client Example|98765 |office@example|Court Road/;
  assert.doesNotMatch(JSON.stringify(await inbox(call, asha)), private_);
  assert.doesNotMatch(JSON.stringify(await client.requests()), private_);

  const charge = async (amount, id = waiting.id) => {
    const list = await call("get", "/admin/requests", { token: admin });
    const { proposalAt } = list.body.requests.find((one) => one.id === id);
    return call("put", `/admin/requests/${id}/charge`, {
      token: admin,
      body: { amount, proposalAt: proposalAt ?? 0 },
    });
  };
  // Until AdvDesk adds its charge, the client sees that there is a proposal and no more.
  assert.equal((await charge(5000)).status, 200);
  const proposed = async () =>
    (await client.requests()).find(({ status }) => status === "accepted");
  const read = await proposed();
  assert.equal(read.proposal.approach, proposal.approach);
  assert.equal(read.proposal.price, 20000);
  // A proposal changed after the client read it must be read again.
  clock.now += 1000;
  await answer(asha, waiting.id, {
    ...proposal,
    fee: 20000,
    approach: "Asha here. Apply for bail.",
  });
  assert.equal((await choose(waiting.id, read.proposal.at)).status, 409);
  // The new proposal needs a new price, and a price changed since must be read again.
  assert.equal((await proposed()).proposal, undefined);
  await charge(900);
  const { at } = (await proposed()).proposal;
  clock.now += 1000;
  await charge(700);
  assert.equal((await choose(waiting.id, at)).status, 409);
  const chosen = await choose(waiting.id, (await proposed()).proposal.at);
  assert.equal(chosen.status, 200);
  assert.equal((await answer(asha, waiting.id, proposal)).status, 409);
  // Until the client pays, nothing says who the advocate is, not even the proposal.
  assert.match(JSON.stringify(chosen.body), /\[hidden\] here\. Apply for bail/);
  assert.doesNotMatch(JSON.stringify(chosen.body), /Asha|JH\/|Bar Association/);
  // Choosing is not enough: the client pays one price first, and never sees its parts.
  assert.doesNotMatch(JSON.stringify(chosen.body), /office@example/);
  assert.doesNotMatch(JSON.stringify(await inbox(call, asha)), private_);
  assert.equal((await charge(5000)).status, 409);
  const pay = (price) =>
    client.act("post", `/requests/${waiting.id}/pay`, { price });
  assert.equal((await pay(20000)).status, 409);
  // The advocate first confirms that they do not act for the other side.
  assert.equal((await pay(20700)).status, 409);
  assert.equal((await inbox(call, asha))[0].conflict.otherSide, "Ravi Example");
  assert.equal((await inbox(call, bimal))[0].conflict, undefined);
  const listed = await call("get", "/admin/requests", { token: admin });
  assert.doesNotMatch(JSON.stringify(listed.body), /Ravi/);
  const clear = (token) =>
    call("post", `/me/requests/${waiting.id}/no-conflict`, { token });
  assert.equal((await clear(bimal)).status, 409);
  assert.equal((await clear(asha)).status, 200);
  const connected = await pay(20700);
  assert.equal(connected.status, 200);
  assert.equal((await pay(20700)).status, 409);
  assert.doesNotMatch(JSON.stringify(connected.body), /charge|"fee"|:20000\b/);
  const paidFor = connected.body.requests.find(({ id }) => id === waiting.id);
  assert.equal(paidFor.advocate.name, "Asha");
  assert.equal(paidFor.proposal.approach, "Asha here. Apply for bail.");
  assert.doesNotMatch(JSON.stringify(connected.body), /Bimal/);
  const byName = Object.fromEntries(
    (await client.requests()).map((request) => [
      request.advocate.name,
      request,
    ]),
  );
  assert.equal(byName.Asha.status, "connected");
  assert.equal(byName.Asha.contact.phone, details.phone);
  assert.equal(byName.Bimal.status, "closed");
  assert.equal(byName.Bimal.contact, undefined);
  assert.deepEqual((await inbox(call, asha))[0].client, {
    name: "Client Example",
    phone: "98765 00000",
  });
  assert.equal((await inbox(call, bimal))[0].client, undefined);

  // The administrator follows requests without learning who the client is.
  const seen = (await call("get", "/admin/requests", { token: admin })).body;
  assert.equal(seen.requests.length, 2);
  assert.doesNotMatch(
    JSON.stringify(seen),
    /Client Example|98765 |[Bb]ail|hearings/,
  );

  const [paid] = await inbox(call, asha);
  assert.deepEqual(paid.payment, {
    fee: 20000,
    paidAt: clock.now,
    test: true,
  });
  assert.doesNotMatch(JSON.stringify(paid), /charge|:700\b/);
  assert.equal(seen.requests.at(-1).payment.charge, 700);
  const late = await client.act("post", `/requests/${waiting.id}/withdraw`);
  assert.equal(late.status, 409);
  const refused = await call("get", "/admin/requests", { token: asha });
  assert.equal(refused.status, 403);

  await client.act("delete");
  assert.equal((await client.act("get")).status, 404);
  assert.deepEqual(await inbox(call, asha), []);
});

test("a client can choose again when the chosen advocate pulls out", async (t) => {
  const context = await setup(t);
  const { call, verified, admin } = context;
  const tokens = {
    Asha: await verified("Asha"),
    Bimal: await verified("Bimal"),
  };
  const client = await openCase(context);
  const answer = async (name, sent) => {
    const [{ id }] = await inbox(call, tokens[name]);
    return call("post", `/me/requests/${id}/answer`, {
      token: tokens[name],
      body: { proposal: sent },
    });
  };
  for (const name of ["Asha", "Bimal"]) {
    await client.ask(name);
    await answer(name, proposal);
  }
  const { requests } = (await call("get", "/admin/requests", { token: admin }))
    .body;
  for (const { id, proposalAt } of requests)
    await call("put", `/admin/requests/${id}/charge`, {
      token: admin,
      body: { amount: 500, proposalAt },
    });
  const choose = async (name) => {
    const request = (await client.requests()).find(
      ({ advocate }) => advocate.name === name,
    );
    return client.act("post", `/requests/${request.id}/choose`, {
      at: request.proposal.at,
      ...otherSide,
    });
  };
  assert.equal((await choose("Asha")).status, 200);
  assert.equal((await choose("Bimal")).status, 409);
  // A chosen proposal can be taken back but no longer changed.
  assert.equal((await answer("Asha", proposal)).status, 409);
  assert.equal((await answer("Asha", null)).status, 200);
  // Someone who steps back, perhaps for the other side, no longer sees the names.
  assert.doesNotMatch(JSON.stringify(await inbox(call, tokens.Asha)), /Ravi/);
  assert.equal((await choose("Bimal")).status, 200);
});

test("a request never reaches an advocate the client wants to avoid", async (t) => {
  const asha = { name: "Asha Devi Example", enrolmentNumber: "JH/123/2009" };
  for (const [entry, avoided] of [
    ["Adv. Asha Example", true],
    ["A. D. Example", true],
    ["ASHA DEVI EXAMPLE, Ranchi", true],
    ["jh 123-2009", true],
    ["Asha Kumari", false],
    ["JH/124/2009", false],
  ])
    assert.equal(isAvoided([entry], asha), avoided, entry);

  const context = await setup(t);
  const { call, verified, admin } = context;
  const avoided = await verified("Asha");
  const other = await verified("Bimal");
  const chandra = await verified("Chandra");
  const client = await openCase(context, undefined, "Adv. Asha\nSomebody Else");
  assert.equal((await client.ask("Asha")).status, 200);
  assert.equal((await client.ask("Bimal")).status, 200);
  assert.deepEqual(await inbox(call, avoided), []);
  const [{ id }] = await inbox(call, other);
  // The client cannot tell which advocate it was, and neither can the administrator.
  assert.deepEqual(
    (await client.requests()).map(({ status }) => status),
    ["waiting", "waiting"],
  );
  const listed = await call("get", "/admin/requests", { token: admin });
  assert.deepEqual(
    listed.body.requests.map((request) => request.id),
    [id],
  );
  const held = (await client.requests()).find((one) => one.id !== id);
  assert.doesNotMatch(JSON.stringify((await client.act("get")).body), /held/);
  const answer = await call("post", `/me/requests/${held.id}/answer`, {
    token: avoided,
    body: { proposal },
  });
  assert.equal(answer.status, 409);
  // The list can change later and then counts for new requests.
  const saved = await client.act("put", "/avoid", { avoid: "Chandra" });
  assert.deepEqual(saved.body.avoid, ["Chandra"]);
  assert.equal((await client.ask("Chandra")).status, 200);
  assert.deepEqual(await inbox(call, chandra), []);
  await client.act("post", `/requests/${held.id}/withdraw`);
  assert.deepEqual(await inbox(call, avoided), []);
});

test("a request lapses after 24 hours, and a case after 90 days", async (t) => {
  const context = await setup(t);
  const { call, clock, verified } = context;
  const token = await verified("Asha");
  const client = await openCase(context);
  await client.ask("Asha");
  const [{ id }] = await inbox(call, token);
  clock.now += DAY;
  const [request] = (await client.act("get")).body.requests;
  assert.equal(request.status, "expired");
  const late = await call("post", `/me/requests/${id}/answer`, {
    token,
    body: { proposal },
  });
  assert.equal(late.status, 409);
  clock.now += 89 * DAY;
  const again = await call("post", "/sign-in", {
    body: { email: "client@example.test", role: "client", password: PASSWORD },
  });
  assert.equal(
    (await call("get", "/case", { token: again.body.token })).status,
    404,
  );
});

test("a client asks three advocates at a time, proposals included, and can withdraw", async (t) => {
  const context = await setup(t);
  for (const name of ["Asha", "Bimal", "Chandra", "Dev"])
    await context.verified(name);
  const client = await openCase(context);
  for (const name of ["Asha", "Bimal", "Chandra"])
    assert.equal((await client.ask(name)).status, 200);
  assert.equal((await client.ask("Dev")).status, 409);
  const asha = await context.call("post", "/sign-in", {
    body: { email: "asha@example.test", role: "advocate", password: PASSWORD },
  });
  const { token } = asha.body;
  const [first] = await inbox(context.call, token);
  await context.call("post", `/me/requests/${first.id}/answer`, {
    token,
    body: { proposal },
  });
  assert.equal((await client.ask("Dev")).status, 409);
  const [{ id }] = await client.requests();
  await client.act("post", `/requests/${id}/withdraw`);
  assert.equal((await client.ask("Dev")).status, 200);
});

test("an advocate taken down neither gets requests nor sees clients", async (t) => {
  const context = await setup(t);
  const { call, verified, review } = context;
  const token = await verified("Asha");
  await verified("Bimal");
  const client = await openCase(context);
  await client.ask("Asha");
  const [{ id }] = await inbox(call, token);
  const accept = { token, body: { proposal } };
  await call("post", `/me/requests/${id}/answer`, accept);
  const [{ proposalAt }] = (
    await call("get", "/admin/requests", { token: context.admin })
  ).body.requests;
  await call("put", `/admin/requests/${id}/charge`, {
    token: context.admin,
    body: { amount: 500, proposalAt },
  });
  await review("Asha", "return");
  assert.deepEqual(await inbox(call, token), []);
  const [{ proposal: sent }] = await client.requests();
  const choose = await client.act("post", `/requests/${id}/choose`, {
    at: sent.at,
    ...otherSide,
  });
  assert.equal(choose.status, 409);
  await review("Bimal", "return");
  assert.equal((await client.ask("Bimal")).status, 409);
});

test("a case needs consent and complete details", async (t) => {
  const { call, signUp } = await setup(t);
  const token = await signUp("client@example.test", "client");
  const body = {
    ...ranchi,
    note: "Bail needed",
    name: "Client Example",
    phone: "9876500000",
    consent: true,
  };
  for (const change of [
    { consent: false },
    { note: " " },
    { note: "x".repeat(1001) },
    { phone: "123" },
    { matter: "MATTER" },
  ]) {
    const refused = await call("post", "/case", {
      token,
      body: { ...body, ...change },
    });
    assert.equal(refused.status, 400);
  }
  assert.equal((await call("get", "/case", { token })).status, 404);
});

test("contact details are masked in what each side writes before the client chooses", async (t) => {
  for (const [text, masked] of [
    ["Call +91 98765 43210 now", "Call [hidden] now"],
    ["Call 98765-43210 or 0651 234 5678", "Call [hidden] or [hidden]"],
    ["Write to asha@example.test.", "Write to [hidden]"],
    ["Pay asha@okbank, see www.asha.example/x", "Pay [hidden], see [hidden]"],
    ["Car JH 01 AB 1234 was hit", "Car [hidden] was hit"],
    ["FIR 123/2026, CNR JHRN010012342026", "FIR [hidden], CNR [hidden]"],
  ])
    assert.equal(maskContact(text), masked);
  for (const kept of [
    "On 15-08-2026 the client paid Rs 1,50,000 under section 125",
    "2 to 4 months, 3 hearings at 500 each",
    "Seen on 15/08/2026",
  ])
    assert.equal(maskContact(kept), kept);
  const context = await setup(t);
  const token = await context.verified("Asha");
  const client = await openCase(context, "Call me on 98765 00000 please");
  await client.ask("Asha");
  const [{ id, note }] = await inbox(context.call, token);
  assert.equal(note, "Call me on [hidden] please");
  const send = (changes) =>
    context.call("post", `/me/requests/${id}/answer`, {
      token,
      body: { proposal: { ...proposal, ...changes } },
    });
  assert.equal((await send({ fair: false })).status, 400);
  assert.equal((await send({ terms: false })).status, 400);
  assert.equal((await send({ fee: 0 })).status, 400);
  assert.equal((await send({ approach: "Ring 9876543210" })).status, 200);
  const { requests } = (
    await context.call("get", "/admin/requests", { token: context.admin })
  ).body;
  await context.call("put", `/admin/requests/${id}/charge`, {
    token: context.admin,
    body: { amount: 500, proposalAt: requests[0].proposalAt },
  });
  // What the advocate agreed to is recorded with the proposal.
  assert.equal((await inbox(context.call, token))[0].proposal.terms, "draft-2");
  const [seen] = await client.requests();
  assert.equal(seen.proposal.approach, "Ring [hidden]");
});

test("only a client's own account opens and reads their case", async (t) => {
  const context = await setup(t);
  const { call, signUp, verified } = context;
  const asha = await verified("Asha");
  const client = await openCase(context);
  await client.ask("Asha");
  assert.equal((await call("get", "/case")).status, 401);
  assert.equal((await call("get", "/case", { token: asha })).status, 403);
  assert.equal(
    (await call("get", "/me/requests", { token: client.token })).status,
    403,
  );
  const other = await signUp("other@example.test", "client");
  assert.equal((await call("get", "/case", { token: other })).status, 404);
  const [{ id }] = await client.requests();
  const withdraw = await call("post", `/case/requests/${id}/withdraw`, {
    token: other,
  });
  assert.equal(withdraw.status, 409);
  // One case at a time, seen from any device.
  const second = await client.act("post", "", {
    ...ranchi,
    note: "Another",
    name: "Client Example",
    phone: "98765 00000",
    consent: true,
  });
  assert.equal(second.status, 409);
  const login = (role) =>
    call("post", "/sign-in", {
      body: { email: "client@example.test", role, password: PASSWORD },
    });
  const phone = (await login("client")).body.token;
  const seen = await call("get", "/case", { token: phone });
  assert.equal(seen.body.requests.length, 1);
  // The same email can also be an advocate, as a separate account.
  assert.equal((await login("advocate")).status, 400);
  await signUp("client@example.test", "advocate");
  assert.equal((await login("advocate")).status, 200);
  assert.equal((await inbox(call, asha)).length, 1);
  assert.equal((await call("delete", "/me", { token: phone })).status, 200);
  assert.deepEqual(await inbox(call, asha), []);
  assert.equal((await login("client")).status, 400);
});

test("a database from before client accounts keeps its advocates", async (t) => {
  const database = await openLocal("memory://");
  t.after(() => database.close());
  await database.query(
    "CREATE TABLE accounts (id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY, email TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, created DOUBLE PRECISION NOT NULL)",
  );
  await database.query(
    "CREATE TABLE cases (id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY, token_hash TEXT NOT NULL UNIQUE, practice TEXT NOT NULL, place TEXT NOT NULL, note TEXT NOT NULL, name TEXT NOT NULL, phone TEXT NOT NULL, created DOUBLE PRECISION NOT NULL)",
  );
  await database.query(
    "INSERT INTO accounts (email, password_hash, created) VALUES ('asha@example.test', 'x', 1)",
  );
  await database.query(
    "INSERT INTO cases (token_hash, practice, place, note, name, phone, created) VALUES ('t', 'p', 'c', 'n', 'Client', '1', 1)",
  );
  await createDirectoryStore(database);
  // Starting again changes nothing more.
  const store = await createDirectoryStore(database);
  const same = { email: "asha@example.test", passwordHash: "x", now: 1 };
  assert.ok(await store.accountByEmail(same.email, "advocate"));
  assert.equal(
    await store.createAccount({ ...same, role: "advocate" }),
    undefined,
  );
  assert.ok(await store.createAccount({ ...same, role: "client" }));
  assert.equal((await database.query("SELECT * FROM cases")).length, 1);
});

test("only the administrator's search has contact details, and it uses no turns", async (t) => {
  const { call, verified, admin } = await setup(t);
  for (const name of ["Asha", "Bimal", "Chandra", "Dev"]) await verified(name);
  const found = await call("post", "/search", { token: admin, body: ranchi });
  assert.equal(found.body.suggested[0].contact.phone, details.phone);
  const { scores } = (
    await call("post", "/admin/scores", { token: admin, body: ranchi })
  ).body;
  assert.ok(scores.every(({ lastSuggested }) => lastSuggested === 0));
});

test("changing the password signs out other devices", async (t) => {
  const { call, signUp } = await setup(t);
  const old = await signUp("asha@example.test");
  const signIn = (password) =>
    call("post", "/sign-in", {
      body: { email: "asha@example.test", role: "advocate", password },
    });
  const { token } = (await signIn(PASSWORD)).body;
  const change = (current) =>
    call("put", "/me/password", {
      token,
      body: { current, password: "another good password" },
    });
  assert.equal((await change("wrong")).status, 400);
  assert.equal((await change(PASSWORD)).status, 200);
  assert.equal((await call("get", "/me", { token })).status, 200);
  assert.equal((await call("get", "/me", { token: old })).status, 401);
  assert.equal((await signIn(PASSWORD)).status, 400);
  assert.equal((await signIn("another good password")).status, 200);
});

test("a matter's link carries only the kind of case, the city, a summary and who to avoid", () => {
  const read = (matter) => {
    const [page, details] = advocateLink("https://a.example/", matter).split(
      "?",
    );
    assert.equal(page, "https://a.example/#case");
    return Object.fromEntries(new URLSearchParams(details));
  };
  assert.deepEqual(
    read(`MATTER
Unlicensed gun, neighbour hurt

ADVOCATE NEEDED
Practice: Criminal defence
City: Ranchi
State: Jharkhand
Request: Help is needed with a police case at an early stage.
Advocates in the case: A. Rao; Meera Example

STILL TO CONFIRM
- Who saw it?`),
    {
      practice: "Criminal defence",
      place: "Ranchi, Jharkhand",
      note: "Help is needed with a police case at an early stage.",
      avoid: "A. Rao; Meera Example",
    },
  );
  const short = shortMatter(
    "SUMMARY\nUnlicensed gun\n\nADVOCATE NEEDED\nPractice: Criminal defence\nSummary: The client needs bail.",
  );
  assert.match(short, /Criminal defence\n\nSUMMARY\nThe client needs bail/);
  assert.doesNotMatch(short, /gun/);
  assert.equal(shortMatter("SUMMARY\nUnlicensed gun"), "");
  assert.equal(
    read("ADVOCATE NEEDED\nRequest: Short.\nSummary: The client needs bail.")
      .note,
    "The client needs bail.",
  );
  const blank = { practice: "", place: "", note: "", avoid: "" };
  assert.deepEqual(read("MATTER\nWritten before this section existed"), blank);
  assert.deepEqual(
    read("ADVOCATE NEEDED\nPractice: Not known\nCity: Not known"),
    blank,
  );
  const prompt = readFileSync(
    new URL("../features/conversation/matter-prompt.md", import.meta.url),
    "utf8",
  );
  for (const name of PRACTICES) assert.ok(prompt.includes(name), name);
});

test("only the right password signs in, and the email is not case-sensitive", async (t) => {
  const { call, signUp } = await setup(t);
  await signUp("asha@example.test");
  const signIn = (email, password) =>
    call("post", "/sign-in", { body: { email, role: "advocate", password } });
  assert.equal((await signIn("Asha@Example.test ", PASSWORD)).status, 200);
  const wrong = await signIn("asha@example.test", "not the password");
  const unknown = await signIn("nobody@example.test", PASSWORD);
  assert.equal(wrong.status, 400);
  assert.deepEqual(unknown.body, wrong.body);
  const again = await call("post", "/sign-up", {
    body: {
      email: "ASHA@example.test",
      role: "advocate",
      password: "another password",
    },
  });
  assert.equal(again.status, 409);
  const short = await call("post", "/sign-up", {
    body: { email: "new@example.test", role: "advocate", password: "short" },
  });
  assert.equal(short.status, 400);
});

test("guesses at a password or the admin key are limited each hour", async (t) => {
  const { call, clock } = await setup(t);
  clock.now += 3_600_001;
  const guess = async () =>
    (await call("post", "/admin/sign-in", { body: { key: "wrong" } })).status;
  for (let i = 0; i < 20; i++) assert.equal(await guess(), 400);
  assert.equal(await guess(), 429);
  clock.now += 3_600_001;
  assert.equal(await guess(), 400);
});

test("signing out ends the session and deleting removes everything", async (t) => {
  const { call, verified, search, admin } = await setup(t);
  const first = await verified("Asha");
  await call("post", "/sign-out", { token: first });
  assert.equal((await call("get", "/me", { token: first })).status, 401);
  const { token } = (
    await call("post", "/sign-in", {
      body: {
        email: "asha@example.test",
        role: "advocate",
        password: PASSWORD,
      },
    })
  ).body;
  assert.equal((await call("delete", "/me", { token })).status, 200);
  assert.deepEqual(await search(), []);
  assert.deepEqual(
    (await call("get", "/admin/profiles", { token: admin })).body.profiles,
    [],
  );
  assert.equal((await call("get", "/me", { token })).status, 401);
});

test("incomplete or unexpected profile details are refused with a reason", async (t) => {
  const { call, signUp, save } = await setup(t);
  const token = await signUp("asha@example.test");
  for (const [changes, field, message] of [
    [{ name: "  " }, "name", /needed/],
    [{ enrolmentDate: "2999-01-01" }, "enrolmentDate", /future/],
    [{ practices: ["Everything"] }, undefined, /from the list/],
    [{ cities: ["Atlantis"] }, undefined, /from the list/],
    [{ cities: ["Ranchi, Jharkhand", "Ranchi, Jharkhand"] }, "cities", /once/],
    [
      {
        practices: [
          "Tax",
          "Cyber crime",
          "Job and labour",
          "Domestic violence",
          "Criminal defence",
        ],
      },
      "practices",
      /at most 4/,
    ],
    [{ renowned: true }, undefined, /./],
  ]) {
    const refused = await save(token, changes);
    assert.equal(refused.status, 400);
    assert.match(refused.body.error, message);
    if (field) assert.equal(refused.body.field, field);
  }
  const undeclared = await call("put", "/me/profile", {
    token,
    body: { profile: details, declaration: false },
  });
  assert.equal(undeclared.status, 400);
  assert.equal((await call("get", "/me", { token })).body.profile, undefined);
});

test("the directory never serves conversation routes or other origins", async (t) => {
  const { call } = await setup(t);
  assert.equal((await call("post", "/conversation/session")).status, 404);
  const foreign = await call("get", "/options").set(
    "Origin",
    "https://example.test",
  );
  assert.equal(foreign.status, 403);
});

test("other kinds of case do not show an advocate who does not handle them", async (t) => {
  const { search, verified } = await setup(t);
  await verified("Asha");
  assert.deepEqual(await search({ ...ranchi, practice: "Tax" }), []);
  assert.equal((await search()).length, 1);
});

test("the hosted server answers only its own page's origin", async (t) => {
  const pageOrigin = "https://page.example";
  const { app } = await setup(t, { ...LOCAL, pageOrigin });
  const from = (method, origin) =>
    request(app)[method]("/api/options").set("Origin", origin);
  const preflight = await from("options", pageOrigin);
  assert.equal(preflight.status, 204);
  assert.match(
    preflight.headers["access-control-allow-headers"],
    /Authorization/,
  );
  const allowed = await from("get", pageOrigin);
  assert.equal(allowed.status, 200);
  assert.equal(allowed.headers["access-control-allow-origin"], pageOrigin);
  assert.equal((await from("get", "https://other.example")).status, 403);
  // The page itself is served elsewhere.
  assert.equal((await request(app).get("/")).status, 404);
});

test("a hosted server refuses to start without its key and database", () => {
  const hosted = {
    ADVDESK_DIRECTORY_PAGE_ORIGIN: "https://page.example",
    ADVDESK_DIRECTORY_ADMIN_KEY: ADMIN_KEY,
    ADVDESK_DIRECTORY_DATABASE_URL: "postgres://example",
    PORT: "10000",
  };
  assert.equal(directoryConfig(hosted).host, "0.0.0.0");
  assert.equal(directoryConfig(hosted).port, 10000);
  assert.equal(directoryConfig({}).host, "127.0.0.1");
  for (const change of [
    { ADVDESK_DIRECTORY_ADMIN_KEY: "" },
    { ADVDESK_DIRECTORY_ADMIN_KEY: "short" },
    { ADVDESK_DIRECTORY_TEST_PASSWORD: "short" },
    { ADVDESK_DIRECTORY_DATABASE_URL: "" },
    { ADVDESK_DIRECTORY_PAGE_ORIGIN: "https://page.example/advdesk" },
  ])
    assert.throws(() => directoryConfig({ ...hosted, ...change }));
});

test("only a hosted test site has made-up advocates and pretend payments, and says so", async (t) => {
  const database = await openLocal("memory://");
  const hosted = { ...LOCAL, pageOrigin: "https://page.example" };
  const testPassword = "a-long-random-test-password";
  const start = async (config) => {
    const app = await createDirectoryApp({ config, database });
    await app.locals.matchTestAdvocates();
    return app;
  };
  t.after(() => database.close());
  const optionsOf = async (app) =>
    (await request(app).get("/api/options")).body;
  const signIn = (app, password) =>
    request(app).post("/api/sign-in").send({
      email: "test.advocate001@example.com",
      password,
      role: "advocate",
    });
  const site = await start({ ...hosted, testPassword });
  assert.equal(await countTestAdvocates(database), 200);
  const { testMoney, testSite } = await optionsOf(site);
  assert.deepEqual(
    { testMoney, testSite },
    { testMoney: true, testSite: true },
  );
  const { body } = await signIn(site, testPassword);
  assert.ok(body.token);
  assert.equal((await signIn(site, TEST_PASSWORD)).body.token, undefined);
  // Starting again keeps them, and what testers did with them.
  await start({ ...hosted, testPassword });
  assert.equal(
    (
      await request(site)
        .get("/api/me")
        .set("Authorization", `Bearer ${body.token}`)
    ).status,
    200,
  );
  // A new password in the settings reaches the advocates already there.
  const accountIds = () =>
    database.query("SELECT id FROM accounts ORDER BY id");
  const before = await accountIds();
  const changed = "another-long-random-password";
  const again = await start({ ...hosted, testPassword: changed });
  assert.equal((await signIn(again, testPassword)).status, 400);
  assert.equal((await signIn(again, changed)).status, 200);
  assert.deepEqual(await accountIds(), before);
  // Without the password it is a real site.
  const real = await optionsOf(await start(hosted));
  assert.equal(await countTestAdvocates(database), 0);
  assert.equal(real.testMoney || real.testSite, false);
});

test("the made-up advocates cover every kind of case and replace only themselves", async (t) => {
  const database = await openLocal("memory://");
  t.after(() => database.close());
  const store = await createDirectoryStore(database);
  const own = await store.createAccount({
    email: "asha@example.test",
    role: "advocate",
    passwordHash: "x",
    now: 1,
  });
  assert.equal(await addTestAdvocates(database, store), 200);
  assert.equal(await addTestAdvocates(database, store), 200);
  const all = await store.profiles();
  assert.equal(all.length, 200);
  assert.equal(all.filter(({ status }) => status === "pending").length, 10);
  for (const practice of PRACTICES) {
    const available = await store.available(practice, Date.now());
    for (const place of ["Ranchi, Jharkhand", "Kochi, Kerala"])
      assert.ok(whoFits(available, place).length > 0, `${practice}, ${place}`);
  }
  const criminal = await store.available("Criminal defence", Date.now());
  assert.ok(whoFits(criminal, "Ranchi, Jharkhand").length > 23);
  assert.equal(await removeTestAdvocates(database), 200);
  assert.equal(
    (await store.accountByEmail("asha@example.test", "advocate")).id,
    own,
  );
});
