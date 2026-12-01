import apiClient from "../../api/apiClient";

const data = (r) => r.data.data;

// What visitors can read.
export const gymApi = {
  list: () => apiClient.get("/gym").then(data),
  get: (slug) => apiClient.get(`/gym/${encodeURIComponent(slug)}`).then(data),
};

// What the signed-in admin manages.
export const gymAdminApi = {
  list: () => apiClient.get("/admin/gym").then(data),
  create: (body) => apiClient.post("/admin/gym", body).then(data),
  update: (id, body) => apiClient.patch(`/admin/gym/${id}`, body).then(data),
  remove: (id) => apiClient.delete(`/admin/gym/${id}`),
  uploadDemoFile: (body) => apiClient.post("/admin/gym/demo-file", body, { timeout: 120000 }).then(data),
};
