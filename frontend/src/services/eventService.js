import apiClient, { API_BASE_URL } from "../lib/apiClient";

export const eventService = {
  async createEvent(payload) {
    const { data } = await apiClient.post("/events", payload);
    return data.data;
  },

  async getOrganizerEvents() {
    const { data } = await apiClient.get("/events");
    return data.data;
  },

  async getJoinedEvents() {
    const { data } = await apiClient.get("/events/joined");
    return data.data;
  },

  async getEventById(eventId) {
    const { data } = await apiClient.get(`/events/${eventId}`);
    return data.data;
  },

  async deleteEvent(eventId) {
    const { data } = await apiClient.delete(`/events/${eventId}`);
    return data.data;
  },

  async retryEventSync(eventId, forceResync = false) {
    const { data } = await apiClient.post(`/events/${eventId}/retry`, {
      force_resync: forceResync,
    });
    return data.data;
  },

  async getOrCreateInvite(eventId) {
    const { data } = await apiClient.post(`/events/${eventId}/invite`);
    return data.data;
  },

  async joinEvent(inviteCode) {
    const { data } = await apiClient.post("/events/join", {
      invite_code: inviteCode,
    });
    return data.data;
  },

  async requestExtension(eventId, payload) {
    const { data } = await apiClient.post(`/events/${eventId}/extension-request`, payload);
    return data.data;
  },

  async getMyPhotos(eventId) {
    const { data } = await apiClient.get(`/events/${eventId}/my-photos`);
    return data.data;
  },

  async toggleLike(eventId, photoId, shouldLike) {
    if (shouldLike) {
      const { data } = await apiClient.post(`/events/${eventId}/photos/${photoId}/like`);
      return data.data;
    }
    const { data } = await apiClient.delete(`/events/${eventId}/photos/${photoId}/like`);
    return data.data;
  },

  async getAnalytics(eventId) {
    const { data } = await apiClient.get(`/events/${eventId}/analytics`);
    return data.data;
  },

  getPhotoStreamUrl(eventId, photoId, token) {
    const encodedToken = token ? `?token=${encodeURIComponent(token)}` : "";
    return `${API_BASE_URL}/events/${eventId}/photos/${photoId}/image${encodedToken}`;
  },

  getPhotoDownloadUrl(eventId, photoId, token) {
    const encodedToken = token ? `?token=${encodeURIComponent(token)}` : "";
    return `${API_BASE_URL}/events/${eventId}/photos/${photoId}/download${encodedToken}`;
  },

  async downloadAllAsZip(eventId, photoIds = null) {
    const response = await apiClient.post(
      `/events/${eventId}/photos/download-all/zip`,
      photoIds ? { photo_ids: photoIds } : {},
      { responseType: "blob", timeout: 120000 }
    );
    const blob = new Blob([response.data], { type: "application/zip" });
    const url = window.URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `selfound-photos-${eventId.slice(0, 8)}.zip`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);
  },
};

