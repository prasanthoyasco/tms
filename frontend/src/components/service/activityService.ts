import apiClient, { unwrapResponse } from "../../lib/apiClient";

export interface ActivityLogEntry {
  id: string;
  entity_type: string;
  entity_id: string;
  action: string;
  actor_id?: string | null;
  actor_name?: string | null;
  changes_json?: Record<string, unknown> | null;
  ip_address?: string | null;
  createdAt: string;
}

export async function getActivityLogsApi(params: {
  entity_type?: string;
  entity_id?: string;
  actor_id?: string;
  page?: number;
  limit?: number;
}): Promise<{ total: number; data: ActivityLogEntry[] }> {
  const res = await apiClient.get("/tms/activity", { params });
  const payload = unwrapResponse<any>(res);
  return {
    total: payload?.total ?? 0,
    data: Array.isArray(payload?.data) ? payload.data : [],
  };
}
