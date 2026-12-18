import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import {
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import {
  Download,
  TrendingUp,
  TrendingDown,
  Clock,
  CheckCircle,
  AlertCircle,
  FileSpreadsheet,
} from "lucide-react";
import {
  getReportSummaryApi,
  downloadReportExportApi,
} from "./service/reportService";
import Loading from "./loading";

const COLORS = ["#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899"];
const DEPARTMENTS = ["HR", "Finance", "IT", "Operations", "Marketing", "Sales"];

export function Reports() {
  const [reportType, setReportType] = useState<"weekly" | "monthly">("weekly");
  const [selectedDepartment, setSelectedDepartment] = useState<string>("All");
  const [fromDate, setFromDate] = useState<string>("");
  const [toDate, setToDate] = useState<string>("");
  const [exporting, setExporting] = useState<"csv" | "xlsx" | null>(null);

  const queryParams = {
    period: reportType,
    ...(selectedDepartment !== "All" ? { department: selectedDepartment } : {}),
    ...(fromDate ? { from: fromDate } : {}),
    ...(toDate ? { to: toDate } : {}),
  };

  const { data, isLoading, error, refetch } = useQuery({
    queryKey: ["reports-summary", queryParams],
    queryFn: () => getReportSummaryApi(queryParams),
    staleTime: 60_000,
  });

  const handleExport = async (format: "csv" | "xlsx") => {
    try {
      setExporting(format);
      await downloadReportExportApi({
        format,
        ...(selectedDepartment !== "All" ? { department: selectedDepartment } : {}),
        ...(fromDate ? { from: fromDate } : {}),
        ...(toDate ? { to: toDate } : {}),
      });
    } catch (err: any) {
      alert(err?.response?.data?.message || "Failed to export report");
    } finally {
      setExporting(null);
    }
  };

  if (isLoading && !data) return Loading();

  if (error) {
    const msg =
      (error as { response?: { data?: { message?: string } }; message?: string })
        ?.response?.data?.message ||
      (error as Error)?.message ||
      "Failed to load report data";
    return (
      <div className="flex flex-col items-center justify-center h-96">
        <AlertCircle className="h-12 w-12 text-red-600 mb-4" />
        <p className="text-red-600 mb-4">{msg}</p>
        <Button onClick={() => refetch()}>Retry</Button>
      </div>
    );
  }

  const totals = data?.totals ?? {
    totalTasks: 0,
    completedTasks: 0,
    inProgressTasks: 0,
    overdueTasks: 0,
    completionRate: 0,
    totalLoggedHours: 0,
  };
  const taskStatusData = (data?.statusBreakdown || []).filter((s) => s.value > 0);
  const priorityData = data?.priorityBreakdown || [];
  const trendData = data?.trend || [];
  const departmentTaskData = data?.departmentMetrics || [];
  const userPerformanceData = data?.topPerformers || [];
  const attendanceSummary = data?.attendanceSummary ?? {
    totalRecords: 0,
    totalWorkingHours: 0,
    averageWorkingHours: 0,
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1>Reports & Analytics</h1>
          <p className="text-gray-500">
            Full server-aggregated performance and productivity insights
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => handleExport("csv")}
            disabled={exporting !== null}
          >
            <Download className="mr-2 h-4 w-4" />
            {exporting === "csv" ? "Exporting..." : "Export CSV"}
          </Button>
          <Button
            variant="outline"
            onClick={() => handleExport("xlsx")}
            disabled={exporting !== null}
          >
            <FileSpreadsheet className="mr-2 h-4 w-4" />
            {exporting === "xlsx" ? "Exporting..." : "Export XLSX"}
          </Button>
        </div>
      </div>

      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-wrap items-center gap-4">
            <Select
              value={reportType}
              onValueChange={(value: "weekly" | "monthly") => setReportType(value)}
            >
              <SelectTrigger className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="weekly">Weekly</SelectItem>
                <SelectItem value="monthly">Monthly</SelectItem>
              </SelectContent>
            </Select>
            <Select value={selectedDepartment} onValueChange={setSelectedDepartment}>
              <SelectTrigger className="w-56">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All Departments</SelectItem>
                {DEPARTMENTS.map((dept) => (
                  <SelectItem key={dept} value={dept}>
                    {dept}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-500">From</span>
              <Input
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="w-40"
              />
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs text-gray-500">To</span>
              <Input
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="w-40"
              />
            </div>
            {(fromDate || toDate || selectedDepartment !== "All") && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setFromDate("");
                  setToDate("");
                  setSelectedDepartment("All");
                }}
              >
                Clear Filters
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 md:grid-cols-4">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm">Total Tasks</CardTitle>
            <CheckCircle className="h-4 w-4 text-blue-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl">{totals.totalTasks}</div>
            <p className="flex items-center text-xs text-green-600">
              <TrendingUp className="mr-1 h-3 w-3" />
              {totals.completedTasks} completed
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm">Completion Rate</CardTitle>
            <TrendingUp className="h-4 w-4 text-green-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl">{totals.completionRate.toFixed(1)}%</div>
            <p className="text-xs text-gray-500">
              {totals.completedTasks} of {totals.totalTasks} tasks
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm">Overdue Tasks</CardTitle>
            <TrendingDown className="h-4 w-4 text-red-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl">{totals.overdueTasks}</div>
            <p className="text-xs text-red-600">Require attention</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm">Avg Working Hours</CardTitle>
            <Clock className="h-4 w-4 text-orange-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl">
              {attendanceSummary.averageWorkingHours.toFixed(1)}h
            </div>
            <p className="text-xs text-gray-500">Per attendance log</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Task Status Distribution</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie
                  data={taskStatusData}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ name, percent }) =>
                    `${name}: ${(percent * 100).toFixed(0)}%`
                  }
                  outerRadius={100}
                  fill="#8884d8"
                  dataKey="value"
                >
                  {taskStatusData.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Task Priority Distribution</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={priorityData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" />
                <YAxis />
                <Tooltip />
                <Bar dataKey="value" fill="#3b82f6" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>
              {reportType === "weekly" ? "Weekly" : "Monthly"} Trend
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={trendData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="label" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="created"
                  stroke="#3b82f6"
                  name="Created"
                />
                <Line
                  type="monotone"
                  dataKey="completed"
                  stroke="#10b981"
                  name="Completed"
                />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Department Performance</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={departmentTaskData}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" />
                <YAxis />
                <Tooltip />
                <Legend />
                <Bar dataKey="completed" fill="#10b981" name="Completed" />
                <Bar dataKey="inProgress" fill="#f59e0b" name="In Progress" />
                <Bar dataKey="pending" fill="#ef4444" name="Not Started" />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Top Performers</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {userPerformanceData.map((user, index) => (
              <div
                key={user.employee_id || index}
                className="flex items-center justify-between border-b pb-4 last:border-0"
              >
                <div className="flex items-center gap-4">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-blue-100">
                    <span className="text-sm">{index + 1}</span>
                  </div>
                  <div>
                    <p className="text-sm">{user.name}</p>
                    <p className="text-xs text-gray-500">{user.department}</p>
                  </div>
                </div>
                <div className="flex items-center gap-6 text-sm">
                  <div className="text-center">
                    <p className="text-gray-500">Tasks</p>
                    <p className="text-lg">
                      {user.tasksCompleted}/{user.tasksTotal}
                    </p>
                  </div>
                  <div className="text-center">
                    <p className="text-gray-500">Hours</p>
                    <p className="text-lg">{user.hoursWorked.toFixed(0)}h</p>
                  </div>
                  <Badge variant="default">
                    {user.tasksTotal > 0
                      ? ((user.tasksCompleted / user.tasksTotal) * 100).toFixed(0)
                      : 0}
                    % Rate
                  </Badge>
                </div>
              </div>
            ))}
            {userPerformanceData.length === 0 && (
              <p className="text-sm text-gray-500 text-center py-4">
                No employee data available
              </p>
            )}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Report Summary</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div className="rounded-lg border p-4">
              <h3 className="mb-2">Task Statistics</h3>
              <div className="grid grid-cols-4 gap-4 text-sm">
                <div>
                  <p className="text-gray-500">Total</p>
                  <p className="text-lg">{totals.totalTasks}</p>
                </div>
                <div>
                  <p className="text-gray-500">Completed</p>
                  <p className="text-lg text-green-600">{totals.completedTasks}</p>
                </div>
                <div>
                  <p className="text-gray-500">In Progress</p>
                  <p className="text-lg text-blue-600">{totals.inProgressTasks}</p>
                </div>
                <div>
                  <p className="text-gray-500">Overdue</p>
                  <p className="text-lg text-red-600">{totals.overdueTasks}</p>
                </div>
              </div>
            </div>

            <div className="rounded-lg border p-4">
              <h3 className="mb-2">Attendance & Hours</h3>
              <div className="grid grid-cols-3 gap-4 text-sm">
                <div>
                  <p className="text-gray-500">Total Records</p>
                  <p className="text-lg">{attendanceSummary.totalRecords}</p>
                </div>
                <div>
                  <p className="text-gray-500">Total Hours</p>
                  <p className="text-lg">
                    {attendanceSummary.totalWorkingHours.toFixed(0)}h
                  </p>
                </div>
                <div>
                  <p className="text-gray-500">Average Hours</p>
                  <p className="text-lg">
                    {attendanceSummary.averageWorkingHours.toFixed(1)}h
                  </p>
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
