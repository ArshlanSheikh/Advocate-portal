import { apiRequest, setAccessToken } from "./api.js";

export const authService = {
  register: async (payload) => {
    const data = await apiRequest("/auth/register", { method: "POST", body: payload, skipAuthRefresh: true });
    if (data?.accessToken) setAccessToken(data.accessToken);
    return data;
  },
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
  forgotPassword: (email) =>
    apiRequest("/auth/forgot-password", { method: "POST", body: { email }, skipAuthRefresh: true }),
  resetPassword: (payload) =>
    apiRequest("/auth/reset-password", { method: "POST", body: payload, skipAuthRefresh: true }),
  getMe: () => apiRequest("/auth/me"),
};
