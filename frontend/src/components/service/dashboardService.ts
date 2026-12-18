import apiClient from "../../lib/apiClient";

export const getAdminDashboardApi = () =>
  apiClient.get<{ data: unknown }>("/tms/dashboard/admin");

export const getEmployeeDashboardApi = (employeeId?: string) =>
  employeeId
    ? apiClient.get<{ data: unknown }>(`/tms/dashboard/employee/${employeeId}`)
    : apiClient.get<{ data: unknown }>("/tms/dashboard/employee");

export default apiClient;
