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

    const url = error.config?.url || "";
    if (error.response?.status === 401 && !url.includes("/login") && !url.includes("/change-password")) {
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

// Double-click guard for every write in the app. An identical request (same
// method, URL and body) that is already running, or that a POST just finished
// moments ago, is answered with the first request's result instead of being
// sent again. So clicking "Add" twice creates one record, everywhere.
const signature = (data) => {
  if (data === undefined || data === null) return "";
  const text = typeof data === "string" ? data : JSON.stringify(data) || "";
  return text.length > 600 ? `${text.length}:${text.slice(0, 300)}${text.slice(-300)}` : text;
};
const inFlight = new Map();
const AFTER_POST_MS = 1500;

const guard = (method, hasBody) => {
  const original = apiClient[method].bind(apiClient);
  apiClient[method] = (url, ...args) => {
    const data = hasBody ? args[0] : undefined;
    const key = `${method} ${url} ${signature(data)}`;
    if (inFlight.has(key)) return inFlight.get(key);
    const request = original(url, ...args);
    inFlight.set(key, request);
    const release = () => inFlight.delete(key);
    request.then(
      () => (method === "post" ? setTimeout(release, AFTER_POST_MS) : release()),
      release
    );
    return request;
  };
};
guard("post", true);
guard("put", true);
guard("patch", true);
guard("delete", false);

export default apiClient;
