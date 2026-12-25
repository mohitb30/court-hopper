// Turns a club's facts into its finished website: the page, the agent network and the bridge
// other sites may ask. Pure functions, used by the kit page and by tools/make-club.mjs.

/** The template's files, relative to kit/template/. The runtime's files come from ../runtime/. */
export const TEMPLATE = [
  "index.html", "styles.css", "site.js", "site-actions.js", "favicon.svg", "links.json", "agent-manifest.json", "agent-mcp.json",
  "network.json", "README.md", "js/app.js", "js/club-store.js", "bridge/action-bridge.html", "bridge/agent-manifest.json",
  "bridge/bridge-actions.js", "bridge/write-window.js", ".well-known/nsdeploy.json", ".well-known/nsdeploy-agent.json",
];
export const RUNTIME = [
  "LICENSE.txt", "README.md", "action-bridge.js", "action-transport.js", "actions.js", "byok.js", "cruse-render.js", "cruse.js", "discovered-actions.js",
  "engine.js", "enter-key.js", "execution-stream.js", "form-actions.js", "generated/agent-runner.bundle.js", "generated/graph.gen.mjs", "generated/sly_data.gen.mjs",
  "generated/validation.gen.mjs", "hocon.js", "in-use-line.js", "index.js", "kernel.js", "langchain-runner.mjs", "llm.js", "mcp.js", "model.js", "openrouter-connect.js",
  "otari-connect.js", "provider-error.js", "provider-http-error.js", "remote.js", "runner.js", "sandbox-worker.js", "sandbox.js", "trace.js", "trusted-types.js",
  "turn-control.js", "turn-status.js", "ui.js", "web-crypto.js",
];
const TIME = /^([01]\d|2[0-3]):(00|30)$/;

export const slug = (name) => {
  const s = String(name).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 40).replace(/_+$/, "");
  return /^[a-z]/.test(s) ? s : `club_${s}`.replace(/_+$/, "");
};
const prefix = (name) => {
  const words = String(name).normalize("NFKD").replace(/[^A-Za-z ]/g, "").toUpperCase().split(/\s+/).filter(Boolean);
  const initials = words.map((w) => w[0]).join("");
  return (initials.length >= 3 ? initials : words.join("") + "CLB").slice(0, 3);
};
const list = (names) => names.length > 1 ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}` : names[0];

function shade(hex, f) {
  const n = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `#${n.map((v) => Math.round(f > 0 ? v + (255 - v) * f : v * (1 + f)).toString(16).padStart(2, "0")).join("")}`;
}
/** Contrast of white text on this color. */
export function contrast(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; });
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
}

/** Problems a club can fix, by field. Empty when the facts make a working site. */
export function problems(f) {
  const out = {};
  if (!f.name?.trim()) out.name = "Give the club's name.";
  if (!f.town?.trim()) out.town = "Give the town.";
  if (!f.courts?.length) out.courts = "Add at least one court.";
  else if (f.courts.some((c) => !c.name?.trim() || !c.sport?.trim())) out.courts = "Give every court a name and a sport.";
  for (const [key, label] of [["weekday", "Monday to Friday"], ["weekend", "Weekend"]]) {
    const o = f.opening?.[key];
    if (!o || !TIME.test(o.open) || !TIME.test(o.close) || o.open >= o.close) out[key] = `${label}: opening must be before closing, on the hour or half hour.`;
  }
  const p = f.prices || {};
  for (const key of ["offPeakPerHour", "peakPerHour", "indoorSurchargePerHour"]) if (!(Number.isFinite(p[key]) && p[key] >= 0 && p[key] < 10000)) out[key] = "Give a price of 0 or more.";
  if (!TIME.test(p.peakFrom || "")) out.peakFrom = "Give a time on the hour or half hour.";
  if (!/^[A-Z]{3}$/.test(p.currency || "")) out.currency = "Use a three-letter code such as EUR.";
  if (!/^#[0-9a-f]{6}$/i.test(f.color || "")) out.color = "Pick a color.";
  else if (contrast(f.color) < 4.5) out.color = "White text is hard to read on this color. Pick a darker one.";
  if (f.deskEmail && !/^[^\s@"<>?&]+@[^\s@"<>?&]+\.[^\s@"<>?&]+$/.test(f.deskEmail)) out.deskEmail = "That doesn't look like an email address.";
  for (const b of f.bookings || []) if (!TIME.test(b.from) || !TIME.test(b.to) || b.from >= b.to) out.bookings = "Each regular booking needs a start before its end, on the hour or half hour.";
  for (const o of f.callers || []) { try { if (new URL(o).origin !== o) throw 0; } catch { out.callers = "Give each site as https://name, with nothing after it."; } }
  return out;
}

/** The club's facts in the shape js/club-store.js reads. */
export function clubData(f) {
  const count = {};
  const courts = f.courts.map((c) => {
    const sport = c.sport.trim().toLowerCase(), letter = sport.replace(/[^a-z]/g, "")[0] || "c";
    count[letter] = (count[letter] || 0) + 1;
    return { id: `${letter}${count[letter]}`, name: c.name.trim(), sport, indoor: !!c.indoor, surface: (c.surface || "").trim() || "not stated", floodlit: true };
  });
  const sports = [...new Set(courts.map((c) => c.sport))];
  return {
    name: f.name.trim(), codePrefix: prefix(f.name), sport: list(sports), town: f.town.trim(), address: (f.address || "").trim() || f.town.trim(), phone: (f.phone || "").trim() || "not given",
    page: "", seed: slug(f.name), busyPercent: f.busyPercent || 0, deskEmail: (f.deskEmail || "").trim(),
    bookings: (f.bookings || []).map((b) => ({ ...(b.date ? { date: b.date } : { weekday: Number(b.weekday) }), ...(Number.isInteger(b.court) && courts[b.court] ? { courtId: courts[b.court].id } : {}), from: b.from, to: b.to })),
    opening: f.opening, closedDates: f.closedDates || [], courts, prices: f.prices,
    cancellation: (f.cancellation || "").trim() || "Ask at the desk.", rules: (f.rules || []).filter(Boolean),
    cannot: ["online payment", "memberships", "coaching or lessons", "recurring weekly bookings"],
  };
}

/**
 * Make every file of the club's site.
 *
 * :param f: The club's facts, already checked with problems().
 * :param read: async (path) => text, for paths in template/ and runtime/.
 * :return: {folder, network, files: Map of path to text}.
 */
export async function makeClub(f, read) {
  // Braces mean something in the network file and in the template, so names can't hold any.
  f = JSON.parse(JSON.stringify(f).replace(/"((?:[^"\\]|\\.)*)"/g, (all) => all.replace(/[{}]/g, "")));
  const data = clubData(f), net = slug(f.name), color = f.color.toLowerCase();
  const words = {
    "{{NAME}}": data.name, "{{TOWN}}": data.town, "{{SPORT}}": data.sport, "{{NET}}": net, "{{FRONT}}": `${net}_assistant`,
    "{{COLOR}}": color, "{{DARK}}": shade(color, -0.28), "{{CHIP}}": shade(color, 0.9), "{{TAG}}": f.tag || data.town,
    "{{FOOT}}": f.foot || (data.deskEmail ? "A hold opens an email to our desk. It counts once we have it. You pay at the desk." : "Holds are kept in this browser only. Call the desk to confirm. You pay at the desk."),
  };
  const escape = { json: (s) => JSON.stringify(s).slice(1, -1), html: (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;"), md: (s) => s };
  escape.svg = escape.html;
  const files = new Map();
  for (const path of TEMPLATE) {
    const text = await read(`template/${path}`), kind = path.split(".").pop();
    const fill = text.replace(/\{\{[A-Z]+\}\}/g, (key) => { if (!(key in words)) throw new Error(`${path}: unknown word ${key}`); return (escape[kind] || ((s) => s))(words[key]); });
    files.set(path === "network.json" ? `${net}.network.json` : path, fill);
  }
  files.set("js/club-data.js", `// ${data.name.replace(/[\r\n]/g, " ")}: the facts the page, the assistant and other sites all read. Edit them here.\n// bookings: {weekday: 0 (Sunday) to 6, or date: "2027-01-31", from: "18:00", to: "20:00", courtId: optional}\nexport const CLUB = ${JSON.stringify(data, null, 2).replace(/</g, "\\u003c")};\n`);
  files.set("bridge/callers.js", `// The sites whose visitors may ask this club to hold a court (exact origins, never "*").\nexport const CALLERS = ${JSON.stringify(f.callers || [], null, 2)};\n`);
  files.set(".nojekyll", "");
  for (const path of RUNTIME) files.set(`runtime/${path}`, await read(`runtime/${path}`));
  return { folder: net.replace(/_/g, "-"), network: net, files };
}
