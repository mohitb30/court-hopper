// Run: node --test "tests/*.test.mjs"
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { makeClub, problems, clubData, slug, contrast } from "../kit/make-club.js";
import { ClubLink } from "../js/club-link.js";
import { shortlist } from "../js/search.js";

const read = (path) => readFile(new URL(path.startsWith("runtime/") ? `../${path}` : `../kit/${path}`, import.meta.url), "utf8");
const facts = (more = {}) => ({
  name: "Test Club", town: "Town", color: "#0f5d6b", courts: [{ name: "One", sport: "Padel", indoor: true }, { name: "Two", sport: "tennis" }],
  opening: { weekday: { open: "08:00", close: "22:00" }, weekend: { open: "09:00", close: "20:00" } },
  prices: { currency: "EUR", offPeakPerHour: 20, peakPerHour: 28, peakFrom: "17:00", weekendIsPeak: false, indoorSurchargePerHour: 0 }, ...more,
});

test("the kit makes a site whose files are complete and valid, whatever the club is called", async () => {
  for (const name of ["Ridge & Sons \"Padel\" <b>", "Žižkov Tenis", "50 Love", "Back\\slash {{NAME}} ${x}", "日本クラブ"]) {
    const f = facts({ name, town: "St. John's </title>" });
    assert.deepEqual(problems(f), {});
    const { files, network } = await makeClub(f, read);
    assert.match(network, /^[a-z][a-z0-9_]*$/);
    for (const [path, text] of files) {
      if (!path.startsWith("runtime/")) assert.ok(!/\{\{[A-Z]+\}\}/.test(text), `${path} has an unfilled word`);
      if (path.endsWith(".json")) JSON.parse(text);
    }
    const manifest = JSON.parse(files.get("agent-manifest.json")), net = JSON.parse(files.get(`${network}.network.json`));
    assert.equal(manifest.networks[0].hocon, `./${network}.network.json`);
    assert.equal(net.tools[0].name, manifest.networks[0].front_man);
    assert.ok(!files.get("index.html").includes("<b>"));
  }
});

test("a regular booking blocks its court, and only then", async () => {
  const data = clubData(facts({ bookings: [{ weekday: 2, from: "18:00", to: "20:00", court: 0 }] }));
  assert.deepEqual(data.bookings, [{ weekday: 2, courtId: "p1", from: "18:00", to: "20:00" }]);
  assert.equal(data.sport, "padel and tennis");
});

test("facts that would break a site are caught", () => {
  assert.ok(problems(facts({ name: " " })).name);
  assert.ok(problems(facts({ courts: [] })).courts);
  assert.ok(problems(facts({ color: "#ffff00" })).color);
  assert.ok(problems(facts({ deskEmail: "a@b" })).deskEmail);
  assert.ok(problems(facts({ callers: ["*"] })).callers);
  assert.ok(problems(facts({ opening: { weekday: { open: "22:00", close: "08:00" }, weekend: { open: "09:00", close: "20:00" } } })).weekday);
  assert.ok(contrast("#000000") > 20);
  assert.equal(slug("Köln Padel Club"), "koln_padel_club");
});

test("a club is found from its folder, its page or its network address", () => {
  const base = "https://club.example/courts/";
  assert.equal(ClubLink.folders("club.example/courts")[0], base);
  assert.equal(ClubLink.folders("https://club.example/courts/index.html?x=1#y")[0], base);
  assert.ok(ClubLink.folders("https://club.example/courts/my_club").includes(base));
  for (const bad of ["", "http://club.example", "javascript:alert(1)", "https://a:b@club.example/"]) assert.throws(() => ClubLink.folders(bad));
});

test("the shortlist names each court once and gives every reason", () => {
  const court = (name, indoor, ...free) => ({ court: name, indoor, free: free.map(([start, price]) => ({ start, end: "", price })) });
  const picks = shortlist([{ club: "A", currency: "EUR", courts: [court("in", true, ["19:00", 50]), court("out", false, ["18:00", 40])] }, { club: "B", currency: "EUR", courts: [court("x", false, ["20:00", 30])] }]);
  assert.deepEqual(picks.map((p) => [p.labels.join(), p.pick.court.court]), [["Earliest", "out"], ["Cheapest", "x"], ["Indoor", "in"]]);
  assert.deepEqual(shortlist([]), []);
});
