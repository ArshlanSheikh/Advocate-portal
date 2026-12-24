import { apiRequest } from "./api.js";

export const adminService = {
  getOverview: (signal) => apiRequest("/users/admin/overview", { signal }),
  getUsers: (params, signal) => apiRequest("/users/admin", { params, signal }),
  getRegistrationApplications: (params, signal) =>
    apiRequest("/users/admin/applications", { params, signal }),
  getRegistrationApplicationById: (id, signal) =>
    apiRequest(`/users/admin/applications/${id}`, { signal }),
  approveRegistrationApplication: (id, body) =>
    apiRequest(`/users/admin/applications/${id}/approve`, { method: "PATCH", body }),
  rejectRegistrationApplication: (id, body) =>
    apiRequest(`/users/admin/applications/${id}/reject`, { method: "PATCH", body }),
  getUserById: (id, signal) => apiRequest(`/users/admin/${id}`, { signal }),
  updateUserDetails: (id, body) => apiRequest(`/users/admin/${id}`, { method: "PUT", body }),
  updateUserStatus: (id, body) => apiRequest(`/users/admin/${id}/status`, { method: "PATCH", body }),
  updateUserRole: (id, body) => apiRequest(`/users/admin/${id}/role`, { method: "PATCH", body }),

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

  getAllCommittee: (signal) => apiRequest("/committee/admin/all", { signal }),
  createCommitteeMember: (body, isFormData = false) =>
    apiRequest("/committee", { method: "POST", body, isFormData }),
  updateCommitteeMember: (id, body, isFormData = false) =>
    apiRequest(`/committee/${id}`, { method: "PUT", body, isFormData }),
  deleteCommitteeMember: (id) => apiRequest(`/committee/${id}`, { method: "DELETE" }),

  getAllProfiles: (params, signal) => apiRequest("/users/admin/profiles", { params, signal }),
  updateDirectoryStatus: (id, body) =>
    apiRequest(`/users/admin/profiles/${id}/directory-status`, { method: "PATCH", body }),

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

  getSettings: (signal) => apiRequest("/users/admin/settings", { signal }),
  updateSettings: (body) => apiRequest("/users/admin/settings", { method: "PUT", body }),
  getAuditLogs: (params, signal) => apiRequest("/users/admin/audit-logs", { params, signal }),
};
