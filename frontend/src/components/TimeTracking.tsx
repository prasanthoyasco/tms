import { useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";
import { Progress } from "./ui/progress";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import { Clock, Calendar, TrendingUp, ArrowUpRight, ListTodo } from "lucide-react";

import type { Task, TimeEntry, User } from "../types";
import {
  getAttendancesApi,
  type Attendance as APIAttendance,
} from "../components/service/attendanceService";
import { getTasksApi } from "../components/service/task";
import { unwrapResponse } from "../lib/apiClient";
import { PageHeader } from "./common/PageHeader";
import { EmptyState } from "./common/EmptyState";

interface TimeTrackingProps {
  tasks?: Task[];
  timeEntries?: TimeEntry[];
  currentUser: User;
}

function normalizeAttendanceResponse(res: any): APIAttendance[] {
  if (!res) return [];
  if (Array.isArray(res.data?.data)) return res.data.data;
  if (Array.isArray(res.data)) return res.data;
  if (Array.isArray(res)) return res;
  return [];
}

function parseAttendance(a: APIAttendance) {
  const checkTimes = Array.isArray(a.check_time) ? a.check_time : [];
  const signIn = a.sign_in ?? (checkTimes[0]?.check_in ?? null);
  const signOut =
    a.sign_out ??
    (checkTimes.length ? checkTimes[checkTimes.length - 1]?.check_out ?? null : null);
  return {
    id: a.id,
    employee_id: a.employee_id,
    date: a.date,
    sign_in: signIn,
    sign_out: signOut,
    duration_hours:
      typeof a.duration_hours === "number"
        ? a.duration_hours
        : a.duration_hours
        ? Number(a.duration_hours)
        : 0,
    check_time: checkTimes,
    raw: a,
  };
}

export function TimeTracking({
  tasks: propTasks = [],
  timeEntries = [],
  currentUser,
}: TimeTrackingProps) {
  const navigate = useNavigate();
  const [viewMode, setViewMode] = useState<"daily" | "weekly" | "monthly">("weekly");
  const [selectedTask, setSelectedTask] = useState<string>("all");

  const [attToday, setAttToday] = useState<any[]>([]);
  const [attRange, setAttRange] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const today = new Date().toISOString().split("T")[0];

  // Fetch tasks directly so TimeTracking works even when mounted standalone via router
  const { data: fetchedTasks = [] } = useQuery({
    queryKey: ["timetracking-tasks", currentUser.id],
    queryFn: async () => {
      const res = await getTasksApi({ limit: 100 });
      const payload = unwrapResponse<any>(res);
      const list = Array.isArray(payload)
        ? payload
        : Array.isArray(payload?.data)
        ? payload.data
        : [];
      return list.map((t: any): Task => ({
        ...t,
        id: t.id,
        title: t.title ?? "",
        description: t.description ?? "",
        status: t.status ?? "Not Started",
        priority: t.priority ?? "Medium",
        assignedTo: Array.isArray(t.assigned_to)
          ? t.assigned_to
          : t.assigned_to
          ? [t.assigned_to]
          : [],
        project: t.project?.name ?? t.project_name ?? "General",
        project_id: t.project_id ?? t.project?.id,
        timeSpent: typeof t.total_hours === "number" ? t.total_hours : 0,
        estimatedTime:
          typeof t.estimated_hours === "number"
            ? t.estimated_hours
            : typeof t.estimatedTime === "number"
            ? t.estimatedTime
            : undefined,
      }));
    },
    staleTime: 30_000,
  });

  const allTasks = propTasks.length > 0 ? propTasks : fetchedTasks;

  useEffect(() => {
    async function fetchAttendanceForRange() {
      if (!currentUser?.id) return;
      setLoading(true);
      setError(null);
      try {
        const rangeStart = new Date();
        if (viewMode === "weekly") rangeStart.setDate(rangeStart.getDate() - 6);
        else if (viewMode === "monthly") rangeStart.setDate(rangeStart.getDate() - 29);
        const fromStr = viewMode === "daily" ? today : rangeStart.toISOString().split("T")[0];

        const [todayRes, rangeRes] = await Promise.all([
          getAttendancesApi({ from_date: today, to_date: today, limit: 50 }),
          getAttendancesApi({ from_date: fromStr, to_date: today, limit: 500 }),
        ]);

        setAttToday(normalizeAttendanceResponse(todayRes).map(parseAttendance));
        setAttRange(normalizeAttendanceResponse(rangeRes).map(parseAttendance));
      } catch (err: any) {
        console.error("Failed to fetch attendance:", err);
        setError(err?.message || "Failed to fetch attendance");
        setAttToday([]);
        setAttRange([]);
      } finally {
        setLoading(false);
      }
    }

    fetchAttendanceForRange();
  }, [currentUser?.id, viewMode, today]);

  const attendanceHoursToday = useMemo(() => {
    if (!attToday.length) {
      return timeEntries
        .filter((e) => e.startTime.startsWith(today))
        .reduce((s, e) => s + (e.duration || 0), 0);
    }
    return attToday.reduce((s, a) => s + (a.duration_hours || 0), 0);
  }, [attToday, timeEntries, today]);

  const attendanceHoursRange = useMemo(() => {
    if (!attRange.length) {
      return timeEntries.reduce((s, e) => s + (e.duration || 0), 0);
    }
    return attRange.reduce((s, a) => s + (a.duration_hours || 0), 0);
  }, [attRange, timeEntries]);

  const currentEmployeeId =
    currentUser.employee_id || currentUser.employee_profile?.id || "";

  const myTasks = useMemo(() => {
    const isAdmin =
      currentUser.role === "Super Admin" || currentUser.role === "Admin";
    if (isAdmin) return allTasks;
    const myIds = [currentUser.id, currentEmployeeId].filter(Boolean).map(String);
    return allTasks.filter(
      (task) =>
        Array.isArray(task.assignedTo) &&
        task.assignedTo.map(String).some((id) => myIds.includes(id))
    );
  }, [allTasks, currentUser.role, currentUser.id, currentEmployeeId]);

  const tasksWithTime = useMemo(() => {
    return myTasks
      .filter((t) => selectedTask === "all" || t.id === selectedTask)
      .map((task) => {
        const loggedFromEntries = timeEntries
          .filter((te) => te.taskId === task.id && te.userId === currentUser.id)
          .reduce((s, e) => s + (e.duration || 0), 0);
        const totalTime =
          typeof task.timeSpent === "number" && task.timeSpent > 0
            ? task.timeSpent
            : loggedFromEntries;
        const estimated = task.estimatedTime ?? 0;
        const progress = estimated > 0 ? Math.min(100, (totalTime / estimated) * 100) : 0;
        return {
          ...task,
          actualTimeSpent: totalTime,
          timeProgress: progress,
        };
      });
  }, [myTasks, selectedTask, timeEntries, currentUser.id]);

  const rangeLabel =
    viewMode === "daily" ? "Today" : viewMode === "weekly" ? "Last 7 Days" : "Last 30 Days";

  return (
    <div className="space-y-6">
      <PageHeader
        title="Time Tracking"
        description="Monitor daily hours, task time budgets, and timesheet summaries"
      />

      {/* KPI Cards */}
      <div data-tour="timetracking-stats" className="grid gap-3 sm:gap-4 grid-cols-1 sm:grid-cols-3">
        <Card className="border-border bg-card shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Today's Hours
            </CardTitle>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <Clock className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums text-foreground">
              {attendanceHoursToday.toFixed(1)}h
            </div>
            <Progress
              value={Math.min((attendanceHoursToday / 8) * 100, 100)}
              className="mt-2 h-2"
            />
            <p className="text-xs text-muted-foreground mt-2">
              {Math.min(100, Math.round((attendanceHoursToday / 8) * 100))}% of 8h daily target
            </p>
          </CardContent>
        </Card>

        <Card className="border-border bg-card shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {rangeLabel}
            </CardTitle>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <Calendar className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums text-foreground">
              {attendanceHoursRange.toFixed(1)}h
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Total logged attendance hours
            </p>
          </CardContent>
        </Card>

        <Card className="border-border bg-card shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              Active Tasks
            </CardTitle>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <TrendingUp className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums text-foreground">
              {myTasks.filter((t) => t.status === "In Progress").length}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {myTasks.length} total assigned tasks
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card className="border-border bg-card">
        <CardContent className="p-4">
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3">
            <Select
              value={viewMode}
              onValueChange={(value: "daily" | "weekly" | "monthly") =>
                setViewMode(value)
              }
            >
              <SelectTrigger className="w-full sm:w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="daily">Daily</SelectItem>
                <SelectItem value="weekly">Weekly</SelectItem>
                <SelectItem value="monthly">Monthly</SelectItem>
              </SelectContent>
            </Select>

            <Select value={selectedTask} onValueChange={setSelectedTask}>
              <SelectTrigger className="w-full sm:w-64">
                <SelectValue placeholder="All Tasks" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Tasks</SelectItem>
                {myTasks.map((task) => (
                  <SelectItem key={task.id} value={task.id}>
                    {task.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Task Time Budgets */}
      <Card data-tour="timetracking-budgets" className="border-border bg-card">
        <CardHeader>
          <CardTitle className="text-base font-semibold">
            Task Time Logs & Estimates
          </CardTitle>
        </CardHeader>
        <CardContent>
          {tasksWithTime.length === 0 ? (
            <EmptyState
              icon={ListTodo}
              title="No tasks to track yet"
              description="Assigned tasks and their logged hours will appear here."
            />
          ) : (
            <div className="divide-y divide-border">
              {tasksWithTime.slice(0, 12).map((task) => {
                const overEstimate =
                  task.estimatedTime && task.actualTimeSpent > task.estimatedTime;
                return (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() =>
                      navigate(
                        task.project_id
                          ? `/projects/${task.project_id}/tasks/${task.id}`
                          : `/tasks/${task.id}`
                      )
                    }
                    className="flex w-full flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5 px-2 -mx-2 rounded-lg text-left hover:bg-muted/50 transition-colors"
                  >
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-foreground truncate">
                          {task.title}
                        </span>
                        <Badge variant="secondary" className="text-[11px] shrink-0">
                          {task.status}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground truncate">
                        {task.project || "General"}
                      </p>
                    </div>

                    <div className="flex items-center gap-4 sm:w-64 shrink-0">
                      <div className="flex-1 space-y-1">
                        <div className="flex justify-between text-xs tabular-nums">
                          <span
                            className={
                              overEstimate
                                ? "font-semibold text-rose-600 dark:text-rose-400"
                                : "font-medium text-foreground"
                            }
                          >
                            {task.actualTimeSpent.toFixed(1)}h
                          </span>
                          <span className="text-muted-foreground">
                            {task.estimatedTime ? `/ ${task.estimatedTime}h est.` : "No estimate"}
                          </span>
                        </div>
                        {task.estimatedTime ? (
                          <Progress value={task.timeProgress} className="h-1.5" />
                        ) : null}
                      </div>
                      <ArrowUpRight className="h-4 w-4 text-muted-foreground shrink-0" />
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Timesheet Summary */}
      <Card data-tour="timetracking-summary" className="border-border bg-card">
        <CardHeader>
          <CardTitle className="text-base font-semibold">
            Timesheet Summary ({rangeLabel})
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-6 md:grid-cols-2">
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Daily Breakdown
              </h3>
              <div className="divide-y divide-border text-sm">
                {attRange.slice(-7).map((d: any) => (
                  <div key={`${d.id}-${d.date}`} className="flex justify-between py-2">
                    <span className="text-muted-foreground">{d.date}</span>
                    <span className="font-medium tabular-nums text-foreground">
                      {(d.duration_hours || 0).toFixed(1)}h
                    </span>
                  </div>
                ))}
                {attRange.length === 0 && (
                  <p className="text-xs text-muted-foreground py-3">
                    No attendance logs in this range.
                  </p>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                Project Breakdown
              </h3>
              <div className="divide-y divide-border text-sm">
                {Array.from(new Set(myTasks.map((t) => t.project || "General"))).map(
                  (project) => {
                    const projectTasks = tasksWithTime.filter(
                      (t) => (t.project || "General") === project
                    );
                    const projectTime = projectTasks.reduce(
                      (sum, t) => sum + t.actualTimeSpent,
                      0
                    );
                    return (
                      <div key={project} className="flex justify-between py-2">
                        <span className="text-muted-foreground truncate pr-4">
                          {project}
                        </span>
                        <span className="font-medium tabular-nums text-foreground shrink-0">
                          {projectTime.toFixed(1)}h
                        </span>
                      </div>
                    );
                  }
                )}
                {myTasks.length === 0 && (
                  <p className="text-xs text-muted-foreground py-3">
                    No project hours recorded yet.
                  </p>
                )}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {loading && (
        <div className="text-xs text-muted-foreground">Refreshing attendance data...</div>
      )}
      {error && <div className="text-xs text-destructive">Error: {error}</div>}
    </div>
  );
}

export default TimeTracking;
