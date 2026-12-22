const mongoose = require("mongoose");
const crudModel = require("../utils/crudModel");

// Methynix's own projects. Client work lives in the pipeline
// (clientProjectModel); these are the company's mother projects and hobbies.
const CATEGORIES = ["mother", "hobby"];
const STATUSES = ["idea", "planning", "in_progress", "paused", "done"];

const FILE_KINDS = ["proposal", "contract", "technical", "other"];

const fileSchema = new mongoose.Schema({
  key: { type: String, required: true },
  name: { type: String, required: true },
  kind: { type: String, enum: FILE_KINDS, default: "other" },
  size: { type: Number, default: 0 },
  content_type: { type: String, default: "" },
  uploaded_at: { type: Date, default: Date.now },
});

const studioProjectSchema = new mongoose.Schema({
  name: { type: String, required: true },
  category: { type: String, enum: CATEGORIES, default: "mother" },
  status: { type: String, enum: STATUSES, default: "idea" },
  description: { type: String, default: "" },
  url: { type: String, default: "" },
  deadline: { type: Date, default: null },
  reminders_sent: [{ type: String }],
  files: [fileSchema],
  created_at: { type: Date, default: Date.now },
  updated_at: { type: Date, default: Date.now },
});

const StudioProject = mongoose.models.StudioProject || mongoose.model("StudioProject", studioProjectSchema);

const crud = crudModel(StudioProject, {
  fields: ["name", "category", "status", "description", "url", "deadline"],
  sort: { updated_at: -1 },
  transform: (o) => ({
    ...o,
    files: (o.files || []).map(({ _id, ...f }) => ({ id: _id.toString(), ...f })),
  }),
});

module.exports = {
  CATEGORIES,
  STATUSES,
  FILE_KINDS,
  ...crud,
  findById: async (id) => {
    if (!mongoose.isValidObjectId(id)) return null;
    const doc = await StudioProject.findById(id).lean();
    return doc ? crud.serialize(doc) : null;
  },
  addFile: async (id, file) => {
    if (!mongoose.isValidObjectId(id)) return null;
    const doc = await StudioProject.findByIdAndUpdate(id, { $push: { files: file }, updated_at: new Date() }, { new: true }).lean();
    return doc ? crud.serialize(doc) : null;
  },
  removeFile: async (id, fileId) => {
    if (!mongoose.isValidObjectId(id)) return null;
    const doc = await StudioProject.findByIdAndUpdate(id, { $pull: { files: { _id: fileId } }, updated_at: new Date() }, { new: true }).lean();
    return doc ? crud.serialize(doc) : null;
  },
};
