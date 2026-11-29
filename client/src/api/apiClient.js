import axios from "axios";

const apiClient = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api/v1",
  headers: { "Content-Type": "application/json" },
  timeout: 20000,
});

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem("methynix_token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error) => {
    // A request that never got an answer (dropped idle connection, proxy blip,
    // server just restarted) is retried once quietly. Reads only, never writes.
    const cfg = error.config;
    const noAnswer = !error.response || [502, 503, 504].includes(error.response.status);
    if (cfg && noAnswer && (cfg.method || "get").toLowerCase() === "get" && !cfg.__retried) {
      cfg.__retried = true;
      await new Promise((r) => setTimeout(r, 700));
      return apiClient(cfg);
    }

    if (error.response?.status === 401 && !error.config?.url?.includes("/login")) {
      localStorage.removeItem("methynix_token");
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("methynix:auth-expired"));
      }
    }

    const message =
      error.response?.data?.message ||
      "We could not reach the server. Please check your connection and try again.";
    return Promise.reject(new Error(message));
  }
);

export default apiClient;
