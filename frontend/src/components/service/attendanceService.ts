import apiClient from "../../lib/apiClient";

export interface MiniEmployee {
  id: string;
  name?: string;
  email?: string;
  phone?: string;
  position?: string;
  department?: string;
}

export interface CheckTime {
  check_in?: string;
  check_out?: string;
}

export interface Attendance {
  id: string;
  employee_id: string;
  date: string;
  check_time?: CheckTime[] | null;
  duration_hours?: number | null;
  sign_in?: string | null;
  sign_out?: string | null;
  is_active?: boolean;
  createdAt?: string;
  updatedAt?: string;
  employee?: MiniEmployee | null;
}

export type CreateAttendancePayload = {
  employee_id?: string;
  date: string;
  action?: "check_in" | "check_out" | "sign_in" | "sign_out";
  time?: string;
  check_in?: string;
  check_out?: string;
  check_time?: CheckTime[];
  duration_hours?: number;
  sign_in?: string;
  sign_out?: string;
  is_active?: boolean;
};

export type UpdateAttendancePayload = Partial<{
  date: string;
  check_time: CheckTime[];
  check_in: string;
  check_out: string;
  duration_hours: number;
  sign_in: string;
  sign_out: string;
  is_active: boolean;
}>;

export type GetAttendancesParams = {
  page?: number;
  limit?: number;
  employee_id?: string;
  from_date?: string;
  to_date?: string;
  is_active?: boolean;
  search?: string;
  sort_by?: string;
  sort_order?: "ASC" | "DESC";
};

export const getAttendancesApi = async (params?: GetAttendancesParams) => {
  const res = await apiClient.get("/tms/employee/attendance", { params });
  return res.data;
};

export const getAttendanceByIdApi = async (id: string): Promise<Attendance> => {
  const res = await apiClient.get(`/tms/employee/attendance/${id}`);
  return res.data.data ?? res.data;
};

export const createAttendanceApi = async (payload: CreateAttendancePayload) => {
  const res = await apiClient.post("/tms/employee/attendance", payload);
  return res.data;
};

export const updateAttendanceApi = async (
  id: string,
  payload: UpdateAttendancePayload
) => {
  const res = await apiClient.put(`/tms/employee/attendance/${id}`, payload);
  return res.data;
};

export const deleteAttendanceApi = async (id: string) => {
  const res = await apiClient.delete(`/tms/employee/attendance/${id}`);
  return res.data;
};

export const restoreAttendanceApi = async (id: string) => {
  const res = await apiClient.patch(`/tms/employee/attendance/${id}/restore`);
  return res.data;
};

export const getTodayAttendanceApi = async () => {
  const res = await apiClient.get("/tms/employee/attendancetoday");
  return res.data;
};

export const getAttendancesByEmployeeApi = async (
  employeeId: string,
  params?: { page?: number; limit?: number; from_date?: string; to_date?: string }
) => {
  const res = await apiClient.get("/tms/employee/attendance", {
    params: { ...params, employee_id: employeeId },
  });
  return res.data;
};
