# Court Hopper

**Every free court in town. No booking platform in the middle.**

Live: https://mohitb30.github.io/court-hopper/ · Clubs: https://marrow-point-clubs.github.io/harbour-padel/ and https://marrow-point-clubs.github.io/ridge-tennis/

Small sports clubs either pay a booking platform a cut of every booking or stay invisible to the apps people use. Court Hopper shows a third way on the [Open Agentic Web](https://github.com/cognizant-ai-labs/agentic-web): every club keeps its own website, its own agent network and its own court sheet. Court Hopper's assistant asks each club's agent, in your browser and only after you agree on a consent card, compares free courts and prices, and asks the club you pick to hold a court. The hold opens **in the club's own window**, where you type your name, so neither Court Hopper nor the model ever sees it. Court Hopper keeps no bookings and takes no fee.

## Three sites, two origins

| Site | Origin | Network | Shares with other sites |
|---|---|---|---|
| Court Hopper | `mohitb30.github.io` | `court_hopper` | nothing (it is the caller) |
| Harbour Padel Club | `marrow-point-clubs.github.io` | `harbour_padel` | `get_club_info`, `find_free_slots` (every site); `request_hold` (Court Hopper only, confirmed in the club's window) |
| Ridge Tennis & Padel | `marrow-point-clubs.github.io` | `ridge_tennis` | same as Harbour Padel |

- **Consent:** Court Hopper lists the club origin in `allowed_peers`; the runtime still shows a card before each club is contacted.
- **Reads:** the clubs share only facts their public page shows (courts, hours, prices, free times), so `callerOrigins` is `["*"]`.
- **Write:** `request_hold` is `irreversible`, `confirmsInWindow`, and limited to `https://mohitb30.github.io`. It never takes the visitor's name; the club's window asks for it and returns only the hold code.
- **Same rules everywhere:** the page's buttons, the page's assistant and the bridge all call one `ClubStore`, so a slot the page shows as taken is taken for every agent.
- **Any club can join:** publish a network that shares `find_free_slots` and `request_hold`, add it to `js/clubs.js` and the HOCON.

## Run it locally

```bash
node scripts/serve_site.mjs court-hopper --port 8080 --open-as 127.0.0.1
node scripts/serve_site.mjs harbour-padel --port 8081 --open-as localhost
node scripts/serve_site.mjs ridge-tennis --port 8083 --open-as localhost
```
(`serve_site.mjs` comes with the challenge's agentify-website skill.) Open http://127.0.0.1:8080, open the assistant's settings, and connect a model: **Connect with OpenRouter** works with the free `google/gemma-4-31b-it:free` model. Club tests: `node --test "tests/*.test.mjs"` in each club folder.

## Privacy and limits

- Your messages and the page data go to the LLM provider you choose. Nothing is stored by Court Hopper.
- Clubs, prices and courts are made up (Marrow Point is the made-up town of the challenge's examples). Holds live in the club's browser tab only; no payment is taken.
- Not online: payments, lessons, memberships, recurring bookings. The assistants say so and point to the club's desk.

Built by Mohit Babel with Claude (Anthropic) as an AI coding assistant, on the open-source runtime from [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web) (Apache 2.0, in `runtime/`). MIT licence for the rest.
