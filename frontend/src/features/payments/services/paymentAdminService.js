import { apiRequest, getAccessToken, getApiOrigin } from "../../../services/api.js";

export const paymentAdminService = {
  getOverview: (params, signal) => apiRequest("/admin/payments/overview", { params, signal }),
  getAnalytics: (params, signal) => apiRequest("/admin/payments/analytics", { params, signal }),
  getPayments: (params, signal) => apiRequest("/admin/payments", { params, signal }),
  getPaymentDetails: (id, signal) => apiRequest(`/admin/payments/${id}`, { signal }),
  searchUsers: (search, signal) =>
    apiRequest("/users/admin", { params: { search, limit: 12 }, signal }),

  downloadCsvExport: async (params = {}) => {
    const query = new URLSearchParams();
    Object.entries(params).forEach(([key, val]) => {
      if (val !== undefined && val !== null && val !== "" && val !== "ALL") {
        query.set(key, String(val));
      }
    });
    const qs = query.toString();
    const url = `${getApiOrigin()}/api/v1/admin/payments/export${qs ? `?${qs}` : ""}`;
    const res = await fetch(url, {
      credentials: "include",
      headers: { Authorization: `Bearer ${getAccessToken() || ""}` },
    });
    if (!res.ok) {
      throw new Error("Unable to export payment report CSV");
    }
    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = blobUrl;
    link.download = `payments-report-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
  },
};
