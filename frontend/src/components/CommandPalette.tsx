import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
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
} from "lucide-react";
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

  const { data: tasks = [] } = useQuery({
    queryKey: ["palette-tasks"],
    queryFn: async () => {
      const res = await getTasksApi({ limit: 30 });
      const payload = unwrapResponse<any>(res);
      return Array.isArray(payload)
        ? payload
        : Array.isArray(payload?.data)
        ? payload.data
        : [];
    },
    enabled: open,
    staleTime: 60_000,
  });

  const { data: projects = [] } = useQuery({
    queryKey: ["palette-projects"],
    queryFn: async () => {
      const res = await getProjectsApi({ limit: 30 });
      const payload = unwrapResponse<any>(res);
      return Array.isArray(payload)
        ? payload
        : Array.isArray(payload?.data)
        ? payload.data
        : [];
    },
    enabled: open,
    staleTime: 60_000,
  });

  const isAdmin =
    currentUser.role === "Admin" || currentUser.role === "Super Admin";

  const navItems = [
    { id: "dashboard", label: "Dashboard", icon: LayoutDashboard, show: true },
    { id: "tasks", label: "Tasks", icon: CheckSquare, show: true },
    { id: "projects", label: "Projects", icon: FolderKanban, show: true },
    { id: "attendance", label: "Attendance", icon: Clock, show: true },
    { id: "timetracking", label: "Time Tracking", icon: Calendar, show: true },
    { id: "reports", label: "Reports & Analytics", icon: BarChart3, show: isAdmin },
    { id: "users", label: "User Management", icon: Users, show: isAdmin },
    { id: "settings", label: "Settings", icon: Settings, show: true },
  ].filter((item) => item.show);

  return (
    <CommandDialog open={open} onOpenChange={setOpen}>
      <CommandInput placeholder="Search pages, tasks, or projects... (Ctrl+K / Cmd+K)" />
      <CommandList>
        <CommandEmpty>No matching results found.</CommandEmpty>

        <CommandGroup heading="Navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <CommandItem
                key={item.id}
                value={item.label}
                onSelect={() => {
                  onNavigate(item.id);
                  setOpen(false);
                }}
              >
                <Icon className="mr-2 h-4 w-4" />
                <span>{item.label}</span>
              </CommandItem>
            );
          })}
        </CommandGroup>

        {tasks.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading="Recent Tasks">
              {tasks.slice(0, 12).map((task: any) => (
                <CommandItem
                  key={task.id}
                  value={`task ${task.title} ${task.status || ""}`}
                  onSelect={() => {
                    onTaskClick(task.id, task.project_id);
                    setOpen(false);
                  }}
                >
                  <FileText className="mr-2 h-4 w-4 text-blue-600" />
                  <span className="flex-1 truncate">{task.title}</span>
                  <span className="text-xs text-gray-400">{task.status}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}

        {projects.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading="Projects">
              {projects.slice(0, 10).map((project: any) => (
                <CommandItem
                  key={project.id}
                  value={`project ${project.name} ${project.status || ""}`}
                  onSelect={() => {
                    onNavigate("projects");
                    setOpen(false);
                  }}
                >
                  <FolderKanban className="mr-2 h-4 w-4 text-emerald-600" />
                  <span className="flex-1 truncate">{project.name}</span>
                  <span className="text-xs text-gray-400">{project.status}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}
      </CommandList>
    </CommandDialog>
  );
}
