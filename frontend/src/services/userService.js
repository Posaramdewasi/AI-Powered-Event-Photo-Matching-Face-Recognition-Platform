import apiClient from "../lib/apiClient";

export const userService = {
  async getProfile() {
    const { data } = await apiClient.get("/users/profile");
    return data.data;
  },

  async updateProfile(payload) {
    const { data } = await apiClient.put("/users/profile", payload);
    return data.data;
  },

  async updateFacePhoto(file) {
    const formData = new FormData();
    formData.append("face_photo", file);
    const { data } = await apiClient.put("/users/profile/face-photos", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    return data.data;
  },

  async submitOrganizerRequest(payload) {
    const { data } = await apiClient.post("/organizer/organizer-requests", payload);
    return data.data;
  },

  async submitRenewalRequest(payload) {
    const { data } = await apiClient.post("/organizer/renewal-request", payload);
    return data.data;
  },

  async getOrganizerEndUsers(eventId = null) {
    const params = eventId ? { event_id: eventId } : {};
    const { data } = await apiClient.get("/organizer/end-users", { params });
    return data.data;
  },
};

