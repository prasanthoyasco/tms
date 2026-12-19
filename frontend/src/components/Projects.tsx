import { useEffect, useState, useCallback } from "react";
import { useSearchParams } from "react-router-dom";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Progress } from "./ui/progress";
import { CardGridSkeleton } from "./common/PageSkeleton";
import { ConfirmDialog } from "./common/ConfirmDialog";
import { PageHeader } from "./common/PageHeader";
import { EmptyState } from "./common/EmptyState";
import { toast } from "sonner";
import {
  FolderKanban,
  Plus,
  Search,
  Calendar,
  Users,
  CheckCircle,
  Clock,
  X,
  Paperclip,
} from "lucide-react";
import { Linkify } from "./ui/linkify";
import { openAuthenticatedAttachment } from "../lib/fileDownload";
import { TaskDetails } from "./TaskDetails";
import { MultiSelect } from "./ui/multi-select";

import type { Task, User } from "../types";
import {
  getProjectsApi,
  createProjectApi,
  getProjectByIdApi,
  updateProjectApi,
  deleteProjectApi,
} from "../components/service/projectService";
import { getTaskByProjectApi } from "../components/service/task";
import type { Task as ServiceTask } from "../components/service/task";
import type { Project } from "../components/service/projectService";
import {
  getEmployeesApi,
  type Employee,
} from "../components/service/employeeService";

interface ProjectsProps {
  tasks?: Task[];
  users?: User[];
  currentUser: User;
}

export function Projects({ tasks: _tasks = [], users: _users = [], currentUser }: ProjectsProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [createFile, setCreateFile] = useState<File | null>(null);
  const [editFile, setEditFile] = useState<File | null>(null);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [employeesLoading, setEmployeesLoading] = useState(false);
const [projectReports, setProjectReports] = useState<Record<string, any>>({});
const [timeReport, setTimeReport] = useState<any>(null);
const [reportLoading, setReportLoading] = useState(false);
const [reportError, setReportError] = useState<string | null>(null);
  // Dashboard Stats
  const [stats, setStats] = useState({ total: 0, active: 0, onHold: 0, completed: 0 });

  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] =
    useState<"All" | "Active" | "On Hold" | "Completed">("All");

  // Modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [viewOpen, setViewOpen] = useState(false);
  const [selectedProject, setSelectedProject] = useState<Project | null>(null);

  // View Tasks State
  const [viewTasksOpen, setViewTasksOpen] = useState(false);
  const [viewTasksProject, setViewTasksProject] = useState<Project | null>(null);
  const [projectTasks, setProjectTasks] = useState<Task[]>([]);
  const [tasksLoading, setTasksLoading] = useState(false);

  // Task Detail State (for viewing task details from project tasks)
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deletingProject, setDeletingProject] = useState(false);

  /* -------------------------
     Status Derivation
  ------------------------- */
  const deriveProjectStatus = (project: Project): string => {
    const tasks = (project as any).tasks || [];
    if (tasks.length === 0) return project.status || "Not Started";

    if (tasks.some((t: any) => t.status === "On Hold")) return "On Hold";

    const allCompleted = tasks.every((t: any) => t.status === "Completed");
    if (allCompleted) return "Completed";

    const allNotStarted = tasks.every((t: any) => t.status === "Not Started");
    if (allNotStarted) return "Not Started";

    return "In Progress";
  };

  /* -------------------------
     Fetch projects (robust)
  ------------------------- */
  const fetchProjects = useCallback(async () => {
    setLoading(true);
    try {
      // Fetch ALL projects matching search (ignore backend status filter to ensure derived statuses work)
      const res = await getProjectsApi({
        search: searchTerm,
        limit: 1000
      });

      // Normalize various API shapes:
      let projectsArray =
        Array.isArray(res) ? res :
          Array.isArray(res.data) ? res.data :
            Array.isArray(res.data?.data) ? res.data.data :
              Array.isArray(res.rows) ? res.rows :
                [];

      // Client-side filtering check using Derived Status
      if (statusFilter !== "All") {
        projectsArray = projectsArray.filter((p: any) => {
          const derived = deriveProjectStatus(p); // Uses task logic

          if (statusFilter === "Active") {
            // Map Active filter to In Progress / Not Started
            return derived === "In Progress" || derived === "Not Started";
          }
          // Exact matches for On Hold / Completed
          return derived === statusFilter;
        });
      }

      setProjects(projectsArray);
    } catch (err) {
      console.error("Failed to fetch projects", err);
      setProjects([]);
    } finally {
      setLoading(false);
    }
  }, [searchTerm, statusFilter]);



  const fetchStats = async () => {
    try {
      // Fetch ALL projects to calculate global stats consistently
      const res = await getProjectsApi({ limit: 1000 });

      const allProjects =
        Array.isArray(res) ? res :
          Array.isArray(res.data) ? res.data :
            Array.isArray(res.data?.data) ? res.data.data :
              Array.isArray(res.rows) ? res.rows :
                [];

      const total = allProjects.length;
      let active = 0;
      let onHold = 0;
      let completed = 0;

      allProjects.forEach((p: any) => {
        const s = deriveProjectStatus(p);
        if (s === "On Hold") onHold++;
        else if (s === "Completed") completed++;
        else if (s === "In Progress" || s === "Not Started") active++;
      });

      setStats({ total, active, onHold, completed });
    } catch (e) {
      console.error("Failed to fetch stats", e);
    }
  };

  const fetchEmployees = async () => {
    setEmployeesLoading(true);
    try {
      const res = await getEmployeesApi();

      // Normalize API response
      const employeesArray =
        Array.isArray(res) ? res :
          Array.isArray(res.data) ? res.data :
            Array.isArray(res.data?.data) ? res.data.data :
              [];

      setEmployees(employeesArray);
    } catch (err) {
      console.error("Failed to fetch employees", err);
      setEmployees([]);
    } finally {
      setEmployeesLoading(false);
    }
  };


  useEffect(() => {
    fetchStats();
    fetchEmployees();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchProjects();
    }, 300);
    return () => clearTimeout(timer);
  }, [fetchProjects]);

  /* -------------------------
     Filters
  ------------------------- */
  /* -------------------------
     Filters (Client side removed, now API based)
  ------------------------- */
  // const filteredProjects = projects; // Direct mapping



  /* -------------------------
     Project stats helper
  ------------------------- */
  const parseTeamMembers = (val: any): string[] => {
    if (Array.isArray(val)) return val;
    if (typeof val === "string") {
      try {
        const parsed = JSON.parse(val);
        if (Array.isArray(parsed)) return parsed;
      } catch (e) {
        return [];
      }
    }
    return [];
  };

  /* -------------------------
     Project stats calculator
  ------------------------- */
  const getProjectStats = (project: Project) => {
    const projectTasks = (project as any).tasks || [];
    const completedTasks = projectTasks.filter((t: any) => t.status === "Completed").length;
    const overdueTasks = projectTasks.filter((t: any) => {
      const due = t.due_date_and_time ?? t.dueDate;
      if (!due || t.status === "Completed" || t.status === "Cancelled") return false;
      const d = new Date(due);
      return !Number.isNaN(d.getTime()) && d.getTime() < Date.now();
    }).length;
    const totalTasks = projectTasks.length;
    const progress = totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0;

    const members = parseTeamMembers(project.team_members);
    const memberNames = members.map((id) => {
      const emp = employees.find((e) => String(e.id) === String(id));
      return emp?.name || emp?.email || "Member";
    });

    return {
      teamSize: members.length,
      memberNames,
      totalTasks,
      completedTasks,
      overdueTasks,
      progress,
    };
  };

  /* -------------------------
     Badges
  ------------------------- */


  const getStatusBadge = (status?: string) => {
    switch (status) {
      case "Completed":
        return <Badge className="bg-green-500 hover:bg-green-600">Completed</Badge>;
      case "On Hold":
        return <Badge className="bg-amber-500 hover:bg-amber-600">On Hold</Badge>;
      case "In Progress":
        return <Badge className="bg-blue-500 hover:bg-blue-600">In Progress</Badge>;
      case "Active":
        return <Badge className="bg-blue-500 hover:bg-blue-600">Active</Badge>;
      case "Not Started":
        return <Badge variant="secondary">Not Started</Badge>;
      default:
        return <Badge variant="outline">{status || "Unknown"}</Badge>;
    }
  };

  /* -------------------------
     Create Project form state & handlers
  ------------------------- */
  const emptyCreate = {
    name: "",
    description: "",
    start_date: "",
    end_date: "",
    given_enddate: "",
    status: "Not Started",
    project_lead: "",
    team_members: [] as string[],
  };

  const [createForm, setCreateForm] = useState<any>(emptyCreate);
  useEffect(() => {
    if (!createForm.project_lead && employees.length > 0) {
      setCreateForm((s: any) => ({
        ...s,
        project_lead: employees[0].id,
      }));
    }
  }, [employees]);


  const handleCreateChange = (k: string, v: any) =>
    setCreateForm((s: any) => ({ ...s, [k]: v }));

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = new FormData();
      payload.append("name", String(createForm.name).trim());
      if (createForm.description) payload.append("description", createForm.description);
      if (createForm.start_date) payload.append("start_date", new Date(createForm.start_date).toISOString());
      if (createForm.end_date) payload.append("end_date", new Date(createForm.end_date).toISOString());
      if (createForm.given_enddate) payload.append("given_enddate", new Date(createForm.given_enddate).toISOString());
      if (createForm.status) payload.append("status", createForm.status);
      if (createForm.project_lead) payload.append("project_lead", createForm.project_lead);
      if (createForm.team_members && createForm.team_members.length > 0) {
        payload.append("team_members", JSON.stringify(createForm.team_members));
      }
      payload.append("is_active", "true");

      if (createFile) {
        payload.append("document", createFile);
      }

      await createProjectApi(payload);
      toast.success("Project created successfully");
      setCreateOpen(false);
      setCreateForm(emptyCreate);
      setCreateFile(null);
      fetchProjects();
      fetchStats();
    } catch (err: any) {
      console.error("Create failed", err);
      toast.error(err?.response?.data?.message || err?.message || "Failed to create project");
    }
  };

  /* -------------------------
     View/Edit project modal handlers
  ------------------------- */
  const openView = async (projectIdOrObj: string | Project) => {
    try {
      let proj: Project | null = null;
      if (typeof projectIdOrObj === "string") {
        const res = await getProjectByIdApi(projectIdOrObj);
        // normalize
        proj = (res as any).data ?? res;
      } else {
        proj = projectIdOrObj;
      }
      setSelectedProject(proj);
      setViewOpen(true);
    } catch (err) {
      console.error("Failed to load project", err);
      toast.error("Failed to load project details");
    }
  };

  const handleUpdateProject = async (updates: Partial<Project> | FormData) => {
    if (!selectedProject) return;
    try {
      await updateProjectApi(selectedProject.id, updates);
      toast.success("Project updated successfully");
      setViewOpen(false);
      setSelectedProject(null);
      fetchProjects();
      fetchStats();
    } catch (err) {
      console.error("Update failed", err);
      toast.error("Failed to update project");
    }
  };

  const handleDeleteProject = () => {
    if (!selectedProject) return;
    setDeleteConfirmOpen(true);
  };

  const confirmDeleteProject = async () => {
    if (!selectedProject) return;
    setDeletingProject(true);
    try {
      await deleteProjectApi(selectedProject.id);
      toast.success("Project deleted");
      setDeleteConfirmOpen(false);
      setViewOpen(false);
      setSelectedProject(null);
      fetchProjects();
      fetchStats();
    } catch (err) {
      console.error("Delete failed", err);
      toast.error("Failed to delete project");
    } finally {
      setDeletingProject(false);
    }
  };

  useEffect(() => {
    const statusParam = searchParams.get("status");
    if (statusParam && ["All", "Active", "On Hold", "Completed"].includes(statusParam)) {
      setStatusFilter(statusParam as "All" | "Active" | "On Hold" | "Completed");
    }
    const projectIdParam = searchParams.get("projectId");
    if (projectIdParam) {
      openView(projectIdParam);
      const next = new URLSearchParams(searchParams);
      next.delete("projectId");
      setSearchParams(next, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  /* -------------------------
     Permission check for viewing tasks
  ------------------------- */
  const canViewProjectTasks = (project: Project): boolean => {
    // Admins and Super Admins can always view
    if (currentUser.role === "Super Admin" || currentUser.role === "Admin") {
      return true;
    }

    // Project lead can view their project's tasks
    if (project.project_lead === currentUser.id || project.project_lead === (currentUser as any).employeeId) {
      return true;
    }

    return false;
  };



  const handleViewTasks = async (e: React.MouseEvent, project: Project) => {
    e.stopPropagation();
    setViewTasksProject(project);
    setViewTasksOpen(true);
    setTasksLoading(true);
    try {
      const res = await getTaskByProjectApi(project.id);
      // normalize
      // response structure: { success: true, message: "...", data: [...] }
      const tasks = res.data && Array.isArray(res.data.data) ? res.data.data : [];
      setProjectTasks(tasks as unknown as Task[]);
    } catch (err) {
      console.error("Failed to fetch project tasks", err);
      setProjectTasks([]);
    } finally {
      setTasksLoading(false);
    }
  };

  /* -------------------------
     Loading UI
  ------------------------- */
  if (loading) {
    return <CardGridSkeleton />;
  }

  /* -------------------------
     Render
  ------------------------- */
  return (
    <div className="space-y-6">
      {/* Header */}
      <PageHeader
        title="Projects"
        description="Manage and track all projects across your organization"
        actions={
          (currentUser.role === "Super Admin" ||
            currentUser.role === "Admin" ||
            currentUser.role === "Manager") && (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="mr-2 h-4 w-4" />
              New Project
            </Button>
          )
        }
      />

      {/* Stats */}
      <div data-tour="projects-stats" className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4">
        <Card className="border-border bg-card shadow-sm hover:shadow-md transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Projects</CardTitle>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <FolderKanban className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums text-foreground">{stats.total}</div>
          </CardContent>
        </Card>

        <Card className="border-border bg-card shadow-sm hover:shadow-md transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Active</CardTitle>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <Clock className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums text-foreground">{stats.active}</div>
          </CardContent>
        </Card>

        <Card className="border-border bg-card shadow-sm hover:shadow-md transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">On Hold</CardTitle>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <Clock className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums text-foreground">{stats.onHold}</div>
          </CardContent>
        </Card>

        <Card className="border-border bg-card shadow-sm hover:shadow-md transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Completed</CardTitle>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-400">
              <CheckCircle className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums text-foreground">{stats.completed}</div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card data-tour="projects-filters">
        <CardContent className="p-4 sm:pt-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search projects..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>

            <div className="flex flex-wrap gap-1.5 sm:gap-2">
              <Button
                variant={statusFilter === "All" ? "default" : "outline"}
                size="sm"
                onClick={() => setStatusFilter("All")}
              >
                All
              </Button>
              <Button
                variant={statusFilter === "Active" ? "default" : "outline"}
                size="sm"
                onClick={() => setStatusFilter("Active")}
              >
                Active
              </Button>
              <Button
                variant={statusFilter === "On Hold" ? "default" : "outline"}
                size="sm"
                onClick={() => setStatusFilter("On Hold")}
              >
                On Hold
              </Button>
              <Button
                variant={statusFilter === "Completed" ? "default" : "outline"}
                size="sm"
                onClick={() => setStatusFilter("Completed")}
              >
                Completed
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Projects Grid */}
      <div data-tour="projects-grid" className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {projects.map((project) => {
          const pStats = getProjectStats(project);
          const derivedStatus = deriveProjectStatus(project);
          return (
            <Card
              key={project.id}
              className="cursor-pointer border-border bg-card transition-all hover:shadow-md hover:border-primary/30"
              onClick={() => openView(project)}
            >
              <CardHeader className="pb-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <CardTitle className="text-base font-semibold truncate text-foreground" title={project.name}>
                      {project.name}
                    </CardTitle>
                    {project.description && (
                      <p className="mt-1 text-xs text-muted-foreground line-clamp-1">
                        {project.description}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-col items-end gap-1 shrink-0">
                    {getStatusBadge(derivedStatus)}
                    {pStats.overdueTasks > 0 ? (
                      <span className="rounded-full bg-rose-500/15 text-rose-700 dark:text-rose-300 px-2 py-0.5 text-[10px] font-semibold">
                        {pStats.overdueTasks} Overdue
                      </span>
                    ) : pStats.totalTasks > 0 && derivedStatus !== "Completed" ? (
                      <span className="rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 text-[10px] font-semibold">
                        On Track
                      </span>
                    ) : null}
                  </div>
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-muted-foreground font-medium">Progress</span>
                    <span className="font-semibold tabular-nums text-foreground">
                      {pStats.progress.toFixed(0)}%
                    </span>
                  </div>
                  <Progress value={pStats.progress} className="h-2" />
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {pStats.completedTasks} of {pStats.totalTasks} tasks completed
                  </p>
                </div>

                <div className="space-y-1 text-xs text-muted-foreground">
                  <div className="flex items-center gap-2">
                    <Calendar className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      Started:{" "}
                      {project.start_date ? new Date(project.start_date).toLocaleDateString() : "—"}
                    </span>
                  </div>
                  {project.end_date && (
                    <div className="flex items-center gap-2">
                      <Calendar className="h-3.5 w-3.5 shrink-0" />
                      <span>Target: {new Date(project.end_date).toLocaleDateString()}</span>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between pt-1 border-t border-border/60">
                  <div className="flex items-center gap-2">
                    {pStats.memberNames.length > 0 ? (
                      <div
                        className="flex -space-x-1.5"
                        title={pStats.memberNames.join(", ")}
                      >
                        {pStats.memberNames.slice(0, 3).map((name, idx) => (
                          <span
                            key={`${name}-${idx}`}
                            className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-primary/15 text-primary border border-card text-[10px] font-semibold"
                          >
                            {name.slice(0, 2).toUpperCase()}
                          </span>
                        ))}
                        {pStats.memberNames.length > 3 && (
                          <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-muted text-muted-foreground border border-card text-[10px] font-semibold">
                            +{pStats.memberNames.length - 3}
                          </span>
                        )}
                      </div>
                    ) : (
                      <Users className="h-3.5 w-3.5 text-muted-foreground" />
                    )}
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {pStats.teamSize + 1} members
                    </span>
                  </div>
                </div>

                <div className="flex gap-2 pt-1">
                  <Button variant="outline" size="sm" className="flex-1">
                    View Details
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="flex-1"
                    onClick={(e) => handleViewTasks(e, project)}
                    disabled={!canViewProjectTasks(project)}
                  >
                    View Tasks
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {projects.length === 0 && (
        <EmptyState
          icon={FolderKanban}
          title="No projects found"
          description="Try adjusting your search or status filter, or create a new project to get started."
          action={
            (currentUser.role === "Super Admin" ||
              currentUser.role === "Admin" ||
              currentUser.role === "Manager") && (
              <Button onClick={() => setCreateOpen(true)}>
                <Plus className="mr-2 h-4 w-4" />
                New Project
              </Button>
            )
          }
        />
      )}

      {/* -------------------------
          Create Project Modal
         ------------------------- */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-3 sm:p-4">
          <div className="w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-xl">
            <div className="flex items-center justify-between border-b border-border px-4 py-3 shrink-0 bg-card">
              <h3 className="text-base sm:text-lg font-semibold">Create Project</h3>
              <Button type="button" variant="ghost" size="icon" className="h-8 w-8" onClick={() => setCreateOpen(false)} aria-label="Close">
                <X className="h-4 w-4" />
              </Button>
            </div>

            <form onSubmit={handleCreateSubmit} className="flex flex-col flex-1 min-h-0">
              <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-xs sm:text-sm font-medium text-foreground">Name *</label>
                  <Input
                    required
                    value={createForm.name}
                    onChange={(e) => handleCreateChange("name", e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs sm:text-sm font-medium text-foreground">Description</label>
                  <textarea
                    value={createForm.description}
                    onChange={(e) => handleCreateChange("description", e.target.value)}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                    rows={3}
                  />
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div className="space-y-1.5">
                    <label className="block text-xs sm:text-sm font-medium text-foreground">Start Date</label>
                    <Input
                      type="date"
                      value={createForm.start_date}
                      onChange={(e) => handleCreateChange("start_date", e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs sm:text-sm font-medium text-foreground">End Date</label>
                    <Input
                      type="date"
                      value={createForm.end_date}
                      onChange={(e) => handleCreateChange("end_date", e.target.value)}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="block text-xs sm:text-sm font-medium text-foreground">Given End Date</label>
                    <Input
                      type="date"
                      value={createForm.given_enddate}
                      onChange={(e) => handleCreateChange("given_enddate", e.target.value)}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <label className="block text-xs sm:text-sm font-medium text-foreground">Status</label>
                    <select
                      value={createForm.status}
                      onChange={(e) => handleCreateChange("status", e.target.value)}
                      className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                    >
                      <option>Not Started</option>
                      <option>Active</option>
                      <option>In Progress</option>
                      <option>On Hold</option>
                      <option>Completed</option>
                      <option>Cancelled</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs sm:text-sm font-medium text-foreground">Project Lead</label>
                    <select
                      value={createForm.project_lead}
                      onChange={(e) => handleCreateChange("project_lead", e.target.value)}
                      className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                      required
                    >
                      <option value="">Select Employee</option>
                      {employees.map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          {emp.name} {emp.department ? `(${emp.department})` : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs sm:text-sm font-medium text-foreground">Team Members</label>
                  <MultiSelect
                    variant="inverted"
                    options={employees.map((emp) => ({
                      label: emp.name + (emp.department ? ` (${emp.department})` : ""),
                      value: emp.id,
                    }))}
                    value={parseTeamMembers(createForm.team_members || [])}
                    onValueChange={(selected) => handleCreateChange("team_members", selected)}
                    placeholder="Select team members..."
                    maxCount={2}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs sm:text-sm font-medium text-foreground">Attachment (Document)</label>
                  <Input
                    type="file"
                    onChange={(e) => setCreateFile(e.target.files?.[0] || null)}
                  />
                </div>
              </div>

              <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 border-t border-border bg-muted/30 px-4 py-3 shrink-0">
                <Button type="button" variant="outline" className="w-full sm:w-auto" onClick={() => setCreateOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit" className="w-full sm:w-auto">Create Project</Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* -------------------------
          View / Edit Project Modal
         ------------------------- */}
      {viewOpen && selectedProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-3 sm:p-4">
          <div className="w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden rounded-xl border border-border bg-card text-card-foreground shadow-xl">
            {/* Sticky Modal Header */}
            <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3 shrink-0 bg-card">
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Project Details
                  </span>
                  {getStatusBadge(selectedProject.status)}
                </div>
                <h3 className="text-base sm:text-lg font-bold leading-snug text-foreground break-words">
                  {selectedProject.name}
                </h3>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 shrink-0"
                aria-label="Close project details"
                onClick={() => { setViewOpen(false); setSelectedProject(null); }}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            {/* Scrollable Body */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="block text-xs sm:text-sm font-medium text-foreground">Start Date</label>
                  <Input
                    type="date"
                    value={selectedProject.start_date ? new Date(selectedProject.start_date).toISOString().slice(0, 10) : ""}
                    onChange={(e) => setSelectedProject((s) => s ? { ...s, start_date: e.target.value } : s)}
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="block text-xs sm:text-sm font-medium text-foreground">End Date</label>
                  <Input
                    type="date"
                    value={selectedProject.end_date ? new Date(selectedProject.end_date).toISOString().slice(0, 10) : ""}
                    onChange={(e) => setSelectedProject((s) => s ? { ...s, end_date: e.target.value } : s)}
                  />
                </div>
              </div>

              {/* Attachments Display */}
              {selectedProject.attachments && selectedProject.attachments.length > 0 && (
                <div className="space-y-1.5">
                  <label className="block text-xs sm:text-sm font-medium text-foreground">Attachments</label>
                  <div className="space-y-2">
                    {selectedProject.attachments.map((att: any, idx: number) => (
                      <div key={idx} className="flex items-center justify-between gap-2 rounded-lg border border-border p-2.5 bg-muted/35">
                        <div className="flex items-center gap-2 min-w-0 flex-1">
                          <Paperclip className="h-4 w-4 text-muted-foreground shrink-0" />
                          <button
                            type="button"
                            onClick={() => openAuthenticatedAttachment(att)}
                            className="text-xs sm:text-sm text-primary hover:underline text-left break-all"
                          >
                            {att.name}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Update File Input */}
              {(currentUser.role === "Super Admin" || currentUser.role === "Admin") && (
                <div className="space-y-1.5">
                  <label className="block text-xs sm:text-sm font-medium text-foreground">Add Attachment (Update)</label>
                  <Input
                    type="file"
                    onChange={(e) => setEditFile(e.target.files?.[0] || null)}
                  />
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label className="block text-xs sm:text-sm font-medium text-foreground">Status</label>
                  <select
                    value={selectedProject.status ?? ""}
                    onChange={(e) => setSelectedProject((s) => s ? { ...s, status: e.target.value } : s)}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                  >
                    <option>Not Started</option>
                    <option>Active</option>
                    <option>In Progress</option>
                    <option>On Hold</option>
                    <option>Completed</option>
                    <option>Cancelled</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="block text-xs sm:text-sm font-medium text-foreground">Project Lead</label>
                  <select
                    value={selectedProject.project_lead || ""}
                    onChange={(e) => setSelectedProject((s) => s ? { ...s, project_lead: e.target.value } : s)}
                    className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                    required
                  >
                    <option value="">Select Employee</option>
                    {employees.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name} {emp.department ? `(${emp.department})` : ""}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs sm:text-sm font-medium text-foreground">Team Members</label>
                <MultiSelect
                  variant="inverted"
                  options={employees.map((emp) => ({
                    label: emp.name + (emp.department ? ` (${emp.department})` : ""),
                    value: emp.id,
                  }))}
                  value={parseTeamMembers(selectedProject.team_members || [])}
                  onValueChange={(selected) => setSelectedProject((s) => s ? { ...s, team_members: selected } : s)}
                  placeholder="Select team members..."
                  maxCount={2}
                  disabled={!(currentUser.role === "Super Admin" || currentUser.role === "Admin" || currentUser.role === "Manager")}
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs sm:text-sm font-medium text-foreground">Description</label>
                {(currentUser.role === "Super Admin" || currentUser.role === "Admin" || currentUser.role === "Manager") ? (
                  <textarea
                    value={selectedProject.description ?? ""}
                    onChange={(e) => setSelectedProject((s) => s ? { ...s, description: e.target.value } : s)}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                    rows={3}
                  />
                ) : (
                  <div className="w-full rounded-md border border-border p-3 min-h-[80px] bg-muted/35 text-sm text-foreground">
                    <Linkify text={selectedProject.description ?? ""} />
                  </div>
                )}
              </div>

              {/* Metadata Timestamps */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 rounded-lg border border-border/70 bg-muted/30 px-3 py-2 text-[11px] text-muted-foreground tabular-nums">
                <div>
                  <span className="font-medium text-foreground">Created:</span>{" "}
                  {selectedProject.createdAt ? new Date(selectedProject.createdAt).toLocaleString() : "—"}
                </div>
                <div>
                  <span className="font-medium text-foreground">Updated:</span>{" "}
                  {selectedProject.updatedAt ? new Date(selectedProject.updatedAt).toLocaleString() : "—"}
                </div>
              </div>
            </div>

            {/* Sticky Modal Footer */}
            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-2 border-t border-border bg-muted/30 px-4 py-3 shrink-0">
              {(currentUser.role === "Super Admin" || currentUser.role === "Admin") ? (
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  className="w-full sm:w-auto"
                  onClick={() => handleDeleteProject()}
                >
                  Delete Project
                </Button>
              ) : (
                <div className="hidden sm:block" />
              )}

              <div className="flex flex-col-reverse sm:flex-row items-center gap-2 w-full sm:w-auto">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full sm:w-auto"
                  onClick={() => {
                    setViewOpen(false);
                    setSelectedProject(null);
                  }}
                >
                  Close
                </Button>
                {(currentUser.role === "Super Admin" || currentUser.role === "Admin") && (
                  <Button
                    type="button"
                    size="sm"
                    className="w-full sm:w-auto"
                    onClick={() => {
                      const payload = new FormData();
                      if (selectedProject.name) payload.append("name", selectedProject.name);
                      if (selectedProject.description) payload.append("description", selectedProject.description);
                      if (selectedProject.start_date) payload.append("start_date", new Date(selectedProject.start_date).toISOString());
                      if (selectedProject.end_date) payload.append("end_date", new Date(selectedProject.end_date).toISOString());
                      if (selectedProject.given_enddate) payload.append("given_enddate", new Date(selectedProject.given_enddate).toISOString());
                      if (selectedProject.status) payload.append("status", selectedProject.status);
                      if (selectedProject.project_lead) payload.append("project_lead", selectedProject.project_lead);
                      if (selectedProject.team_members) {
                        const parsedMembers = parseTeamMembers(selectedProject.team_members);
                        payload.append("team_members", JSON.stringify(parsedMembers));
                      }

                      if (editFile) {
                        payload.append("document", editFile);
                      }

                      handleUpdateProject(payload as any);
                      setEditFile(null);
                    }}
                  >
                    Save Changes
                  </Button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* -------------------------
           View Project Tasks Modal
          ------------------------- */}
      {viewTasksOpen && viewTasksProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-3 sm:p-4">
          <div className="w-full max-w-3xl rounded-xl border border-border bg-card text-card-foreground shadow-xl flex flex-col max-h-[90dvh] overflow-hidden">
            <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3 shrink-0 bg-card">
              <div className="min-w-0 flex-1">
                <h3 className="text-base sm:text-lg font-semibold leading-snug break-words">
                  Tasks for {viewTasksProject.name}
                </h3>
                <p className="text-xs sm:text-sm text-muted-foreground">
                  Overview of all tasks in this project
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="h-8 w-8 shrink-0"
                aria-label="Close tasks modal"
                onClick={() => {
                  setViewTasksOpen(false);
                  setSelectedTaskId(null);
                }}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="flex-1 overflow-y-auto p-3.5 sm:p-4">
              {selectedTaskId ? (
                // Show TaskDetails when a task is selected
                <TaskDetails
                  taskId={selectedTaskId}
                  users={users}
                  employees={employees}
                  currentUser={currentUser}
                  onBack={() => setSelectedTaskId(null)}
                />
              ) : tasksLoading ? (
                <div className="py-8 text-center text-sm text-muted-foreground">Loading tasks...</div>
              ) : projectTasks.length === 0 ? (
                <div className="py-8 text-center text-sm text-muted-foreground">
                  <p>No tasks found for this project.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {projectTasks.map((task) => (
                    <Card
                      key={task.id}
                      className="border-border shadow-none cursor-pointer hover:shadow-md hover:border-primary/35 transition-all"
                      onClick={() => setSelectedTaskId(task.id)}
                    >
                      <CardContent className="p-3.5 sm:p-4">
                        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5">
                          <div className="space-y-1 min-w-0 flex-1">
                            <div className="flex items-start justify-between gap-2 sm:block">
                              <h4 className="text-sm sm:text-base font-semibold text-foreground break-words">
                                {task.title}
                              </h4>
                              <div className="sm:hidden shrink-0">
                                {getStatusBadge(task.status)}
                              </div>
                            </div>
                            {task.description && (
                              <p className="text-xs sm:text-sm text-muted-foreground line-clamp-2">
                                {task.description}
                              </p>
                            )}
                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground pt-1.5">
                              <span>
                                Due:{" "}
                                {task.dueDate
                                  ? new Date(task.dueDate).toLocaleString([], {
                                      year: "numeric",
                                      month: "numeric",
                                      day: "numeric",
                                      hour: "2-digit",
                                      minute: "2-digit",
                                    })
                                  : "No date"}
                              </span>
                              <span>Priority: {task.priority}</span>
                            </div>
                          </div>
                          <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1.5 shrink-0 border-t sm:border-t-0 border-border/60 pt-2 sm:pt-0">
                            <div className="hidden sm:block">
                              {getStatusBadge(task.status)}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {(() => {
                                const ids = Array.isArray(task.assigned_to) ? task.assigned_to : (task.assigned_to ? [task.assigned_to] : []);
                                if (ids.length === 0) return "Unassigned";
                                return "Assigned to: " + ids.map((id: string) => {
                                  const e = employees.find((emp: any) => emp.id === id);
                                  return e ? e.name : "Unknown";
                                }).join(", ");
                              })()}
                            </div>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>

            <div className="border-t border-border px-4 py-3 bg-muted/40 shrink-0 flex justify-end">
              <Button
                variant="outline"
                size="sm"
                className="w-full sm:w-auto"
                onClick={() => {
                  setViewTasksOpen(false);
                  setSelectedTaskId(null);
                }}
              >
                Close
              </Button>
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={deleteConfirmOpen}
        onOpenChange={setDeleteConfirmOpen}
        title="Delete Project"
        description={`Are you sure you want to delete "${selectedProject?.name || "this project"}"? This action cannot be undone.`}
        confirmLabel="Delete Project"
        loading={deletingProject}
        onConfirm={confirmDeleteProject}
      />
    </div>
  );
}
