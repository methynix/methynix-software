const { S3Client, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, HeadObjectCommand, ListObjectsV2Command } = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");

// Strict Two-Bucket Trust Isolation (SEC-11):
// 1) PUBLIC_BUCKET (`methynix-headquarter`): ONLY public website assets, animations, and public Gym demos.
// 2) PRIVATE_BUCKET (`company-data`, NO public URL): ALL confidential files — client proposals,
//    contracts, invoices, receipts, studio files, financial reports, and personal Gallery.
const ACCOUNT_ID = process.env.R2_ACCOUNT_ID;
const BUCKET = process.env.R2_BUCKET || "methynix-headquarter";
const PRIVATE_BUCKET = process.env.R2_PRIVATE_BUCKET || process.env.R2_GALLERY_BUCKET || "company-data";
const PUBLIC_URL = process.env.R2_PUBLIC_URL || "";

let client = null;
const getClient = () => {
  if (client) return client;
  if (!ACCOUNT_ID || !process.env.R2_ACCESS_KEY_ID || !process.env.R2_SECRET_ACCESS_KEY) {
    throw new Error("Cloudflare R2 is not configured. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY.");
  }
  client = new S3Client({
    region: "auto",
    endpoint: `https://${ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: process.env.R2_ACCESS_KEY_ID,
      secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
    },
  });
  return client;
};

exports.isConfigured = () =>
  Boolean(ACCOUNT_ID && process.env.R2_ACCESS_KEY_ID && process.env.R2_SECRET_ACCESS_KEY);

// "Mwananchi Retail App!" -> "mwananchi-retail-app"
exports.slugify = (value = "") =>
  String(value)
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60) || "project";

const safeName = (name = "file") => String(name).replace(/[^\w.\-]+/g, "_").replace(/^\.+/, "").slice(0, 120) || "file";

// Guard against path traversal (`..` or leading slashes) on every R2 key / folder.
const sanitizePath = (value = "") => {
  const cleaned = String(value || "").replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
  if (cleaned.split("/").some((seg) => seg === "..")) {
    throw new Error("Invalid storage path.");
  }
  return cleaned;
};

exports.sanitizePath = sanitizePath;

const headInBucket = async (bucket, key) => {
  try {
    const r = await getClient().send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return { size: r.ContentLength || 0, contentType: r.ContentType || "", bucket };
  } catch (err) {
    if (err.$metadata?.httpStatusCode === 404 || err.name === "NotFound") return null;
    throw err;
  }
};

// -------------------- Public Bucket (Website Assets, Animations, Public Gym Demos) --------------------
exports.upload = async ({ folder, filename, body, contentType }) => {
  const cleanFolder = sanitizePath(folder);
  const key = `${cleanFolder}/${Date.now()}-${safeName(filename)}`;
  await getClient().send(
    new PutObjectCommand({ Bucket: BUCKET, Key: key, Body: body, ContentType: contentType || "application/octet-stream" })
  );
  return key;
};

exports.publicUrl = (key) => {
  if (!PUBLIC_URL) throw new Error("R2_PUBLIC_URL is not configured.");
  const base = PUBLIC_URL.replace(/\/+$/, "");
  const encodedKey = String(key || "")
    .split("/")
    .map(encodeURIComponent)
    .join("/");
  return `${base}/${encodedKey}`;
};

// Exact key upload for multi-file public WebAssembly demos (.html/.js/.wasm).
exports.uploadExact = async ({ key, body, contentType }) => {
  const cleanKey = sanitizePath(key);
  await getClient().send(
    new PutObjectCommand({
      Bucket: BUCKET,
      Key: cleanKey,
      Body: body,
      ContentType: contentType || "application/octet-stream",
      CacheControl: "public, max-age=300",
    })
  );
  return cleanKey;
};

// Short-lived presigned PUT for direct browser upload of public animation videos.
exports.presignPut = async ({ folder, filename, contentType }) => {
  const cleanFolder = sanitizePath(folder);
  const key = `${cleanFolder}/${Date.now()}-${safeName(filename)}`;
  const uploadUrl = await getSignedUrl(
    getClient(),
    new PutObjectCommand({ Bucket: BUCKET, Key: key, ContentType: contentType }),
    { expiresIn: 60 * 30 }
  );
  return { key, uploadUrl, url: exports.publicUrl(key) };
};

// -------------------- Private Bucket (Client Docs, Reports, Studio Files, Gallery) --------------------
// Never has a public URL; accessible only via authenticated short-lived signed URLs.
// Read helpers gracefully fall back to BUCKET for pre-v2 legacy keys so older links keep working.
const resolveReadableBucket = async (key) => {
  if (PRIVATE_BUCKET === BUCKET) return BUCKET;
  const inPrivate = await headInBucket(PRIVATE_BUCKET, key);
  if (inPrivate) return PRIVATE_BUCKET;
  const inLegacy = await headInBucket(BUCKET, key);
  return inLegacy ? BUCKET : PRIVATE_BUCKET;
};

exports.private = {
  upload: async ({ folder, filename, body, contentType }) => {
    const cleanFolder = sanitizePath(folder);
    const key = `${cleanFolder}/${Date.now()}-${safeName(filename)}`;
    await getClient().send(
      new PutObjectCommand({
        Bucket: PRIVATE_BUCKET,
        Key: key,
        Body: body,
        ContentType: contentType || "application/octet-stream",
      })
    );
    return key;
  },
  createFolder: async (folder) => {
    const cleanFolder = sanitizePath(folder);
    await getClient().send(new PutObjectCommand({ Bucket: PRIVATE_BUCKET, Key: `${cleanFolder}/.keep`, Body: "" }));
  },
  signedUrl: async (key, filename, download = false) => {
    const cleanKey = sanitizePath(key);
    const bucket = await resolveReadableBucket(cleanKey);
    return getSignedUrl(
      getClient(),
      new GetObjectCommand({
        Bucket: bucket,
        Key: cleanKey,
        ResponseContentDisposition: filename ? `${download ? "attachment" : "inline"}; filename="${safeName(filename)}"` : undefined,
      }),
      { expiresIn: 60 * 10 }
    );
  },
  getBuffer: async (key) => {
    const cleanKey = sanitizePath(key);
    const bucket = await resolveReadableBucket(cleanKey);
    const r = await getClient().send(new GetObjectCommand({ Bucket: bucket, Key: cleanKey }));
    return Buffer.from(await r.Body.transformToByteArray());
  },
  head: async (key) => {
    const cleanKey = sanitizePath(key);
    const inPriv = await headInBucket(PRIVATE_BUCKET, cleanKey);
    if (inPriv) return inPriv;
    if (PRIVATE_BUCKET !== BUCKET) return headInBucket(BUCKET, cleanKey);
    return null;
  },
  list: async (prefix = "") => {
    const cleanPrefix = prefix ? `${sanitizePath(prefix)}/` : "";
    const r = await getClient().send(new ListObjectsV2Command({ Bucket: PRIVATE_BUCKET, Prefix: cleanPrefix, MaxKeys: 500 }));
    return (r.Contents || [])
      .filter((o) => o.Key && !o.Key.endsWith("/") && !o.Key.endsWith(".keep"))
      .map((o) => ({ key: o.Key, size: o.Size || 0, modified: o.LastModified }));
  },
  remove: async (key) => {
    const cleanKey = sanitizePath(key);
    await getClient().send(new DeleteObjectCommand({ Bucket: PRIVATE_BUCKET, Key: cleanKey }));
    if (PRIVATE_BUCKET !== BUCKET) {
      await getClient().send(new DeleteObjectCommand({ Bucket: BUCKET, Key: cleanKey })).catch(() => null);
    }
  },
};

// Backwards-compatible aliases pointing confidential operations to the private bucket.
exports.createFolder = exports.private.createFolder;
exports.signedUrl = exports.private.signedUrl;
exports.getBuffer = exports.private.getBuffer;
exports.head = exports.private.head;
exports.list = exports.private.list;
exports.remove = exports.private.remove;

// Personal Gallery helpers (stored in the same non-public PRIVATE_BUCKET under gallery/).
exports.gallery = {
  upload: async ({ filename, body, contentType }) =>
    exports.private.upload({ folder: "gallery", filename, body, contentType }),
  signedUrl: (key, filename, download = false) =>
    getSignedUrl(
      getClient(),
      new GetObjectCommand({
        Bucket: PRIVATE_BUCKET,
        Key: sanitizePath(key),
        ResponseContentDisposition: filename ? `${download ? "attachment" : "inline"}; filename="${safeName(filename)}"` : undefined,
      }),
      { expiresIn: 60 * 15 }
    ),
  remove: (key) => getClient().send(new DeleteObjectCommand({ Bucket: PRIVATE_BUCKET, Key: sanitizePath(key) })),
  head: (key) => headInBucket(PRIVATE_BUCKET, sanitizePath(key)),
  list: async () => {
    const r = await getClient().send(new ListObjectsV2Command({ Bucket: PRIVATE_BUCKET, MaxKeys: 1000 }));
    return (r.Contents || [])
      .filter((o) => o.Key && !o.Key.endsWith("/") && !o.Key.endsWith(".keep"))
      .map((o) => ({ key: o.Key, size: o.Size || 0, modified: o.LastModified }));
  },
};
