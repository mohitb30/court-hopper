import { makeClub, problems, clubData, contrast } from "./make-club.js";
import { zip } from "./zip.js";

const form = document.querySelector("#kit"), $ = (s) => document.querySelector(s);
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const el = (tag, props = {}, ...kids) => { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; };
const field = (label, node) => el("label", {}, label, node);
let dirty = false;

function removeButton(row, what) {
  const b = el("button", { type: "button", className: "remove", textContent: "Remove" });
  b.setAttribute("aria-label", `Remove this ${what}`);
  b.addEventListener("click", () => { const next = row.nextElementSibling || row.previousElementSibling; row.remove(); redraw(); (next?.querySelector("input,select") || $(`#add-${what}`)).focus(); });
  return b;
}
function addCourt(c = {}) {
  const row = el("div", { className: "line court" });
  const sport = el("input", { name: "courtSport", value: c.sport || $("#courts [name=courtSport]")?.value || "", maxLength: 30 });
  sport.setAttribute("list", "sports");
  const inside = el("input", { type: "checkbox", name: "courtIndoor", checked: !!c.indoor });
  row.append(field("Court", el("input", { name: "courtName", value: c.name || "", maxLength: 60, placeholder: `Court ${$("#courts").children.length + 1}` })), field("Sport", sport), el("label", { className: "tick" }, inside, "Indoor"), removeButton(row, "court"));
  $("#courts").append(row); redraw(); return row;
}
function addBooking(b = {}) {
  const row = el("div", { className: "line book" });
  const day = el("select", { name: "bookDay" }, ...[1, 2, 3, 4, 5, 6, 0].map((d) => el("option", { value: d, textContent: `Every ${DAYS[d]}` })));
  day.value = String(b.weekday ?? 1);
  row.append(field("Day", day), field("Court", el("select", { name: "bookCourt" })), field("From", el("input", { type: "time", step: 1800, name: "bookFrom", value: b.from || "18:00" })), field("To", el("input", { type: "time", step: 1800, name: "bookTo", value: b.to || "20:00" })), removeButton(row, "booking"));
  $("#bookings").append(row); redraw();
  if (b.court !== undefined) row.querySelector("[name=bookCourt]").value = String(b.court);
  return row;
}
function redraw() {
  const names = [...document.querySelectorAll("[name=courtName]")].map((i, n) => i.value.trim() || `Court ${n + 1}`);
  for (const s of document.querySelectorAll("[name=bookCourt]")) {
    const had = s.value;
    s.replaceChildren(el("option", { value: "", textContent: "All courts" }), ...names.map((n, i) => el("option", { value: i, textContent: n })));
    if ([...s.options].some((o) => o.value === had)) s.value = had;
  }
  const color = form.color.value, p = $("#preview");
  p.style.background = color; p.children[0].textContent = form.name.value || "Your club"; p.children[1].textContent = contrast(color) < 4.5 ? "too light for white text" : form.town.value;
}

function facts() {
  const number = (n) => form[n].value === "" ? NaN : Number(form[n].value);
  const rows = (sel, f) => [...document.querySelectorAll(sel)].map(f);
  return {
    name: form.elements.name.value, town: form.town.value, address: form.address.value, phone: form.phone.value, deskEmail: form.deskEmail.value.trim(), color: form.color.value,
    courts: rows(".court", (r, i) => ({ name: r.querySelector("[name=courtName]").value.trim() || `Court ${i + 1}`, sport: r.querySelector("[name=courtSport]").value, indoor: r.querySelector("[name=courtIndoor]").checked })),
    opening: { weekday: { open: form.wdOpen.value, close: form.wdClose.value }, weekend: { open: form.weOpen.value, close: form.weClose.value } },
    prices: { currency: form.currency.value, offPeakPerHour: number("offPeakPerHour"), peakPerHour: number("peakPerHour"), peakFrom: form.peakFrom.value, weekendIsPeak: form.weekendIsPeak.checked, indoorSurchargePerHour: number("indoorSurchargePerHour") },
    cancellation: form.cancellation.value, rules: form.rules.value.split("\n").map((s) => s.trim()).filter(Boolean),
    closedDates: form.closedDates.value.split(/[\s,;]+/).filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)),
    bookings: rows(".book", (r) => { const c = r.querySelector("[name=bookCourt]").value; return { weekday: Number(r.querySelector("[name=bookDay]").value), from: r.querySelector("[name=bookFrom]").value, to: r.querySelector("[name=bookTo]").value, ...(c === "" ? {} : { court: Number(c) }) }; }),
    callers: form.hopper.checked ? [location.origin] : [],
  };
}

const INPUTS = { weekday: "wdOpen", weekend: "weOpen" };
function show(found) {
  for (const e of document.querySelectorAll("[data-for],.err.made")) e.classList.contains("made") ? e.remove() : (e.textContent = "");
  for (const i of form.querySelectorAll("[aria-invalid]")) i.removeAttribute("aria-invalid");
  let first = null;
  for (const [key, text] of Object.entries(found)) {
    const input = form.elements[INPUTS[key] || key], slot = document.querySelector(`[data-for=${key}]`);
    if (slot) slot.textContent = text;
    if (input?.setAttribute) { input.setAttribute("aria-invalid", "true"); first ||= input; if (!slot) input.closest("label").append(el("span", { className: "err made", textContent: text })); }
    else first ||= $("#courts input") || $("#add-court");
  }
  const n = Object.keys(found).length;
  $("#summary").textContent = n ? `${n === 1 ? "One thing needs" : `${n} things need`} fixing before the site can be made.` : "";
  first?.focus();
}

form.addEventListener("input", () => { dirty = true; redraw(); });
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = facts(), found = problems(f);
  show(found);
  if (Object.keys(found).length) return;
  const button = form.querySelector("[type=submit]"); button.disabled = true; button.textContent = "Making your site…";
  try {
    const read = async (path) => { const r = await fetch(path.startsWith("runtime/") ? `../${path}` : path); if (!r.ok) throw new Error(`${path} didn't load (${r.status}).`); return r.text(); };
    const made = await makeClub(f, read);
    const bytes = await zip([...made.files].map(([p, t]) => [`${made.folder}/${p}`, t]));
    const url = URL.createObjectURL(new Blob([bytes], { type: "application/zip" }));
    const a = el("a", { href: url, download: `${made.folder}.zip` }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    $("#done-title").textContent = `${f.name.trim()}'s site is ready`;
    $("#file-count").textContent = made.files.size;
    $("#files").replaceChildren(...[...made.files.keys()].filter((p) => !p.startsWith("runtime/")).map((p) => el("li", { textContent: p })), el("li", { textContent: "runtime/ (runs the agent in the browser)" }));
    const { page, seed, busyPercent, codePrefix, ...open } = clubData(f);
    $("#facts").textContent = JSON.stringify(open, null, 2);
    $("#done").hidden = false; $("#done").focus(); $("#done").scrollIntoView({ block: "start" }); dirty = false;
  } catch (error) { $("#summary").textContent = `The site couldn't be made: ${error.message}`; }
  finally { button.disabled = false; button.textContent = "Download my club's site"; }
});
$("#add-court").addEventListener("click", () => addCourt().querySelector("input").focus());
$("#add-booking").addEventListener("click", () => addBooking().querySelector("select").focus());
$("#example").addEventListener("click", () => {
  if (dirty && !confirm("Replace what you've typed with the example?")) return;
  $("#courts").replaceChildren(); $("#bookings").replaceChildren();
  const set = { name: "Birch Lane Badminton", town: "Marrow Point", address: "3 Birch Lane", phone: "+00 555 0123", offPeakPerHour: 12, peakPerHour: 16, indoorSurchargePerHour: 0, peakFrom: "17:00", rules: "Non-marking shoes only.\nShuttles are sold at the desk.", color: "#6a2c70" };
  for (const [k, v] of Object.entries(set)) form.elements[k].value = v;
  for (let i = 1; i <= 4; i++) addCourt({ name: `Court ${i}`, sport: "badminton", indoor: true });
  addBooking({ weekday: 2, from: "18:00", to: "20:00" }); addBooking({ weekday: 4, from: "19:00", to: "21:00", court: 0 });
  dirty = false; redraw();
});
document.body.append(el("datalist", { id: "sports" }, ...["padel", "tennis", "squash", "badminton", "pickleball", "table tennis", "volleyball"].map((s) => el("option", { value: s }))));
addCourt(); addCourt(); redraw();
