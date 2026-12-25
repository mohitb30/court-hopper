import { CLUBS } from "./clubs.js";

const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };

/**
 * Who is working on the visitor's question: Court Hopper's two agents and each club's own.
 *
 * The runtime has a panel like this, but it keeps one card per host, and both clubs live on
 * one host. This one goes by network, so each club has its own card. It only listens to the
 * runtime's events and contacts nobody.
 */
export class Desk {
  /** :param engine: The runtime's engine. :param box: The element to draw in. */
  constructor(engine, box) {
    this.trace = engine.trace; this.box = box;
    this.cards = [
      { key: "court_hopper_assistant", name: "Court Hopper", role: "finds and holds courts", idle: "Ready", kind: "own" },
      { key: "club_guide", name: "Club guide", role: "rules, hours, cancelling", idle: "Ready", kind: "own" },
      ...CLUBS.map((c) => ({ key: c.network.split("/").pop(), name: c.name, role: new URL(c.page).host + new URL(c.page).pathname.replace(/\/$/, ""), idle: "Not contacted yet", kind: "club" })),
    ].map((c) => ({ ...c, open: new Set(), asked: 0 }));
  }

  start() {
    this.trace.addEventListener("event", (e) => this.on(e.detail));
    this.box.hidden = false;
    this.draw();
  }

  /** Which card an event is about: a club by its network, or one of this site's own agents. */
  cardOf(ev) {
    if (ev.kind === "remote_call") return this.cards.find((c) => c.kind === "club" && c.key === ev.network);
    if (ev.kind === "agent" && ev.network === "court_hopper") return this.cards.find((c) => c.kind === "own" && c.key === ev.agent);
    return null;
  }

  on(ev) {
    const card = this.cardOf(ev);
    if (!card) return;
    if (ev.phase === "start") { card.open.add(ev.id); card.asked += 1; card.failed = false; }
    if (ev.phase === "end") { card.open.delete(ev.id); card.failed = ev.status === "error"; }
    this.draw();
  }

  static state(card) {
    if (card.open.size) return ["busy", card.kind === "club" ? "Answering" : "Working"];
    if (!card.asked) return ["idle", card.idle];
    if (card.failed) return ["failed", "Could not finish"];
    return ["done", card.kind === "club" ? `Answered ${card.asked} question${card.asked === 1 ? "" : "s"}` : "Done"];
  }

  draw() {
    this.box.replaceChildren(el("h3", { textContent: "Agents working for you" }), el("ul", {}, ...this.cards.map((c) => {
      const [mark, text] = Desk.state(c);
      return el("li", { className: `${c.kind} ${mark}` }, el("b", { textContent: c.name }), el("span", { className: "role", textContent: c.role }), el("span", { className: "state", textContent: text }));
    })), el("p", { className: "small", textContent: "Clubs are contacted only after you allow it. Developer shows every step." }));
  }
}
