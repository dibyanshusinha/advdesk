/** Advocate signup, verification and the client's search, through the HTTP API. */
import test from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { openLocal } from "../../db/directory-database.js";
import { chooseAdvocates, SHOWN } from "../features/directory/matching.js";
import { yearsSince } from "../features/directory/profile.js";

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
  const signUp = async (email) => {
    const done = await call("post", "/sign-up", {
      body: { email, password: PASSWORD },
    });
    assert.equal(done.status, 200);
    // Tests create many accounts; do not run into the hourly limit.
    clock.now += 3_600_001;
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
  const search = async (body = ranchi) =>
    (await call("post", "/search", { body })).body.advocates;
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
  return { app, call, clock, signUp, save, review, search, verified, admin };
}

test("a profile is shown only after the administrator verifies it", async (t) => {
  const { signUp, save, review, search } = await setup(t);
  const token = await signUp("asha@example.test");
  const saved = await save(token);
  assert.equal(saved.body.profile.status, "pending");
  assert.deepEqual(await search(), []);
  assert.equal((await review("Asha Example")).status, 200);
  const [shown] = await search();
  assert.equal(shown.name, "Asha Example");
  assert.deepEqual(shown.near, { city: "Ranchi, Jharkhand", km: 0 });
  // Neither the private sign-in email nor any order or popularity signal is published.
  assert.deepEqual(
    Object.keys(shown).sort(),
    [
      "address",
      "barAssociation",
      "checkedOn",
      "council",
      "email",
      "enrolmentDate",
      "enrolmentNumber",
      "name",
      "near",
      "phone",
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
  assert.equal((await search())[0].phone, "0651 2345678");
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

const advocateIn = (id, city, lastShown = 0) => ({
  id,
  lastShown,
  profile: { cities: [city] },
});
const near = ["Ranchi, Jharkhand", "Khunti, Jharkhand"];

test("everyone equally near gets the same number of turns", () => {
  // Khunti is within 50 km of Ranchi, so it is just as near.
  const all = Array.from({ length: SHOWN * 2 }, (_, i) =>
    advocateIn(i, near[i % 2]),
  );
  const turns = all.map(() => 0);
  for (let search = 1; search <= 10; search++) {
    const { chosen, more } = chooseAdvocates(all, near[0]);
    assert.equal(chosen.length, SHOWN);
    assert.equal(more, true);
    for (const { id } of chosen) {
      turns[id]++;
      all[id].lastShown = search;
    }
  }
  assert.deepEqual(new Set(turns), new Set([5]));
});

test("the search looks further away only when too few are near", () => {
  const ids = (candidates) =>
    chooseAdvocates(candidates, near[0], () => 0).chosen.map(({ id }) => id);
  const dhanbad = advocateIn("dhanbad", "Dhanbad, Jharkhand");
  const dumka = advocateIn("dumka", "Dumka, Jharkhand");
  const two = [advocateIn("a", near[0], 2), advocateIn("b", near[1], 1)];
  assert.deepEqual(ids([dumka, dhanbad, ...two]), ["b", "a", "dhanbad"]);
  assert.deepEqual(ids([dhanbad, ...two, advocateIn("c", near[0], 3)]), [
    "b",
    "a",
    "c",
  ]);
  assert.deepEqual(ids([dumka]), ["dumka"]);
  assert.deepEqual(ids([advocateIn("mumbai", "Mumbai, Maharashtra")]), []);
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

test("only the right password signs in, and the email is not case-sensitive", async (t) => {
  const { call, signUp } = await setup(t);
  await signUp("asha@example.test");
  const signIn = (email, password) =>
    call("post", "/sign-in", { body: { email, password } });
  assert.equal((await signIn("Asha@Example.test ", PASSWORD)).status, 200);
  const wrong = await signIn("asha@example.test", "not the password");
  const unknown = await signIn("nobody@example.test", PASSWORD);
  assert.equal(wrong.status, 400);
  assert.deepEqual(unknown.body, wrong.body);
  const again = await call("post", "/sign-up", {
    body: { email: "ASHA@example.test", password: "another password" },
  });
  assert.equal(again.status, 409);
  const short = await call("post", "/sign-up", {
    body: { email: "new@example.test", password: "short" },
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
      body: { email: "asha@example.test", password: PASSWORD },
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
    { ADVDESK_DIRECTORY_DATABASE_URL: "" },
    { ADVDESK_DIRECTORY_PAGE_ORIGIN: "https://page.example/advdesk" },
  ])
    assert.throws(() => directoryConfig({ ...hosted, ...change }));
});
