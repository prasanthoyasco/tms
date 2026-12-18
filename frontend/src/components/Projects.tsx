import { useEffect, useState, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Progress } from "./ui/progress";
import LoadingPage from "./loading";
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
    // Calculate task statistics using nested tasks from API (Project include)
    const projectTasks = (project as any).tasks || [];
    const completedTasks = projectTasks.filter((t: any) => t.status === "Completed").length;
    const totalTasks = projectTasks.length;
    const progress = totalTasks > 0 ? (completedTasks / totalTasks) * 100 : 0;

    // Parse team members safely
    const members = parseTeamMembers(project.team_members);

    return {
      teamSize: members.length,
      totalTasks,
      completedTasks,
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
      alert("Project created");
      setCreateOpen(false);
      setCreateForm(emptyCreate);
      setCreateFile(null);
      fetchProjects();
      fetchStats();
    } catch (err: any) {
      console.error("Create failed", err);
      // alert(err?.message || "Failed to create project");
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
      alert("Failed to load project details");
    }
  };

  const handleUpdateProject = async (updates: Partial<Project> | FormData) => {
    if (!selectedProject) return;
    try {
      await updateProjectApi(selectedProject.id, updates);
      alert("Project updated");
      setViewOpen(false);
      setSelectedProject(null);
      fetchProjects();
      fetchStats();
    } catch (err) {
      console.error("Update failed", err);
      alert("Failed to update project");
    }
  };

  const handleDeleteProject = async (hard = false) => {
    if (!selectedProject) return;
    if (!confirm("Are you sure you want to delete this project?")) return;
    try {
      // backend delete endpoint accepts id; our backend supports soft/hard but frontend calls soft by default
      await deleteProjectApi(selectedProject.id);
      alert("Project deleted");
      setViewOpen(false);
      setSelectedProject(null);
      fetchProjects();
      fetchStats();
    } catch (err) {
      console.error("Delete failed", err);
      alert("Failed to delete project");
    }
  };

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
  return <LoadingPage />;
}

  /* -------------------------
     Render
  ------------------------- */
  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Projects</h1>
          <p className="text-gray-500">Manage and track all projects</p>
        </div>
        {(currentUser.role === "Super Admin" ||
          currentUser.role === "Admin" ||
          currentUser.role === "Manager") && (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="mr-2 h-4 w-4" />
              New Project
            </Button>
          )}
      </div>

      {/* Stats */}
      <div className="grid gap-4 md:grid-cols-4">
        <Card className="bg-sky-50 border-sky-100 rounded-3xl shadow-sm hover:shadow-lg">
          <CardHeader className="flex items-center justify-between pb-2">
            <CardTitle className="text-sm">Total Projects</CardTitle>
             <FolderKanban className="h-4 w-4 text-green-600 animate-bounce" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl">{stats.total}</div>
          </CardContent>
        </Card>

        <Card className="bg-emerald-50 border-emerald-100 rounded-3xl shadow-sm hover:shadow-lg">
          <CardHeader className="flex items-center justify-between pb-2">
            <CardTitle className="text-sm">Active</CardTitle>
            <Clock className="h-4 w-4 text-green-600 animate-spin" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl">{stats.active}</div>
          </CardContent>
        </Card>

        <Card className="bg-amber-50 border-amber-100 rounded-3xl shadow-sm hover:shadow-lg">
          <CardHeader className="flex items-center justify-between pb-2">
            <CardTitle className="text-sm">On Hold</CardTitle>
            <Clock className="h-4 w-4 text-orange-600 animate-spin" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl">{stats.onHold}</div>
          </CardContent>
        </Card>

       <Card className="bg-violet-50 border-violet-100 rounded-3xl shadow-sm hover:shadow-lg">
          <CardHeader className="flex items-center justify-between pb-2">
            <CardTitle className="text-sm">Completed</CardTitle>
            <CheckCircle className="h-4 w-4 text-gray-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl">{stats.completed}</div>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex items-center gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
              <Input
                placeholder="Search projects..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>

            <div className="flex gap-2">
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
      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
        {projects.map((project) => {
          const stats = getProjectStats(project);
          return (
            <Card
              key={project.id}
              className="cursor-pointer transition-shadow hover:shadow-lg"
              onClick={() => openView(project)}
            >
              <CardHeader>
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <CardTitle className="text-md font-medium truncate w-50" title={project.name}>{project.name}</CardTitle>
                    <p className="mt-1 text-sm text-gray-500">{/* optionally department */}</p>
                  </div>
                  {getStatusBadge(deriveProjectStatus(project))}
                </div>
              </CardHeader>

              <CardContent className="space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-gray-600">Progress</span>
                    <span>{stats.progress.toFixed(0)}%</span>
                  </div>
                  <Progress value={stats.progress} />
                  <p className="text-xs text-gray-500">
                    {stats.completedTasks} of {stats.totalTasks} tasks completed
                  </p>
                </div>

                <div className="space-y-1 text-sm">
                  <div className="flex items-center gap-2 text-gray-600">
                    <Calendar className="h-4 w-4" />
                    <span>
                      Started:{" "}
                      {project.start_date ? new Date(project.start_date).toLocaleDateString() : "—"}
                    </span>
                  </div>
                  {project.end_date && (
                    <div className="flex items-center gap-2 text-gray-600">
                      <Calendar className="h-4 w-4" />
                      <span>Ended: {new Date(project.end_date).toLocaleDateString()}</span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 text-sm text-gray-600">
                  <Users className="h-4 w-4" />
                  <span>{stats.teamSize + 1} team members</span>
                </div>

                <div className="flex gap-2 pt-2">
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
        <Card>
          <CardContent className="py-12 text-center text-gray-500">
            <FolderKanban className="mx-auto mb-4 h-12 w-12 text-gray-400" />
            <p>No projects found</p>
            <p className="text-sm">Try adjusting your filters or create a new project</p>
          </CardContent>
        </Card>
      )}

      {/* -------------------------
          Create Project Modal
         ------------------------- */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-2xl rounded-lg bg-white shadow-lg">
            <div className="flex items-center justify-between border-b px-4 py-2">
              <h3 className="text-lg font-medium">Create Project</h3>
              <button onClick={() => setCreateOpen(false)} className="p-2">
                <X />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit}>
              <div className="p-4 space-y-4">
                <div>
                  <label className="block text-sm font-medium">Name</label>
                  <Input
                    required
                    value={createForm.name}
                    onChange={(e) => handleCreateChange("name", e.target.value)}
                  />
                </div>

                <div>
                  <label className="block text-sm font-medium">Description</label>
                  <textarea
                    value={createForm.description}
                    onChange={(e) => handleCreateChange("description", e.target.value)}
                    className="mt-1 w-full rounded-md border p-2"
                    rows={3}
                  />
                </div>

                <div className="grid grid-cols-1 gap-2 md:grid-cols-3">
                  <div>
                    <label className="block text-sm font-medium">Start Date</label>
                    <Input
                      type="date"
                      value={createForm.start_date}
                      onChange={(e) => handleCreateChange("start_date", e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium">End Date</label>
                    <Input
                      type="date"
                      value={createForm.end_date}
                      onChange={(e) => handleCreateChange("end_date", e.target.value)}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium">Given End Date</label>
                    <Input
                      type="date"
                      value={createForm.given_enddate}
                      onChange={(e) => handleCreateChange("given_enddate", e.target.value)}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                  <div>
                    <label className="block text-sm font-medium">Status</label>
                    <select
                      value={createForm.status}
                      onChange={(e) => handleCreateChange("status", e.target.value)}
                      className="mt-1 w-full rounded-md border p-2"
                    >
                      <option>Not Started</option>
                      <option>Active</option>
                      <option>In Progress</option>
                      <option>On Hold</option>
                      <option>Completed</option>
                      <option>Cancelled</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-sm font-medium">Project Lead</label>
                    <select
                      value={createForm.project_lead}
                      onChange={(e) => handleCreateChange("project_lead", e.target.value)}
                      className="mt-1 w-full rounded-md border p-2"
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

                <div>
                  <label className="block text-sm font-medium mb-2">Team Members</label>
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

                <div className="md:col-span-2">
                  <label className="block text-sm font-medium">Attachment (Document)</label>
                  <Input
                    type="file"
                    onChange={(e) => setCreateFile(e.target.files?.[0] || null)}
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 border-t px-4 py-3">
                <Button variant="ghost" onClick={() => setCreateOpen(false)}>
                  Cancel
                </Button>
                <Button type="submit">Create Project</Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* -------------------------
          View / Edit Project Modal
         ------------------------- */}
      {viewOpen && selectedProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-2xl rounded-lg bg-white shadow-lg">
            <div className="flex items-center justify-between border-b px-4 py-2">
              <h3 className="text-lg font-medium">Project Details</h3>
              <button onClick={() => { setViewOpen(false); setSelectedProject(null); }} className="p-2">
                <X />
              </button>
            </div>

            <div className="p-4 space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xl font-semibold">{selectedProject.name}</h4>
                  {/* <p className="text-sm text-gray-600">{selectedProject.description}</p> */}
                </div>
                <div>{getStatusBadge(selectedProject.status)}</div>
              </div>

              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium">Start Date</label>
                  <Input
                    type="date"
                    value={selectedProject.start_date ? new Date(selectedProject.start_date).toISOString().slice(0, 10) : ""}
                    onChange={(e) => setSelectedProject((s) => s ? { ...s, start_date: e.target.value } : s)}
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium">End Date</label>
                  <Input
                    type="date"
                    value={selectedProject.end_date ? new Date(selectedProject.end_date).toISOString().slice(0, 10) : ""}
                    onChange={(e) => setSelectedProject((s) => s ? { ...s, end_date: e.target.value } : s)}
                  />
                </div>
              </div>

              {/* Attachments Display */}
              {selectedProject.attachments && selectedProject.attachments.length > 0 && (
                <div>
                  <label className="block text-sm font-medium mb-1">Attachments</label>
                  <div className="space-y-2">
                    {selectedProject.attachments.map((att: any, idx: number) => (
                      <div key={idx} className="flex items-center justify-between rounded-lg border p-2 bg-gray-50">
                        <div className="flex items-center gap-2">
                          <Paperclip className="h-4 w-4 text-gray-500" />
                          <button
                            type="button"
                            onClick={() => openAuthenticatedAttachment(att)}
                            className="text-sm text-blue-600 hover:underline text-left"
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
                <div>
                  <label className="block text-sm font-medium">Add Attachment (Update)</label>
                  <Input
                    type="file"
                    onChange={(e) => setEditFile(e.target.files?.[0] || null)}
                  />
                </div>
              )}

              <div>
                <label className="block text-sm font-medium">Status</label>
                <select
                  value={selectedProject.status ?? ""}
                  onChange={(e) => setSelectedProject((s) => s ? { ...s, status: e.target.value } : s)}
                  className="mt-1 w-full rounded-md border p-2"
                >
                  <option>Not Started</option>
                  <option>Active</option>
                  <option>In Progress</option>
                  <option>On Hold</option>
                  <option>Completed</option>
                  <option>Cancelled</option>
                </select>
              </div>
              <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
                <div>
                  <label className="block text-sm font-medium">Project Lead</label>
                  <select
                    value={selectedProject.project_lead || ""}
                    onChange={(e) => setSelectedProject((s) => s ? { ...s, project_lead: e.target.value } : s)}
                    className="mt-1 w-full rounded-md border p-2"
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

                <div>
                  <label className="block text-sm font-medium mb-1">Team Members</label>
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
              </div>


              <div>
                <label className="block text-sm font-medium">Description</label>
                {(currentUser.role === "Super Admin" || currentUser.role === "Admin" || currentUser.role === "Manager") ? (
                  <textarea
                    value={selectedProject.description ?? ""}
                    onChange={(e) => setSelectedProject((s) => s ? { ...s, description: e.target.value } : s)}
                    className="mt-1 w-full rounded-md border p-2"
                    rows={3}
                  />
                ) : (
                  <div className="mt-1 w-full rounded-md border p-2 min-h-[80px] bg-gray-50">
                    <Linkify text={selectedProject.description ?? ""} />
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between gap-4">
                <div className="text-sm text-gray-600">
                  <div>Created: {selectedProject.createdAt ? new Date(selectedProject.createdAt).toLocaleString() : "—"}</div>
                  <div>Updated: {selectedProject.updatedAt ? new Date(selectedProject.updatedAt).toLocaleString() : "—"}</div>
                </div>

                <div className="flex gap-2">
                  {(currentUser.role === "Super Admin" || currentUser.role === "Admin") && (
                    <>
                      <Button
                        variant="destructive"
                        onClick={() => handleDeleteProject(false)}
                      >
                        Delete
                      </Button>
                      <Button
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
                        Save
                      </Button>
                    </>
                  )}
                  <Button
                    variant="ghost"
                    onClick={() => {
                      setViewOpen(false);
                      setSelectedProject(null);
                    }}
                  >
                    Close
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* -------------------------
           View Project Tasks Modal
          ------------------------- */}
      {viewTasksOpen && viewTasksProject && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-3xl rounded-lg bg-white shadow-lg flex flex-col max-h-[90vh]">
            <div className="flex items-center justify-between border-b px-4 py-3">
              <div>
                <h3 className="text-lg font-medium">Tasks for {viewTasksProject.name}</h3>
                <p className="text-sm text-gray-500">Overview of all tasks in this project</p>
              </div>
              <button onClick={() => {
                setViewTasksOpen(false);
                setSelectedTaskId(null);
              }} className="p-2">
                <X />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-4">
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
                <div className="py-8 text-center text-gray-500">Loading tasks...</div>
              ) : projectTasks.length === 0 ? (
                <div className="py-8 text-center text-gray-500">
                  <p>No tasks found for this project.</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {projectTasks.map((task) => (
                    <Card
                      key={task.id}
                      className="border shadow-none cursor-pointer hover:shadow-md transition-shadow"
                      onClick={() => setSelectedTaskId(task.id)}
                    >
                      <CardContent className="p-4">
                        <div className="flex items-start justify-between">
                          <div className="space-y-1">
                            <h4 className="font-medium">{task.title}</h4>
                            <p className="text-sm text-gray-500 line-clamp-1">{task.description}</p>
                            <div className="flex items-center gap-4 text-xs text-gray-500 pt-2">
                              <span>Due: {task.dueDate ? new Date(task.dueDate).toLocaleString([], { year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' }) : "No date"}</span>
                              <span>Priority: {task.priority}</span>
                            </div>
                          </div>
                          <div className="flex flex-col items-end gap-2">
                            {getStatusBadge(task.status)}
                            <div className="text-xs text-gray-500">
                              {(() => {
                                const ids = Array.isArray(task.assigned_to) ? task.assigned_to : (task.assigned_to ? [task.assigned_to] : []);
                                if (ids.length === 0) return "Unassigned";
                                return "Assigned into: " + ids.map((id: string) => {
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

            <div className="border-t px-4 py-3 bg-gray-50 rounded-b-lg flex justify-end">
              <Button onClick={() => {
                setViewTasksOpen(false);
                setSelectedTaskId(null);
              }}>Close</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
