import { CLUBS } from "./clubs.js";
import { Search } from "./search.js";

/** Court Hopper's page. The search and the assistant ask the same clubs. */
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

  start() { new Search().start(); }
}
if (typeof document !== "undefined") { App.page = new App(document); App.page.start(); }
