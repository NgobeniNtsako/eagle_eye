import axios from "axios";
import { BACKEND } from "@/lib/api";

export const TOKEN_KEY = "ee_desk_token";
export const deskApi = axios.create({ baseURL: `${BACKEND}/api`, timeout: 120000 });

deskApi.interceptors.request.use((cfg) => {
  const t = localStorage.getItem(TOKEN_KEY);
  if (t) cfg.headers.Authorization = `Bearer ${t}`;
  return cfg;
});
deskApi.interceptors.response.use((r) => r, (err) => {
  if (err?.response?.status === 401 && !err.config.url.includes("/auth/login")) {
    localStorage.removeItem(TOKEN_KEY);
    window.dispatchEvent(new Event("ee-auth-expired"));
  }
  return Promise.reject(err);
});

export const isNetworkError = (e) => !e?.response;
