// Make a club's site from a facts file, the same way the kit page does:
//   node tools/make-club.mjs facts.json out/
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { makeClub, problems } from "../kit/make-club.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const [factsFile, out] = process.argv.slice(2);
if (!factsFile || !out) { console.error("Usage: node tools/make-club.mjs facts.json out/"); process.exit(2); }
const facts = JSON.parse(await readFile(factsFile, "utf8"));
const found = problems(facts);
if (Object.keys(found).length) { console.error(found); process.exit(1); }
const made = await makeClub(facts, (path) => readFile(join(root, path.startsWith("runtime/") ? path : `kit/${path}`), "utf8"));
for (const [path, text] of made.files) { const file = join(out, made.folder, path); await mkdir(dirname(file), { recursive: true }); await writeFile(file, text); }
console.log(`${made.files.size} files in ${join(out, made.folder)}`);
