# Court Hopper

**Every free court in town. No booking platform in the middle.**

Live: https://mohitb30.github.io/court-hopper/ · Club kit: https://mohitb30.github.io/court-hopper/kit/ · Clubs: https://marrow-point-clubs.github.io/

Small sports clubs either pay a booking platform a cut of every booking or stay invisible to the apps people use. Court Hopper shows a third way on the [Open Agentic Web](https://github.com/cognizant-ai-labs/agentic-web): every club keeps its own website, its own agent network and its own court sheet. Court Hopper's assistant asks each club's agent, in your browser and only after you agree on a consent card, compares free courts and prices, and asks the club you pick to hold a court. The hold opens **in the club's own window**, where you type your name, so neither Court Hopper nor the model ever sees it. Court Hopper keeps no bookings and takes no fee.

## Three things to try

1. **Search with no AI key.** Pick a sport, day and time. The page calls each club's agent bridge directly, ranks the free courts, and shows exactly what was sent and what came back. If the day is full, it looks ahead to the next free one.
2. **Ask the assistant.** Connect a model and say what you want. Two agents work on this side: `court_hopper_assistant` finds and holds courts, and hands questions about a club's rules, hours and cancelling to `club_guide`.
3. **Add a club that isn't on the list.** Paste a club's address. Court Hopper reads its `agent-manifest.json`, checks what its bridge shares, and searches it from then on. Try `https://marrow-point-clubs.github.io/old-mill-squash/`.

## The club kit: a club's own agent site from one form

[The kit](https://mohitb30.github.io/court-hopper/kit/) turns a club's courts, hours, prices and rules into a complete website with its own agent network, bridge, hold window and tests: a ZIP of about 60 static files, made in the browser with nothing uploaded. Put it on any free static host and every agent on the Open Agentic Web can read the club's free times. Old Mill Squash was made with it. The same generator runs from the command line: `node tools/make-club.mjs my-club.json out/`.

## Four sites, two origins

| Site | Origin | Network | Shares with other sites |
|---|---|---|---|
| Court Hopper | `mohitb30.github.io` | `court_hopper` | nothing (it is the caller) |
| Harbour Padel Club | `marrow-point-clubs.github.io` | `harbour_padel` | `get_club_info`, `find_free_slots` (every site); `request_hold` (Court Hopper only, confirmed in the club's window) |
| Ridge Tennis & Padel | `marrow-point-clubs.github.io` | `ridge_tennis` | same as Harbour Padel |
| Old Mill Squash (made with the kit) | `marrow-point-clubs.github.io` | `old_mill_squash` | same as Harbour Padel; Court Hopper doesn't know it until you add it |

- **Consent:** Court Hopper lists the club origin in `allowed_peers`; the runtime still shows a card before each club is contacted.
- **Reads:** the clubs share only facts their public page shows (courts, hours, prices, free times), so `callerOrigins` is `["*"]`.
- **Write:** `request_hold` is `irreversible`, `confirmsInWindow`, and limited to `https://mohitb30.github.io`. It never takes the visitor's name; the club's window asks for it and returns only the hold code.
- **Same rules everywhere:** the page's buttons, the page's assistant and the bridge all call one `ClubStore`, so a slot the page shows as taken is taken for every agent.
- **Any club can join:** share `find_free_slots` and `request_hold`, and a visitor can add the club by its address. No change to Court Hopper is needed. To give the assistant a club too, add it to `js/clubs.js` and the HOCON.

## Run it locally

```bash
node scripts/serve_site.mjs court-hopper --port 8080 --open-as 127.0.0.1
node scripts/serve_site.mjs harbour-padel --port 8081 --open-as localhost
node scripts/serve_site.mjs ridge-tennis --port 8083 --open-as localhost
```
(`serve_site.mjs` comes with the challenge's agentify-website skill.) Open http://127.0.0.1:8080, open the assistant's settings, and connect a model: **Connect with OpenRouter** works with the free `google/gemma-4-31b-it:free` model. Club tests: `node --test "tests/*.test.mjs"` in each club folder and here.

## Privacy and limits

- Your messages and the page data go to the LLM provider you choose. The no-key search sends nothing to any AI provider. Clubs you add are remembered in your own browser only.
- Clubs, prices and courts are made up (Marrow Point is the made-up town of the challenge's examples). Holds are saved in your browser by the club's site, without your name, and can be given back there. No payment is taken.
- Not online: payments, lessons, memberships, recurring bookings. The assistants say so and point to the club's desk.

Built by Mohit Babel with Claude (Anthropic) as an AI coding assistant, on the open-source runtime from [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web) (Apache 2.0, in `runtime/`). MIT licence for the rest.
