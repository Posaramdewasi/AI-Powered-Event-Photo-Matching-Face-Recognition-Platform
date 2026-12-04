import apiClient from "../lib/apiClient";
import { supabase } from "../lib/supabaseClient";

export const authService = {
  async signup(formData) {
    const { data } = await apiClient.post("/auth/signup", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return data.data;
  },

  async login({ identifier, password }) {
    const { data } = await apiClient.post("/auth/login", { identifier, password });
    const result = data.data;
    if (supabase && result?.session) {
      await supabase.auth.setSession({
        access_token: result.session.access_token,
        refresh_token: result.session.refresh_token,
      });
    }
    return result;
  },

  async logout() {
    if (supabase) {
      await supabase.auth.signOut();
    }
  },

  async getFaceProfileStatus() {
    const { data } = await apiClient.get("/auth/face-profile-status");
    return data.data;
  },
};

