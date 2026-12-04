import axios from "axios";
import { supabase } from "./supabaseClient";

export const API_BASE_URL = (
  import.meta.env.VITE_API_URL || "http://localhost:3000"
).replace(/\/+$/, "");

const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
});

apiClient.interceptors.request.use(async (config) => {
  if (supabase) {
    const {
      data: { session },
    } = await supabase.auth.getSession();
    if (session?.access_token) {
      config.headers.Authorization = `Bearer ${session.access_token}`;
    }
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  (error) => {
    const apiErr = error?.response?.data?.error;
    const message =
      apiErr?.message || error?.message || "An unexpected network error occurred.";
    const code = apiErr?.code || "NETWORK_ERROR";
    const wrapped = new Error(message);
    wrapped.code = code;
    wrapped.status = error?.response?.status;
    return Promise.reject(wrapped);
  }
);

export default apiClient;

