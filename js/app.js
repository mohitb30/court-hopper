import { CLUBS } from "./clubs.js";

/** Court Hopper's page: lists the clubs it asks. The assistant reads the same list. */
export class App {
  static page = null;
  constructor(doc) { this.doc = doc; this.now = new Date(); }

  getState() {
    return {
      site: "Court Hopper",
      town: "Marrow Point",
      today: this.now.toISOString().slice(0, 10),
      weekday: this.now.toLocaleDateString("en-GB", { weekday: "long", timeZone: "UTC" }),
      clubs: CLUBS.map((c) => ({ name: c.name, sports: c.sports, page: c.page, note: c.note })),
      howItWorks: "Each club runs its own site and agent. Court Hopper asks them, after you agree on a card, and a hold opens in the club's own window. Court Hopper keeps no bookings and takes no fee.",
    };
  }

  start() {
    const d = this.doc, list = d.querySelector("#clubs");
    for (const c of CLUBS) {
      const card = d.createElement("article"); card.className = "club";
      const h = d.createElement("h3"); const a = d.createElement("a"); a.href = c.page; a.textContent = c.name; h.append(a);
      const p = d.createElement("p"); p.textContent = c.note;
      const s = d.createElement("p"); s.className = "sports"; s.textContent = c.sports.join(" · ");
      const n = d.createElement("code"); n.textContent = c.network;
      card.append(h, s, p, n); list.append(card);
    }
  }
}
if (typeof document !== "undefined") { App.page = new App(document); App.page.start(); }
