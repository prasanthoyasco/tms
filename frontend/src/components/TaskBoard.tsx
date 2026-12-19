import React, { useEffect, useState, useRef, useCallback, useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { Card, CardContent } from "./ui/card";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./ui/dialog";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetDescription,
} from "./ui/sheet";
import { Label } from "./ui/label";
import { Textarea } from "./ui/textarea";
import {
  Plus,
  Search,
  Calendar as CalendarIcon,
  Clock,
  Loader2,
  CheckSquare,
  Repeat,
  GripVertical,
  LayoutGrid,
  List,
  ChevronDown,
  ChevronUp,
  X,
  ExternalLink,
  AlertCircle,
  Filter,
} from "lucide-react";
import { MultiSelect } from "./ui/multi-select";

import type {
  Task as TaskType,
  User as UserType,
  TaskStatus,
  TaskPriority,
} from "../types";

import {
  getTasksApi,
  createTaskApi,
  updateTaskApi,
} from "./service/task";
import { getProjectsApi, type Project } from "./service/projectService";
import { getEmployeesApi, type Employee } from "./service/employeeService";
import { DateTimePicker } from "./ui/date-time-picker";
import { TaskDetails } from "./TaskDetails";
import { TaskCalendarView } from "./tasks/TaskCalendarView";
import { PageHeader } from "./common/PageHeader";
import { EmptyState } from "./common/EmptyState";
import { CardGridSkeleton } from "./common/PageSkeleton";
import { toast } from "sonner";

interface TaskBoardProps {
  tasks?: TaskType[];
  users?: UserType[];
  currentUser: UserType;
  onTaskClick: (taskId: string, projectId?: string) => void;
}

type QuickPreset = "all" | "mine" | "today" | "overdue" | "high";
type ViewMode = "board" | "list" | "calendar";

function extractData<T = any>(res: any): T {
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

const parseTimeToHours = (timeString: string): number | undefined => {
  if (!timeString) return undefined;
  try {
    const parts = timeString.split(":");
    if (parts.length === 3) {
      const hours = parseInt(parts[0], 10);
      const minutes = parseInt(parts[1], 10);
      const seconds = parseInt(parts[2], 10);
      return hours + minutes / 60 + seconds / 3600;
    }
    return parseFloat(timeString);
  } catch {
    return undefined;
  }
};

function isTaskOverdue(task: TaskType): boolean {
  if (!task.dueDate) return false;
  if (task.status === "Completed" || task.status === "Cancelled") return false;
  const due = new Date(task.dueDate);
  if (Number.isNaN(due.getTime())) return false;
  return due.getTime() < Date.now();
}

function isTaskDueToday(task: TaskType): boolean {
  if (!task.dueDate) return false;
  const due = new Date(task.dueDate);
  if (Number.isNaN(due.getTime())) return false;
  const now = new Date();
  return (
    due.getFullYear() === now.getFullYear() &&
    due.getMonth() === now.getMonth() &&
    due.getDate() === now.getDate()
  );
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function TaskBoard({
  tasks = [],
  users = [],
  currentUser,
  onTaskClick,
}: TaskBoardProps) {
  const [searchParams, setSearchParams] = useSearchParams();

  // Initialize view mode from URL param -> Settings defaultView -> 'board'
  const initialViewMode = (): ViewMode => {
    const urlView = searchParams.get("view");
    if (urlView === "board" || urlView === "list" || urlView === "calendar") {
      return urlView;
    }
    try {
      const savedPrefs = localStorage.getItem(`tms_prefs_${currentUser.id}`);
      if (savedPrefs) {
        const parsed = JSON.parse(savedPrefs);
        if (
          parsed?.defaultView === "board" ||
          parsed?.defaultView === "list" ||
          parsed?.defaultView === "calendar"
        ) {
          return parsed.defaultView;
        }
      }
    } catch {
      // ignore
    }
    return "board";
  };

  const [searchTerm, setSearchTerm] = useState(() => searchParams.get("q") || "");
  const [statusFilter, setStatusFilter] = useState<TaskStatus | "All">(
    () => (searchParams.get("status") as TaskStatus | "All") || "All"
  );
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | "All">(
    () => (searchParams.get("priority") as TaskPriority | "All") || "All"
  );
  const [projectFilter, setProjectFilter] = useState<string>(
    () => searchParams.get("project") || "All"
  );
  const [quickPreset, setQuickPreset] = useState<QuickPreset>(() => {
    const p = searchParams.get("preset");
    if (p === "mine" || p === "today" || p === "overdue" || p === "high") return p;
    return "all";
  });
  const [viewMode, setViewMode] = useState<ViewMode>(initialViewMode);

  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [showAdvancedFields, setShowAdvancedFields] = useState(false);
  const [showCancelledColumn, setShowCancelledColumn] = useState(false);
  const [peekTask, setPeekTask] = useState<{ id: string; projectId?: string } | null>(null);

  const [localTasks, setLocalTasks] = useState<TaskType[]>([]);
  const [loading, setLoading] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<TaskStatus | null>(null);
  const [dragOverPriority, setDragOverPriority] = useState<TaskPriority | null>(null);

  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const observer = useRef<IntersectionObserver | null>(null);

  const lastTaskElementRef = useCallback(
    (node: HTMLDivElement) => {
      if (loading) return;
      if (observer.current) observer.current.disconnect();
      observer.current = new IntersectionObserver((entries) => {
        if (entries[0].isIntersecting && hasMore) {
          setPage((prevPage) => prevPage + 1);
        }
      });
      if (node) observer.current.observe(node);
    },
    [loading, hasMore]
  );

  const [createForm, setCreateForm] = useState({
    title: "",
    description: "",
    priority: "Medium" as TaskPriority,
    dueDate: "",
    department: "",
    projectId: "",
    projectName: "",
    assignedTo: [] as string[],
    status: "Not Started" as TaskStatus,
    estimatedHours: "",
    tagsText: "",
    subtasksText: "",
    recurrenceFrequency: "none" as "none" | "daily" | "weekly" | "monthly",
    recurrenceInterval: "1",
  });

  const [createFile, setCreateFile] = useState<File | null>(null);

  const storedUser = useMemo(() => {
    try {
      return JSON.parse(localStorage.getItem("user") || "{}");
    } catch {
      return {};
    }
  }, []);

  const currentEmployeeId =
    currentUser.employee_id ||
    currentUser.employee_profile?.id ||
    storedUser?.employee_id ||
    storedUser?.employee_profile?.id ||
    "";

  const isAdmin =
    currentUser.role === "Super Admin" || currentUser.role === "Admin";

  const ledProjects = useMemo(
    () =>
      projects.filter(
        (p) =>
          currentEmployeeId && String(p.project_lead) === String(currentEmployeeId)
      ),
    [projects, currentEmployeeId]
  );

  const selectableProjects = isAdmin ? projects : ledProjects;
  const canCreateTask = isAdmin || ledProjects.length > 0;

  // Respond to inbound URL params (e.g. from Navbar `+ New Task`, CommandPalette, or Dashboard KPI cards)
  useEffect(() => {
    const next = new URLSearchParams(searchParams);
    let mutated = false;

    if (searchParams.get("new") === "1" && canCreateTask) {
      setIsCreateDialogOpen(true);
      next.delete("new");
      mutated = true;
    }

    const urlPreset = searchParams.get("preset");
    if (
      urlPreset &&
      ["all", "mine", "today", "overdue", "high"].includes(urlPreset) &&
      urlPreset !== quickPreset
    ) {
      setQuickPreset(urlPreset as QuickPreset);
    }

    const urlStatus = searchParams.get("status");
    if (urlStatus && urlStatus !== statusFilter) {
      setStatusFilter(urlStatus as TaskStatus | "All");
    }

    if (mutated) {
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, canCreateTask]);

  // Sync active filter state back to URL params so refresh & sharing preserve view
  useEffect(() => {
    const next = new URLSearchParams();
    if (viewMode !== "board") next.set("view", viewMode);
    if (quickPreset !== "all") next.set("preset", quickPreset);
    if (statusFilter !== "All") next.set("status", statusFilter);
    if (priorityFilter !== "All") next.set("priority", priorityFilter);
    if (projectFilter !== "All") next.set("project", projectFilter);
    if (searchTerm.trim()) next.set("q", searchTerm.trim());

    const currentStr = searchParams.toString();
    const nextStr = next.toString();
    if (currentStr !== nextStr && !searchParams.get("new")) {
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode, quickPreset, statusFilter, priorityFilter, projectFilter, searchTerm]);

  const mapApiTaskToFrontend = useCallback(
    (task: any): TaskType => {
      const status: TaskStatus = (task.status as TaskStatus) ?? "Not Started";
      const priority: TaskPriority = (task.priority as TaskPriority) ?? "Medium";

      let assignedIds: string[] = [];
      if (Array.isArray(task.assigned_to)) assignedIds = task.assigned_to;
      else if (task.assigned_to) assignedIds = [task.assigned_to];
      else if (task.assignee?.id) assignedIds = [task.assignee.id];

      const projectName =
        task.project?.name ?? task.project_name ?? task.project_id ?? "";
      const timetaken = task.timetaken ?? null;
      const estimatedHours =
        typeof task.estimated_hours === "number"
          ? task.estimated_hours
          : typeof task.estimatedTime === "number"
          ? task.estimatedTime
          : undefined;

      return {
        ...task,
        id: task.id,
        title: task.title ?? "",
        description: task.description ?? "",
        status,
        priority,
        assignedTo: assignedIds,
        assignedBy: task.created_by ?? task.createdBy ?? currentUser?.id,
        createdAt: task.createdAt ?? task.created_at ?? new Date().toISOString(),
        dueDate: task.due_date_and_time ?? task.dueDate ?? null,
        project: projectName,
        project_id: task.project_id ?? task.project?.id,
        project_obj: task.project ?? null,
        department: task.department ?? null,
        tags: Array.isArray(task.tags) ? task.tags : [],
        timeSpent:
          typeof task.total_hours === "number"
            ? task.total_hours
            : timetaken
            ? parseTimeToHours(timetaken)
            : undefined,
        estimatedTime: estimatedHours,
        estimated_hours: estimatedHours ?? null,
        subtasks: Array.isArray(task.subtasks)
          ? task.subtasks.map((st: any) => ({
              ...st,
              completed: Boolean(st.completed ?? st.is_completed),
            }))
          : [],
        dependencies: Array.isArray(task.dependencies) ? task.dependencies : [],
        recurrence_rule: task.recurrence_rule ?? null,
        attachments: Array.isArray(task.attachments) ? task.attachments : [],
        comments: task.comments ?? [],
        total_hours: task.total_hours ?? task.totalHours ?? undefined,
        timetaken: timetaken ?? undefined,
      };
    },
    [currentUser?.id]
  );

  const fetchTasks = useCallback(
    async (reset = false) => {
      setLoading(true);
      try {
        const params: Record<string, unknown> = {
          page: reset ? 1 : page,
          limit: 30,
        };

        if (searchTerm) params.search = searchTerm;
        if (statusFilter !== "All") params.status = statusFilter;
        if (priorityFilter !== "All") params.priority = priorityFilter;
        if (projectFilter !== "All") params.project_id = projectFilter;

        const res = await getTasksApi(params);
        const data = extractData<any>(res);

        let tasksArray: any[] = [];
        if (Array.isArray(data)) tasksArray = data;
        else if (data?.data && Array.isArray(data.data)) tasksArray = data.data;
        else if (data?.rows && Array.isArray(data.rows)) tasksArray = data.rows;

        const mappedTasks: TaskType[] = tasksArray.map(mapApiTaskToFrontend);

        if (reset) {
          setLocalTasks(mappedTasks);
        } else {
          setLocalTasks((prev) => {
            const newIds = new Set(mappedTasks.map((t) => t.id));
            return [...prev.filter((t) => !newIds.has(t.id)), ...mappedTasks];
          });
        }

        setHasMore(mappedTasks.length >= 30);
      } catch (err) {
        console.error("Failed to fetch tasks:", err);
        if (reset) setLocalTasks([]);
      } finally {
        setLoading(false);
      }
    },
    [page, searchTerm, statusFilter, priorityFilter, projectFilter, mapApiTaskToFrontend]
  );

  useEffect(() => {
    getProjectsApi({ limit: 100 })
      .then((res) => {
        const data = extractData<any>(res) || res;
        const arr = Array.isArray(data) ? data : data?.data ?? [];
        setProjects(Array.isArray(arr) ? arr : []);
      })
      .catch(() => setProjects([]));

    getEmployeesApi({ limit: 100 })
      .then((res) => {
        const data = extractData<any>(res) || res;
        const arr = Array.isArray(data) ? data : data?.data ?? [];
        setEmployees(Array.isArray(arr) ? arr : []);
      })
      .catch(() => setEmployees([]));
  }, []);

  useEffect(() => {
    const isReset = page === 1;
    fetchTasks(isReset);
  }, [page, searchTerm, statusFilter, priorityFilter, projectFilter, fetchTasks]);

  useEffect(() => {
    setPage(1);
    setHasMore(true);
  }, [searchTerm, statusFilter, priorityFilter, projectFilter]);

  // Real-time SSE listener
  useEffect(() => {
    const onTaskUpdated = () => {
      fetchTasks(true);
    };
    window.addEventListener("tms:task:updated", onTaskUpdated);
    return () => window.removeEventListener("tms:task:updated", onTaskUpdated);
  }, [fetchTasks]);

  const openCreateWithStatus = (
    status: TaskStatus = "Not Started",
    prefillDate?: Date,
    prefillPriority?: TaskPriority
  ) => {
    setCreateForm((prev) => ({
      ...prev,
      status,
      ...(prefillDate ? { dueDate: prefillDate.toISOString() } : {}),
      ...(prefillPriority ? { priority: prefillPriority } : {}),
    }));
    setIsCreateDialogOpen(true);
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !createForm.title ||
      !createForm.projectId ||
      createForm.assignedTo.length === 0
    ) {
      toast.error("Please fill in Title, Project, and Assigned To.");
      return;
    }

    setLoading(true);
    try {
      const payload = new FormData();
      payload.append("title", createForm.title.trim());
      if (createForm.description)
        payload.append("description", createForm.description.trim());
      payload.append("priority", createForm.priority);
      if (createForm.dueDate)
        payload.append(
          "due_date_and_time",
          new Date(createForm.dueDate).toISOString()
        );
      payload.append("project_id", createForm.projectId);
      payload.append("assigned_to", JSON.stringify(createForm.assignedTo));
      payload.append("status", createForm.status ?? "Not Started");
      payload.append("is_active", "true");

      if (createForm.estimatedHours.trim()) {
        payload.append("estimated_hours", createForm.estimatedHours.trim());
      }

      const tags = createForm.tagsText
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      if (tags.length > 0) {
        payload.append("tags", JSON.stringify(tags));
      }

      const subtasks = createForm.subtasksText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean)
        .map((title, idx) => ({ title, is_completed: false, sort_order: idx }));
      if (subtasks.length > 0) {
        payload.append("subtasks", JSON.stringify(subtasks));
      }

      if (createForm.recurrenceFrequency !== "none") {
        payload.append(
          "recurrence_rule",
          JSON.stringify({
            frequency: createForm.recurrenceFrequency,
            interval: Math.max(1, parseInt(createForm.recurrenceInterval, 10) || 1),
            active: true,
          })
        );
      }

      if (createFile) {
        payload.append("document", createFile);
      }

      await createTaskApi(payload);
      setIsCreateDialogOpen(false);
      setShowAdvancedFields(false);
      setCreateForm({
        title: "",
        description: "",
        priority: "Medium",
        dueDate: "",
        department: "",
        projectId: "",
        projectName: "",
        assignedTo: [],
        status: "Not Started",
        estimatedHours: "",
        tagsText: "",
        subtasksText: "",
        recurrenceFrequency: "none",
        recurrenceInterval: "1",
      });
      setCreateFile(null);
      toast.success("Task created successfully.");
      await fetchTasks(true);
    } catch (err: any) {
      console.error("Failed to create task:", err);
      toast.error(err?.response?.data?.message || err?.message || "Failed to create task");
    } finally {
      setLoading(false);
    }
  };

  const tasksToUse: TaskType[] =
    Array.isArray(localTasks) && localTasks.length > 0
      ? localTasks
      : Array.isArray(tasks)
      ? tasks
      : [];

  const isAssignedToMe = useCallback(
    (task: TaskType) => {
      const myIds = [currentEmployeeId, currentUser.id].filter(Boolean).map(String);
      if (myIds.length === 0) return false;
      if (Array.isArray(task.assignedTo)) {
        if (task.assignedTo.map(String).some((id) => myIds.includes(id))) return true;
      }
      if (Array.isArray(task.assignees)) {
        if (task.assignees.some((a) => myIds.includes(String(a.id)))) return true;
      }
      return false;
    },
    [currentEmployeeId, currentUser.id]
  );

  const filteredTasks = useMemo(() => {
    return tasksToUse.filter((task) => {
      const matchesSearch =
        !searchTerm ||
        task.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        (task.description &&
          task.description.toLowerCase().includes(searchTerm.toLowerCase())) ||
        (task.tags &&
          task.tags.some((tag) =>
            tag.toLowerCase().includes(searchTerm.toLowerCase())
          ));

      const matchesStatus = statusFilter === "All" || task.status === statusFilter;
      const matchesPriority =
        priorityFilter === "All" || task.priority === priorityFilter;
      const matchesProject =
        projectFilter === "All" ||
        String(task.project_id || task.project_obj?.id || "") === String(projectFilter);

      let matchesPreset = true;
      if (quickPreset === "mine") matchesPreset = isAssignedToMe(task);
      else if (quickPreset === "today") matchesPreset = isTaskDueToday(task);
      else if (quickPreset === "overdue") matchesPreset = isTaskOverdue(task);
      else if (quickPreset === "high") matchesPreset = task.priority === "High";

      return (
        matchesSearch &&
        matchesStatus &&
        matchesPriority &&
        matchesProject &&
        matchesPreset
      );
    });
  }, [
    tasksToUse,
    searchTerm,
    statusFilter,
    priorityFilter,
    projectFilter,
    quickPreset,
    isAssignedToMe,
  ]);

  const hasActiveFilters =
    Boolean(searchTerm.trim()) ||
    statusFilter !== "All" ||
    priorityFilter !== "All" ||
    projectFilter !== "All" ||
    quickPreset !== "all";

  const clearAllFilters = () => {
    setSearchTerm("");
    setStatusFilter("All");
    setPriorityFilter("All");
    setProjectFilter("All");
    setQuickPreset("all");
  };

  const allColumns: TaskStatus[] = [
    "Not Started",
    "In Progress",
    "On Hold",
    "Completed",
    "Cancelled",
  ];

  const cancelledCount = filteredTasks.filter((t) => t.status === "Cancelled").length;
  const columns: TaskStatus[] =
    showCancelledColumn || cancelledCount > 0 || statusFilter === "Cancelled"
      ? allColumns
      : allColumns.filter((c) => c !== "Cancelled");

  const getColumnAccent = (status: TaskStatus) => {
    switch (status) {
      case "Not Started":
        return "bg-slate-400";
      case "In Progress":
        return "bg-indigo-500";
      case "On Hold":
        return "bg-amber-500";
      case "Completed":
        return "bg-emerald-500";
      case "Cancelled":
        return "bg-rose-500";
    }
  };

  const getTasksByStatus = (status: TaskStatus) =>
    filteredTasks.filter((task) => (task.status ?? "Not Started") === status);

  const getPriorityBadgeStyle = (priority: TaskPriority) => {
    switch (priority) {
      case "High":
        return "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/25";
      case "Medium":
        return "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/25";
      case "Low":
      default:
        return "bg-slate-500/10 text-slate-600 dark:text-slate-300 border-slate-500/20";
    }
  };

  const getPriorityBorderAccent = (priority: TaskPriority) => {
    switch (priority) {
      case "High":
        return "border-l-rose-500";
      case "Medium":
        return "border-l-amber-500";
      case "Low":
      default:
        return "border-l-slate-300 dark:border-l-slate-600";
    }
  };

  const getAssigneeNames = (task: TaskType): string[] => {
    if (Array.isArray(task.assignees) && task.assignees.length > 0) {
      return task.assignees.map((a) => a.name || a.email || "Unknown");
    }
    const ids = Array.isArray(task.assignedTo)
      ? task.assignedTo
      : task.assignedTo
      ? [task.assignedTo]
      : [];
    if (ids.length === 0) return [];

    return ids.map((id) => {
      const emp = employees.find((e) => String(e.id) === String(id));
      if (emp) return emp.name ?? emp.email ?? "Unknown";
      const user = users.find((u) => String(u.id) === String(id));
      return user?.username ?? user?.email ?? "Unknown";
    });
  };

  const handleStatusUpdate = async (taskId: string, newStatus: TaskStatus) => {
    const previousTasks = localTasks;
    setLocalTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, status: newStatus } : t))
    );

    try {
      await updateTaskApi(taskId, { status: newStatus });
      toast.success(`Task moved to ${newStatus}`);
      await fetchTasks(true);
    } catch (err: any) {
      console.error("Failed to update status:", err);
      setLocalTasks(previousTasks);
      toast.error(err?.response?.data?.message || "Failed to update task status");
    }
  };

  const handlePriorityUpdate = async (taskId: string, newPriority: TaskPriority) => {
    const previousTasks = localTasks;
    setLocalTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, priority: newPriority } : t))
    );

    try {
      await updateTaskApi(taskId, { priority: newPriority });
      toast.success(`Priority updated to ${newPriority}`);
      await fetchTasks(true);
    } catch (err: any) {
      console.error("Failed to update priority:", err);
      setLocalTasks(previousTasks);
      toast.error(err?.response?.data?.message || "Failed to update task priority");
    }
  };

  const canChangeTaskStatus = (task: TaskType) => {
    if (isAdmin) return true;
    if (
      currentEmployeeId &&
      task.project_obj?.project_lead &&
      String(task.project_obj.project_lead) === String(currentEmployeeId)
    ) {
      return true;
    }
    return Boolean(
      currentEmployeeId &&
        task.assignedTo?.map(String).includes(String(currentEmployeeId))
    );
  };

  const openTaskPeek = (task: TaskType) => {
    setPeekTask({ id: task.id, projectId: task.project_id });
  };

  const TaskCard = ({ task }: { task: TaskType }) => {
    const totalSubtasks = task.subtasks?.length || 0;
    const completedSubtasks =
      task.subtasks?.filter((st) => st.completed || st.is_completed).length || 0;
    const subtaskPct =
      totalSubtasks > 0 ? Math.round((completedSubtasks / totalSubtasks) * 100) : 0;
    const draggable = canChangeTaskStatus(task);
    const overdue = isTaskOverdue(task);
    const dueToday = !overdue && isTaskDueToday(task);
    const assigneeNames = getAssigneeNames(task);

    return (
      <div
        role="button"
        tabIndex={0}
        draggable={draggable}
        onDragStart={(e) => {
          if (!draggable) return;
          setDraggedTaskId(task.id);
          e.dataTransfer.setData("text/plain", task.id);
          e.dataTransfer.effectAllowed = "move";
        }}
        onDragEnd={() => {
          setDraggedTaskId(null);
          setDragOverColumn(null);
          setDragOverPriority(null);
        }}
        onClick={() => openTaskPeek(task)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            openTaskPeek(task);
          }
        }}
        className={`group w-full min-w-0 overflow-hidden cursor-pointer rounded-xl border border-border bg-card border-l-[3px] ${getPriorityBorderAccent(
          task.priority
        )} p-3.5 shadow-2xs transition-all hover:shadow-md hover:border-primary/35 space-y-2.5 text-left ${
          draggedTaskId === task.id ? "opacity-40 scale-[0.98]" : ""
        }`}
      >
        {/* Top Eyebrow: Project (truncated safely) + Priority pill pinned cleanly on right */}
        <div className="flex items-center justify-between gap-2 min-w-0">
          <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-hidden">
            {draggable && (
              <GripVertical className="h-3.5 w-3.5 text-muted-foreground/45 group-hover:text-muted-foreground shrink-0 cursor-grab" />
            )}
            <span
              className="text-[11px] font-medium text-muted-foreground truncate block"
              title={task.project || "General"}
            >
              {task.project || "General"}
            </span>
          </div>
          <span
            className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold leading-none ${getPriorityBadgeStyle(
              task.priority
            )}`}
          >
            {task.priority}
          </span>
        </div>

        {/* Title */}
        <h4 className="text-[13.5px] font-semibold leading-snug text-foreground line-clamp-2 break-words">
          {task.title}
        </h4>

        {/* Description */}
        {task.description && (
          <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed break-words">
            {task.description}
          </p>
        )}

        {/* Subtask Progress */}
        {totalSubtasks > 0 && (
          <div className="space-y-1 pt-0.5">
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span className="inline-flex items-center gap-1">
                <CheckSquare className="h-3 w-3" />
                Subtasks
              </span>
              <span className="tabular-nums font-medium text-foreground">
                {completedSubtasks}/{totalSubtasks}
              </span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${subtaskPct}%` }}
              />
            </div>
          </div>
        )}

        {/* Tags */}
        {task.tags && task.tags.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {task.tags.slice(0, 3).map((tag: string, index: number) => (
              <Badge
                key={index}
                variant="secondary"
                className="text-[10px] px-1.5 py-0 font-medium max-w-full truncate"
              >
                {tag}
              </Badge>
            ))}
            {task.tags.length > 3 && (
              <Badge variant="outline" className="text-[10px] px-1.5 py-0">
                +{task.tags.length - 3}
              </Badge>
            )}
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/60 min-w-0">
          <div
            className={`flex items-center gap-1 text-[11px] font-medium tabular-nums min-w-0 truncate ${
              overdue
                ? "text-rose-600 dark:text-rose-400"
                : dueToday
                ? "text-amber-600 dark:text-amber-400"
                : "text-muted-foreground"
            }`}
          >
            {overdue ? (
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <CalendarIcon className="h-3.5 w-3.5 shrink-0" />
            )}
            <span className="truncate">
              {task.dueDate
                ? overdue
                  ? `Overdue · ${new Date(task.dueDate).toLocaleDateString(undefined, {
                      month: "short",
                      day: "numeric",
                    })}`
                  : dueToday
                  ? "Due today"
                  : new Date(task.dueDate).toLocaleDateString(undefined, {
                      month: "short",
                      day: "numeric",
                    })
                : "No date"}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {task.recurrence_rule?.frequency && (
              <span
                title={`Repeats ${task.recurrence_rule.frequency}`}
                className="text-muted-foreground"
              >
                <Repeat className="h-3 w-3" />
              </span>
            )}
            {(typeof task.timeSpent !== "undefined" || task.estimatedTime) && (
              <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground tabular-nums">
                <Clock className="h-3 w-3" />
                {Number(task.timeSpent || 0).toFixed(0)}h
                {task.estimatedTime ? `/${task.estimatedTime}h` : ""}
              </span>
            )}
            {assigneeNames.length > 0 && (
              <div
                className="flex -space-x-1.5"
                title={assigneeNames.join(", ")}
              >
                {assigneeNames.slice(0, 2).map((name, idx) => (
                  <span
                    key={`${name}-${idx}`}
                    className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-primary/15 text-primary border border-card text-[10px] font-semibold"
                  >
                    {getInitials(name)}
                  </span>
                ))}
                {assigneeNames.length > 2 && (
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-muted text-muted-foreground border border-card text-[10px] font-semibold">
                    +{assigneeNames.length - 2}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        {draggable && viewMode === "list" && (
          <div className="pt-1 flex justify-end">
            <Select
              value={task.status ?? "Not Started"}
              onValueChange={(value) =>
                handleStatusUpdate(task.id, value as TaskStatus)
              }
            >
              <SelectTrigger
                className="h-7 w-36 text-xs"
                onClick={(e) => e.stopPropagation()}
              >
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
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <PageHeader
        title="Tasks"
        description="Organize, prioritize, and drag tasks across stages"
        actions={
          canCreateTask && (
            <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
              <DialogTrigger asChild>
                <Button onClick={() => openCreateWithStatus("Not Started")}>
                  <Plus className="mr-2 h-4 w-4" />
                  Create Task
                </Button>
              </DialogTrigger>

              <DialogContent className="max-w-xl max-h-[90vh] overflow-y-auto">
                <DialogHeader>
                  <DialogTitle>Create New Task</DialogTitle>
                  <DialogDescription>
                    Fill in the essentials below — expand Advanced Options for estimates, subtasks, tags, or recurrence.
                  </DialogDescription>
                </DialogHeader>

                <form onSubmit={handleCreateTask} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="task-title">Title *</Label>
                    <Input
                      id="task-title"
                      placeholder="e.g. Finalize Q4 release checklist"
                      value={createForm.title}
                      onChange={(e) =>
                        setCreateForm({ ...createForm, title: e.target.value })
                      }
                      required
                      autoFocus
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="space-y-1.5">
                      <Label htmlFor="task-project">Project *</Label>
                      <Select
                        value={createForm.projectId}
                        onValueChange={(value) => {
                          const selected = selectableProjects.find((p) => p.id === value);
                          setCreateForm({
                            ...createForm,
                            projectId: value,
                            projectName: selected?.name ?? "",
                          });
                        }}
                      >
                        <SelectTrigger id="task-project">
                          <SelectValue placeholder="Select project" />
                        </SelectTrigger>
                        <SelectContent>
                          {selectableProjects.map((p) => (
                            <SelectItem key={p.id} value={p.id}>
                              {p.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label>Assigned To *</Label>
                      <MultiSelect
                        variant="inverted"
                        options={
                          employees.length > 0
                            ? employees.map((emp) => ({
                                label: emp.name ?? emp.email,
                                value: emp.id,
                              }))
                            : users.map((u) => ({ label: u.username, value: u.id }))
                        }
                        value={createForm.assignedTo}
                        onValueChange={(vals) =>
                          setCreateForm({ ...createForm, assignedTo: vals })
                        }
                        placeholder="Select assignees"
                        maxCount={2}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div className="space-y-1.5">
                      <Label htmlFor="task-priority">Priority</Label>
                      <Select
                        value={createForm.priority}
                        onValueChange={(value) =>
                          setCreateForm({
                            ...createForm,
                            priority: value as TaskPriority,
                          })
                        }
                      >
                        <SelectTrigger id="task-priority">
                          <SelectValue placeholder="Select priority" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="Low">Low</SelectItem>
                          <SelectItem value="Medium">Medium</SelectItem>
                          <SelectItem value="High">High</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-1.5">
                      <Label htmlFor="task-due-date">Due Date</Label>
                      <DateTimePicker
                        date={
                          createForm.dueDate
                            ? new Date(createForm.dueDate)
                            : undefined
                        }
                        setDate={(date) =>
                          setCreateForm({
                            ...createForm,
                            dueDate: date ? date.toISOString() : "",
                          })
                        }
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="task-description">Description</Label>
                    <Textarea
                      id="task-description"
                      placeholder="Add context, links, or acceptance criteria..."
                      rows={3}
                      value={createForm.description}
                      onChange={(e) =>
                        setCreateForm({ ...createForm, description: e.target.value })
                      }
                    />
                  </div>

                  {/* Progressive disclosure toggle for advanced fields */}
                  <div className="rounded-lg border border-border bg-muted/30">
                    <button
                      type="button"
                      onClick={() => setShowAdvancedFields((v) => !v)}
                      className="flex w-full items-center justify-between px-3.5 py-2.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
                    >
                      <span>
                        Advanced Options (Status, Estimates, Tags, Subtasks, Recurrence & File)
                      </span>
                      {showAdvancedFields ? (
                        <ChevronUp className="h-4 w-4" />
                      ) : (
                        <ChevronDown className="h-4 w-4" />
                      )}
                    </button>

                    {showAdvancedFields && (
                      <div className="space-y-3.5 border-t border-border p-3.5">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          <div className="space-y-1.5">
                            <Label htmlFor="task-status">Initial Status</Label>
                            <Select
                              value={createForm.status}
                              onValueChange={(value) =>
                                setCreateForm({
                                  ...createForm,
                                  status: value as TaskStatus,
                                })
                              }
                            >
                              <SelectTrigger id="task-status">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="Not Started">Not Started</SelectItem>
                                <SelectItem value="In Progress">In Progress</SelectItem>
                                <SelectItem value="On Hold">On Hold</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>

                          <div className="space-y-1.5">
                            <Label htmlFor="task-estimated-hours">Estimated Hours</Label>
                            <Input
                              id="task-estimated-hours"
                              type="number"
                              step="0.5"
                              min="0"
                              placeholder="e.g. 4"
                              value={createForm.estimatedHours}
                              onChange={(e) =>
                                setCreateForm({
                                  ...createForm,
                                  estimatedHours: e.target.value,
                                })
                              }
                            />
                          </div>
                        </div>

                        <div className="space-y-1.5">
                          <Label htmlFor="task-tags">Tags (comma-separated)</Label>
                          <Input
                            id="task-tags"
                            placeholder="backend, urgent, q4"
                            value={createForm.tagsText}
                            onChange={(e) =>
                              setCreateForm({ ...createForm, tagsText: e.target.value })
                            }
                          />
                        </div>

                        <div className="space-y-1.5">
                          <Label htmlFor="task-subtasks">Subtasks (one per line)</Label>
                          <Textarea
                            id="task-subtasks"
                            placeholder={"Draft API spec\nWrite unit tests\nDeploy to staging"}
                            rows={2}
                            value={createForm.subtasksText}
                            onChange={(e) =>
                              setCreateForm({ ...createForm, subtasksText: e.target.value })
                            }
                          />
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          <div className="space-y-1.5">
                            <Label htmlFor="task-recurrence">Recurrence</Label>
                            <Select
                              value={createForm.recurrenceFrequency}
                              onValueChange={(value) =>
                                setCreateForm({
                                  ...createForm,
                                  recurrenceFrequency: value as
                                    | "none"
                                    | "daily"
                                    | "weekly"
                                    | "monthly",
                                })
                              }
                            >
                              <SelectTrigger id="task-recurrence">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="none">One-time</SelectItem>
                                <SelectItem value="daily">Daily</SelectItem>
                                <SelectItem value="weekly">Weekly</SelectItem>
                                <SelectItem value="monthly">Monthly</SelectItem>
                              </SelectContent>
                            </Select>
                          </div>

                          {createForm.recurrenceFrequency !== "none" && (
                            <div className="space-y-1.5">
                              <Label htmlFor="task-recurrence-interval">Every N periods</Label>
                              <Input
                                id="task-recurrence-interval"
                                type="number"
                                min="1"
                                max="365"
                                value={createForm.recurrenceInterval}
                                onChange={(e) =>
                                  setCreateForm({
                                    ...createForm,
                                    recurrenceInterval: e.target.value,
                                  })
                                }
                              />
                            </div>
                          )}
                        </div>

                        <div className="space-y-1.5">
                          <Label htmlFor="task-file">Attachment</Label>
                          <Input
                            id="task-file"
                            type="file"
                            onChange={(e) => setCreateFile(e.target.files?.[0] || null)}
                          />
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="flex justify-end gap-2 pt-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setIsCreateDialogOpen(false)}
                      disabled={loading}
                    >
                      Cancel
                    </Button>

                    <Button type="submit" disabled={loading}>
                      {loading ? "Creating..." : "Create Task"}
                    </Button>
                  </div>
                </form>
              </DialogContent>
            </Dialog>
          )
        }
      />

      {/* Filter Toolbar & Quick Presets */}
      <Card data-tour="task-board-filters" className="border-border bg-card shadow-xs">
        <CardContent className="p-4 space-y-3.5">
          {/* Quick Preset Pills + View Switcher */}
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 sm:flex-wrap -mx-1 px-1">
              {(
                [
                  { id: "all", label: "All Tasks" },
                  { id: "mine", label: "My Tasks" },
                  { id: "today", label: "Due Today" },
                  { id: "overdue", label: "Overdue" },
                  { id: "high", label: "High Priority" },
                ] as const
              ).map((preset) => (
                <Button
                  key={preset.id}
                  type="button"
                  size="sm"
                  variant={quickPreset === preset.id ? "default" : "outline"}
                  className="h-7 px-2.5 text-xs rounded-full shrink-0"
                  onClick={() => setQuickPreset(preset.id)}
                >
                  {preset.label}
                </Button>
              ))}
              {hasActiveFilters && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground shrink-0"
                  onClick={clearAllFilters}
                >
                  <X className="mr-1 h-3.5 w-3.5" />
                  Clear
                </Button>
              )}
            </div>

            <div className="grid grid-cols-3 w-full sm:w-auto sm:inline-flex items-center rounded-lg border border-border bg-muted/40 p-0.5">
              <Button
                variant={viewMode === "board" ? "default" : "ghost"}
                size="sm"
                className="h-7 gap-1 px-2 sm:px-2.5 text-xs"
                onClick={() => setViewMode("board")}
              >
                <LayoutGrid className="h-3.5 w-3.5 shrink-0" />
                <span>Board</span>
              </Button>
              <Button
                variant={viewMode === "list" ? "default" : "ghost"}
                size="sm"
                className="h-7 gap-1 px-2 sm:px-2.5 text-xs"
                onClick={() => setViewMode("list")}
              >
                <List className="h-3.5 w-3.5 shrink-0" />
                <span>List</span>
              </Button>
              <Button
                variant={viewMode === "calendar" ? "default" : "ghost"}
                size="sm"
                className="h-7 gap-1 px-2 sm:px-2.5 text-xs"
                onClick={() => setViewMode("calendar")}
              >
                <CalendarIcon className="h-3.5 w-3.5 shrink-0" />
                <span>Calendar</span>
              </Button>
            </div>
          </div>

          {/* Search + Dropdown Filters */}
          <div className="grid gap-2.5 grid-cols-1 sm:grid-cols-2 md:grid-cols-5">
            <div className="sm:col-span-2 md:col-span-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Search tasks, descriptions, or tags..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-9 h-9"
                />
              </div>
            </div>

            <Select value={projectFilter} onValueChange={setProjectFilter}>
              <SelectTrigger className="h-9">
                <SelectValue placeholder="Project" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All Projects</SelectItem>
                {projects.map((p) => (
                  <SelectItem key={p.id} value={p.id}>
                    {p.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={statusFilter}
              onValueChange={(value) => setStatusFilter(value as TaskStatus | "All")}
            >
              <SelectTrigger className="h-9">
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All Statuses</SelectItem>
                <SelectItem value="Not Started">Not Started</SelectItem>
                <SelectItem value="In Progress">In Progress</SelectItem>
                <SelectItem value="On Hold">On Hold</SelectItem>
                <SelectItem value="Completed">Completed</SelectItem>
                <SelectItem value="Cancelled">Cancelled</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={priorityFilter}
              onValueChange={(value) =>
                setPriorityFilter(value as TaskPriority | "All")
              }
            >
              <SelectTrigger className="h-9">
                <SelectValue placeholder="Priority" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All Priorities</SelectItem>
                <SelectItem value="High">High</SelectItem>
                <SelectItem value="Medium">Medium</SelectItem>
                <SelectItem value="Low">Low</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>
              Showing <strong className="text-foreground tabular-nums">{filteredTasks.length}</strong> of{" "}
              <span className="tabular-nums">{tasksToUse.length}</span> loaded tasks
            </span>
            {viewMode === "board" && cancelledCount === 0 && (
              <button
                type="button"
                onClick={() => setShowCancelledColumn((v) => !v)}
                className="text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
              >
                {showCancelledColumn ? "Hide Cancelled column" : "Show Cancelled column (0)"}
              </button>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Task Board / List / Calendar */}
      {loading && tasksToUse.length === 0 ? (
        <CardGridSkeleton count={6} />
      ) : filteredTasks.length === 0 && viewMode !== "board" ? (
        <EmptyState
          icon={Filter}
          title="No tasks match your filters"
          description="Try clearing a filter preset or search term, or create a new task."
          action={
            hasActiveFilters ? (
              <Button variant="outline" onClick={clearAllFilters}>
                Clear Filters
              </Button>
            ) : canCreateTask ? (
              <Button onClick={() => openCreateWithStatus("Not Started")}>
                <Plus className="mr-2 h-4 w-4" />
                Create Task
              </Button>
            ) : undefined
          }
        />
      ) : viewMode === "board" ? (
        <div
          data-tour="task-board-kanban"
          className={
            columns.length <= 4
              ? "grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start"
              : "flex gap-4 overflow-x-auto pb-4 items-start snap-x snap-mandatory"
          }
        >
          {columns.map((status) => {
            const columnTasks = getTasksByStatus(status);
            const isOver = dragOverColumn === status;
            return (
              <div
                key={status}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverColumn !== status) setDragOverColumn(status);
                }}
                onDragLeave={() => {
                  if (dragOverColumn === status) setDragOverColumn(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverColumn(null);
                  const droppedId =
                    e.dataTransfer.getData("text/plain") || draggedTaskId;
                  setDraggedTaskId(null);
                  if (!droppedId) return;
                  const existing = localTasks.find((t) => t.id === droppedId);
                  if (existing && existing.status !== status) {
                    handleStatusUpdate(droppedId, status);
                  }
                }}
                className={`${
                  columns.length <= 4
                    ? "min-w-0 w-full"
                    : "w-[85vw] max-w-[300px] shrink-0 snap-start"
                } space-y-2.5 rounded-xl border border-border/80 bg-muted/35 p-3 transition-colors ${
                  isOver ? "bg-primary/5 ring-2 ring-primary/40 border-primary/40" : ""
                }`}
              >
                <div className="flex items-center justify-between px-1 py-0.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`h-2.5 w-2.5 rounded-full shrink-0 ${getColumnAccent(status)}`}
                    />
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-foreground truncate">
                      {status}
                    </h3>
                    <Badge
                      variant="secondary"
                      className="h-5 px-2 text-[11px] font-semibold tabular-nums"
                    >
                      {columnTasks.length}
                    </Badge>
                  </div>
                  {canCreateTask && status !== "Completed" && status !== "Cancelled" && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-foreground"
                      title={`Add task to ${status}`}
                      aria-label={`Add task to ${status}`}
                      onClick={() => openCreateWithStatus(status)}
                    >
                      <Plus className="h-4 w-4" />
                    </Button>
                  )}
                </div>

                <div className="space-y-3 min-h-[160px]">
                  {columnTasks.map((task) => (
                    <TaskCard key={task.id} task={task} />
                  ))}
                  {columnTasks.length === 0 && (
                    <div className="flex h-28 items-center justify-center rounded-lg border border-dashed border-border text-xs text-muted-foreground">
                      Drop tasks here
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : viewMode === "calendar" ? (
        <div data-tour="task-board-calendar">
          <TaskCalendarView
            tasks={filteredTasks}
            onSelectTask={openTaskPeek}
            canCreateTask={canCreateTask}
            onCreateForDate={(date) => openCreateWithStatus("Not Started", date)}
            onToggleComplete={(task) => {
              if (!canChangeTaskStatus(task)) {
                toast.error("You don't have permission to update this task.");
                return;
              }
              const nextStatus: TaskStatus =
                task.status === "Completed" ? "In Progress" : "Completed";
              void handleStatusUpdate(task.id, nextStatus);
            }}
          />
        </div>
      ) : (
        <div data-tour="task-board-list" className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-start">
          {(
            [
              {
                priority: "High" as TaskPriority,
                label: "High Priority",
                dot: "bg-rose-500",
                headerBg: "bg-rose-500/8 border-rose-500/20",
                badgeClass: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/25",
              },
              {
                priority: "Medium" as TaskPriority,
                label: "Medium Priority",
                dot: "bg-amber-500",
                headerBg: "bg-amber-500/8 border-amber-500/20",
                badgeClass: "bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/25",
              },
              {
                priority: "Low" as TaskPriority,
                label: "Low Priority",
                dot: "bg-slate-400",
                headerBg: "bg-muted/60 border-border",
                badgeClass: "bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-500/25",
              },
            ] as const
          ).map(({ priority, label, dot, headerBg, badgeClass }) => {
            const priorityTasks = filteredTasks.filter(
              (t) => (t.priority ?? "Medium") === priority
            );
            const isOver = dragOverPriority === priority;

            return (
              <div
                key={priority}
                onDragOver={(e) => {
                  e.preventDefault();
                  if (dragOverPriority !== priority) setDragOverPriority(priority);
                }}
                onDragLeave={() => {
                  if (dragOverPriority === priority) setDragOverPriority(null);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  setDragOverPriority(null);
                  const droppedId =
                    e.dataTransfer.getData("text/plain") || draggedTaskId;
                  setDraggedTaskId(null);
                  if (!droppedId) return;
                  const existing = localTasks.find((t) => t.id === droppedId);
                  if (existing && existing.priority !== priority) {
                    if (!canChangeTaskStatus(existing)) {
                      toast.error("You don't have permission to reprioritize this task.");
                      return;
                    }
                    void handlePriorityUpdate(droppedId, priority);
                  }
                }}
                className={`min-w-0 w-full rounded-xl border border-border/80 bg-muted/30 p-3 space-y-3 transition-colors ${
                  isOver ? "bg-primary/5 ring-2 ring-primary/40 border-primary/40" : ""
                }`}
              >
                <div
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 ${headerBg}`}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className={`h-2.5 w-2.5 rounded-full shrink-0 ${dot}`} />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-foreground truncate">
                      {label}
                    </h3>
                    <span
                      className={`inline-flex h-5 items-center rounded-full border px-2 text-[11px] font-semibold tabular-nums ${badgeClass}`}
                    >
                      {priorityTasks.length}
                    </span>
                  </div>
                  {canCreateTask && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-muted-foreground hover:text-foreground"
                      title={`Add ${priority} priority task`}
                      aria-label={`Add ${priority} priority task`}
                      onClick={() => openCreateWithStatus("Not Started", undefined, priority)}
                    >
                      <Plus className="h-4 w-4" />
                    </Button>
                  )}
                </div>

                <div className="space-y-2.5 min-h-[160px]">
                  {priorityTasks.map((task) => (
                    <TaskCard key={task.id} task={task} />
                  ))}
                  {priorityTasks.length === 0 && (
                    <div className="flex h-28 items-center justify-center rounded-lg border border-dashed border-border text-xs text-muted-foreground">
                      No {priority.toLowerCase()} priority tasks
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Sentinel for Infinite Scroll */}
      <div
        ref={lastTaskElementRef}
        className="h-4 flex items-center justify-center py-4"
      >
        {loading && tasksToUse.length > 0 && (
          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
        )}
      </div>

      {/* Right-Side Task Detail Peek Drawer */}
      <Sheet
        open={Boolean(peekTask)}
        onOpenChange={(open) => {
          if (!open) {
            setPeekTask(null);
            fetchTasks(true);
          }
        }}
      >
        <SheetContent
          side="right"
          className="w-full max-w-full sm:max-w-xl md:max-w-2xl h-[100dvh] p-0 gap-0 border-l-0 sm:border-l flex flex-col bg-background"
        >
          <SheetTitle className="sr-only">Task Details</SheetTitle>
          <SheetDescription className="sr-only">
            Inspect and update task details, subtasks, time tracking, and discussions.
          </SheetDescription>
          <div className="flex items-center justify-between gap-2 border-b border-border px-3.5 sm:px-5 py-3 bg-card shrink-0">
            <span className="text-[11px] sm:text-xs font-semibold uppercase tracking-wider text-muted-foreground truncate">
              Task Quick View
            </span>
            <div className="flex items-center gap-2 pr-8 shrink-0">
              {peekTask && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-7 gap-1 px-2.5 text-xs"
                  onClick={() => {
                    const target = peekTask;
                    setPeekTask(null);
                    onTaskClick(target.id, target.projectId);
                  }}
                >
                  <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                  <span className="sm:hidden">Full Page</span>
                  <span className="hidden sm:inline">Open Full Page</span>
                </Button>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto overflow-x-hidden p-3.5 sm:p-5">
            {peekTask && (
              <TaskDetails
                taskId={peekTask.id}
                users={users}
                employees={employees}
                currentUser={currentUser}
                inDrawer
                onBack={() => {
                  setPeekTask(null);
                  fetchTasks(true);
                }}
              />
            )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}
