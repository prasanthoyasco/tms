import apiClient from "../../lib/apiClient";

export interface Employee {
  id: string;
  name: string;
  email: string;
  phone?: string;
  image_url?: string;
  position?: string;
  department?: "HR" | "Finance" | "IT" | "Operations" | "Marketing" | "Sales";
  hire_date?: string;
  is_active: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export const getEmployeesApi = async (params?: {
  page?: number;
  limit?: number;
  search?: string;
  department?: string;
}) => {
  const res = await apiClient.get("/tms/employee/employee", { params });
  return res.data;
};

export const getEmployeeByIdApi = async (id: string): Promise<Employee> => {
  const res = await apiClient.get(`/tms/employee/employee/${id}`);
  return res.data;
};

export const createEmployeeApi = async (data: Partial<Employee>) => {
  const res = await apiClient.post("/tms/employee/employee", data);
  return res.data;
};

export const updateEmployeeApi = async (
  id: string,
  data: Partial<Employee>
) => {
  const res = await apiClient.put(`/tms/employee/employee/${id}`, data);
  return res.data;
};

export const deleteEmployeeApi = async (id: string) => {
  const res = await apiClient.delete(`/tms/employee/employee/${id}`);
  return res.data;
};

export const restoreEmployeeApi = async (id: string) => {
  const res = await apiClient.patch(`/tms/employee/employee/${id}/restore`);
  return res.data;
};

export const bulkUploadEmployeesApi = async (file: File) => {
  const formData = new FormData();
  formData.append("file", file);

  const res = await apiClient.post(
    "/tms/employee/employee/employee-bulk-upload",
    formData,
    {
      headers: {
        "Content-Type": "multipart/form-data",
      },
    }
  );

  return res.data;
};
