import axios, { AxiosError, AxiosResponse, InternalAxiosRequestConfig } from "axios";

const BASE_URL =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:4000/api/v1";

export interface ApiEnvelope<T> {
  status?: "success" | "error";
  success?: boolean;
  message?: string;
  data: T;
  meta?: Record<string, unknown>;
}

/**
 * Single typed response unwrapper for the unified API envelope
 * ({ status: "success", message, data }).
 */
export function unwrapResponse<T>(res: AxiosResponse<ApiEnvelope<T> | T> | ApiEnvelope<T> | T): T {
  const body =
    res && typeof res === "object" && "data" in res && "status" in res && "headers" in res
      ? (res as AxiosResponse<ApiEnvelope<T> | T>).data
      : res;

  if (
    body &&
    typeof body === "object" &&
    "data" in body &&
    ("status" in body || "message" in body || "success" in body)
  ) {
    return (body as ApiEnvelope<T>).data;
  }

  return body as T;
}

interface RetryableRequestConfig extends InternalAxiosRequestConfig {
  _retry?: boolean;
}

export const apiClient = axios.create({
  baseURL: BASE_URL,
  timeout: 20000,
});

const AUTH_BYPASS_PATHS = [
  "/user/login",
  "/user/refresh-token",
  "/user/forgot-password",
  "/user/reset-password",
];

let isRefreshing = false;
let failedQueue: Array<{
  resolve: (token: string) => void;
  reject: (err: unknown) => void;
}> = [];

function processQueue(error: unknown, token: string | null = null) {
  for (const prom of failedQueue) {
    if (error || !token) {
      prom.reject(error);
    } else {
      prom.resolve(token);
    }
  }
  failedQueue = [];
}

function clearAuthAndNotify() {
  localStorage.removeItem("accessToken");
  localStorage.removeItem("refreshToken");
  localStorage.removeItem("user");
  window.dispatchEvent(new CustomEvent("auth:expired"));
}

apiClient.interceptors.request.use((config) => {
  const token = localStorage.getItem("accessToken");
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

apiClient.interceptors.response.use(
  (response) => response,
  async (error: AxiosError) => {
    const originalRequest = error.config as RetryableRequestConfig | undefined;
    const status = error.response?.status;
    const requestUrl = originalRequest?.url || "";

    const isBypassed = AUTH_BYPASS_PATHS.some((path) => requestUrl.includes(path));

    if (status === 401 && originalRequest && !originalRequest._retry && !isBypassed) {
      const refreshToken = localStorage.getItem("refreshToken");
      if (!refreshToken || refreshToken === "undefined") {
        clearAuthAndNotify();
        return Promise.reject(error);
      }

      if (isRefreshing) {
        return new Promise<string>((resolve, reject) => {
          failedQueue.push({ resolve, reject });
        }).then((newToken) => {
          if (originalRequest.headers) {
            originalRequest.headers.Authorization = `Bearer ${newToken}`;
          }
          return apiClient(originalRequest);
        });
      }

      originalRequest._retry = true;
      isRefreshing = true;

      try {
        const res = await axios.post<
          ApiEnvelope<{ token: string; refreshToken?: string }> | { token: string; refreshToken?: string }
        >(
          `${BASE_URL}/user/refresh-token`,
          { refreshToken },
          { timeout: 15000 }
        );

        const unwrapped = unwrapResponse<{ token: string; refreshToken?: string }>(res);
        const newToken = unwrapped?.token;
        if (!newToken) {
          throw new Error("No access token returned on refresh");
        }

        localStorage.setItem("accessToken", newToken);
        if (unwrapped?.refreshToken) {
          localStorage.setItem("refreshToken", unwrapped.refreshToken);
        }

        processQueue(null, newToken);

        if (originalRequest.headers) {
          originalRequest.headers.Authorization = `Bearer ${newToken}`;
        }
        return apiClient(originalRequest);
      } catch (refreshError) {
        processQueue(refreshError, null);
        clearAuthAndNotify();
        return Promise.reject(refreshError);
      } finally {
        isRefreshing = false;
      }
    }

    return Promise.reject(error);
  }
);

export default apiClient;
