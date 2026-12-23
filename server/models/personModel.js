const crypto = require("crypto");
const mongoose = require("mongoose");

// Everyone who is interested in us: people who wrote through the contact form
// ("contact") and people who only asked for updates ("updates"). A person who
// does both stays "contact".
const personSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  category: { type: String, enum: ["contact", "updates"], default: "updates" },
  source: { type: String, default: null }, // contact | work | services | whats-new
  phone: { type: String, default: null },
  need: { type: String, default: null },
  last_message: { type: String, default: null },
  unsubscribed: { type: Boolean, default: false },
  token: { type: String, required: true, index: true },
  created_at: { type: Date, default: Date.now },
  last_contact_at: { type: Date, default: null },
});

const Person = mongoose.models.Person || mongoose.model("Person", personSchema);

const serialize = (d) => ({
  id: d._id.toString(),
  name: d.name,
  email: d.email,
  category: d.category,
  source: d.source ?? null,
  phone: d.phone ?? null,
  need: d.need ?? null,
  last_message: d.last_message ?? null,
  unsubscribed: Boolean(d.unsubscribed),
  created_at: d.created_at,
  last_contact_at: d.last_contact_at ?? null,
});

const newToken = () => crypto.randomBytes(18).toString("hex");

// Someone asked for updates. Asking again re-subscribes them if previously opted out.
// Returns `{ ...person, _welcomeNeeded }` so repeated submissions of an already-active
// email do not flood the victim's inbox with welcome emails.
exports.addSubscriber = async ({ name, email, source }) => {
  const e = String(email).toLowerCase().trim();
  const existing = await Person.findOne({ email: e });
  if (existing) {
    const wasUnsubscribed = Boolean(existing.unsubscribed);
    if (wasUnsubscribed) existing.unsubscribed = false;
    if (!existing.name) existing.name = name;
    await existing.save();
    return { ...serialize(existing), _welcomeNeeded: wasUnsubscribed };
  }
  const created = await Person.create({ name, email: e, category: "updates", source: source || "work", token: newToken() });
  return { ...serialize(created), _welcomeNeeded: true };
};

// Someone wrote through the contact form. They are always upgraded to
// "contact"; a past unsubscribe is respected.
exports.addContact = async ({ name, email, phone, need, message, at }) => {
  const e = String(email).toLowerCase().trim();
  const when = at || new Date();
  const existing = await Person.findOne({ email: e });
  if (existing) {
    existing.category = "contact";
    existing.phone = phone || existing.phone;
    existing.need = need || existing.need;
    if (!existing.last_contact_at || existing.last_contact_at < when) {
      existing.last_message = message || existing.last_message;
      existing.last_contact_at = when;
    }
    await existing.save();
    return serialize(existing);
  }
  return serialize(
    await Person.create({
      name, email: e, category: "contact", source: "contact",
      phone: phone || null, need: need || null, last_message: message || null,
      last_contact_at: when, created_at: when, token: newToken(),
    })
  );
};

exports.all = async () => (await Person.find().sort({ created_at: -1 }).lean()).map(serialize);

// People a bulk email may go to; with their unsubscribe tokens.
exports.recipients = async (audience) => {
  const q = { unsubscribed: false };
  if (audience === "contact" || audience === "updates") q.category = audience;
  return (await Person.find(q).lean()).map((d) => ({ name: d.name, email: d.email, token: d.token }));
};

exports.unsubscribe = async (token) => {
  const d = await Person.findOneAndUpdate({ token }, { unsubscribed: true }, { new: true }).lean();
  return d ? serialize(d) : null;
};

exports.remove = async (id) => {
  if (!mongoose.isValidObjectId(id)) return null;
  return Person.findByIdAndDelete(id);
};
