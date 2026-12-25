import { CLUB } from "./club-data.js";
import { ClubStore } from "./club-store.js";

/**
 * The club page. The page's own controls and the assistant's actions call the same
 * methods on App.page, so both follow the same booking rules.
 */
export class App {
  static page = null;

  constructor(doc) {
    this.doc = doc;
    this.store = new ClubStore(new Date());
    this.lastSearch = null;
    this.receipts = ClubStore.saved(this.store.now);
  }

  // ---------- operations shared with the assistant ----------
  getState() {
    return {
      ...this.store.info(),
      page: this.doc?.location?.href?.split("#")[0] || "",
      today: ClubStore.isoDate(this.store.now),
      lastSearch: this.lastSearch ? { date: this.lastSearch.date, durationMinutes: this.lastSearch.durationMinutes } : null,
      myHolds: this.receipts.map((r) => ({ code: r.code, court: r.court, date: r.date, start: r.start, end: r.end, price: r.price })),
      version: this.store.version,
    };
  }

  findFreeSlots(args) {
    const result = this.store.findFreeSlots(args);
    if (result.ok) { this.lastSearch = result; this.render(); }
    return result;
  }

  holdCheck(args) { return this.store.holdProblem(args); }

  holdCourt(args) {
    const receipt = this.store.hold(args);
    if (receipt.ok) {
      this.receipts.push(receipt); this.render();
      const email = ClubStore.deskEmail(receipt, args.name);
      if (email) this.doc.defaultView.location.href = email;
    }
    return receipt;
  }

  releaseHold(code) {
    const out = this.store.release(code);
    if (out.ok) {
      this.receipts = this.receipts.filter((r) => r.code !== code);
      if (this.lastSearch) this.findFreeSlots({ date: this.lastSearch.date, durationMinutes: this.lastSearch.durationMinutes }); else this.render();
    }
    return out;
  }

  // ---------- page UI ----------
  start() {
    const d = this.doc;
    d.querySelector("#club-name").textContent = CLUB.name;
    d.title = `${CLUB.name} · ${CLUB.town}`;
    const dateSel = d.querySelector("#date");
    for (let i = 0; i <= ClubStore.BOOKING_DAYS; i++) {
      const day = new Date(this.store.now.getTime() + i * 86400000);
      const iso = ClubStore.isoDate(day);
      const opt = d.createElement("option");
      opt.value = iso;
      opt.textContent = `${day.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" })}${CLUB.closedDates.includes(iso) ? " (closed)" : ""}`;
      dateSel.append(opt);
    }
    d.querySelector("#search").addEventListener("submit", (e) => {
      e.preventDefault();
      const out = this.findFreeSlots({ date: dateSel.value, durationMinutes: Number(d.querySelector("#duration").value) });
      if (!out.ok) d.querySelector("#search-message").textContent = out.reason;
    });
    // A hold made in this club's window for another site shows up here at once.
    d.defaultView.addEventListener("storage", (e) => {
      if (e.key !== ClubStore.storageKey()) return;
      this.store = new ClubStore(new Date());
      this.receipts = [...this.store.holds];
      if (this.lastSearch) this.findFreeSlots({ date: this.lastSearch.date, durationMinutes: this.lastSearch.durationMinutes }); else this.render();
    });
    this.renderInfo();
    // Start on the first day the club is open.
    const open = [...dateSel.options].find((o) => !this.store.dateProblem(o.value));
    if (open) dateSel.value = open.value;
    this.findFreeSlots({ date: dateSel.value, durationMinutes: 60 });
    this.render();
  }

  renderInfo() {
    const d = this.doc, info = this.store.info();
    const fmt = (o) => `${o.open}–${o.close}`;
    d.querySelector("#opening").textContent = `Mon–Fri ${fmt(info.opening.weekday)}, Sat–Sun ${fmt(info.opening.weekend)}.${CLUB.closedDates.length ? ` Closed ${CLUB.closedDates.join(", ")}.` : ""}`;
    d.querySelector("#prices").textContent = `${info.prices.offPeakPerHour} ${CLUB.prices.currency} an hour off-peak, ${info.prices.peakPerHour} ${CLUB.prices.currency} peak (${info.prices.weekendIsPeak ? "weekends and " : ""}weekdays from ${info.prices.peakFrom}).${info.prices.indoorSurchargePerHour ? ` Indoor courts +${info.prices.indoorSurchargePerHour} ${CLUB.prices.currency} an hour.` : ""} Pay at the desk.`;
    d.querySelector("#cancellation").textContent = info.cancellation;
    d.querySelector("#rules").replaceChildren(...info.rules.map((r) => Object.assign(d.createElement("li"), { textContent: r })));
    d.querySelector("#cannot").textContent = `Not online: ${info.cannot.join(", ")}. Ask at the desk.`;
    d.querySelector("#contact").textContent = `${info.address} · ${info.phone}`;
  }

  render() {
    const d = this.doc;
    if (!d) return;
    const box = d.querySelector("#slots");
    d.querySelector("#search-message").textContent = "";
    box.replaceChildren();
    const r = this.lastSearch;
    if (r) {
      for (const c of r.courts) {
        const card = d.createElement("article"); card.className = "court";
        card.append(Object.assign(d.createElement("h3"), { textContent: c.court }));
        const list = d.createElement("div"); list.className = "times";
        if (!c.free.length) list.append(Object.assign(d.createElement("p"), { className: "none", textContent: "Fully booked" }));
        for (const s of c.free) {
          const b = d.createElement("button"); b.type = "button"; b.className = "time";
          b.textContent = `${s.start} · ${s.price.toFixed(0)} ${CLUB.prices.currency}`;
          b.addEventListener("click", () => this.openHoldForm(c, s));
          list.append(b);
        }
        card.append(list); box.append(card);
      }
    }
    const holds = d.querySelector("#holds");
    holds.replaceChildren(...this.receipts.map((x) => {
      const li = Object.assign(d.createElement("li"), { textContent: `${x.code}: ${x.court}, ${x.date} ${x.start}–${x.end}, ${x.price.toFixed(2)} ${CLUB.prices.currency} at the desk ` });
      const undo = Object.assign(d.createElement("button"), { type: "button", className: "secondary small-button", textContent: "Give it back" });
      undo.setAttribute("aria-label", `Give back ${x.court} on ${x.date} at ${x.start}`);
      undo.addEventListener("click", () => this.releaseHold(x.code));
      li.append(undo);
      return li;
    }));
    d.querySelector("#holds-box").hidden = !this.receipts.length;
  }

  openHoldForm(court, slot) {
    const d = this.doc, dlg = d.querySelector("#hold-dialog");
    const args = { courtId: court.courtId, date: this.lastSearch.date, start: slot.start, durationMinutes: this.lastSearch.durationMinutes, expectedPrice: slot.price };
    d.querySelector("#hold-summary").replaceChildren(...this.store.summaryLines(args).map((l) => Object.assign(d.createElement("p"), { textContent: l })));
    d.querySelector("#hold-message").textContent = "";
    const form = d.querySelector("#hold-form");
    form.onsubmit = (e) => {
      e.preventDefault();
      if (e.submitter?.value === "cancel") { dlg.close(); return; }
      const out = this.holdCourt({ ...args, name: d.querySelector("#hold-name").value });
      if (!out.ok) { d.querySelector("#hold-message").textContent = out.reason; return; }
      dlg.close();
    };
    dlg.showModal();
  }
}

if (typeof document !== "undefined") {
  App.page = new App(document);
  App.page.start();
}
