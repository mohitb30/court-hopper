import { CLUB } from "./club-data.js";

/**
 * The club's booking rules: opening hours, prices, which slots are free and court holds.
 * The page, the page's agent actions and the bridge (other sites' agents) all use this
 * one class, so every caller gets the same answer.
 */
export class ClubStore {
  static SLOT_MINUTES = 30;
  static DURATIONS = [60, 90, 120];
  static BOOKING_DAYS = 14;

  constructor(now = new Date(), holds = ClubStore.saved(now)) {
    this.now = now;
    this.holds = holds;     // holds made in this browser (a club with a server would keep them there)
    this.version = 0;
  }

  // ---------- holds kept in this browser, on the club's own site ----------
  static storageKey() { return `club-holds-${CLUB.seed}`; }

  /** Holds made earlier in this browser, from today on. The name for the court sheet is never saved. */
  static saved(now = new Date()) {
    try {
      const list = JSON.parse(localStorage.getItem(ClubStore.storageKey()) || "[]");
      return Array.isArray(list) ? list.filter((h) => h && typeof h.code === "string" && h.date >= ClubStore.isoDate(now)) : [];
    } catch { return []; } // no storage: in a test, or blocked by the browser
  }

  save() {
    try { localStorage.setItem(ClubStore.storageKey(), JSON.stringify(this.holds.map(({ name, ...rest }) => rest))); } catch { /* the hold still counts in this window */ }
  }

  static sports() { return [...new Set(CLUB.courts.map((c) => c.sport))]; }
  static courtIds() { return CLUB.courts.map((c) => c.id); }

  /** Public facts, the same ones the page shows. */
  info() {
    return {
      club: CLUB.name, town: CLUB.town, address: CLUB.address, phone: CLUB.phone,
      page: CLUB.page, sport: CLUB.sport,
      opening: CLUB.opening, courts: CLUB.courts,
      prices: CLUB.prices, cancellation: CLUB.cancellation, rules: CLUB.rules,
      cannot: CLUB.cannot, bookingWindowDays: ClubStore.BOOKING_DAYS,
    };
  }

  // ---------- dates and times ----------
  static isoDate(d) { return d.toISOString().slice(0, 10); }
  static toMinutes(hhmm) { const [h, m] = hhmm.split(":").map(Number); return h * 60 + m; }
  static toHHMM(min) { return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`; }
  static weekday(date) { return new Date(`${date}T12:00:00Z`).getUTCDay(); } // 0 = Sunday

  hoursOn(date) {
    const day = ClubStore.weekday(date);
    return CLUB.opening[day === 0 || day === 6 ? "weekend" : "weekday"];
  }

  /** Returns a reason the date cannot be booked, or "" when it can. */
  dateProblem(date) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(`${date}T00:00:00Z`))) return "The date must look like 2026-12-19.";
    const today = ClubStore.isoDate(this.now);
    const last = ClubStore.isoDate(new Date(this.now.getTime() + ClubStore.BOOKING_DAYS * 86400000));
    if (date < today) return "That date has passed.";
    if (date > last) return `Courts can be booked up to ${ClubStore.BOOKING_DAYS} days ahead, so until ${last}.`;
    if (CLUB.closedDates.includes(date)) return `${CLUB.name} is closed on ${date}.`;
    return "";
  }

  // ---------- prices ----------
  isPeak(date, startMin) {
    const day = ClubStore.weekday(date);
    if (day === 0 || day === 6) return CLUB.prices.weekendIsPeak;
    return startMin >= ClubStore.toMinutes(CLUB.prices.peakFrom);
  }

  price(courtId, date, start, durationMinutes) {
    const court = CLUB.courts.find((c) => c.id === courtId);
    const startMin = ClubStore.toMinutes(start);
    const perHour = this.isPeak(date, startMin) ? CLUB.prices.peakPerHour : CLUB.prices.offPeakPerHour;
    const extra = court?.indoor ? CLUB.prices.indoorSurchargePerHour : 0;
    return Math.round(((perHour + extra) * durationMinutes) / 60 * 100) / 100;
  }

  // ---------- availability ----------
  /** The club's own bookings, then for the made-up clubs a fixed pattern of games and lessons. The same for every visitor. */
  static takenByClub(courtId, date, startMin) {
    for (const b of CLUB.bookings || []) {
      const day = b.date ? b.date === date : b.weekday === ClubStore.weekday(date);
      if (day && (!b.courtId || b.courtId === courtId) && startMin >= ClubStore.toMinutes(b.from) && startMin < ClubStore.toMinutes(b.to)) return true;
    }
    if (!CLUB.busyPercent) return false;
    let h = 2166136261;
    for (const ch of `${CLUB.seed}|${courtId}|${date}|${Math.floor(startMin / 60)}`) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
    return ((h >>> 0) % 100) < CLUB.busyPercent;
  }

  slotTaken(courtId, date, startMin) {
    if (ClubStore.takenByClub(courtId, date, startMin)) return true;
    return this.holds.some((x) => x.courtId === courtId && x.date === date &&
      startMin >= ClubStore.toMinutes(x.start) && startMin < ClubStore.toMinutes(x.start) + x.durationMinutes);
  }

  free(courtId, date, start, durationMinutes) {
    const s = ClubStore.toMinutes(start);
    const { open, close } = this.hoursOn(date);
    if (s < ClubStore.toMinutes(open) || s + durationMinutes > ClubStore.toMinutes(close)) return false;
    const todayNow = ClubStore.isoDate(this.now) === date ? this.now.getUTCHours() * 60 + this.now.getUTCMinutes() : -1;
    if (s <= todayNow) return false;
    for (let m = s; m < s + durationMinutes; m += ClubStore.SLOT_MINUTES) if (this.slotTaken(courtId, date, m)) return false;
    return true;
  }

  /** Free start times for each court on a date, optionally inside a time window. */
  findFreeSlots({ date, durationMinutes = 60, startAfter, endBefore, indoorOnly = false, sport }) {
    const problem = this.dateProblem(date);
    if (problem) return { ok: false, reason: problem };
    if (!ClubStore.DURATIONS.includes(durationMinutes)) return { ok: false, reason: `Courts are booked for ${ClubStore.DURATIONS.join(", ")} minutes.` };
    const { open, close } = this.hoursOn(date);
    const from = Math.max(ClubStore.toMinutes(open), startAfter ? ClubStore.toMinutes(startAfter) : 0);
    const to = Math.min(ClubStore.toMinutes(close), endBefore ? ClubStore.toMinutes(endBefore) : 24 * 60);
    const courts = [];
    for (const court of CLUB.courts) {
      if (indoorOnly && !court.indoor) continue;
      if (sport && court.sport !== sport) continue;
      const starts = [];
      for (let m = from; m + durationMinutes <= to; m += ClubStore.SLOT_MINUTES) {
        const start = ClubStore.toHHMM(m);
        if (this.free(court.id, date, start, durationMinutes)) starts.push({ start, end: ClubStore.toHHMM(m + durationMinutes), price: this.price(court.id, date, start, durationMinutes) });
      }
      courts.push({ courtId: court.id, court: court.name, sport: court.sport, indoor: court.indoor, surface: court.surface, free: starts });
    }
    return { ok: true, club: CLUB.name, date, durationMinutes, currency: CLUB.prices.currency, opening: { open, close }, courts };
  }

  /** The read-only check a hold runs first. Returns a reason, or "" when the hold can be made. */
  holdProblem({ courtId, date, start, durationMinutes, expectedPrice }) {
    const problem = this.dateProblem(date);
    if (problem) return problem;
    if (!ClubStore.courtIds().includes(courtId)) return "There is no court with that id.";
    if (!ClubStore.DURATIONS.includes(durationMinutes)) return `Courts are booked for ${ClubStore.DURATIONS.join(", ")} minutes.`;
    if (!/^\d{2}:(00|30)$/.test(start)) return "Start times are on the hour or half hour, like 18:30.";
    if (!this.free(courtId, date, start, durationMinutes)) return "That court is not free at that time any more. Look up free slots again.";
    const price = this.price(courtId, date, start, durationMinutes);
    if (expectedPrice !== undefined && Math.abs(price - expectedPrice) > 0.001) return `The price is now ${price.toFixed(2)} ${CLUB.prices.currency}, not ${expectedPrice}.`;
    return "";
  }

  /** Holds the court (no payment: you pay at the desk). Returns a receipt or {ok:false, reason}. */
  hold({ courtId, date, start, durationMinutes, expectedPrice, name }) {
    const problem = this.holdProblem({ courtId, date, start, durationMinutes, expectedPrice });
    if (problem) return { ok: false, reason: problem };
    if (!name || !name.trim()) return { ok: false, reason: "We need a name for the court sheet." };
    const court = CLUB.courts.find((c) => c.id === courtId);
    const code = `${CLUB.codePrefix}-${date.slice(5).replace("-", "")}-${start.replace(":", "")}-${court.id.toUpperCase()}`;
    const receipt = {
      ok: true, code, club: CLUB.name, court: court.name, date, start,
      end: ClubStore.toHHMM(ClubStore.toMinutes(start) + durationMinutes),
      price: this.price(courtId, date, start, durationMinutes), currency: CLUB.prices.currency,
      payment: "Pay at the desk when you arrive.", cancellation: CLUB.cancellation,
    };
    this.holds.push({ courtId, court: receipt.court, date, start, end: receipt.end, durationMinutes, price: receipt.price, code, name: name.trim() });
    this.version += 1;
    this.save();
    return receipt;
  }

  /** Gives a held court back. Returns {ok:true} or {ok:false, reason}. */
  release(code) {
    const at = this.holds.findIndex((h) => h.code === code);
    if (at < 0) return { ok: false, reason: "There is no hold with that code in this browser." };
    this.holds.splice(at, 1);
    this.version += 1;
    this.save();
    return { ok: true, code };
  }

  /** An email to the club's desk with the hold, for a club without a booking server. "" when the club gave no address. */
  static deskEmail(receipt, name) {
    if (!CLUB.deskEmail) return "";
    const lines = [`Code: ${receipt.code}`, `Court: ${receipt.court}`, `When: ${receipt.date} ${receipt.start}-${receipt.end}`, `Price: ${receipt.price.toFixed(2)} ${receipt.currency}`, `Name: ${name.trim()}`];
    return `mailto:${encodeURIComponent(CLUB.deskEmail).replace("%40", "@")}?subject=${encodeURIComponent(`Court hold ${receipt.code}`)}&body=${encodeURIComponent(lines.join("\n"))}`;
  }

  summaryLines({ courtId, date, start, durationMinutes }) {
    const court = CLUB.courts.find((c) => c.id === courtId);
    return [
      `${court?.name || courtId} at ${CLUB.name}`,
      `${date}, ${start}–${ClubStore.toHHMM(ClubStore.toMinutes(start) + durationMinutes)}`,
      `${this.price(courtId, date, start, durationMinutes).toFixed(2)} ${CLUB.prices.currency}, paid at the desk`,
      `Cancellation: ${CLUB.cancellation}`,
    ];
  }
}
