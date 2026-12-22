import { apiRequest, setAccessToken } from "./api.js";

export const authService = {
  requestRegistrationOtp: (payload) =>
    apiRequest("/auth/register/request-otp", { method: "POST", body: payload, skipAuthRefresh: true }),

  verifyRegistrationOtp: (payload) =>
    apiRequest("/auth/register/verify-otp", { method: "POST", body: payload, skipAuthRefresh: true }),

  register: (payload) =>
    apiRequest("/auth/register", { method: "POST", body: payload, skipAuthRefresh: true }),

  login: async (payload) => {
    const data = await apiRequest("/auth/login", { method: "POST", body: payload, skipAuthRefresh: true });
    if (data?.accessToken) setAccessToken(data.accessToken);
    return data;
  },

  adminLogin: async (payload) => {
    const data = await apiRequest("/auth/admin/login", { method: "POST", body: payload, skipAuthRefresh: true });
    if (data?.accessToken) setAccessToken(data.accessToken);
    return data;
  },

  refresh: async () => {
    const data = await apiRequest("/auth/refresh", { method: "POST", skipAuthRefresh: true });
    if (data?.accessToken) setAccessToken(data.accessToken);
    return data;
  },

  logout: async () => {
    try {
      await apiRequest("/auth/logout", { method: "POST", skipAuthRefresh: true });
    } finally {
      setAccessToken(null);
    }
  },

  requestPasswordResetOtp: (payload) =>
    apiRequest("/auth/password-reset/request-otp", { method: "POST", body: payload, skipAuthRefresh: true }),

  verifyPasswordResetOtp: (payload) =>
    apiRequest("/auth/password-reset/verify-otp", { method: "POST", body: payload, skipAuthRefresh: true }),

  resetPasswordWithOtp: (payload) =>
    apiRequest("/auth/password-reset/confirm", { method: "POST", body: payload, skipAuthRefresh: true }),

  getMe: () => apiRequest("/auth/me"),
};
