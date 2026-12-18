import React, { useEffect, useState, useRef, useCallback, useMemo } from "react";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./ui/dialog";
import { Label } from "./ui/label";
import { Textarea } from "./ui/textarea";
import {
  Plus,
  Search,
  Calendar as CalendarIcon,
  User,
  Clock,
  Loader2,
  CheckSquare,
  Repeat,
  GripVertical,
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
import LogoLoader from "./LogoLoader";

interface TaskBoardProps {
  tasks?: TaskType[];
  users?: UserType[];
  currentUser: UserType;
  onTaskClick: (taskId: string, projectId?: string) => void;
}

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

export function TaskBoard({
  tasks = [],
  users = [],
  currentUser,
  onTaskClick,
}: TaskBoardProps) {
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<TaskStatus | "All">("All");
  const [priorityFilter, setPriorityFilter] = useState<TaskPriority | "All">("All");
  const [departmentFilter, setDepartmentFilter] = useState<string>("All");
  const [viewMode, setViewMode] = useState<"board" | "list" | "calendar">("board");
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [localTasks, setLocalTasks] = useState<TaskType[]>([]);
  const [loading, setLoading] = useState(false);
  const [projects, setProjects] = useState<Project[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [draggedTaskId, setDraggedTaskId] = useState<string | null>(null);
  const [dragOverColumn, setDragOverColumn] = useState<TaskStatus | null>(null);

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
          limit: 20,
        };

        if (searchTerm) params.search = searchTerm;
        if (statusFilter !== "All") params.status = statusFilter;
        if (priorityFilter !== "All") params.priority = priorityFilter;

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

        setHasMore(mappedTasks.length >= 20);
      } catch (err) {
        console.error("Failed to fetch tasks:", err);
        if (reset) setLocalTasks([]);
      } finally {
        setLoading(false);
      }
    },
    [page, searchTerm, statusFilter, priorityFilter, mapApiTaskToFrontend]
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
  }, [page, searchTerm, statusFilter, priorityFilter, departmentFilter, fetchTasks]);

  useEffect(() => {
    setPage(1);
    setHasMore(true);
  }, [searchTerm, statusFilter, priorityFilter, departmentFilter]);

  // Real-time SSE listener
  useEffect(() => {
    const onTaskUpdated = () => {
      fetchTasks(true);
    };
    window.addEventListener("tms:task:updated", onTaskUpdated);
    return () => window.removeEventListener("tms:task:updated", onTaskUpdated);
  }, [fetchTasks]);

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (
      !createForm.title ||
      !createForm.projectId ||
      createForm.assignedTo.length === 0
    ) {
      alert("Please fill in Title, Project and Assigned To");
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
      await fetchTasks(true);
    } catch (err: any) {
      console.error("Failed to create task:", err);
      alert(err?.response?.data?.message || err?.message || "Failed to create task");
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

  const filteredTasks = tasksToUse.filter((task) => {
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
    const matchesDepartment =
      departmentFilter === "All" ||
      !task.department ||
      task.department === departmentFilter;

    return matchesSearch && matchesStatus && matchesPriority && matchesDepartment;
  });

  const columns: TaskStatus[] = [
    "Not Started",
    "In Progress",
    "On Hold",
    "Completed",
    "Cancelled",
  ];

  const getTasksByStatus = (status: TaskStatus) =>
    filteredTasks.filter((task) => (task.status ?? "Not Started") === status);

  const getPriorityColor = (priority: TaskPriority) => {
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

  const getAssignedUserName = (task: TaskType) => {
    if (Array.isArray(task.assignees) && task.assignees.length > 0) {
      return task.assignees.map((a) => a.name || a.email).join(", ");
    }
    const ids = Array.isArray(task.assignedTo)
      ? task.assignedTo
      : task.assignedTo
      ? [task.assignedTo]
      : [];
    if (ids.length === 0) return "Unassigned";

    return ids
      .map((id) => {
        const emp = employees.find((e) => String(e.id) === String(id));
        if (emp) return emp.name ?? emp.email ?? "Unknown";
        const user = users.find((u) => String(u.id) === String(id));
        return user?.username ?? user?.email ?? "Unknown";
      })
      .join(", ");
  };

  const handleStatusUpdate = async (taskId: string, newStatus: TaskStatus) => {
    const previousTasks = localTasks;
    // Optimistic update
    setLocalTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, status: newStatus } : t))
    );

    try {
      await updateTaskApi(taskId, { status: newStatus });
      await fetchTasks(true);
    } catch (err: any) {
      console.error("Failed to update status:", err);
      // Rollback optimistic update on failure
      setLocalTasks(previousTasks);
      alert(err?.response?.data?.message || "Failed to update task status");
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

  // Calendar grouping by due date
  const calendarGroups = useMemo(() => {
    const groups = new Map<string, TaskType[]>();
    const sorted = [...filteredTasks].sort((a, b) => {
      if (!a.dueDate && !b.dueDate) return 0;
      if (!a.dueDate) return 1;
      if (!b.dueDate) return -1;
      return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
    });
    for (const t of sorted) {
      const key = t.dueDate
        ? new Date(t.dueDate).toLocaleDateString(undefined, {
            weekday: "short",
            year: "numeric",
            month: "short",
            day: "numeric",
          })
        : "No Due Date";
      const arr = groups.get(key) || [];
      arr.push(t);
      groups.set(key, arr);
    }
    return Array.from(groups.entries());
  }, [filteredTasks]);

  const TaskCard = ({ task }: { task: TaskType }) => {
    const totalSubtasks = task.subtasks?.length || 0;
    const completedSubtasks =
      task.subtasks?.filter((st) => st.completed || st.is_completed).length || 0;
    const draggable = canChangeTaskStatus(task);

    return (
      <Card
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
        }}
        className={`cursor-pointer transition-shadow hover:shadow-md ${
          draggedTaskId === task.id ? "opacity-50" : ""
        }`}
        onClick={() => onTaskClick(task.id, task.project_id)}
      >
        <CardHeader className="pb-3">
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-start gap-1.5 min-w-0">
              {draggable && (
                <GripVertical className="h-4 w-4 text-gray-400 shrink-0 mt-0.5 cursor-grab" />
              )}
              <CardTitle className="text-sm capitalize line-clamp-2">
                {task.title}
              </CardTitle>
            </div>
            <Badge variant={getPriorityColor(task.priority)} className="text-xs shrink-0">
              {task.priority}
            </Badge>
          </div>
        </CardHeader>

        <CardContent className="space-y-3">
          {task.description && (
            <p className="text-sm text-gray-600 line-clamp-2">{task.description}</p>
          )}

          <div className="flex items-center gap-2 text-xs text-gray-500">
            <User className="h-3 w-3 shrink-0" />
            <span className="line-clamp-1">{getAssignedUserName(task)}</span>
          </div>

          <div className="flex items-center justify-between text-xs text-gray-500">
            <div className="flex items-center gap-1">
              <CalendarIcon className="h-3 w-3" />
              <span>
                {task.dueDate
                  ? new Date(task.dueDate).toLocaleDateString()
                  : "No due date"}
              </span>
            </div>
            {(typeof task.timeSpent !== "undefined" || task.estimatedTime) && (
              <div className="flex items-center gap-1">
                <Clock className="h-3 w-3" />
                <span>
                  {Number(task.timeSpent || 0).toFixed(1)}h
                  {task.estimatedTime ? ` / ${task.estimatedTime}h` : ""}
                </span>
              </div>
            )}
          </div>

          {(totalSubtasks > 0 || task.recurrence_rule?.frequency) && (
            <div className="flex items-center justify-between text-xs text-gray-500">
              {totalSubtasks > 0 && (
                <div className="flex items-center gap-1">
                  <CheckSquare className="h-3 w-3" />
                  <span>
                    {completedSubtasks}/{totalSubtasks} subtasks
                  </span>
                </div>
              )}
              {task.recurrence_rule?.frequency && (
                <div className="flex items-center gap-1">
                  <Repeat className="h-3 w-3" />
                  <span className="capitalize">{task.recurrence_rule.frequency}</span>
                </div>
              )}
            </div>
          )}

          {task.tags && task.tags.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {task.tags.map((tag: string, index: number) => (
                <Badge key={index} variant="outline" className="text-xs">
                  {tag}
                </Badge>
              ))}
            </div>
          )}
        </CardContent>

        {canChangeTaskStatus(task) && (
          <div className="px-4 pb-3 flex gap-2">
            <Select
              value={task.status ?? "Not Started"}
              onValueChange={(value) =>
                handleStatusUpdate(task.id, value as TaskStatus)
              }
            >
              <SelectTrigger
                className="h-8 text-xs"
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
      </Card>
    );
  };

  const departments = Array.from(
    new Set(tasksToUse.map((t) => t.department).filter(Boolean))
  ) as string[];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1>Tasks</h1>
          <p className="text-gray-500">
            Manage, drag-and-drop, and track all your tasks
          </p>
        </div>

        {canCreateTask && (
          <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
            <DialogTrigger asChild>
              <Button>
                <Plus className="mr-2 h-4 w-4" />
                Create Task
              </Button>
            </DialogTrigger>

            <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>Create New Task</DialogTitle>
                <DialogDescription>
                  Add a new task with estimates, tags, subtasks, and optional recurrence
                </DialogDescription>
              </DialogHeader>

              <form onSubmit={handleCreateTask} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="task-title">Title *</Label>
                  <Input
                    id="task-title"
                    placeholder="Enter task title"
                    value={createForm.title}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, title: e.target.value })
                    }
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="task-description">Description</Label>
                  <Textarea
                    id="task-description"
                    placeholder="Enter task description"
                    rows={3}
                    value={createForm.description}
                    onChange={(e) =>
                      setCreateForm({ ...createForm, description: e.target.value })
                    }
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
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

                  <div className="space-y-2">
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

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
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

                  <div className="space-y-2">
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
                </div>

                <div className="space-y-2">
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

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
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
                    <div className="space-y-2">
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

                <div className="space-y-2">
                  <Label htmlFor="task-file">Attachment</Label>
                  <Input
                    id="task-file"
                    type="file"
                    onChange={(e) => setCreateFile(e.target.files?.[0] || null)}
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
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

                  <div className="space-y-2">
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
                      placeholder="Select employees"
                      maxCount={3}
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2">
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
        )}
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="pt-6">
          <div className="grid gap-4 md:grid-cols-5">
            <div className="md:col-span-2">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
                <Input
                  placeholder="Search tasks or tags..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-10"
                />
              </div>
            </div>

            <Select
              value={statusFilter}
              onValueChange={(value) => setStatusFilter(value as TaskStatus | "All")}
            >
              <SelectTrigger>
                <SelectValue placeholder="Status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All Status</SelectItem>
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
              <SelectTrigger>
                <SelectValue placeholder="Priority" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All Priority</SelectItem>
                <SelectItem value="Low">Low</SelectItem>
                <SelectItem value="Medium">Medium</SelectItem>
                <SelectItem value="High">High</SelectItem>
              </SelectContent>
            </Select>

            <Select value={departmentFilter} onValueChange={setDepartmentFilter}>
              <SelectTrigger>
                <SelectValue placeholder="Department" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All Departments</SelectItem>
                {departments.map((dept) => (
                  <SelectItem key={dept} value={dept}>
                    {dept}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="mt-4 flex items-center justify-between">
            <p className="text-sm text-gray-500">
              Showing {filteredTasks.length} of {tasksToUse.length} tasks
            </p>
            <div className="flex gap-2">
              <Button
                variant={viewMode === "board" ? "default" : "outline"}
                size="sm"
                onClick={() => setViewMode("board")}
              >
                Board
              </Button>
              <Button
                variant={viewMode === "list" ? "default" : "outline"}
                size="sm"
                onClick={() => setViewMode("list")}
              >
                List
              </Button>
              <Button
                variant={viewMode === "calendar" ? "default" : "outline"}
                size="sm"
                onClick={() => setViewMode("calendar")}
              >
                Timeline
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Task Board / List / Timeline */}
      {loading && tasksToUse.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 py-16">
          <LogoLoader size={64} label="Loading tasks..." />
          <p className="text-sm text-gray-500">Loading tasks...</p>
        </div>
      ) : viewMode === "board" ? (
        <div className="grid gap-4 grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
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
                className={`space-y-4 rounded-lg p-1.5 transition-colors ${
                  isOver ? "bg-blue-50 ring-2 ring-blue-300" : ""
                }`}
              >
                <div className="flex items-center justify-between sticky -top-6 z-10 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60 py-2 border-b">
                  <h3 className="text-sm font-semibold">{status}</h3>
                  <Badge variant="secondary">{columnTasks.length}</Badge>
                </div>
                <div className="space-y-3 min-h-[120px]">
                  {columnTasks.map((task) => (
                    <TaskCard key={task.id} task={task} />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : viewMode === "calendar" ? (
        <div className="space-y-4">
          {calendarGroups.map(([dateLabel, items]) => (
            <Card key={dateLabel}>
              <CardHeader className="py-3">
                <CardTitle className="text-sm flex items-center justify-between">
                  <span className="flex items-center gap-2">
                    <CalendarIcon className="h-4 w-4 text-blue-600" />
                    {dateLabel}
                  </span>
                  <Badge variant="secondary">{items.length}</Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
                {items.map((task) => (
                  <TaskCard key={task.id} task={task} />
                ))}
              </CardContent>
            </Card>
          ))}
          {calendarGroups.length === 0 && (
            <p className="text-center text-sm text-gray-500 py-8">
              No tasks match the current filters.
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredTasks.map((task) => (
            <TaskCard key={task.id} task={task} />
          ))}
        </div>
      )}

      {/* Sentinel for Infinite Scroll */}
      <div
        ref={lastTaskElementRef}
        className="h-4 flex items-center justify-center py-4"
      >
        {loading && tasksToUse.length > 0 && (
          <Loader2 className="h-4 w-4 animate-spin text-gray-400" />
        )}
      </div>
    </div>
  );
}
