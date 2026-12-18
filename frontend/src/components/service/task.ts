import apiClient from "../../lib/apiClient";
import type {
  TaskPriority,
  TaskStatus,
  Subtask,
  TaskDependency,
  RecurrenceRule,
  TaskTiming,
} from "../../types";

export type {
  TaskPriority,
  TaskStatus,
  Subtask,
  TaskDependency,
  RecurrenceRule,
  TaskTiming,
};

export interface TaskPayload {
  title: string;
  description?: string;
  notes?: string;

  priority?: TaskPriority;
  status?: TaskStatus;

  due_date_and_time?: string;
  start_date?: string;
  end_date?: string;

  timetaken?: string;
  total_hours?: string | number;
  estimated_hours?: number | null;
  tags?: string[];
  subtasks?: Array<{ title: string; is_completed?: boolean; sort_order?: number }>;
  depends_on?: string[];
  recurrence_rule?: RecurrenceRule | null;

  project_id: string;
  assigned_to: string | string[];

  is_active?: boolean;
}

export interface Task extends Omit<TaskPayload, "subtasks"> {
  id: string;
  createdAt: string;
  updatedAt: string;

  created_by?: string;
  created_by_name?: string;
  created_by_email?: string;

  updated_by?: string;
  updated_by_name?: string;
  updated_by_email?: string;

  estimatedTime?: number;
  subtasks?: Subtask[];
  dependencies?: TaskDependency[];
  assignees?: { id: string; name: string; email: string }[];
  assignee?: { id: string; name: string; email: string } | null;
  project?: {
    id: string;
    name: string;
    status?: string;
    timetaken?: string;
    total_hours?: number;
    project_lead?: string;
  };
  attachments?: { name: string; url: string; type: string; key?: string }[];
}

export interface TaskDiscussion {
  id: string;
  task_id: string;
  user_id: string;
  message: string;
  attachments?: { name: string; url: string; type: string; key?: string }[];
  createdAt: string;
  user?: {
    id: string;
    name: string;
    email: string;
    image_url?: string;
  };
}

export interface ApiResponse<T> {
  status?: string;
  success?: boolean;
  message: string;
  data: T;
}

export const createTaskApi = (data: TaskPayload | FormData) => {
  const isFormData = data instanceof FormData;
  const headers = isFormData ? { "Content-Type": "multipart/form-data" } : undefined;
  return apiClient.post<ApiResponse<Task>>("/tms/task/task", data, { headers });
};

export const getTasksApi = (params?: Record<string, unknown>) =>
  apiClient.get<ApiResponse<Task[]>>("/tms/task/task", { params });

export const getTaskByIdApi = (id: string) =>
  apiClient.get<ApiResponse<Task>>(`/tms/task/task/${id}`);

export const updateTaskApi = (
  id: string,
  data: Partial<TaskPayload> | FormData
) => {
  const isFormData = data instanceof FormData;
  const headers = isFormData ? { "Content-Type": "multipart/form-data" } : undefined;
  return apiClient.put<ApiResponse<Task>>(`/tms/task/task/${id}`, data, { headers });
};

export const deleteTaskApi = (id: string) =>
  apiClient.delete<ApiResponse<null>>(`/tms/task/task/${id}`);

export const restoreTaskApi = (id: string) =>
  apiClient.patch<ApiResponse<Task>>(`/tms/task/task/${id}/restore`);

export const getTaskByProjectApi = (projectId: string) =>
  apiClient.get<ApiResponse<Task[]>>(`/tms/task/task/project/${projectId}`);

export const getMyTasksApi = () =>
  apiClient.get<ApiResponse<Task[]>>("/tms/task/task/employee/me");

// 4.1 Subtasks API
export const createSubtaskApi = (
  taskId: string,
  data: { title: string; is_completed?: boolean; sort_order?: number }
) => apiClient.post<ApiResponse<Subtask>>(`/tms/task/task/${taskId}/subtasks`, data);

export const updateSubtaskApi = (
  taskId: string,
  subtaskId: string,
  data: { title?: string; is_completed?: boolean; completed?: boolean; sort_order?: number }
) =>
  apiClient.patch<ApiResponse<Subtask>>(
    `/tms/task/task/${taskId}/subtasks/${subtaskId}`,
    data
  );

export const deleteSubtaskApi = (taskId: string, subtaskId: string) =>
  apiClient.delete<ApiResponse<{ message: string }>>(
    `/tms/task/task/${taskId}/subtasks/${subtaskId}`
  );

// 4.2 Manual Time Logging API
export const getTaskTimingsApi = (taskId: string) =>
  apiClient.get<ApiResponse<TaskTiming[]>>(`/tms/task/task/${taskId}/timings`);

export const addManualTaskTimingApi = (
  taskId: string,
  data: {
    duration_hours?: number;
    start_time?: string;
    end_time?: string;
    notes?: string;
    employee_id?: string;
  }
) => apiClient.post<ApiResponse<TaskTiming>>(`/tms/task/task/${taskId}/timings`, data);

// 4.4 Dependencies API
export const addTaskDependencyApi = (taskId: string, dependsOnTaskId: string) =>
  apiClient.post<ApiResponse<TaskDependency>>(
    `/tms/task/task/${taskId}/dependencies`,
    { depends_on_task_id: dependsOnTaskId }
  );

export const removeTaskDependencyApi = (taskId: string, dependsOnTaskId: string) =>
  apiClient.delete<ApiResponse<{ message: string }>>(
    `/tms/task/task/${taskId}/dependencies/${dependsOnTaskId}`
  );

// 7.2 Delete Task Attachment API
export const deleteTaskAttachmentApi = (taskId: string, keyOrUrl: string) =>
  apiClient.delete<ApiResponse<Task>>(`/tms/task/task/${taskId}/attachments`, {
    data: { key: keyOrUrl },
  });

// Discussions API
export const getTaskDiscussionsApi = (taskId: string) =>
  apiClient.get<ApiResponse<TaskDiscussion[]>>(`/tms/discussion/${taskId}`);

export const addTaskDiscussionApi = (
  taskId: string,
  data: { message: string } | FormData
) => {
  const isFormData = data instanceof FormData;
  const headers = isFormData ? { "Content-Type": "multipart/form-data" } : undefined;
  return apiClient.post<ApiResponse<TaskDiscussion>>(
    `/tms/discussion/${taskId}`,
    data,
    { headers }
  );
};

export const deleteTaskDiscussionApi = (id: string) =>
  apiClient.delete<ApiResponse<null>>(`/tms/discussion/${id}`);
