import apiClient, { unwrapResponse } from "../../lib/apiClient";
import type { User } from "../../types";

export interface LoginResponse {
  message?: string;
  token: string;
  refreshToken: string;
  user: User;
  requiresTwoFactor?: boolean;
}

export interface UserPreferencesPayload {
  email_notifications?: boolean;
  task_notifications?: boolean;
  mention_notifications?: boolean;
  attendance_reminders?: boolean;
  daily_digest?: "off" | "morning" | "evening";
  timezone?: string;
  preferences_json?: Record<string, unknown>;
}

export interface ActiveSession {
  id: string;
  user_agent?: string | null;
  ip_address?: string | null;
  expires_at: string;
  createdAt: string;
  updatedAt: string;
  is_current?: boolean;
}

export async function getProfileApi(): Promise<User> {
  const res = await apiClient.get("/user/me/profile");
  return unwrapResponse<User>(res);
}

export async function updateMyProfileApi(data: {
  username?: string;
  phone?: string;
}): Promise<User> {
  const res = await apiClient.patch("/user/me/profile", data);
  return unwrapResponse<User>(res);
}

export async function logoutApi() {
  try {
    await apiClient.post("/user/logout");
  } finally {
    localStorage.removeItem("accessToken");
    localStorage.removeItem("refreshToken");
    localStorage.removeItem("user");
  }
}

export async function loginApi(
  identifier: string,
  password: string,
  totpCode?: string
): Promise<LoginResponse> {
  const res = await apiClient.post("/user/login", {
    identifier,
    password,
    ...(totpCode ? { totpCode } : {}),
  });
  return unwrapResponse<LoginResponse>(res);
}

export async function changePasswordApi(
  oldPassword: string,
  newPassword: string
) {
  const res = await apiClient.post("/user/change-password", {
    oldPassword,
    newPassword,
  });
  return unwrapResponse(res);
}

export async function forgotPasswordApi(email: string) {
  const res = await apiClient.post("/user/forgot-password", { email });
  return res.data;
}

export async function resetPasswordApi(
  email: string,
  otp: string,
  newPassword: string
) {
  const res = await apiClient.post("/user/reset-password", {
    email,
    otp,
    newPassword,
  });
  return res.data;
}

export const getUsersApi = async (): Promise<User[]> => {
  const res = await apiClient.get("/user");
  return unwrapResponse<User[]>(res);
};

export const getUserByIdApi = async (id: string): Promise<User> => {
  const res = await apiClient.get(`/user/${id}`);
  return unwrapResponse<User>(res);
};

export const createUserApi = async (data: Partial<User> & { password?: string }) => {
  const res = await apiClient.post("/user", data);
  return unwrapResponse(res);
};

export const updateUserApi = async (id: string, data: Partial<User>) => {
  const res = await apiClient.put(`/user/${id}`, data);
  return unwrapResponse(res);
};

export const deleteUserApi = async (id: string) => {
  const res = await apiClient.delete(`/user/${id}`);
  return unwrapResponse(res);
};

export const restoreUserApi = async (id: string) => {
  const res = await apiClient.patch(`/user/${id}/restore`);
  return unwrapResponse(res);
};

export const getUserPreferencesApi = async (): Promise<UserPreferencesPayload> => {
  const res = await apiClient.get("/user/preferences");
  return unwrapResponse<UserPreferencesPayload>(res);
};

export const updateUserPreferencesApi = async (
  payload: UserPreferencesPayload
): Promise<UserPreferencesPayload> => {
  const res = await apiClient.put("/user/preferences", payload);
  return unwrapResponse<UserPreferencesPayload>(res);
};

// Phase 8.2: Active sessions & 2FA
export const getActiveSessionsApi = async (): Promise<ActiveSession[]> => {
  const res = await apiClient.get("/user/sessions");
  return unwrapResponse<ActiveSession[]>(res);
};

export const revokeSessionApi = async (sessionId: string) => {
  const res = await apiClient.delete(`/user/sessions/${sessionId}`);
  return unwrapResponse(res);
};

export const setupTwoFactorApi = async (): Promise<{
  secret: string;
  otpauthUrl: string;
}> => {
  const res = await apiClient.post("/user/2fa/setup");
  return unwrapResponse(res);
};

export const verifyTwoFactorSetupApi = async (code: string) => {
  const res = await apiClient.post("/user/2fa/verify", { code });
  return unwrapResponse(res);
};

export const disableTwoFactorApi = async (code: string) => {
  const res = await apiClient.post("/user/2fa/disable", { code });
  return unwrapResponse(res);
};
