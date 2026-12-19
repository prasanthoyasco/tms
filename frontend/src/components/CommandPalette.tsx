import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useTheme } from "next-themes";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "./ui/command";
import {
  LayoutDashboard,
  CheckSquare,
  FolderKanban,
  Clock,
  Calendar,
  BarChart3,
  Users,
  Settings,
  FileText,
  Plus,
  Sun,
  Moon,
  AlertCircle,
  UserCheck,
  Compass,
  Wallet,
  Receipt,
} from "lucide-react";
import { triggerGuidedTour } from "./onboarding/OnboardingTour";
import type { User } from "../types";
import { getTasksApi } from "./service/task";
import { getProjectsApi } from "./service/projectService";
import { unwrapResponse } from "../lib/apiClient";

interface CommandPaletteProps {
  currentUser: User;
  onNavigate: (page: string) => void;
  onTaskClick: (taskId: string, projectId?: string) => void;
}

export function CommandPalette({
  currentUser,
  onNavigate,
  onTaskClick,
}: CommandPaletteProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const { resolvedTheme, setTheme } = useTheme();

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(query.trim());
    }, 220);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    if (!open) {
      setQuery("");
      setDebouncedQuery("");
    }
  }, [open]);

  const { data: tasks = [] } = useQuery({
    queryKey: ["palette-tasks", debouncedQuery],
    queryFn: async () => {
      const res = await getTasksApi({
        limit: 20,
        ...(debouncedQuery ? { search: debouncedQuery } : {}),
      });
      const payload = unwrapResponse<any>(res);
      return Array.isArray(payload)
        ? payload
        : Array.isArray(payload?.data)
        ? payload.data
        : [];
    },
    enabled: open,
    staleTime: 30_000,
  });

  const { data: projects = [] } = useQuery({
    queryKey: ["palette-projects", debouncedQuery],
    queryFn: async () => {
      const res = await getProjectsApi({
        limit: 20,
        ...(debouncedQuery ? { search: debouncedQuery } : {}),
      });
      const payload = unwrapResponse<any>(res);
      return Array.isArray(payload)
        ? payload
        : Array.isArray(payload?.data)
        ? payload.data
        : [];
    },
    enabled: open,
    staleTime: 30_000,
  });

  const isAdmin =
    currentUser.role === "Admin" || currentUser.role === "Super Admin";

  const navItems = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard, show: true },
    { id: "tasks", label: "Tasks", icon: CheckSquare, show: true },
    { id: "projects", label: "Projects", icon: FolderKanban, show: true },
    { id: "attendance", label: "Attendance", icon: Clock, show: true },
    { id: "timetracking", label: "Time Tracking", icon: Calendar, show: true },
    { id: "payroll", label: "Payroll Management", icon: Wallet, show: isAdmin },
    { id: "my-payslips", label: "My Payslips", icon: Receipt, show: true },
    { id: "reports", label: "Reports & Analytics", icon: BarChart3, show: isAdmin },
    { id: "users", label: "User Management", icon: Users, show: isAdmin },
    { id: "settings", label: "Settings", icon: Settings, show: true },
  ].filter((item) => item.show);

  return (
    <CommandDialog open={open} onOpenChange={setOpen}>
      <CommandInput
        value={query}
        onValueChange={setQuery}
        placeholder="Search pages, tasks, projects, or run an action..."
      />
      <CommandList>
        <CommandEmpty>No matching results found.</CommandEmpty>

        <CommandGroup heading="Quick Actions">
          {isAdmin && (
            <CommandItem
              value="action create new task add task"
              onSelect={() => {
                onNavigate("/tasks?new=1");
                setOpen(false);
              }}
            >
              <Plus className="mr-2 h-4 w-4 text-primary" />
              <span>Create New Task</span>
              <CommandShortcut>New</CommandShortcut>
            </CommandItem>
          )}
          <CommandItem
            value="action my tasks assigned to me"
            onSelect={() => {
              onNavigate("/tasks?preset=mine");
              setOpen(false);
            }}
          >
            <UserCheck className="mr-2 h-4 w-4 text-indigo-500" />
            <span>Open My Tasks</span>
          </CommandItem>
          <CommandItem
            value="action overdue tasks late"
            onSelect={() => {
              onNavigate("/tasks?preset=overdue");
              setOpen(false);
            }}
          >
            <AlertCircle className="mr-2 h-4 w-4 text-rose-500" />
            <span>View Overdue Tasks</span>
          </CommandItem>
          <CommandItem
            value="action toggle theme dark light mode appearance"
            onSelect={() => {
              setTheme(resolvedTheme === "dark" ? "light" : "dark");
              setOpen(false);
            }}
          >
            {resolvedTheme === "dark" ? (
              <Sun className="mr-2 h-4 w-4 text-amber-500" />
            ) : (
              <Moon className="mr-2 h-4 w-4 text-indigo-500" />
            )}
            <span>
              Switch to {resolvedTheme === "dark" ? "Light" : "Dark"} Mode
            </span>
          </CommandItem>
          <CommandItem
            value="action guided tour walkthrough onboarding help"
            onSelect={() => {
              setOpen(false);
              triggerGuidedTour("dashboard");
            }}
          >
            <Compass className="mr-2 h-4 w-4 text-primary" />
            <span>Start Guided Interface Tour</span>
          </CommandItem>
        </CommandGroup>

        <CommandSeparator />

        <CommandGroup heading="Navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <CommandItem
                key={item.id}
                value={`nav ${item.label}`}
                onSelect={() => {
                  onNavigate(item.id);
                  setOpen(false);
                }}
              >
                <Icon className="mr-2 h-4 w-4 text-muted-foreground" />
                <span>{item.label}</span>
              </CommandItem>
            );
          })}
        </CommandGroup>

        {tasks.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading={debouncedQuery ? "Matching Tasks" : "Recent Tasks"}>
              {tasks.slice(0, 12).map((task: any) => (
                <CommandItem
                  key={task.id}
                  value={`task ${task.title} ${task.status || ""} ${task.priority || ""}`}
                  onSelect={() => {
                    onTaskClick(task.id, task.project_id);
                    setOpen(false);
                  }}
                >
                  <FileText className="mr-2 h-4 w-4 text-primary shrink-0" />
                  <span className="flex-1 truncate">{task.title}</span>
                  <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                    {task.status}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}

        {projects.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading={debouncedQuery ? "Matching Projects" : "Projects"}>
              {projects.slice(0, 10).map((project: any) => (
                <CommandItem
                  key={project.id}
                  value={`project ${project.name} ${project.status || ""}`}
                  onSelect={() => {
                    onNavigate(`/projects?projectId=${project.id}`);
                    setOpen(false);
                  }}
                >
                  <FolderKanban className="mr-2 h-4 w-4 text-emerald-500 shrink-0" />
                  <span className="flex-1 truncate">{project.name}</span>
                  <span className="ml-2 rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                    {project.status}
                  </span>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}
      </CommandList>
    </CommandDialog>
  );
}
