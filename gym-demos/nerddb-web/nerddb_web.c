/*
 * NerdDB in the browser.
 *
 * The same engine as github.com/methynix/nerddb, compiled to WebAssembly:
 * an append-only log of checksummed records, a hash index in memory,
 * tombstones for deletes, replay on recovery and compaction.
 *
 * The one difference: the log lives in a byte buffer instead of a file, so
 * there is no fsync() and nothing survives a page reload.
 *
 * Freestanding C: no libc, no allocator, no I/O. The page talks to it by
 * calling the exported functions and reading the buffers in wasm memory.
 */
#include <stdint.h>
#include <stddef.h>

#define EXPORT(n) __attribute__((export_name(n)))

#define FLAG_LIVE      0x00
#define FLAG_TOMBSTONE 0x01
#define HEADER_SIZE    13              /* crc(4) flags(1) key_size(4) val_size(4) */

#define LOG_CAP        (32 * 1024)
#define IO_CAP         (4 * 1024)
#define MAX_KEY        64
#define MAX_VAL        1024
#define SLOTS          256             /* power of two */

/* Result codes shared with the page. */
#define OK              0
#define ERR_NOT_FOUND  -1
#define ERR_CORRUPT    -2
#define ERR_TOO_BIG    -3
#define ERR_LOG_FULL   -4
#define ERR_INDEX_FULL -5

static uint8_t  logbuf[LOG_CAP];
static uint8_t  spare[LOG_CAP];        /* compaction target */
static uint32_t log_len;
static uint8_t  io_in[IO_CAP];         /* key bytes, then value bytes */
static uint8_t  io_out[IO_CAP];        /* result of a get */

/*
 * Open-addressing hash index: key -> byte offset of its latest live record.
 * Like the real index it keeps its own copy of each key, so a lookup never
 * depends on the log being intact. Damage is caught by the record checksum.
 */
enum { EMPTY = 0, USED = 1, DELETED = 2 };
static struct { uint8_t state; uint32_t offset; uint32_t klen; uint8_t key[MAX_KEY]; } slot[SLOTS];
static uint32_t live_keys;

static void copy(uint8_t *dst, const uint8_t *src, uint32_t n) {
    for (uint32_t i = 0; i < n; i++) dst[i] = src[i];
}

static void put_u32(uint8_t *p, uint32_t v) {
    p[0] = (uint8_t)v; p[1] = (uint8_t)(v >> 8); p[2] = (uint8_t)(v >> 16); p[3] = (uint8_t)(v >> 24);
}
static uint32_t get_u32(const uint8_t *p) {
    return (uint32_t)p[0] | ((uint32_t)p[1] << 8) | ((uint32_t)p[2] << 16) | ((uint32_t)p[3] << 24);
}

/* Standard CRC32, bit by bit, identical to the C version. */
static uint32_t crc32_update(uint32_t crc, const uint8_t *d, uint32_t n) {
    crc = ~crc;
    for (uint32_t i = 0; i < n; i++) {
        crc ^= d[i];
        for (int b = 0; b < 8; b++) crc = (crc >> 1) ^ (0xEDB88320u & (uint32_t)(-(int32_t)(crc & 1)));
    }
    return ~crc;
}

/* FNV-1a, as in the real index. */
static uint32_t hash_key(const uint8_t *k, uint32_t n) {
    uint32_t h = 2166136261u;
    for (uint32_t i = 0; i < n; i++) { h ^= k[i]; h *= 16777619u; }
    return h;
}

static int keys_equal(const uint8_t *a, const uint8_t *b, uint32_t n) {
    for (uint32_t i = 0; i < n; i++) if (a[i] != b[i]) return 0;
    return 1;
}

/* Slot holding `key`, or -1. */
static int index_find(const uint8_t *key, uint32_t klen) {
    uint32_t i = hash_key(key, klen) & (SLOTS - 1);
    for (uint32_t probes = 0; probes < SLOTS; probes++, i = (i + 1) & (SLOTS - 1)) {
        if (slot[i].state == EMPTY) return -1;
        if (slot[i].state == USED && slot[i].klen == klen && keys_equal(slot[i].key, key, klen)) return (int)i;
    }
    return -1;
}

static int index_put(const uint8_t *key, uint32_t klen, uint32_t offset) {
    int found = index_find(key, klen);
    if (found >= 0) { slot[found].offset = offset; return OK; }
    uint32_t i = hash_key(key, klen) & (SLOTS - 1);
    for (uint32_t probes = 0; probes < SLOTS; probes++, i = (i + 1) & (SLOTS - 1)) {
        if (slot[i].state != USED) {
            slot[i].state = USED; slot[i].offset = offset; slot[i].klen = klen; copy(slot[i].key, key, klen); live_keys++;
            return OK;
        }
    }
    return ERR_INDEX_FULL;
}

static void index_remove(const uint8_t *key, uint32_t klen) {
    int i = index_find(key, klen);
    if (i >= 0) { slot[i].state = DELETED; live_keys--; }
}

static void index_clear(void) {
    for (uint32_t i = 0; i < SLOTS; i++) slot[i].state = EMPTY;
    live_keys = 0;
}

/* Append one record to `logbuf`. */
static int append(uint8_t flags, const uint8_t *key, uint32_t klen, const uint8_t *val, uint32_t vlen, uint32_t *out_off) {
    uint32_t need = HEADER_SIZE + klen + vlen;
    if (log_len + need > LOG_CAP) return ERR_LOG_FULL;
    uint8_t *r = logbuf + log_len;
    r[4] = flags;
    put_u32(r + 5, klen);
    put_u32(r + 9, vlen);
    copy(r + HEADER_SIZE, key, klen);
    copy(r + HEADER_SIZE + klen, val, vlen);
    /* CRC covers everything after the checksum itself. */
    put_u32(r, crc32_update(0, r + 4, need - 4));
    *out_off = log_len;
    log_len += need;
    return OK;
}

/* Is the record at `off` intact? Returns its total size, or 0. */
static uint32_t record_size_if_valid(const uint8_t *buf, uint32_t total, uint32_t off) {
    if (off + HEADER_SIZE > total) return 0;
    uint32_t klen = get_u32(buf + off + 5), vlen = get_u32(buf + off + 9);
    if (klen > MAX_KEY || vlen > MAX_VAL) return 0;
    uint32_t size = HEADER_SIZE + klen + vlen;
    if (off + size > total) return 0;
    if (crc32_update(0, buf + off + 4, size - 4) != get_u32(buf + off)) return 0;
    return size;
}

/* ------------------------------------------------------------- exports */

EXPORT("ndb_in_ptr")   uint32_t ndb_in_ptr(void)   { return (uint32_t)(uintptr_t)io_in; }
EXPORT("ndb_out_ptr")  uint32_t ndb_out_ptr(void)  { return (uint32_t)(uintptr_t)io_out; }
EXPORT("ndb_log_ptr")  uint32_t ndb_log_ptr(void)  { return (uint32_t)(uintptr_t)logbuf; }
EXPORT("ndb_log_len")  uint32_t ndb_log_len(void)  { return log_len; }
EXPORT("ndb_log_cap")  uint32_t ndb_log_cap(void)  { return LOG_CAP; }
EXPORT("ndb_live")     uint32_t ndb_live(void)     { return live_keys; }

EXPORT("ndb_reset") void ndb_reset(void) { log_len = 0; index_clear(); }

/* Key at io_in[0..klen), value at io_in[klen..klen+vlen). */
EXPORT("ndb_set") int32_t ndb_set(uint32_t klen, uint32_t vlen) {
    if (klen == 0 || klen > MAX_KEY || vlen > MAX_VAL || klen + vlen > IO_CAP) return ERR_TOO_BIG;
    uint32_t off;
    int rc = append(FLAG_LIVE, io_in, klen, io_in + klen, vlen, &off);
    if (rc != OK) return rc;
    return index_put(io_in, klen, off);
}

/* Returns the value length (copied to io_out) or a negative error. */
EXPORT("ndb_get") int32_t ndb_get(uint32_t klen) {
    int i = index_find(io_in, klen);
    if (i < 0) return ERR_NOT_FOUND;
    uint32_t off = slot[i].offset;
    uint32_t size = record_size_if_valid(logbuf, log_len, off);
    if (!size) return ERR_CORRUPT;                    /* checksum mismatch */
    uint32_t vlen = get_u32(logbuf + off + 9);
    copy(io_out, logbuf + off + HEADER_SIZE + klen, vlen);
    return (int32_t)vlen;
}

/* 0 = deleted, ERR_NOT_FOUND if there was nothing to delete. */
EXPORT("ndb_del") int32_t ndb_del(uint32_t klen) {
    if (index_find(io_in, klen) < 0) return ERR_NOT_FOUND;
    uint32_t off;
    int rc = append(FLAG_TOMBSTONE, io_in, klen, io_in, 0, &off);
    if (rc != OK) return rc;
    index_remove(io_in, klen);
    return OK;
}

/*
 * Rebuild the index by replaying the log from the start, like startup does.
 * Stops at the first damaged record and drops everything after it, exactly
 * as a crashed database would. Returns the number of records replayed.
 */
EXPORT("ndb_recover") int32_t ndb_recover(void) {
    index_clear();
    uint32_t off = 0, n = 0;
    while (off < log_len) {
        uint32_t size = record_size_if_valid(logbuf, log_len, off);
        if (!size) break;                              /* torn or corrupt tail */
        uint32_t klen = get_u32(logbuf + off + 5);
        if (logbuf[off + 4] == FLAG_TOMBSTONE) index_remove(logbuf + off + HEADER_SIZE, klen);
        else index_put(logbuf + off + HEADER_SIZE, klen, off);
        off += size; n++;
    }
    log_len = off;                                     /* truncate the damaged tail */
    return (int32_t)n;
}

/* The host has copied a data.ndb file into the log buffer: adopt it and replay. */
EXPORT("ndb_load") int32_t ndb_load(uint32_t len) {
    if (len > LOG_CAP) return ERR_TOO_BIG;
    log_len = len;
    return ndb_recover();
}

/* Rewrite only the live records into a fresh log. Returns bytes reclaimed. */
EXPORT("ndb_compact") int32_t ndb_compact(void) {
    uint32_t before = log_len, out = 0;
    for (uint32_t i = 0; i < SLOTS; i++) {
        if (slot[i].state != USED) continue;
        uint32_t off = slot[i].offset;
        uint32_t size = record_size_if_valid(logbuf, log_len, off);
        if (!size) return ERR_CORRUPT;
        copy(spare + out, logbuf + off, size);
        out += size;
    }
    copy(logbuf, spare, out);
    log_len = out;
    ndb_recover();                                     /* offsets moved: rebuild the index */
    return (int32_t)(before - out);
}

/* Flip one bit in the log, to watch the checksum catch it. */
EXPORT("ndb_corrupt") int32_t ndb_corrupt(uint32_t off) {
    if (off >= log_len) return ERR_NOT_FOUND;
    logbuf[off] ^= 0x01;
    return OK;
}
