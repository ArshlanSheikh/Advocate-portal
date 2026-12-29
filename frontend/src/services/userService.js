import { apiRequest, getAccessToken } from "./api.js";

export const userService = {
  getDashboard: (signal) => apiRequest("/users/me/dashboard", { signal }),
  getProfile: (signal) => apiRequest("/users/me/profile", { signal }),
  updateProfile: (body) => apiRequest("/users/me/profile", { method: "PUT", body }),
  uploadPhoto: (formData) =>
    apiRequest("/users/me/photo", { method: "PATCH", body: formData, isFormData: true }),

  getMemberships: (signal) => apiRequest("/memberships/me", { signal }),
  getMembershipDetail: (id, signal) => apiRequest(`/memberships/me/${id}`, { signal }),
  getMembershipInstallments: (id, signal) => apiRequest(`/memberships/me/${id}/installments`, { signal }),
  getMembershipPayments: (id, params, signal) => apiRequest(`/memberships/me/${id}/payments`, { params, signal }),
  initiateMembershipOrder: (id, body) => apiRequest(`/memberships/${id}/pay`, { method: "POST", body }),

  verifyOnlinePayment: (body) => apiRequest("/payments/verify", { method: "POST", body }),
  resumePendingPayment: (paymentId) => apiRequest(`/payments/${paymentId}/resume`, { method: "POST" }),
  cancelPendingPayment: (paymentId) => apiRequest(`/payments/${paymentId}/cancel`, { method: "POST" }),
  getPaymentById: (paymentId, signal) => apiRequest(`/payments/${paymentId}`, { signal }),

  getDocuments: (signal) => apiRequest("/documents/me", { signal }),
  uploadDocument: (formData) =>
    apiRequest("/documents", { method: "POST", body: formData, isFormData: true }),
  deleteDocument: (id) => apiRequest(`/documents/${id}`, { method: "DELETE" }),

  getNotifications: (params, signal) => apiRequest("/notifications/me", { params, signal }),
  markNotificationRead: (id) => apiRequest(`/notifications/${id}/read`, { method: "PATCH" }),
  markAllNotificationsRead: () => apiRequest("/notifications/read-all", { method: "PATCH" }),

  openDocumentDownload: async (docId, fileName = "document") => {
    const base = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api/v1";
    const res = await fetch(`${base}/documents/${docId}/download`, {
      credentials: "include",
      headers: { Authorization: `Bearer ${getAccessToken() || ""}` },
    });
    if (!res.ok) throw new Error("Unable to download document");
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  },
};
