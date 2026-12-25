// A small ZIP writer: UTF-8 names, deflated when the browser can.
const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
export function crc32(bytes) { let c = 0xffffffff; for (const b of bytes) c = TABLE[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; }

async function deflate(bytes) {
  if (typeof CompressionStream === "undefined") return null;
  try { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(new CompressionStream("deflate-raw"))).arrayBuffer()); } catch { return null; }
}

/** files: iterable of [path, text]. Returns the archive's bytes. */
export async function zip(files, now = new Date()) {
  const encode = new TextEncoder(), parts = [], central = [];
  const time = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1);
  const date = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  let offset = 0, count = 0;
  for (const [path, text] of files) {
    const name = encode.encode(path), raw = encode.encode(text), packed = await deflate(raw);
    const small = packed && packed.length < raw.length, body = small ? packed : raw;
    const head = (sig, size) => { const b = new Uint8Array(size), v = new DataView(b.buffer); v.setUint32(0, sig, true); return [b, v]; };
    const common = (v, at) => { v.setUint16(at, 20, true); v.setUint16(at + 2, 0x800, true); v.setUint16(at + 4, small ? 8 : 0, true); v.setUint16(at + 6, time, true); v.setUint16(at + 8, date, true); v.setUint32(at + 10, crc32(raw), true); v.setUint32(at + 14, body.length, true); v.setUint32(at + 18, raw.length, true); v.setUint16(at + 22, name.length, true); };
    const [local, lv] = head(0x04034b50, 30); common(lv, 4);
    const [entry, ev] = head(0x02014b50, 46); ev.setUint16(4, 20, true); common(ev, 6); ev.setUint32(42, offset, true);
    parts.push(local, name, body); central.push(entry, name);
    offset += 30 + name.length + body.length; count++;
  }
  const size = central.reduce((n, p) => n + p.length, 0);
  const end = new Uint8Array(22), v = new DataView(end.buffer);
  v.setUint32(0, 0x06054b50, true); v.setUint16(8, count, true); v.setUint16(10, count, true); v.setUint32(12, size, true); v.setUint32(16, offset, true);
  const all = [...parts, ...central, end], out = new Uint8Array(offset + size + 22);
  let at = 0; for (const p of all) { out.set(p, at); at += p.length; }
  return out;
}
