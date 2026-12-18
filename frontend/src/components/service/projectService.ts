import apiClient from "../../lib/apiClient";

export interface Project {
  id: string;
  name: string;
  description?: string;
  start_date?: string;
  end_date?: string;
  given_enddate?: string;
  status?: "Not Started" | "In Progress" | "Completed" | "On Hold" | "Cancelled";
  timetaken?: string;
  total_hours?: number;
  project_lead: string;
  lead?: { id: string; name: string; email: string };
  members?: { id: string; name: string; email: string; department?: string; position?: string }[];
  is_active: boolean;
  createdAt?: string;
  updatedAt?: string;
  attachments?: { name: string; url: string; type: string; key?: string }[];
  team_members?: string[];
}

export interface ProjectTimeByDateEmployee {
  employee_id: string;
  employee_name: string;
  work_date: string;
  total_hours: number;
}

export interface ProjectEmployeeTotal {
  employee_id: string;
  employee_name: string;
  task_total_hours: number;
}

export interface ProjectTimeReport {
  project: Project;
  perDateEmployee: ProjectTimeByDateEmployee[];
  perEmployeeTaskTotals: ProjectEmployeeTotal[];
  projectTotals: {
    total_from_timings: number;
    total_from_task_hours: number;
    grand_total: number;
  };
}

export const getProjectsApi = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
  status?: string;
  is_active?: boolean;
}) => {
  const res = await apiClient.get("/tms/project/project", { params });
  return res.data;
};

export const getProjectByIdApi = async (id: string): Promise<Project> => {
  const res = await apiClient.get(`/tms/project/project/${id}`);
  return res.data;
};

export const createProjectApi = async (data: Partial<Project> | FormData) => {
  const isFormData = data instanceof FormData;
  const headers = isFormData ? { "Content-Type": "multipart/form-data" } : undefined;
  const res = await apiClient.post("/tms/project/project", data, { headers });
  return res.data;
};

export const updateProjectApi = async (
  id: string,
  data: Partial<Project> | FormData
) => {
  const isFormData = data instanceof FormData;
  const headers = isFormData ? { "Content-Type": "multipart/form-data" } : undefined;
  const res = await apiClient.put(`/tms/project/project/${id}`, data, { headers });
  return res.data;
};

export const deleteProjectApi = async (id: string) => {
  const res = await apiClient.delete(`/tms/project/project/${id}`);
  return res.data;
};

export const restoreProjectApi = async (id: string) => {
  const res = await apiClient.patch(`/tms/project/project/${id}/restore`);
  return res.data;
};

export const getProjectTimeReportApi = async (
  projectId: string,
  params?: { from?: string; to?: string }
): Promise<ProjectTimeReport> => {
  const res = await apiClient.get(`/tms/project/project/${projectId}/time-report`, {
    params,
  });
  return res.data;
};

export const deleteProjectAttachmentApi = async (projectId: string, keyOrUrl: string) => {
  const res = await apiClient.delete(`/tms/project/project/${projectId}/attachments`, {
    data: { key: keyOrUrl },
  });
  return res.data;
};
