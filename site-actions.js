import { App } from "./js/app.js";

/** Court Hopper's one page action: the list of clubs it asks, with their links, and today's date. */
class SiteActions {
  static registerActions(actions) {
    actions.register({
      name: "get_hopper_info",
      description: "Read today's date and weekday and the clubs Court Hopper asks, with their sports, a note and the link to each club's own page. Changes nothing.",
      effect: "read",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      execute: () => App.page.getState(),
    });
  }
}
export const registerActions = SiteActions.registerActions;
