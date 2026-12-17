import axios from "axios";

const API = "http://127.0.0.1:8000/api";
const api = axios.create({ baseURL: API });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("access");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

let refreshing = null;

function goToLogin() {
  localStorage.clear();
  window.location.href = "/login";
}

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    const status = error.response?.status;
    const isAuthCall = original?.url?.includes("/auth/");

    if (status === 401 && !isAuthCall && !original._retried) {
      const refresh = localStorage.getItem("refresh");
      if (!refresh) {
        goToLogin();
        return Promise.reject(error);
      }
      original._retried = true;
      try {
        refreshing = refreshing || axios.post(`${API}/auth/refresh/`, { refresh });
        const res = await refreshing;
        refreshing = null;
        localStorage.setItem("access", res.data.access);
        original.headers.Authorization = `Bearer ${res.data.access}`;
        return api(original);
      } catch {
        refreshing = null;
        goToLogin();
      }
    }
    return Promise.reject(error);
  }
);

export default api;