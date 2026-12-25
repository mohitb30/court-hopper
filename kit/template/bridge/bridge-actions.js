// The reads, and the one write, this club shares with other agent sites.
// Reads return only facts the public page shows (courts, hours, prices, free times),
// so every site may use them. The write (holding a court) is shared only with the
// sites in callers.js, and opens in this club's own window where the visitor confirms.
import { ClubStore } from "../js/club-store.js";
import { WriteWindow } from "./write-window.js";

class BridgeActions {
  static EVERY_SITE = ["*"];
  static PAGE = new URL("../index.html", import.meta.url).href;

  static registerActions(actions) {
    actions.register(BridgeActions.clubInfoAction());
    actions.register(BridgeActions.findFreeSlotsAction());
    actions.register(WriteWindow.definition());
  }

  static clubInfoAction() {
    return {
      name: "get_club_info",
      description: "Read this club's public facts: courts, opening hours, prices, cancellation rules, house rules, what cannot be done online, address, phone, today's date and the link to the club's page. Changes nothing.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => {
        const store = new ClubStore(new Date());
        return { ...store.info(), page: BridgeActions.PAGE, today: ClubStore.isoDate(store.now) };
      },
    };
  }

  static findFreeSlotsAction() {
    return {
      name: "find_free_slots",
      description: "List free start times, with prices in EUR, for each court on one day, optionally inside a time window. Changes nothing. Returns ok false with a reason for a closed or out-of-range day.",
      effect: "read",
      availability: "bridge",
      callerOrigins: BridgeActions.EVERY_SITE,
      inputSchema: {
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
      },
      execute: (args) => ({ ...new ClubStore(new Date()).findFreeSlots(args), page: BridgeActions.PAGE }),
    };
  }
}

export const registerActions = BridgeActions.registerActions;
