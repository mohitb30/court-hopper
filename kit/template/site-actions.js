import { App } from "./js/app.js";
import { ClubStore } from "./js/club-store.js";

/**
 * The club's operations as actions the page's assistant can call. Each wraps a method
 * the page's own buttons use, so the assistant and the visitor follow the same rules.
 */
class SiteActions {
  static registerActions(actions) {
    actions.register(SiteActions.clubInfoAction());
    actions.register(SiteActions.findFreeSlotsAction());
    actions.register(SiteActions.holdCourtAction());
  }

  static clubInfoAction() {
    return {
      name: "get_club_info",
      description: "Read this club's page facts: courts, opening hours, prices, cancellation rules, house rules, what cannot be done online, address, phone, the page link, today's date and the holds the visitor made on this page. Changes nothing.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    };
  }

  static slotSchema() {
    return {
      type: "object",
      additionalProperties: false,
      required: ["date"],
      properties: {
        date: { type: "string", format: "date", description: "Day to play, as YYYY-MM-DD." },
        durationMinutes: { type: "integer", enum: ClubStore.DURATIONS, description: "Length of play in minutes. Default 60." },
        startAfter: { type: "string", minLength: 5, maxLength: 5, description: "Earliest start, HH:MM, optional." },
        endBefore: { type: "string", minLength: 5, maxLength: 5, description: "Latest end, HH:MM, optional." },
        indoorOnly: { type: "boolean", description: "Only indoor courts. Optional." },
        sport: { type: "string", enum: ClubStore.sports(), description: "Only courts for this sport. Optional." },
      },
    };
  }

  static findFreeSlotsAction() {
    return {
      name: "find_free_slots",
      description: "List free start times, with prices in EUR, for each court on one day, optionally inside a time window. Also shows them on the page. Changes no booking. Returns ok false with a reason for a closed or out-of-range day.",
      effect: "read",
      inputSchema: SiteActions.slotSchema(),
      execute: (args) => App.page.findFreeSlots(args),
    };
  }

  static holdCourtAction() {
    return {
      name: "hold_court",
      description: "Call it only when the visitor asks to hold a specific free slot from website_find_free_slots in this turn. Holds one court for the visitor, paid at the desk. Needs the name for the court sheet: ask the visitor for it. The browser asks the visitor to confirm. Pass the price the visitor saw; the club refuses if it changed or the slot was taken. Returns the hold code.",
      effect: "irreversible",
      inputSchema: {
        type: "object",
        additionalProperties: false,
        required: ["courtId", "date", "start", "durationMinutes", "expectedPrice", "name"],
        properties: {
          courtId: { type: "string", enum: ClubStore.courtIds(), description: "Court id from website_find_free_slots." },
          date: { type: "string", format: "date", description: "Day, YYYY-MM-DD." },
          start: { type: "string", minLength: 5, maxLength: 5, description: "Start time from website_find_free_slots." },
          durationMinutes: { type: "integer", enum: ClubStore.DURATIONS, description: "Length in minutes, as searched." },
          expectedPrice: { type: "number", minimum: 0, description: "The price shown for that slot, in EUR." },
          name: { type: "string", minLength: 1, maxLength: 80, description: "The name the visitor gave for the court sheet." },
        },
      },
      execute: (args) => App.page.holdCourt(args),
    };
  }
}

export const registerActions = SiteActions.registerActions;
