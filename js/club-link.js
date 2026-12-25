// Talks to one club's site without a language model, over the same published files and the
// same bridge an assistant uses: agent-manifest.json names the bridge, and the bridge says
// which actions this origin may call. Nothing here is special to Court Hopper's own clubs.
import { ActionBridgeClient, sameOriginAsset } from "../runtime/action-transport.js";

const PROTOCOL = "nsdeploy-actions-v1";
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/;

/** The club's own window. The visitor's click opens it, so the browser doesn't block it. */
class ClubWindow extends ActionBridgeClient {
  constructor(url, brand, popup) { super(url, brand); this.popup = popup; }

  connect() {
    const origin = new URL(this.url).origin;
    return new Promise((resolve, reject) => {
      const stop = (error) => { clearTimeout(timer); clearInterval(watch); window.removeEventListener("message", receive); if (error) reject(error); };
      const timer = setTimeout(() => stop(new Error("The club's window didn't answer. Nothing was sent.")), 30000);
      const watch = setInterval(() => { if (this.popup.closed) stop(new Error("The club's window was closed. Nothing was sent.")); }, 400);
      const receive = (event) => {
        if (event.source !== this.popup || event.origin !== origin || event.data?.protocol !== PROTOCOL || event.data?.type !== "ready") return;
        const channel = new MessageChannel();
        this.port = channel.port1;
        this.port.onmessage = ({ data }) => {
          const waiting = this.pending.get(data?.id);
          if (!waiting) return;
          this.pending.delete(data.id); clearTimeout(waiting.timer);
          data.ok ? waiting.resolve(data.value) : waiting.reject(new Error(data.error));
        };
        this.popup.postMessage({ protocol: PROTOCOL, type: "connect" }, origin, [channel.port2]);
        stop(); resolve();
        this.closeWatch = setInterval(() => { if (this.popup.closed) this.dispose(); }, 400);
      };
      window.addEventListener("message", receive);
    });
  }
}

export class ClubLink {
  constructor(facts) { Object.assign(this, facts); this.client = null; this.actions = null; }

  /** "example.org/club", ".../index.html" and a network address all lead to the club's folder. */
  static folders(address) {
    let text = String(address || "").trim();
    if (!text) throw new Error("Type the club's web address.");
    if (!/^[a-z]+:\/\//i.test(text)) text = `https://${text}`;
    let url;
    try { url = new URL(text); } catch { throw new Error("That doesn't look like a web address."); }
    if (url.protocol !== "https:" && !(url.protocol === "http:" && LOCAL.test(url.hostname))) throw new Error("The address must start with https://.");
    if (url.username || url.password) throw new Error("Leave the user name and password out of the address.");
    const path = url.pathname.replace(/[^/]*\.[^/]*$/, "");
    const here = `${url.origin}${path.endsWith("/") ? path : `${path}/`}`;
    const parent = new URL("..", here).href;
    return parent === here ? [here] : [here, parent];
  }

  /** Read a club's manifest. Throws a sentence a visitor can act on. */
  static async open(address) {
    const folders = ClubLink.folders(address);
    let manifest = null, base = "";
    for (const folder of folders) {
      try {
        const response = await fetch(`${folder}agent-manifest.json`, { credentials: "omit", cache: "no-cache" });
        if (!response.ok) continue;
        const data = await response.json();
        if (Array.isArray(data?.networks) && data.networks.length) { manifest = data; base = folder; break; }
      } catch { /* try the next folder */ }
    }
    if (!manifest) throw new Error("No agent-manifest.json there that other sites may read.");
    if (manifest.actions?.version !== 1 || typeof manifest.actions.bridge !== "string") throw new Error("That site has an agent, but it doesn't share any actions with other sites.");
    return new ClubLink({
      base, origin: new URL(base).origin, host: new URL(base).host,
      brand: String(manifest.brand || manifest.networks[0].name).replace(/ Assistant$/, "").slice(0, 80),
      network: `${base}${manifest.networks[0].name}`,
      bridge: sameOriginAsset(base, manifest.actions.bridge),
    });
  }

  async connect() {
    if (this.client?.port) return;
    this.client = new ActionBridgeClient(this.bridge, this.brand);
    await this.client.connect();
    this.actions = await this.client.request("catalog");
    if (!Array.isArray(this.actions)) throw new Error("The club's bridge answered in a way we don't understand.");
  }

  /** Does the club share this action with our origin? */
  shares(name) { return !!this.actions?.some((a) => a.name === name); }

  /** Only what the action's own schema accepts, so an older club still answers. */
  accepted(name, args) {
    const known = this.actions.find((a) => a.name === name)?.inputSchema?.properties || {};
    return Object.fromEntries(Object.entries(args).filter(([key, value]) => {
      if (value === undefined || !Object.hasOwn(known, key)) return false;
      return !known[key].enum || known[key].enum.includes(value);
    }));
  }

  async read(name, args = {}) {
    await this.connect();
    if (!this.shares(name)) throw new Error(`${this.brand} doesn't share ${name}.`);
    const sent = this.accepted(name, args);
    const started = performance.now();
    const value = await this.client.request("execute", { name, args: sent, requestId: crypto.randomUUID(), slyData: {} });
    return { value, sent, ms: Math.round(performance.now() - started) };
  }

  /** Call this straight from a click: it opens the club's window first. */
  hold(args) {
    const popup = window.open(this.bridge, "_blank", "popup,width=560,height=700");
    if (!popup) return Promise.reject(new Error("Your browser blocked the club's window. Allow pop-ups for this page and try again."));
    const client = new ClubWindow(this.bridge, this.brand, popup);
    return (async () => {
      try {
        await client.connect();
        return await client.request("execute", { name: "request_hold", args, requestId: crypto.randomUUID(), slyData: {} });
      } catch (error) {
        if (/outcome unknown/.test(error.message)) return { ok: false, closed: true, reason: `You closed ${this.brand}'s window before confirming. If you did confirm, the club's own page shows the hold.` };
        throw error;
      } finally { setTimeout(() => client.dispose(), 1800); }
    })();
  }
}
