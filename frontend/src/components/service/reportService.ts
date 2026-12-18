import apiClient, { unwrapResponse } from "../../lib/apiClient";

export interface ReportSummary {
  totals: {
    totalTasks: number;
    completedTasks: number;
    inProgressTasks: number;
    overdueTasks: number;
    completionRate: number;
    totalLoggedHours: number;
  };
  statusBreakdown: Array<{ name: string; value: number }>;
  priorityBreakdown: Array<{ name: string; value: number }>;
  trend: Array<{ label: string; created: number; completed: number }>;
  departmentMetrics: Array<{
    name: string;
    total: number;
    completed: number;
    inProgress: number;
    pending: number;
  }>;
  topPerformers: Array<{
    employee_id: string;
    name: string;
    department: string;
    tasksTotal: number;
    tasksCompleted: number;
    hoursWorked: number;
  }>;
  attendanceSummary: {
    totalRecords: number;
    totalWorkingHours: number;
    averageWorkingHours: number;
  };
}

export async function getReportSummaryApi(params?: {
  from?: string;
  to?: string;
  department?: string;
  period?: "weekly" | "monthly";
}): Promise<ReportSummary> {
  const res = await apiClient.get("/tms/reports/summary", { params });
  return unwrapResponse<ReportSummary>(res);
}

export async function downloadReportExportApi(params: {
  format: "csv" | "xlsx";
  from?: string;
  to?: string;
  department?: string;
}) {
  const res = await apiClient.get("/tms/reports/export", {
    params,
    responseType: "blob",
  });
  const blob = new Blob([res.data], {
    type:
      res.headers["content-type"] ||
      (params.format === "xlsx"
        ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        : "text/csv;charset=utf-8;"),
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `tms-report-${new Date().toISOString().slice(0, 10)}.${params.format}`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
