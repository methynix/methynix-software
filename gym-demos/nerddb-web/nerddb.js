// Thin wrapper around the compiled engine. Works in the browser and in Node.
const HEADER = 13;
const enc = new TextEncoder();
const dec = new TextDecoder();

export const ERR = { "-1": "not found", "-2": "checksum mismatch (the record is corrupt)", "-3": "key or value too large", "-4": "the log is full (try compact)", "-5": "the index is full" };

export async function loadEngine(source) {
  const imports = {};
  let instance;
  if (typeof source === "string" && typeof WebAssembly.instantiateStreaming === "function") {
    try {
      ({ instance } = await WebAssembly.instantiateStreaming(fetch(source), imports));
    } catch {
      /* wrong MIME type or no streaming: fall back to bytes */
    }
  }
  if (!instance) {
    const bytes = typeof source === "string" ? await (await fetch(source)).arrayBuffer() : source;
    ({ instance } = await WebAssembly.instantiate(bytes, imports));
  }
  return new NerdDB(instance.exports);
}

export class NerdDB {
  constructor(x) {
    this.x = x;
  }
  get mem() {
    return new Uint8Array(this.x.memory.buffer);
  }
  #putKeyValue(key, value = "") {
    const k = enc.encode(key), v = enc.encode(value);
    if (k.length + v.length > 4096) return null;
    this.mem.set(k, this.x.ndb_in_ptr());
    this.mem.set(v, this.x.ndb_in_ptr() + k.length);
    return [k.length, v.length];
  }
  reset() { this.x.ndb_reset(); }
  set(key, value) {
    const kv = this.#putKeyValue(key, value);
    return kv ? this.x.ndb_set(kv[0], kv[1]) : -3;
  }
  get(key) {
    const kv = this.#putKeyValue(key);
    if (!kv) return { error: -3 };
    const n = this.x.ndb_get(kv[0]);
    if (n < 0) return { error: n };
    return { value: dec.decode(this.mem.slice(this.x.ndb_out_ptr(), this.x.ndb_out_ptr() + n)) };
  }
  del(key) {
    const kv = this.#putKeyValue(key);
    return kv ? this.x.ndb_del(kv[0]) : -3;
  }
  compact() { return this.x.ndb_compact(); }
  recover() { return this.x.ndb_recover(); }
  // Adopt the bytes of a real data.ndb file and replay it. Returns records replayed.
  load(bytes) {
    if (bytes.length > this.capacity) return -3;
    this.mem.set(bytes, this.x.ndb_log_ptr());
    return this.x.ndb_load(bytes.length);
  }
  corrupt(offset) { return this.x.ndb_corrupt(offset); }
  get liveKeys() { return this.x.ndb_live(); }
  get length() { return this.x.ndb_log_len(); }
  get capacity() { return this.x.ndb_log_cap(); }
  bytes() { return this.mem.slice(this.x.ndb_log_ptr(), this.x.ndb_log_ptr() + this.length); }

  // Decode the log for display. Checks every checksum the way the engine does.
  records() {
    const b = this.bytes();
    const dv = new DataView(b.buffer, b.byteOffset, b.byteLength);
    const out = [];
    let off = 0;
    while (off + HEADER <= b.length) {
      const klen = dv.getUint32(off + 5, true), vlen = dv.getUint32(off + 9, true);
      const size = HEADER + klen + vlen;
      if (klen > 64 || vlen > 1024 || off + size > b.length) {
        out.push({ off, size: b.length - off, broken: true, why: "length fields are damaged" });
        break;
      }
      const stored = dv.getUint32(off, true);
      const ok = crc32(b.subarray(off + 4, off + size)) === stored;
      out.push({
        off, size, ok, stored, flags: b[off + 4], klen, vlen,
        key: dec.decode(b.subarray(off + HEADER, off + HEADER + klen)),
        value: dec.decode(b.subarray(off + HEADER + klen, off + size)),
        bytes: b.subarray(off, off + size),
      });
      off += size;
    }
    return out;
  }
}

export function crc32(data) {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc ^= data[i];
    for (let b = 0; b < 8; b++) crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
  }
  return (~crc) >>> 0;
}
