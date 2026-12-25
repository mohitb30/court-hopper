// The search on Court Hopper's page: the visitor picks a time and which clubs to ask, each
// club answers from its own court sheet, and a hold opens in the club's own window.
import { ClubLink } from "./club-link.js";
import { CLUBS } from "./clubs.js";

const SAVED = "court-hopper-clubs";
const el = (tag, props = {}, ...kids) => { const node = Object.assign(document.createElement(tag), props); node.append(...kids.filter((k) => k !== null && k !== undefined)); return node; };
const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const addDays = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, 12);
const dayName = (date, style = "short") => new Date(`${date}T12:00:00`).toLocaleDateString("en-GB", { weekday: style, day: "numeric", month: style });
export const money = (n, currency) => { try { return new Intl.NumberFormat("en-IE", { style: "currency", currency, maximumFractionDigits: n % 1 ? 2 : 0 }).format(n); } catch { return `${n} ${currency}`; } };

/** The shortlist: the earliest, the cheapest and the first indoor start, each once. */
export function shortlist(answers) {
  const all = answers.flatMap((a) => a.courts.flatMap((c) => c.free.map((s) => ({ club: a.club, currency: a.currency, court: c, slot: s }))));
  const by = (f) => [...all].sort((x, y) => { const p = f(x), q = f(y); for (let i = 0; i < p.length; i++) if (p[i] !== q[i]) return p[i] < q[i] ? -1 : 1; return 0; })[0];
  const picks = [];
  const add = (label, pick) => {
    if (!pick) return;
    const same = picks.find((p) => p.pick.club === pick.club && p.pick.court === pick.court && p.pick.slot === pick.slot);
    if (same) same.labels.push(label); else picks.push({ labels: [label], pick });
  };
  add("Earliest", by((x) => [x.slot.start, x.slot.price]));
  add("Cheapest", by((x) => [x.slot.price, x.slot.start]));
  const indoor = all.filter((x) => x.court.indoor);
  if (indoor.length && indoor.length < all.length) add("Indoor", [...indoor].sort((x, y) => x.slot.price - y.slot.price || (x.slot.start < y.slot.start ? -1 : 1))[0]);
  return picks;
}

export class Search {
  constructor() {
    this.$ = (s) => document.querySelector(s);
    this.clubs = CLUBS.map((c) => ({ ...c, address: c.page, own: true, on: true }));
    this.answers = [];
    this.holds = [];
    this.run = 0;
    for (const c of Search.saved()) this.clubs.push({ ...c, own: false, on: true });
  }

  static saved() {
    try { const l = JSON.parse(localStorage.getItem(SAVED) || "[]"); return Array.isArray(l) ? l.filter((c) => typeof c?.address === "string" && typeof c?.name === "string").slice(0, 20) : []; } catch { return []; }
  }
  save() { try { localStorage.setItem(SAVED, JSON.stringify(this.clubs.filter((c) => !c.own).map(({ name, sports, address }) => ({ name, sports, address })))); } catch { /* kept for this visit */ } }

  start() {
    const day = this.$("#s-day"), now = new Date();
    for (let i = 0; i <= 14; i++) { const d = iso(addDays(now, i)); day.append(el("option", { value: d, textContent: i === 0 ? `Today, ${dayName(d)}` : i === 1 ? `Tomorrow, ${dayName(d)}` : dayName(d) })); }
    day.value = iso(addDays(now, 1));
    const from = this.$("#s-from");
    from.append(el("option", { value: "", textContent: "Any time" }));
    for (let h = 7; h <= 21; h++) from.append(el("option", { value: `${String(h).padStart(2, "0")}:00`, textContent: `After ${String(h).padStart(2, "0")}:00` }));
    from.value = "18:00";
    this.drawSports(); this.drawClubs();
    this.$("#search").addEventListener("submit", (e) => { e.preventDefault(); this.ask(); });
    this.$("#s-sport").addEventListener("change", () => this.drawClubs());
    this.$("#add-club").addEventListener("submit", (e) => { e.preventDefault(); this.addClub(this.$("#club-address").value); });
    for (const b of document.querySelectorAll("[data-club-address]")) b.addEventListener("click", () => { this.$("#club-address").value = b.dataset.clubAddress; this.addClub(b.dataset.clubAddress); });
  }

  sport() { return this.$("#s-sport").value; }
  plays(club) { return !club.sports?.length || club.sports.includes(this.sport()); }
  chosen() { return this.clubs.filter((c) => c.on && this.plays(c)); }

  drawSports() {
    const select = this.$("#s-sport"), had = select.value;
    const sports = [...new Set(this.clubs.flatMap((c) => c.sports || []))];
    select.replaceChildren(...sports.map((s) => el("option", { value: s, textContent: s[0].toUpperCase() + s.slice(1) })));
    if (sports.includes(had)) select.value = had;
  }

  drawClubs() {
    this.$("#s-clubs").replaceChildren(...this.clubs.filter((c) => this.plays(c)).map((c) => {
      const box = el("input", { type: "checkbox", checked: c.on });
      box.addEventListener("change", () => { c.on = box.checked; this.drawButton(); });
      return el("label", { className: "ask-club" }, box, el("span", {}, c.name));
    }));
    this.drawButton();
  }
  drawButton() {
    const n = this.chosen().length;
    this.$("#s-go").textContent = n ? `Ask ${n === 1 ? this.chosen()[0].name : `${n} clubs`}` : "Pick a club to ask";
    this.$("#s-go").disabled = !n;
  }

  wish(date = this.$("#s-day").value) {
    return { date, durationMinutes: Number(this.$("#s-length").value), startAfter: this.$("#s-from").value || undefined, indoorOnly: this.$("#s-indoor").checked || undefined, sport: this.sport() };
  }

  async link(club) { return (club.link ||= await ClubLink.open(club.address)); }

  async askOne(club, wish) {
    try {
      const link = await this.link(club);
      const { value, sent, ms } = await link.read("find_free_slots", wish);
      this.log(club, "find_free_slots", sent, value, ms);
      if (!value?.ok) return { club, link, ok: false, reason: String(value?.reason || "The club gave no answer.") };
      // An older club may not tell courts apart by sport; then every court is shown.
      const courts = value.courts.filter((c) => !c.sport || c.sport === wish.sport);
      return { club, link, ok: true, currency: value.currency || "EUR", ms, date: wish.date, durationMinutes: wish.durationMinutes, courts, starts: courts.reduce((n, c) => n + c.free.length, 0) };
    } catch (error) {
      club.link = null;
      this.log(club, "find_free_slots", wish, { error: error.message });
      return { club, ok: false, reason: error.message };
    }
  }

  async ask() {
    const run = ++this.run, wish = this.wish(), clubs = this.chosen();
    const box = this.$("#results");
    box.hidden = false; box.setAttribute("aria-busy", "true");
    const lines = new Map(clubs.map((c) => [c, el("li", { textContent: `Asking ${c.name}…` })]));
    this.$("#picks").replaceChildren(); this.$("#boards").replaceChildren(); this.$("#next-day").replaceChildren();
    this.$("#results-title").textContent = `${wish.sport[0].toUpperCase() + wish.sport.slice(1)}, ${dayName(wish.date, "long")}${wish.startAfter ? ` after ${wish.startAfter}` : ""}, ${wish.durationMinutes} minutes`;
    this.$("#asked").replaceChildren(...lines.values());
    const answers = await Promise.all(clubs.map(async (club) => {
      const a = await this.askOne(club, wish);
      if (run === this.run) lines.get(club).textContent = a.ok ? `${club.name}: ${a.starts ? `${a.starts} free start${a.starts === 1 ? "" : "s"}` : "nothing free"}, answered in ${a.ms} ms` : `${club.name}: ${a.reason}`;
      return a;
    }));
    if (run !== this.run) return;
    this.answers = answers;
    box.removeAttribute("aria-busy");
    this.drawAnswers();
    if (!answers.some((a) => a.ok && a.starts)) this.lookAhead(run, wish, clubs);
    this.$("#results-title").focus({ preventScroll: true });
    box.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });
  }

  /** Nothing free? Find the next day that has something, asking the same clubs the same thing. */
  async lookAhead(run, wish, clubs) {
    const out = this.$("#next-day");
    out.textContent = "Nothing free then. Looking at the next days…";
    const from = new Date(`${wish.date}T12:00:00`), last = iso(addDays(new Date(), 14));
    for (let i = 1; i <= 14; i++) {
      const date = iso(addDays(from, i));
      if (date > last) break;
      const found = await Promise.all(clubs.map((c) => this.askOne(c, { ...wish, date })));
      if (run !== this.run) return;
      const n = found.reduce((s, a) => s + (a.ok ? a.starts : 0), 0);
      if (n) {
        const go = el("button", { type: "button", textContent: `Show ${dayName(date, "long")}` });
        go.addEventListener("click", () => { this.$("#s-day").value = date; this.ask(); });
        out.replaceChildren(el("p", { textContent: `Nothing free then. The next day with a free court is ${dayName(date, "long")}, with ${n} start${n === 1 ? "" : "s"}.` }), go);
        return;
      }
    }
    out.textContent = "Nothing free in the next two weeks. Try another length or an earlier time.";
  }

  held(a, c, s) { return this.holds.some((h) => h.club === a.club && h.args.courtId === c.courtId && h.args.date === a.date && s.start < h.end && s.end > h.start); }

  drawAnswers() {
    const ok = this.answers.filter((a) => a.ok);
    const open = ok.map((a) => ({ ...a, courts: a.courts.map((c) => ({ ...c, raw: c, free: c.free.filter((s) => !this.held(a, c, s)) })) }));
    this.$("#picks").replaceChildren(...shortlist(open).map(({ labels, pick }) => {
      const a = open.find((x) => x.club === pick.club);
      const go = el("button", { type: "button", textContent: "Hold this court" });
      go.addEventListener("click", () => this.hold(a, pick.court, pick.slot, go));
      return el("article", { className: "pick" },
        el("p", { className: "pick-why", textContent: labels.join(" and ") }),
        el("p", { className: "pick-time", textContent: `${pick.slot.start}–${pick.slot.end}` }),
        el("p", { className: "pick-price", textContent: money(pick.slot.price, pick.currency) }),
        el("p", { className: "pick-where" }, el("strong", { textContent: pick.club.name }), el("br"), pick.court.court), go);
    }));
    this.$("#boards").replaceChildren(...open.filter((a) => a.starts).map((a) => el("section", { className: "board" },
      el("h4", {}, el("a", { href: a.link.base, textContent: a.club.name }), el("span", { textContent: ` ${a.link.host}` })),
      ...a.courts.map((c) => el("div", { className: "court-row" },
        el("p", { className: "court-name", textContent: c.court }),
        el("div", { className: "starts" }, ...(c.free.length ? c.free.map((s) => {
          const b = el("button", { type: "button", className: "start" }, el("b", { textContent: s.start }), ` ${money(s.price, a.currency)}`);
          b.setAttribute("aria-label", `Hold ${c.court} at ${a.club.name}, ${s.start} to ${s.end}, ${money(s.price, a.currency)}`);
          b.addEventListener("click", () => this.hold(a, c, s, b));
          return b;
        }) : [el("span", { className: "none", textContent: "Nothing free" })])))))));
  }

  async hold(a, c, s, button) {
    const say = this.$("#hold-status");
    if (!a.link.shares("request_hold")) {
      say.replaceChildren(`${a.club.name} doesn't take holds from other sites. `, el("a", { href: a.link.base, target: "_blank", rel: "noopener", textContent: "Hold it on the club's own page" }), ".");
      return;
    }
    const args = { courtId: c.courtId, date: a.date, start: s.start, durationMinutes: a.durationMinutes, expectedPrice: s.price };
    button.disabled = true;
    say.textContent = `${a.club.name}'s own window is open. Check the court and type your name there.`;
    let out;
    try { out = await a.link.hold(args); } catch (error) { out = { ok: false, reason: error.message }; }
    this.log(a.club, "request_hold", args, out);
    button.disabled = false;
    if (!out?.ok) { say.textContent = out?.closed ? out.reason : /visitor cancelled/.test(out?.reason || "") ? `You cancelled in ${a.club.name}'s window. Nothing is held.` : `Not held: ${out?.reason || "the club gave no answer."}`; return; }
    this.holds.push({ club: a.club, base: a.link.base, args, start: s.start, end: s.end, out });
    say.textContent = `Held at ${a.club.name}. Your code is ${out.code}.`;
    this.drawHolds(); this.drawAnswers();
  }

  drawHolds() {
    this.$("#my-holds").hidden = !this.holds.length;
    this.$("#hold-list").replaceChildren(...this.holds.map((h) => el("li", {},
      el("strong", { className: "code", textContent: h.out.code }),
      el("span", { textContent: `${h.out.held}, ${money(h.out.price, h.out.currency)}. ${h.out.payment || ""} ${h.out.cancellation || ""}` }),
      el("a", { href: h.base, target: "_blank", rel: "noopener", textContent: `See it at ${h.club.name}` }))));
  }

  /** Everything that left this page, and what came back, word for word. */
  log(club, action, sent, got, ms) {
    const short = action === "find_free_slots" && got?.ok ? { ok: true, courts: got.courts.map((c) => `${c.court}: ${c.free.length} free`) } : got;
    const item = el("li", {},
      el("p", {}, el("strong", { textContent: club.name }), ` · ${club.link?.host || club.address} · `, el("code", { textContent: action }), ms ? ` · ${ms} ms` : ""),
      el("pre", { textContent: `sent  ${JSON.stringify(sent)}\ngot   ${JSON.stringify(short)}` }));
    this.$("#log").prepend(item);
    while (this.$("#log").children.length > 40) this.$("#log").lastChild.remove();
    this.$("#log-box").hidden = false;
    this.$("#log-count").textContent = String(this.$("#log").children.length);
  }

  async addClub(address) {
    const say = this.$("#add-status"), list = this.$("#add-checks");
    list.replaceChildren();
    const step = (ok, text) => list.append(el("li", { className: ok ? "yes" : "no", textContent: text }));
    say.textContent = "Reading the club's published files…";
    let link;
    try {
      link = await ClubLink.open(address);
      step(true, `Found ${link.brand}'s agent at ${link.network}`);
      await link.connect();
      step(true, `Its bridge answered and shares ${link.actions.length} action${link.actions.length === 1 ? "" : "s"} with us`);
      if (!link.shares("find_free_slots")) throw new Error("It doesn't share find_free_slots, so we can't ask it for courts.");
      step(true, "We may ask it for free courts");
      step(link.shares("request_hold"), link.shares("request_hold") ? "It lets us ask for a hold, in its own window" : "Holds are made on its own page only");
      const info = link.shares("get_club_info") ? (await link.read("get_club_info")).value : {};
      const name = String(info.club || link.brand).slice(0, 80);
      if (this.clubs.some((c) => c.link?.base === link.base || c.address === link.base)) { say.textContent = `${name} is already on your list.`; return; }
      const sports = [...new Set((info.courts || []).map((c) => c.sport).filter((s) => typeof s === "string" && s.length < 30))];
      this.clubs.push({ name, sports, address: link.base, own: false, on: true, link });
      this.save(); this.drawSports();
      if (sports[0]) this.$("#s-sport").value = sports.includes(this.sport()) ? this.sport() : sports[0];
      this.drawClubs();
      const back = el("button", { type: "button", className: "linkish", textContent: `Ask ${name} now` });
      back.addEventListener("click", () => { this.ask(); });
      say.replaceChildren(`${name} is on your list, in this browser. `, back);
    } catch (error) {
      step(false, error.message);
      say.textContent = "We couldn't add that site.";
    }
  }
}
