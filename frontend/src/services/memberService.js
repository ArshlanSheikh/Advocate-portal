import { apiRequest, getAccessToken } from "./api.js";

export const memberService = {
  getDashboard: (signal) => apiRequest("/members/me/dashboard", { signal }),
  getProfile: (signal) => apiRequest("/members/me/profile", { signal }),
  updateProfile: (body) => apiRequest("/members/me/profile", { method: "PUT", body }),
  uploadPhoto: (formData) =>
    apiRequest("/members/me/photo", { method: "PATCH", body: formData, isFormData: true }),

  getMembership: (signal) => apiRequest("/memberships/me", { signal }),
  submitApplication: (body) => apiRequest("/memberships/applications", { method: "POST", body }),

  getPayments: (params, signal) => apiRequest("/payments/me", { params, signal }),
  createPaymentOrder: (body) => apiRequest("/payments/create-order", { method: "POST", body }),
  verifyPayment: (body) => apiRequest("/payments/verify", { method: "POST", body }),
  getReceipt: (id, signal) => apiRequest(`/payments/${id}/receipt`, { signal }),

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
