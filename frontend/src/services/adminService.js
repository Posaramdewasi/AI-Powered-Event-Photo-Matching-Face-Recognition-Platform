import apiClient from "../lib/apiClient";

export const adminService = {
  async getOverview() {
    const { data } = await apiClient.get("/super-admin/overview");
    return data.data;
  },

  async getAllEvents() {
    const { data } = await apiClient.get("/super-admin/events");
    return data.data;
  },

  async getExtensionRequests() {
    const { data } = await apiClient.get("/super-admin/extension-requests");
    return data.data;
  },

  async approveExtensionRequest(requestId) {
    const { data } = await apiClient.post(
      `/super-admin/extension-requests/${requestId}/approve`
    );
    return data.data;
  },

  async rejectExtensionRequest(requestId) {
    const { data } = await apiClient.post(
      `/super-admin/extension-requests/${requestId}/reject`
    );
    return data.data;
  },

  async getUsers(params = {}) {
    const { data } = await apiClient.get("/super-admin/users", { params });
    return data.data;
  },

  async updateUserRole(userId, role) {
    const { data } = await apiClient.put(`/super-admin/users/${userId}/role`, { role });
    return data.data;
  },

  async deleteUser(userId) {
    const { data } = await apiClient.delete(`/super-admin/users/${userId}`);
    return data.data;
  },

  async getOrganizerRequests() {
    const { data } = await apiClient.get("/super-admin/organizer-requests");
    return data.data;
  },

  async sendQuote(requestId, payload) {
    const { data } = await apiClient.post(
      `/super-admin/organizer-requests/${requestId}/quote`,
      payload
    );
    return data.data;
  },

  async rejectOrganizerRequest(requestId, notes = "") {
    const { data } = await apiClient.post(
      `/super-admin/organizer-requests/${requestId}/reject`,
      { notes }
    );
    return data.data;
  },

  async getOrganizers() {
    const { data } = await apiClient.get("/super-admin/organizers");
    return data.data;
  },

  async provisionOrganizer(payload) {
    const { data } = await apiClient.post("/super-admin/organizers", payload);
    return data.data;
  },

  async getOrganizerDashboard(organizerId) {
    const { data } = await apiClient.get(`/super-admin/organizers/${organizerId}/dashboard`);
    return data.data;
  },

  async updateOrganizerSubscription(organizerId, payload) {
    const { data } = await apiClient.put(
      `/super-admin/organizers/${organizerId}/subscription`,
      payload
    );
    return data.data;
  },
};

