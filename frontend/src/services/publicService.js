import { apiRequest } from "./api.js";

export const publicService = {
  getHomepage: (signal) => apiRequest("/users/public/homepage", { signal }),
  getAbout: (signal) => apiRequest("/users/public/about", { signal }),
  getDirectory: (params, signal) => apiRequest("/users/public/directory", { params, signal }),
  getUserById: (id, signal) => apiRequest(`/users/public/directory/${id}`, { signal }),
  getCommittee: (tenure = "current", signal) =>
    apiRequest("/committee", { params: { tenure }, signal }),
  getGallery: (params, signal) => apiRequest("/gallery", { params, signal }),
  getEvents: (params, signal) => apiRequest("/events", { params, signal }),
  getMembershipCategories: (signal) => apiRequest("/memberships/categories", { signal }),
  submitEnquiry: (body) => apiRequest("/contacts", { method: "POST", body }),
};
