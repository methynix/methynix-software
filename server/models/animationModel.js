const mongoose = require("mongoose");

const animationSchema = new mongoose.Schema({
  title: { type: String, required: true },
  summary: { type: String, default: null },
  thumbnail_url: { type: String, default: null },
  video_url: { type: String, default: null },
  youtube_url: { type: String, default: null },
  created_at: { type: Date, default: Date.now },
});

const Animation = mongoose.models.Animation || mongoose.model("Animation", animationSchema);

const serialize = (d) => ({
  id: d._id.toString(),
  title: d.title,
  summary: d.summary ?? null,
  thumbnail_url: d.thumbnail_url ?? null,
  video_url: d.video_url ?? null,
  youtube_url: d.youtube_url ?? null,
  created_at: d.created_at,
});

exports.all = async () => (await Animation.find().sort({ created_at: -1 }).lean()).map(serialize);

exports.create = async ({ title, summary, thumbnail_url, video_url, youtube_url }) =>
  serialize(
    await Animation.create({
      title,
      summary: summary || null,
      thumbnail_url: thumbnail_url || null,
      video_url: video_url || null,
      youtube_url: youtube_url || null,
    })
  );

exports.update = async (id, { title, summary, thumbnail_url, video_url, youtube_url }) => {
  if (!mongoose.isValidObjectId(id)) return null;
  const doc = await Animation.findByIdAndUpdate(
    id,
    { title, summary: summary || null, thumbnail_url: thumbnail_url || null, video_url: video_url || null, youtube_url: youtube_url || null },
    { new: true }
  ).lean();
  return doc ? serialize(doc) : null;
};

exports.remove = async (id) => {
  if (!mongoose.isValidObjectId(id)) return null;
  return Animation.findByIdAndDelete(id);
};
