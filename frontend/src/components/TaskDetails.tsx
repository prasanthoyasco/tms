import React, { useState, useEffect, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Textarea } from "./ui/textarea";
import { Progress } from "./ui/progress";
import { Separator } from "./ui/separator";
import { Avatar, AvatarFallback } from "./ui/avatar";
import {
  ArrowLeft,
  Calendar,
  User,
  Clock,
  FileText,
  CheckCircle2,
  Circle,
  Paperclip,
  X,
  Plus,
  Trash2,
  Link2,
  Repeat,
  History,
} from "lucide-react";
import type {
  Task,
  User as UserType,
  TaskStatus,
  TaskPriority,
  TaskTiming,
} from "../types";
import {
  getTaskByIdApi,
  updateTaskApi,
  getTaskDiscussionsApi,
  addTaskDiscussionApi,
  createSubtaskApi,
  updateSubtaskApi,
  deleteSubtaskApi,
  getTaskTimingsApi,
  addManualTaskTimingApi,
  addTaskDependencyApi,
  removeTaskDependencyApi,
  deleteTaskAttachmentApi,
  getTasksApi,
  type TaskDiscussion,
} from "./service/task";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "./ui/select";
import { Linkify } from "./ui/linkify";
import { openAuthenticatedAttachment } from "../lib/fileDownload";
import LogoLoader from "./LogoLoader";
import {
  getActivityLogsApi,
  type ActivityLogEntry,
} from "./service/activityService";
import { toast } from "sonner";

interface TaskDetailsProps {
  task?: Task;
  taskId?: string;
  users?: UserType[];
  employees?: Array<{ id: string; name?: string; email?: string }>;
  currentUser: UserType;
  onBack: () => void;
  inDrawer?: boolean;
}

function extractResponseData<T = any>(res: any): T {
  if (!res) return undefined as unknown as T;
  if (res.data === undefined) return res as T;
  const d = res.data;
  if (d && d.data !== undefined) {
    const d2 = d.data;
    if (d2 && d2.data !== undefined) return d2.data as T;
    return d2 as T;
  }
  return d as T;
}

export function TaskDetails({
  task: propTask,
  taskId,
  users = [],
  employees = [],
  currentUser,
  onBack,
  inDrawer = false,
}: TaskDetailsProps) {
  const [task, setTask] = useState<Task | null>(propTask || null);
  const [loading, setLoading] = useState(!propTask);
  const [statusUpdating, setStatusUpdating] = useState(false);

  // Discussions State
  const [discussions, setDiscussions] = useState<TaskDiscussion[]>([]);
  const [discussionMessage, setDiscussionMessage] = useState("");
  const [discussionFile, setDiscussionFile] = useState<File | null>(null);
  const [sendingDiscussion, setSendingDiscussion] = useState(false);

  // Subtasks State
  const [newSubtaskTitle, setNewSubtaskTitle] = useState("");
  const [subtaskBusy, setSubtaskBusy] = useState(false);

  // Timings State
  const [timings, setTimings] = useState<TaskTiming[]>([]);
  const [manualHours, setManualHours] = useState("");
  const [manualNotes, setManualNotes] = useState("");
  const [loggingTime, setLoggingTime] = useState(false);

  // Dependencies State
  const [availableTasks, setAvailableTasks] = useState<
    Array<{ id: string; title: string; status: string }>
  >([]);
  const [selectedDepTaskId, setSelectedDepTaskId] = useState("");
  const [depBusy, setDepBusy] = useState(false);

  // Activity Timeline State (Phase 8.1)
  const [activityLogs, setActivityLogs] = useState<ActivityLogEntry[]>([]);

  const effectiveTaskId = taskId || propTask?.id;
  const currentEmployeeId =
    currentUser.employee_id || currentUser.employee_profile?.id || null;
  const isAdmin =
    currentUser.role === "Super Admin" || currentUser.role === "Admin";
  const isProjectLead = Boolean(
    currentEmployeeId &&
      task?.project_obj?.project_lead &&
      String(task.project_obj.project_lead) === String(currentEmployeeId)
  );
  const canManageTask = isAdmin || isProjectLead;

  const fetchDiscussions = useCallback(async (id: string) => {
    try {
      const discRes = await getTaskDiscussionsApi(id);
      const data = extractResponseData<TaskDiscussion[]>(discRes);
      setDiscussions(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Failed to load discussions", err);
    }
  }, []);

  const fetchTimings = useCallback(async (id: string) => {
    try {
      const res = await getTaskTimingsApi(id);
      const data = extractResponseData<TaskTiming[]>(res);
      setTimings(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error("Failed to load timings", err);
    }
  }, []);

  const fetchActivity = useCallback(async (id: string) => {
    try {
      const res = await getActivityLogsApi({
        entity_type: "task",
        entity_id: id,
        limit: 20,
      });
      setActivityLogs(res.data || []);
    } catch {
      setActivityLogs([]);
    }
  }, []);

  const fetchTask = useCallback(
    async (silentBackground = false) => {
      if (!effectiveTaskId) return;
      if (!silentBackground) setLoading(true);
      try {
        const res = await getTaskByIdApi(effectiveTaskId);
        const taskData = extractResponseData<any>(res) || (res as any).data || res;

        const mappedTask: Task = {
          ...taskData,
          id: taskData.id,
          title: taskData.title ?? "",
          description: taskData.description ?? "",
          status: (taskData.status as TaskStatus) ?? "Not Started",
          priority: (taskData.priority as TaskPriority) ?? "Medium",
          assignedTo: Array.isArray(taskData.assigned_to)
            ? taskData.assigned_to
            : taskData.assigned_to
            ? [taskData.assigned_to]
            : taskData.assignee?.id
            ? [taskData.assignee.id]
            : [],
          assignedBy: taskData.created_by ?? undefined,
          createdAt:
            taskData.createdAt ?? taskData.created_at ?? new Date().toISOString(),
          dueDate: taskData.due_date_and_time ?? null,
          project: taskData.project?.name ?? taskData.project_id ?? "",
          project_id: taskData.project_id ?? taskData.project?.id,
          department: taskData.department ?? null,
          tags: Array.isArray(taskData.tags) ? taskData.tags : [],
          timeSpent:
            typeof taskData.timeSpent !== "undefined"
              ? taskData.timeSpent
              : typeof taskData.total_hours === "number"
              ? taskData.total_hours
              : undefined,
          estimatedTime:
            typeof taskData.estimated_hours === "number"
              ? taskData.estimated_hours
              : typeof taskData.estimatedTime === "number"
              ? taskData.estimatedTime
              : undefined,
          estimated_hours:
            typeof taskData.estimated_hours === "number"
              ? taskData.estimated_hours
              : null,
          subtasks: Array.isArray(taskData.subtasks)
            ? taskData.subtasks.map((st: any) => ({
                ...st,
                completed: Boolean(st.completed ?? st.is_completed),
                is_completed: Boolean(st.is_completed ?? st.completed),
              }))
            : [],
          dependencies: Array.isArray(taskData.dependencies)
            ? taskData.dependencies
            : [],
          recurrence_rule: taskData.recurrence_rule ?? null,
          attachments: Array.isArray(taskData.attachments)
            ? taskData.attachments
            : [],
          comments: taskData.comments ?? [],
          total_hours:
            typeof taskData.total_hours !== "undefined"
              ? taskData.total_hours
              : null,
          timetaken: taskData.timetaken ?? null,
          assignees: taskData.assignees ?? [],
          assignee: taskData.assignee ?? null,
          created_by_name: taskData.created_by_name ?? null,
          project_obj: taskData.project ?? null,
        };

        setTask(mappedTask);
        if (!silentBackground) {
          fetchDiscussions(effectiveTaskId);
          fetchTimings(effectiveTaskId);
        }
        fetchActivity(effectiveTaskId);
      } catch (error) {
        console.error("Failed to fetch task:", error);
      } finally {
        if (!silentBackground) setLoading(false);
      }
    },
    [effectiveTaskId, fetchDiscussions, fetchTimings, fetchActivity]
  );

  useEffect(() => {
    if (taskId && !propTask) {
      fetchTask();
    } else if (propTask) {
      setTask(propTask);
      fetchDiscussions(propTask.id);
      fetchTimings(propTask.id);
    }
  }, [taskId, propTask, fetchTask, fetchDiscussions, fetchTimings]);

  useEffect(() => {
    if (!canManageTask || !task?.project_id) return;
    getTasksApi({ project_id: task.project_id, limit: 100 })
      .then((res) => {
        const payload = extractResponseData<any>(res);
        const list = Array.isArray(payload)
          ? payload
          : Array.isArray(payload?.data)
          ? payload.data
          : [];
        setAvailableTasks(
          list
            .filter((t: any) => t.id !== task.id)
            .map((t: any) => ({ id: t.id, title: t.title, status: t.status }))
        );
      })
      .catch(() => {});
  }, [canManageTask, task?.project_id, task?.id]);

  // Listen to SSE real-time updates for this task
  useEffect(() => {
    if (!effectiveTaskId) return;
    const onTaskUpdated = (evt: Event) => {
      const detail = (evt as CustomEvent).detail;
      if (!detail?.taskId || String(detail.taskId) === String(effectiveTaskId)) {
        fetchTask(true);
        fetchTimings(effectiveTaskId);
      }
    };
    const onDiscussionCreated = (evt: Event) => {
      const detail = (evt as CustomEvent).detail;
      if (!detail?.taskId || String(detail.taskId) === String(effectiveTaskId)) {
        fetchDiscussions(effectiveTaskId);
      }
    };
    window.addEventListener("tms:task:updated", onTaskUpdated);
    window.addEventListener("tms:discussion:created", onDiscussionCreated);
    return () => {
      window.removeEventListener("tms:task:updated", onTaskUpdated);
      window.removeEventListener("tms:discussion:created", onDiscussionCreated);
    };
  }, [effectiveTaskId, fetchTask, fetchTimings, fetchDiscussions]);

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center gap-3 py-16">
        <LogoLoader size={64} label="Loading task details..." />
        <p className="text-sm text-gray-500">Loading task details...</p>
      </div>
    );
  }

  if (!task) {
    return (
      <div className="space-y-6">
        <Button variant="ghost" size="icon" onClick={onBack}>
          <ArrowLeft className="h-5 w-5" />
        </Button>
        <div className="flex items-center justify-center py-12">
          <p className="text-gray-500">Task not found</p>
        </div>
      </div>
    );
  }

  const assignedUsers = (() => {
    if (Array.isArray(task.assignees) && task.assignees.length > 0) {
      return task.assignees.map((a) => ({ id: a.id, name: a.name || a.email }));
    }
    const ids = Array.isArray(task.assignedTo)
      ? task.assignedTo
      : task.assignedTo
      ? [task.assignedTo]
      : [];
    return ids.map((id) => {
      const emp = employees.find((e) => String(e.id) === String(id));
      if (emp) return { name: emp.name ?? emp.email ?? "Unknown", id };
      const u = users.find((u) => String(u.id) === String(id));
      if (u) return { name: u.username ?? u.email, id };
      return { name: "Unknown", id };
    });
  })();

  const createdByName = task.created_by_name ?? "Unknown";

  const completedSubtasks =
    task.subtasks?.filter((st) => st.completed || st.is_completed).length || 0;
  const totalSubtasks = task.subtasks?.length || 0;
  const progress =
    totalSubtasks > 0 ? Math.round((completedSubtasks / totalSubtasks) * 100) : 0;

  const estimatedHours = task.estimated_hours ?? task.estimatedTime ?? 0;
  const timeProgress =
    estimatedHours > 0 ? ((task.total_hours ?? 0) / estimatedHours) * 100 : 0;

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case "High":
        return "destructive";
      case "Medium":
        return "secondary";
      case "Low":
        return "outline";
      default:
        return "secondary";
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case "Completed":
        return "default";
      case "In Progress":
        return "secondary";
      case "On Hold":
        return "outline";
      case "Not Started":
        return "destructive";
      case "Cancelled":
        return "outline";
      default:
        return "secondary";
    }
  };

  const handleStatusChange = async (newStatus: TaskStatus) => {
    if (!task || newStatus === task.status) return;
    const previousStatus = task.status;
    setTask((prev) => (prev ? { ...prev, status: newStatus } : null));
    setStatusUpdating(true);

    try {
      await updateTaskApi(task.id, { status: newStatus });
      toast.success(`Status updated to ${newStatus}`);
      await fetchTask(true);
      await fetchTimings(task.id);
    } catch (err: any) {
      console.error("Failed to update task status:", err);
      setTask((prev) => (prev ? { ...prev, status: previousStatus } : null));
      toast.error(err?.response?.data?.message || "Failed to update task status");
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleAddSubtask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newSubtaskTitle.trim() || subtaskBusy) return;
    setSubtaskBusy(true);
    try {
      const res = await createSubtaskApi(task.id, {
        title: newSubtaskTitle.trim(),
      });
      const created = extractResponseData<any>(res);
      setTask((prev) =>
        prev
          ? {
              ...prev,
              subtasks: [
                ...(prev.subtasks || []),
                {
                  ...created,
                  completed: Boolean(created.completed ?? created.is_completed),
                },
              ],
            }
          : null
      );
      setNewSubtaskTitle("");
      toast.success("Subtask added");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to add subtask");
    } finally {
      setSubtaskBusy(false);
    }
  };

  const handleToggleSubtask = async (subtaskId: string, current: boolean) => {
    setTask((prev) =>
      prev
        ? {
            ...prev,
            subtasks: (prev.subtasks || []).map((st) =>
              st.id === subtaskId
                ? { ...st, completed: !current, is_completed: !current }
                : st
            ),
          }
        : null
    );
    try {
      await updateSubtaskApi(task.id, subtaskId, { is_completed: !current });
    } catch (err: any) {
      await fetchTask(true);
      toast.error(err?.response?.data?.message || "Failed to update subtask");
    }
  };

  const handleDeleteSubtask = async (subtaskId: string) => {
    try {
      await deleteSubtaskApi(task.id, subtaskId);
      setTask((prev) =>
        prev
          ? {
              ...prev,
              subtasks: (prev.subtasks || []).filter((st) => st.id !== subtaskId),
            }
          : null
      );
      toast.success("Subtask removed");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to delete subtask");
    }
  };

  const handleLogManualTime = async (e: React.FormEvent) => {
    e.preventDefault();
    const hours = parseFloat(manualHours);
    if (!Number.isFinite(hours) || hours <= 0) {
      toast.error("Enter a positive number of hours");
      return;
    }
    setLoggingTime(true);
    try {
      await addManualTaskTimingApi(task.id, {
        duration_hours: hours,
        notes: manualNotes.trim() || undefined,
      });
      setManualHours("");
      setManualNotes("");
      toast.success(`Logged ${hours}h to task`);
      await Promise.all([fetchTask(true), fetchTimings(task.id)]);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to log manual time");
    } finally {
      setLoggingTime(false);
    }
  };

  const handleAddDependency = async () => {
    if (!selectedDepTaskId || depBusy) return;
    setDepBusy(true);
    try {
      await addTaskDependencyApi(task.id, selectedDepTaskId);
      setSelectedDepTaskId("");
      toast.success("Dependency added");
      await fetchTask(true);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to add dependency");
    } finally {
      setDepBusy(false);
    }
  };

  const handleRemoveDependency = async (dependsOnTaskId: string) => {
    try {
      await removeTaskDependencyApi(task.id, dependsOnTaskId);
      toast.success("Dependency removed");
      await fetchTask(true);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to remove dependency");
    }
  };

  const handleDeleteAttachment = async (att: { key?: string; url?: string }) => {
    const keyOrUrl = att.key || att.url;
    if (!keyOrUrl) return;
    try {
      await deleteTaskAttachmentApi(task.id, keyOrUrl);
      toast.success("Attachment deleted");
      await fetchTask(true);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to delete attachment");
    }
  };

  return (
    <div className="space-y-4 sm:space-y-6 min-w-0 max-w-full overflow-x-hidden">
      {/* Header */}
      <div data-tour="task-details-header" className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5 sm:gap-3">
        <div className="flex items-start gap-2 flex-1 min-w-0">
          {!inDrawer && (
            <Button variant="ghost" size="icon" className="h-8 w-8 sm:h-9 sm:w-9 shrink-0 -ml-1.5 sm:ml-0 mt-0.5" onClick={onBack} aria-label="Back">
              <ArrowLeft className="h-4 w-4 sm:h-5 sm:w-5" />
            </Button>
          )}
          <div className="flex-1 min-w-0">
            <h1 className={`${inDrawer ? "text-base sm:text-xl" : "text-base sm:text-2xl"} font-bold break-words leading-snug text-foreground`}>
              {task.title}
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground truncate mt-0.5">
              {task.project_obj?.name ?? task.project}
            </p>
          </div>
        </div>

        <div className={`flex flex-wrap items-center gap-1.5 sm:gap-2 ${inDrawer ? "" : "pl-8 sm:pl-0"} shrink-0`}>
          {task.recurrence_rule?.frequency && (
            <Badge variant="outline" className="flex items-center gap-1 text-[11px]">
              <Repeat className="h-3 w-3" />
              Every {task.recurrence_rule.interval || 1} {task.recurrence_rule.frequency}
            </Badge>
          )}
          <div className="capitalize">
            <Badge variant={getStatusColor(task.status)} className="text-[11px]">{task.status}</Badge>
          </div>
          <Badge variant={getPriorityColor(task.priority)} className="text-[11px]">{task.priority}</Badge>
        </div>
      </div>

      {/* Compact Key Info Strip (shown on mobile, and always inside Quick View drawer) */}
      <div className={`grid grid-cols-2 gap-2.5 ${inDrawer ? "" : "lg:hidden"}`}>
        <div className="rounded-xl border border-border bg-card p-3 min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
            <Calendar className="h-3.5 w-3.5 shrink-0" />
            <span>Due Date</span>
          </div>
          <p className="text-xs font-semibold text-foreground mt-1 truncate tabular-nums">
            {task.dueDate
              ? new Date(task.dueDate).toLocaleDateString(undefined, {
                  month: "short",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })
              : "No due date"}
          </p>
        </div>
        <div className="rounded-xl border border-border bg-card p-3 min-w-0">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
            <Clock className="h-3.5 w-3.5 shrink-0" />
            <span>Logged / Est.</span>
          </div>
          <p className="text-xs font-semibold text-foreground mt-1 truncate tabular-nums">
            {(task.total_hours ?? 0).toFixed(1)}h / {estimatedHours}h
          </p>
        </div>
      </div>

      <div className={`grid gap-4 sm:gap-6 ${inDrawer ? "grid-cols-1" : "lg:grid-cols-3"}`}>
        {/* Main Content */}
        <div className={`space-y-4 sm:space-y-6 min-w-0 ${inDrawer ? "" : "lg:col-span-2"}`}>
          {/* Description */}
          <Card className="border-border bg-card overflow-hidden">
            <CardHeader className="p-4 sm:p-6 pb-2 sm:pb-3">
              <CardTitle className="text-sm sm:text-base font-semibold">Description</CardTitle>
            </CardHeader>
            <CardContent className="p-4 sm:p-6 pt-0">
              <div className="text-xs sm:text-sm text-foreground/90 leading-relaxed break-words whitespace-pre-wrap">
                <Linkify text={task.description || "—"} />
              </div>
            </CardContent>
          </Card>

          {/* Subtasks */}
          <Card data-tour="task-details-subtasks" className="border-border bg-card overflow-hidden">
            <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2 p-4 sm:p-6 pb-2 sm:pb-3">
              <CardTitle className="text-sm sm:text-base font-semibold">Subtasks</CardTitle>
              <span className="text-xs text-muted-foreground tabular-nums">
                {completedSubtasks} of {totalSubtasks} completed
              </span>
            </CardHeader>
            <CardContent className="p-4 sm:p-6 pt-0 space-y-3.5">
              {totalSubtasks > 0 && <Progress value={progress} className="h-2" />}
              <div className="space-y-2">
                {(task.subtasks || []).map((subtask) => {
                  const done = Boolean(subtask.completed || subtask.is_completed);
                  return (
                    <div
                      key={subtask.id}
                      className="flex items-start gap-2.5 sm:gap-3 rounded-lg border border-border bg-muted/20 p-2.5 sm:p-3 min-w-0"
                    >
                      <button
                        type="button"
                        onClick={() => handleToggleSubtask(subtask.id, done)}
                        className="focus:outline-none shrink-0 mt-0.5"
                        aria-label={`Toggle subtask ${subtask.title}`}
                      >
                        {done ? (
                          <CheckCircle2 className="h-4 w-4 sm:h-5 sm:w-5 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Circle className="h-4 w-4 sm:h-5 sm:w-5 text-muted-foreground hover:text-foreground" />
                        )}
                      </button>
                      <span
                        className={`flex-1 min-w-0 text-xs sm:text-sm break-words leading-snug ${
                          done ? "text-muted-foreground line-through" : "text-foreground"
                        }`}
                      >
                        {subtask.title}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDeleteSubtask(subtask.id)}
                        className="text-muted-foreground hover:text-destructive shrink-0 p-0.5"
                        aria-label={`Delete subtask ${subtask.title}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  );
                })}
                {totalSubtasks === 0 && (
                  <p className="text-xs sm:text-sm text-muted-foreground">No subtasks yet.</p>
                )}
              </div>

              <form onSubmit={handleAddSubtask} className="flex gap-2">
                <Input
                  placeholder="Add a subtask..."
                  value={newSubtaskTitle}
                  onChange={(e) => setNewSubtaskTitle(e.target.value)}
                  className="h-9 text-sm min-w-0"
                />
                <Button
                  type="submit"
                  size="sm"
                  className="shrink-0 h-9"
                  disabled={subtaskBusy || !newSubtaskTitle.trim()}
                >
                  <Plus className="mr-1 h-4 w-4" />
                  Add
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Dependencies */}
          <Card className="border-border bg-card overflow-hidden">
            <CardHeader className="p-4 sm:p-6 pb-2 sm:pb-3">
              <CardTitle className="flex items-center gap-2 text-sm sm:text-base font-semibold">
                <Link2 className="h-4 w-4 shrink-0" />
                <span>Prerequisites / Dependencies</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 sm:p-6 pt-0 space-y-3">
              {task.dependencies && task.dependencies.length > 0 ? (
                <div className="space-y-2">
                  {task.dependencies.map((dep) => (
                    <div
                      key={dep.id}
                      className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/20 p-2.5 text-xs sm:text-sm min-w-0"
                    >
                      <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
                        <span className="break-words font-medium text-foreground">
                          {dep.prerequisite?.title || dep.depends_on_task_id}
                        </span>
                        {dep.prerequisite?.status && (
                          <Badge variant={getStatusColor(dep.prerequisite.status)} className="text-[10px] shrink-0">
                            {dep.prerequisite.status}
                          </Badge>
                        )}
                      </div>
                      {canManageTask && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 shrink-0"
                          onClick={() => handleRemoveDependency(dep.depends_on_task_id)}
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs sm:text-sm text-muted-foreground">No prerequisites.</p>
              )}

              {canManageTask && availableTasks.length > 0 && (
                <div className="flex flex-col sm:flex-row gap-2 pt-2">
                  <Select
                    value={selectedDepTaskId}
                    onValueChange={setSelectedDepTaskId}
                  >
                    <SelectTrigger className="w-full sm:flex-1 min-w-0 h-9 text-xs sm:text-sm">
                      <SelectValue placeholder="Select prerequisite task..." />
                    </SelectTrigger>
                    <SelectContent>
                      {availableTasks.map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.title} ({t.status})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Button
                    size="sm"
                    className="w-full sm:w-auto h-9"
                    onClick={handleAddDependency}
                    disabled={!selectedDepTaskId || depBusy}
                  >
                    Add
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Discussions (Chat Style) */}
          <Card className="border-border bg-card overflow-hidden">
            <CardHeader className="p-4 sm:p-6 pb-2 sm:pb-3">
              <CardTitle className="text-sm sm:text-base font-semibold">
                Discussions <span className="text-xs font-normal text-muted-foreground">(supports @mentions)</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 sm:p-6 pt-0 space-y-4">
              <div className="space-y-3.5 max-h-[360px] overflow-y-auto pr-1">
                {discussions.length > 0 ? (
                  discussions.map((disc) => {
                    const isMe = disc.user_id === currentUser.id;
                    return (
                      <div
                        key={disc.id}
                        className={`flex gap-2.5 min-w-0 ${isMe ? "flex-row-reverse" : ""}`}
                      >
                        <Avatar className="h-7 w-7 sm:h-8 sm:w-8 mt-1 shrink-0">
                          <AvatarFallback className="text-[11px]">
                            {(disc.user?.name || "U").slice(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <div
                          className={`flex flex-col max-w-[85%] sm:max-w-[80%] min-w-0 ${
                            isMe ? "items-end" : "items-start"
                          }`}
                        >
                          <div className={`flex flex-wrap items-center gap-x-2 gap-y-0.5 mb-1 ${isMe ? "justify-end" : ""}`}>
                            <span className="text-xs font-medium text-foreground">
                              {disc.user?.name || "Unknown"}
                            </span>
                            <span className="text-[10px] text-muted-foreground tabular-nums">
                              {new Date(disc.createdAt).toLocaleString()}
                            </span>
                          </div>
                          <div
                            className={`p-2.5 sm:p-3 rounded-xl text-xs sm:text-sm break-words max-w-full ${
                              isMe
                                ? "bg-primary text-primary-foreground rounded-tr-none"
                                : "bg-muted text-foreground rounded-tl-none"
                            }`}
                          >
                            {disc.message && (
                              <div className="whitespace-pre-wrap break-words leading-relaxed">
                                <Linkify text={disc.message} />
                              </div>
                            )}

                            {disc.attachments &&
                              Array.isArray(disc.attachments) &&
                              disc.attachments.length > 0 && (
                                <div
                                  className={`mt-2 p-2 rounded border ${
                                    isMe
                                      ? "bg-white/10 border-white/20"
                                      : "border-border bg-card"
                                  }`}
                                >
                                  {disc.attachments.map((att, idx) => (
                                    <div key={idx} className="flex items-center gap-2 min-w-0">
                                      <Paperclip
                                        className={`h-3 w-3 shrink-0 ${
                                          isMe ? "text-white/75" : "text-muted-foreground"
                                        }`}
                                      />
                                      <button
                                        type="button"
                                        onClick={() => openAuthenticatedAttachment(att)}
                                        className={`text-xs hover:underline text-left break-all ${
                                          isMe ? "text-white" : "text-primary"
                                        }`}
                                      >
                                        {att.name}
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                ) : (
                  <div className="text-center text-muted-foreground py-4 text-xs sm:text-sm">
                    No discussions yet. Start the conversation!
                  </div>
                )}
              </div>

              <Separator />

              {/* New Message Input */}
              <div className="space-y-2.5">
                <Textarea
                  placeholder="Type your message... Use @username or @email to mention teammates"
                  value={discussionMessage}
                  onChange={(e) => setDiscussionMessage(e.target.value)}
                  rows={2}
                  className="min-h-[76px] text-sm"
                />

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0 max-w-full">
                    <label
                      htmlFor="disc-file-upload"
                      className="cursor-pointer flex items-center gap-1.5 text-xs text-muted-foreground hover:text-primary border border-border rounded-md px-2.5 py-1.5 max-w-[200px] truncate"
                    >
                      <Paperclip className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{discussionFile ? discussionFile.name : "Attach File"}</span>
                    </label>
                    <input
                      id="disc-file-upload"
                      type="file"
                      className="hidden"
                      onChange={(e) =>
                        setDiscussionFile(e.target.files?.[0] || null)
                      }
                    />
                    {discussionFile && (
                      <button
                        type="button"
                        onClick={() => setDiscussionFile(null)}
                        className="text-muted-foreground hover:text-destructive p-1"
                        aria-label="Remove attachment"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  <Button
                    size="sm"
                    onClick={async () => {
                      if (!discussionMessage.trim() && !discussionFile) return;
                      setSendingDiscussion(true);
                      try {
                        const payload = new FormData();
                        if (discussionMessage)
                          payload.append("message", discussionMessage);
                        if (discussionFile)
                          payload.append("document", discussionFile);

                        await addTaskDiscussionApi(task.id, payload);
                        await fetchDiscussions(task.id);
                        setDiscussionMessage("");
                        setDiscussionFile(null);
                      } catch (err) {
                        console.error("Failed to send", err);
                        toast.error("Failed to send message");
                      } finally {
                        setSendingDiscussion(false);
                      }
                    }}
                    disabled={
                      sendingDiscussion ||
                      (!discussionMessage.trim() && !discussionFile)
                    }
                  >
                    {sendingDiscussion ? "Sending..." : "Send"}
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Attachments */}
          <Card className="border-border bg-card overflow-hidden">
            <CardHeader className="p-4 sm:p-6 pb-2 sm:pb-3">
              <CardTitle className="text-sm sm:text-base font-semibold">Attachments</CardTitle>
            </CardHeader>
            <CardContent className="p-4 sm:p-6 pt-0">
              <div className="space-y-3.5">
                {task.attachments &&
                  Array.isArray(task.attachments) &&
                  task.attachments.length > 0 && (
                    <div className="space-y-2">
                      {task.attachments.map((attachment: any, idx: number) => (
                        <div
                          key={idx}
                          className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/20 p-2.5 sm:p-3 min-w-0"
                        >
                          <div className="flex items-start gap-2.5 min-w-0 flex-1">
                            <Paperclip className="h-4 w-4 text-muted-foreground shrink-0 mt-0.5" />
                            <div className="min-w-0 flex-1">
                              <button
                                type="button"
                                onClick={() =>
                                  openAuthenticatedAttachment(attachment)
                                }
                                className="text-xs sm:text-sm font-medium hover:underline text-primary text-left break-all"
                              >
                                {attachment.name}
                              </button>
                              <p className="text-[11px] text-muted-foreground mt-0.5">
                                Uploaded by {attachment.uploaded_by_name || "User"}{" "}
                                {attachment.uploadedAt
                                  ? `on ${new Date(
                                      attachment.uploadedAt
                                    ).toLocaleDateString()}`
                                  : ""}
                              </p>
                            </div>
                          </div>
                          {canManageTask && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 shrink-0"
                              onClick={() => handleDeleteAttachment(attachment)}
                              title="Delete attachment"
                            >
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                {canManageTask && (
                  <div className="min-w-0">
                    <input
                      type="file"
                      className="block w-full max-w-full text-xs sm:text-sm text-muted-foreground file:mr-3 file:rounded-md file:border-0 file:bg-primary/10 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-primary hover:file:bg-primary/15 cursor-pointer"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;

                        try {
                          const formData = new FormData();
                          formData.append("document", file);
                          await updateTaskApi(task.id, formData);
                          toast.success("Attachment uploaded");
                          fetchTask(true);
                        } catch (err) {
                          console.error("Upload failed", err);
                          toast.error("Failed to upload attachment");
                        }
                      }}
                    />
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Sidebar */}
        <div className="space-y-4 sm:space-y-6 min-w-0">
          {/* Time Tracking / Totals */}
          <Card data-tour="task-details-time" className="border-border bg-card overflow-hidden">
            <CardHeader className="p-4 sm:p-6 pb-2 sm:pb-3">
              <CardTitle className="text-sm sm:text-base font-semibold">Time Tracking</CardTitle>
            </CardHeader>
            <CardContent className="p-4 sm:p-6 pt-0 space-y-3.5">
              <div className="flex items-center justify-between text-xs sm:text-sm">
                <span className="text-muted-foreground">Total Hours</span>
                <span className="font-semibold tabular-nums text-foreground">{(task.total_hours ?? 0).toFixed(2)}h</span>
              </div>

              <div className="flex items-center justify-between text-xs sm:text-sm">
                <span className="text-muted-foreground">Time (HH:mm:ss)</span>
                <span className="font-medium tabular-nums text-foreground">{task.timetaken ?? "00:00:00"}</span>
              </div>

              <div className="flex items-center justify-between text-xs sm:text-sm">
                <span className="text-muted-foreground">Estimated</span>
                <span className="font-medium tabular-nums text-foreground">{estimatedHours}h</span>
              </div>

              <Progress value={Math.min(100, Math.round(timeProgress))} className="h-2" />

              {/* Status Action Buttons */}
              {currentUser.role === "employee" && (
                <div className="pt-1">
                  {task.status === "Not Started" && (
                    <Button
                      size="sm"
                      className="w-full bg-emerald-600 hover:bg-emerald-700 text-white"
                      onClick={() => handleStatusChange("In Progress")}
                      disabled={statusUpdating}
                    >
                      Start Now
                    </Button>
                  )}

                  {task.status === "In Progress" && (
                    <div className="flex gap-2 w-full">
                      <Button
                        size="sm"
                        variant="outline"
                        className="flex-1"
                        onClick={() => handleStatusChange("On Hold")}
                        disabled={statusUpdating}
                      >
                        Pause
                      </Button>
                      <Button
                        size="sm"
                        className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white"
                        onClick={() => handleStatusChange("Completed")}
                        disabled={statusUpdating}
                      >
                        Complete
                      </Button>
                    </div>
                  )}

                  {task.status === "On Hold" && (
                    <Button
                      size="sm"
                      className="w-full"
                      onClick={() => handleStatusChange("In Progress")}
                      disabled={statusUpdating}
                    >
                      Resume
                    </Button>
                  )}

                  {task.status === "Completed" && (
                    <div className="flex gap-2 w-full">
                      <Button
                        size="sm"
                        variant="destructive"
                        className="flex-1"
                        onClick={() => handleStatusChange("Cancelled")}
                        disabled={statusUpdating}
                      >
                        Cancel
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="flex-1"
                        onClick={() => handleStatusChange("In Progress")}
                        disabled={statusUpdating}
                      >
                        Restart
                      </Button>
                    </div>
                  )}

                  {task.status === "Cancelled" && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="w-full"
                      onClick={() => handleStatusChange("In Progress")}
                      disabled={statusUpdating}
                    >
                      Restart
                    </Button>
                  )}
                </div>
              )}

              {canManageTask && (
                <div className="pt-1">
                  <Select
                    value={task.status}
                    onValueChange={(v) => handleStatusChange(v as TaskStatus)}
                  >
                    <SelectTrigger className="h-9 text-xs sm:text-sm w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Not Started">Not Started</SelectItem>
                      <SelectItem value="In Progress">In Progress</SelectItem>
                      <SelectItem value="On Hold">On Hold</SelectItem>
                      <SelectItem value="Completed">Completed</SelectItem>
                      <SelectItem value="Cancelled">Cancelled</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              )}

              <Separator />

              {/* Manual Time Entry */}
              <form onSubmit={handleLogManualTime} className="space-y-2">
                <p className="text-xs font-medium text-muted-foreground">
                  Log Manual Time
                </p>
                <div className="flex gap-2">
                  <Input
                    type="number"
                    step="0.25"
                    min="0.05"
                    placeholder="Hours (e.g. 1.5)"
                    value={manualHours}
                    onChange={(e) => setManualHours(e.target.value)}
                    className="h-9 text-sm min-w-0"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    className="h-9 shrink-0 px-4"
                    disabled={loggingTime || !manualHours}
                  >
                    {loggingTime ? "..." : "Log"}
                  </Button>
                </div>
                <Input
                  placeholder="Optional note..."
                  value={manualNotes}
                  onChange={(e) => setManualNotes(e.target.value)}
                  className="h-8 text-xs"
                />
              </form>

              {timings.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <p className="text-xs font-medium text-muted-foreground">
                    Recent Time Logs
                  </p>
                  <div className="max-h-36 overflow-y-auto space-y-1.5">
                    {timings.slice(0, 8).map((t) => (
                      <div
                        key={t.id}
                        className="flex items-center justify-between gap-2 text-xs border-b border-border/60 pb-1.5 last:border-0"
                      >
                        <div className="truncate min-w-0">
                          <span className="font-medium text-foreground">
                            {t.employee?.name || "Assignee"}
                          </span>
                          <span className="text-muted-foreground ml-1">
                            ({t.source || "auto"})
                          </span>
                        </div>
                        <span className="shrink-0 tabular-nums font-medium text-foreground">
                          {t.duration_hours != null
                            ? `${Number(t.duration_hours).toFixed(2)}h`
                            : "Running"}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Details */}
          <Card className="border-border bg-card overflow-hidden">
            <CardHeader className="p-4 sm:p-6 pb-2 sm:pb-3">
              <CardTitle className="text-sm sm:text-base font-semibold">Details</CardTitle>
            </CardHeader>
            <CardContent className="p-4 sm:p-6 pt-0 space-y-3.5">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Calendar className="h-3.5 w-3.5 shrink-0" />
                  <span>Due Date</span>
                </div>
                <p className="text-xs sm:text-sm font-medium text-foreground tabular-nums">
                  {task.dueDate
                    ? new Date(task.dueDate).toLocaleString([], {
                        year: "numeric",
                        month: "numeric",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })
                    : "No due date"}
                </p>
              </div>

              <Separator />

              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <User className="h-3.5 w-3.5 shrink-0" />
                  <span>Assigned To</span>
                </div>
                <div className="space-y-2">
                  {assignedUsers.length > 0 ? (
                    assignedUsers.map((u, idx) => (
                      <div key={idx} className="flex items-center gap-2 min-w-0">
                        <Avatar className="h-6 w-6 shrink-0">
                          <AvatarFallback className="text-[10px]">
                            {(u.name || "U").substring(0, 2).toUpperCase()}
                          </AvatarFallback>
                        </Avatar>
                        <span className="text-xs sm:text-sm text-foreground truncate">{u.name}</span>
                      </div>
                    ))
                  ) : (
                    <span className="text-xs sm:text-sm text-muted-foreground">Unassigned</span>
                  )}
                </div>
              </div>

              <Separator />

              <div className="grid grid-cols-2 lg:grid-cols-1 gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <User className="h-3.5 w-3.5 shrink-0" />
                    <span>Created By</span>
                  </div>
                  <p className="text-xs sm:text-sm font-medium text-foreground truncate">{createdByName}</p>
                </div>

                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <FileText className="h-3.5 w-3.5 shrink-0" />
                    <span>Department</span>
                  </div>
                  <p className="text-xs sm:text-sm font-medium text-foreground truncate">{task.department ?? "—"}</p>
                </div>
              </div>

              <Separator />

              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Clock className="h-3.5 w-3.5 shrink-0" />
                  <span>Created</span>
                </div>
                <p className="text-xs sm:text-sm font-medium text-foreground tabular-nums">
                  {new Date(task.createdAt).toLocaleDateString()}
                </p>
              </div>
            </CardContent>
          </Card>

          {/* Tags */}
          {task.tags && task.tags.length > 0 && (
            <Card className="border-border bg-card overflow-hidden">
              <CardHeader className="p-4 sm:p-6 pb-2 sm:pb-3">
                <CardTitle className="text-sm sm:text-base font-semibold">Tags</CardTitle>
              </CardHeader>
              <CardContent className="p-4 sm:p-6 pt-0">
                <div className="flex flex-wrap gap-1.5">
                  {task.tags.map((tag: string, index: number) => (
                    <Badge key={index} variant="secondary" className="text-xs">
                      {tag}
                    </Badge>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Activity Timeline (Phase 8.1) */}
          <Card className="border-border bg-card overflow-hidden">
            <CardHeader className="p-4 sm:p-6 pb-2 sm:pb-3">
              <CardTitle className="flex items-center gap-2 text-sm sm:text-base font-semibold">
                <History className="h-4 w-4 shrink-0" />
                <span>Activity Timeline</span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-4 sm:p-6 pt-0">
              {activityLogs.length > 0 ? (
                <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
                  {activityLogs.map((entry) => (
                    <div key={entry.id} className="border-l-2 border-primary/35 pl-3 text-xs min-w-0">
                      <p className="font-medium text-foreground break-words">
                        {entry.actor_name || "System"}{" "}
                        <span className="font-normal text-muted-foreground">
                          {entry.action.replace(/_/g, " ")}
                        </span>
                      </p>
                      {entry.changes_json && (
                        <p className="text-muted-foreground break-words line-clamp-2 mt-0.5">
                          {Object.entries(entry.changes_json)
                            .map(([k, v]) => {
                              const obj = v as { before?: unknown; after?: unknown } | null;
                              if (obj && typeof obj === "object" && "after" in obj) {
                                return obj.before !== undefined
                                  ? `${k}: ${String(obj.before)} → ${String(obj.after)}`
                                  : `${k}: ${String(obj.after)}`;
                              }
                              return `${k}: ${JSON.stringify(v)}`;
                            })
                            .join(" • ")}
                        </p>
                      )}
                      <p className="text-[10px] text-muted-foreground mt-0.5 tabular-nums">
                        {new Date(entry.createdAt).toLocaleString()}
                      </p>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">No recorded activity yet.</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
