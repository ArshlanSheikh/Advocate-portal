import { apiRequest } from "./api.js";

export const adminService = {
  getOverview: (signal) => apiRequest("/admin/overview", { signal }),
  getUsers: (params, signal) => apiRequest("/users", { params, signal }),
  getUserById: (id, signal) => apiRequest(`/users/${id}`, { signal }),
  updateUserStatus: (id, body) => apiRequest(`/users/${id}/status`, { method: "PATCH", body }),
  updateUserRole: (id, body) => apiRequest(`/users/${id}/role`, { method: "PATCH", body }),

  getApplications: (params, signal) => apiRequest("/memberships/admin/applications", { params, signal }),
  reviewApplication: (id, body) =>
    apiRequest(`/memberships/admin/applications/${id}/review`, { method: "PATCH", body }),
  createCategory: (body) => apiRequest("/memberships/admin/categories", { method: "POST", body }),
  updateCategory: (id, body) => apiRequest(`/memberships/admin/categories/${id}`, { method: "PUT", body }),
  deleteCategory: (id) => apiRequest(`/memberships/admin/categories/${id}`, { method: "DELETE" }),

  getAllPayments: (params, signal) => apiRequest("/payments/admin/all", { params, signal }),
  verifyOfflinePayment: (id, body) =>
    apiRequest(`/payments/${id}/verify-offline`, { method: "POST", body }),
  refundPayment: (id, body) => apiRequest(`/payments/${id}/refund`, { method: "POST", body }),

  getPendingDocuments: (params, signal) => apiRequest("/documents/admin/pending", { params, signal }),
  verifyDocument: (id, body) => apiRequest(`/documents/${id}/verify`, { method: "PATCH", body }),

  getAllNotices: (params, signal) => apiRequest("/notices/admin/all", { params, signal }),
  createNotice: (body, isFormData = false) =>
    apiRequest("/notices", { method: "POST", body, isFormData }),
  updateNotice: (id, body, isFormData = false) =>
    apiRequest(`/notices/${id}`, { method: "PUT", body, isFormData }),
  updateNoticeStatus: (id, status) =>
    apiRequest(`/notices/${id}/status`, { method: "PATCH", body: { status } }),
  deleteNotice: (id) => apiRequest(`/notices/${id}`, { method: "DELETE" }),

  getAllResources: (signal) => apiRequest("/resources/admin/all", { signal }),
  createResource: (body) => apiRequest("/resources", { method: "POST", body }),
  updateResource: (id, body) => apiRequest(`/resources/${id}`, { method: "PUT", body }),
  deleteResource: (id) => apiRequest(`/resources/${id}`, { method: "DELETE" }),

  getAllCommittee: (signal) => apiRequest("/committee/admin/all", { signal }),
  createCommitteeMember: (body, isFormData = false) =>
    apiRequest("/committee", { method: "POST", body, isFormData }),
  updateCommitteeMember: (id, body, isFormData = false) =>
    apiRequest(`/committee/${id}`, { method: "PUT", body, isFormData }),
  deleteCommitteeMember: (id) => apiRequest(`/committee/${id}`, { method: "DELETE" }),

  getAllProfiles: (params, signal) => apiRequest("/members/admin/all", { params, signal }),
  updateDirectoryStatus: (id, body) =>
    apiRequest(`/members/admin/${id}/directory-status`, { method: "PATCH", body }),

  getAllGallery: (signal) => apiRequest("/gallery/admin/all", { signal }),
  createGalleryItem: (body, isFormData = false) =>
    apiRequest("/gallery", { method: "POST", body, isFormData }),
  updateGalleryItem: (id, body, isFormData = false) =>
    apiRequest(`/gallery/${id}`, { method: "PUT", body, isFormData }),
  deleteGalleryItem: (id) => apiRequest(`/gallery/${id}`, { method: "DELETE" }),

  getAllEvents: (signal) => apiRequest("/events/admin/all", { signal }),
  createEvent: (body) => apiRequest("/events", { method: "POST", body }),
  updateEvent: (id, body) => apiRequest(`/events/${id}`, { method: "PUT", body }),
  deleteEvent: (id) => apiRequest(`/events/${id}`, { method: "DELETE" }),

  getEnquiries: (params, signal) => apiRequest("/contacts/admin/all", { params, signal }),
  updateEnquiry: (id, body) => apiRequest(`/contacts/${id}`, { method: "PATCH", body }),

  getSettings: (signal) => apiRequest("/admin/settings", { signal }),
  updateSettings: (body) => apiRequest("/admin/settings", { method: "PUT", body }),
  getAuditLogs: (params, signal) => apiRequest("/admin/audit-logs", { params, signal }),
};
