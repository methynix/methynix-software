const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { sanitizePath } = require("../services/storageService");
const { detectImageMime } = require("../controllers/uploadController");

test("SEC-11/15: storageService.sanitizePath blocks directory traversal and normalizes slashes", () => {
  assert.equal(sanitizePath("/clients/acme/proposals/"), "clients/acme/proposals");
  assert.throws(() => sanitizePath("../secrets/key.pdf"), /Invalid storage path/);
  assert.throws(() => sanitizePath("clients/../../etc/passwd"), /Invalid storage path/);
  assert.throws(() => sanitizePath("clients\\..\\other"), /Invalid storage path/);
});

test("SEC-12: uploadController.detectImageMime allows only valid raster image magic bytes and rejects SVG/HTML", () => {
  // Valid PNG header
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
  assert.equal(detectImageMime(png), "image/png");

  // Valid JPEG header
  const jpg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
  assert.equal(detectImageMime(jpg), "image/jpeg");

  // Valid WebP header
  const webp = Buffer.from("RIFF1234WEBP");
  assert.equal(detectImageMime(webp), "image/webp");

  // Valid GIF header
  const gif = Buffer.from("GIF89a123456");
  assert.equal(detectImageMime(gif), "image/gif");

  // Reject SVG & HTML (Stored XSS vectors)
  const svg = Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'><script>alert(1)</script></svg>");
  const html = Buffer.from("<!doctype html><html><body><script>alert(1)</script></body></html>");
  assert.equal(detectImageMime(svg), null);
  assert.equal(detectImageMime(html), null);
});

test("SEC-13: client/netlify.toml enforces HSTS, X-Frame-Options, nosniff, and CSP headers", () => {
  const toml = fs.readFileSync(path.resolve(__dirname, "../../client/netlify.toml"), "utf8");
  assert.match(toml, /Strict-Transport-Security/);
  assert.match(toml, /X-Frame-Options\s*=\s*"DENY"/);
  assert.match(toml, /X-Content-Type-Options\s*=\s*"nosniff"/);
  assert.match(toml, /Content-Security-Policy/);
  assert.match(toml, /frame-ancestors 'none'/);
});

test("SEC-14: root .gitignore exists and ignores .env secrets", () => {
  const gi = fs.readFileSync(path.resolve(__dirname, "../../.gitignore"), "utf8");
  assert.match(gi, /^\.env$/m);
  assert.match(gi, /^\.env\.\*$/m);
});
