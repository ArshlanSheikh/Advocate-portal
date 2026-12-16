const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:5000/api/v1";
const REQUEST_TIMEOUT_MS = 15000;

let accessToken = null;
let onUnauthorizedHandler = null;
let refreshPromise = null;
const inflightGetRequests = new Map();

export const setAccessToken = (token) => {
  accessToken = token || null;
};

export const getAccessToken = () => accessToken;

export const registerAuthFailureHandler = (handler) => {
  onUnauthorizedHandler = handler;
};

const buildUrl = (endpoint, params) => {
  const cleanEndpoint = endpoint.startsWith("/") ? endpoint : `/${endpoint}`;
  const url = new URL(`${API_BASE_URL}${cleanEndpoint}`, window.location.origin);
  if (params && typeof params === "object") {
    Object.entries(params).forEach(([key, val]) => {
      if (val !== undefined && val !== null && val !== "") {
        url.searchParams.set(key, String(val));
      }
    });
  }
  return url.toString();
};

const refreshAccessToken = async () => {
  if (refreshPromise) return refreshPromise;

  refreshPromise = (async () => {
    try {
      const response = await fetch(`${API_BASE_URL}/auth/refresh`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
      });
      const json = await response.json().catch(() => null);
      if (!response.ok || !json?.success || !json?.data?.accessToken) {
        setAccessToken(null);
        return null;
      }
      setAccessToken(json.data.accessToken);
      return json.data;
    } catch {
      setAccessToken(null);
      return null;
    } finally {
      refreshPromise = null;
    }
  })();

  return refreshPromise;
};

export class ApiError extends Error {
  constructor(message, status = 500, errorDetail = null, isAborted = false) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.errorDetail = errorDetail;
    this.isAborted = isAborted;
  }
}

export const apiRequest = async (
  endpoint,
  {
    method = "GET",
    body = null,
    params = null,
    signal = null,
    isFormData = false,
    skipAuthRefresh = false,
    timeoutMs = REQUEST_TIMEOUT_MS,
  } = {}
) => {
  const url = buildUrl(endpoint, params);
  const upperMethod = method.toUpperCase();

  // Deduplicate identical concurrent GET requests (Stage 3 Performance Guideline)
  const dedupeKey = upperMethod === "GET" && !signal ? url : null;
  if (dedupeKey && inflightGetRequests.has(dedupeKey)) {
    return inflightGetRequests.get(dedupeKey);
  }

  const execute = async (allowRetry) => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort("TIMEOUT"), timeoutMs);

    const onExternalAbort = () => controller.abort("EXTERNAL_ABORT");
    if (signal) {
      if (signal.aborted) {
        clearTimeout(timeoutId);
        throw new ApiError("Request cancelled", 0, "ABORTED", true);
      }
      signal.addEventListener("abort", onExternalAbort, { once: true });
    }

    const headers = {};
    if (!isFormData) headers["Content-Type"] = "application/json";
    if (accessToken) headers.Authorization = `Bearer ${accessToken}`;

    try {
      const response = await fetch(url, {
        method: upperMethod,
        credentials: "include",
        headers,
        signal: controller.signal,
        body: body ? (isFormData ? body : JSON.stringify(body)) : undefined,
      });

      if (response.status === 401 && allowRetry && !skipAuthRefresh && !endpoint.includes("/auth/")) {
        const refreshed = await refreshAccessToken();
        if (refreshed?.accessToken) {
          return execute(false);
        }
        if (onUnauthorizedHandler) onUnauthorizedHandler();
      }

      const contentType = response.headers.get("content-type") || "";
      if (!contentType.includes("application/json")) {
        if (!response.ok) {
          throw new ApiError(`Unexpected response (${response.status})`, response.status);
        }
        return response;
      }

      const payload = await response.json();
      if (typeof payload !== "object" || payload === null || typeof payload.success !== "boolean") {
        throw new ApiError("Unexpected response structure from server", response.status);
      }

      if (!response.ok || !payload.success) {
        throw new ApiError(
          payload.message || "Request failed",
          response.status,
          payload.error || null
        );
      }

      return payload.data;
    } catch (err) {
      if (err instanceof ApiError) throw err;
      if (err?.name === "AbortError" || controller.signal.aborted) {
        const reason = controller.signal.reason;
        if (reason === "TIMEOUT") {
          throw new ApiError("Request timed out. Please check your connection.", 408, "TIMEOUT");
        }
        throw new ApiError("Request cancelled", 0, "ABORTED", true);
      }
      throw new ApiError(
        navigator.onLine
          ? "Unable to reach server. Please verify the backend is running."
          : "You appear to be offline. Please check your internet connection.",
        0,
        "NETWORK_ERROR"
      );
    } finally {
      clearTimeout(timeoutId);
      if (signal) signal.removeEventListener("abort", onExternalAbort);
    }
  };

  const promise = execute(true).finally(() => {
    if (dedupeKey) inflightGetRequests.delete(dedupeKey);
  });

  if (dedupeKey) inflightGetRequests.set(dedupeKey, promise);
  return promise;
};

export const getApiOrigin = () => API_BASE_URL.replace(/\/api\/v1\/?$/, "");
