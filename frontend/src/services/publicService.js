import { apiRequest } from "./api.js";

export const publicService = {
  getHomepage: (signal) => apiRequest("/public/homepage", { signal }),
  getAbout: (signal) => apiRequest("/public/about", { signal }),
  getDirectory: (params, signal) => apiRequest("/members/directory", { params, signal }),
  getMemberById: (id, signal) => apiRequest(`/members/directory/${id}`, { signal }),
  getCommittee: (tenure = "current", signal) =>
    apiRequest("/committee", { params: { tenure }, signal }),
  getGallery: (params, signal) => apiRequest("/gallery", { params, signal }),
  getEvents: (params, signal) => apiRequest("/events", { params, signal }),
  getMembershipCategories: (signal) => apiRequest("/memberships/categories", { signal }),
  submitEnquiry: (body) => apiRequest("/contacts", { method: "POST", body }),
};
