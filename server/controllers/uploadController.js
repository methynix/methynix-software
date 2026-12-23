const storage = require("../services/storageService");
const AppError = require("../utils/appError");
const catchAsync = require("../utils/catchAsync");

// Strict raster image allowlist (explicitly excludes SVG & HTML to prevent Stored XSS on R2).
const ALLOWED_MIMES = new Set(["image/png", "image/jpeg", "image/webp", "image/gif"]);
const ALLOWED_FOLDERS = new Set([
  "methynix-website (new)",
  "methynix-website (new)/projects",
  "methynix-website (new)/posts",
  "methynix-website (new)/animation",
  "methynix-website (new)/gym",
]);

const decodeBase64 = (value = "") =>
  Buffer.from(String(value).replace(/^data:[^;]+;base64,/, ""), "base64");

// Detect real image type from file magic bytes (never trust client-supplied Content-Type alone).
const detectImageMime = (buf) => {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return "image/png";
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.subarray(0, 6).toString("ascii").startsWith("GIF8")) return "image/gif";
  if (buf.subarray(0, 4).toString("ascii") === "RIFF" && buf.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
  return null;
};

exports.detectImageMime = detectImageMime;

exports.uploadImage = catchAsync(async (req, res, next) => {
  if (!storage.isConfigured()) {
    return next(
      new AppError(
        "Cloudflare R2 is not configured yet. Please ensure R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, and R2_SECRET_ACCESS_KEY are added to server/.env.",
        400
      )
    );
  }

  const { data, filename, folder = "methynix-website (new)" } = req.body;
  if (!data) {
    return next(new AppError("Choose an image to upload.", 400));
  }

  const body = decodeBase64(data);
  if (!body || body.length === 0) {
    return next(new AppError("Invalid or empty image file.", 400));
  }

  // Max 20MB
  if (body.length > 20 * 1024 * 1024) {
    return next(new AppError("Image is too large. Maximum size is 20MB.", 400));
  }

  const detectedMime = detectImageMime(body);
  if (!detectedMime || !ALLOWED_MIMES.has(detectedMime)) {
    return next(new AppError("Only valid PNG, JPEG, WebP, or GIF images are allowed.", 400));
  }

  const targetFolder = ALLOWED_FOLDERS.has(folder) ? folder : "methynix-website (new)";
  const ext = detectedMime.split("/")[1].replace("jpeg", "jpg");
  const name = filename ? String(filename).replace(/[^\w.\-]+/g, "_").slice(0, 120) : `image-${Date.now()}.${ext}`;

  const key = await storage.upload({
    folder: targetFolder,
    filename: name,
    body,
    contentType: detectedMime,
  });

  const url = storage.publicUrl(key);

  res.status(201).json({
    status: "success",
    data: {
      key,
      url,
      filename: name,
      size: body.length,
      contentType: detectedMime,
    },
  });
});
