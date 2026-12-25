# {{NAME}}

This folder is your club's website, made with the Court Hopper club kit. It has a page where people find and hold a court, an assistant on that page, and an agent that other sites can ask for free courts.

## Put it online

It's a plain website: any web host works, and there is nothing to install. The address must start with https.

- **Your own site:** upload this folder, so the page is at, for example, `https://your-club.example/courts/`.
- **GitHub Pages (free):** make a repository, upload the files in this folder, and turn on Pages in its settings. Keep the empty file `.nojekyll`.

The host must let other sites read `agent-manifest.json` and the other `.json` files (the header `Access-Control-Allow-Origin: *`). GitHub Pages does this by itself.

Then open Court Hopper, choose "Add your address" and paste it. It shows what it can read.

## Change your facts

Everything is in `js/club-data.js`: courts, opening hours, prices, closed days and your regular bookings. Your page, your assistant and other sites all read this one file, so they always agree.

## How holds reach you

A plain website has no server, so it can't write to your booking system. If you gave a desk email, confirming a hold opens an email to you with the court, the time and the name. Treat it as a request, and add it to `bookings` in `js/club-data.js` so nobody else is offered that court. To connect your own system, change `hold()` and `slotTaken()` in `js/club-store.js`.

## Who may ask for a hold

`bridge/callers.js` lists the sites that may open your hold window. Free times and prices are open to every site, like on your page.

The runtime in `runtime/` is from cognizant-ai-labs/agentic-web (Apache 2.0).
