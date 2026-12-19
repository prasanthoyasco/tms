import { Suspense, lazy, useCallback, useEffect, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ThemeProvider } from "next-themes";
import {
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
  useParams,
} from "react-router-dom";
import { Login } from "./components/Login";
import { Navbar } from "./components/Navbar";
import { Sidebar } from "./components/Sidebar";
import { CommandPalette } from "./components/CommandPalette";
import { NotificationProvider } from "./context/NotificationContext";
import NotificationPermission from "./components/NotificationPermission";
import { getProfileApi, logoutApi } from "./components/service/auth";
import type { User, UserRole } from "./types";
import NotFound from "./components/NotFound";
import LogoLoader from "./components/LogoLoader";
import { Toaster } from "./components/ui/sonner";
import { AppBreadcrumbs } from "./components/common/AppBreadcrumbs";
import { useGlobalShortcuts } from "./lib/useGlobalShortcuts";
import { OnboardingTour } from "./components/onboarding/OnboardingTour";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      gcTime: 5 * 60_000,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

const Dashboard = lazy(() =>
  import("./components/Dashboard").then((m) => ({ default: m.Dashboard }))
);
const EmployeeDashboard = lazy(() =>
  import("./components/EmployeeDashboard").then((m) => ({
    default: m.EmployeeDashboard,
  }))
);
const TaskBoard = lazy(() =>
  import("./components/TaskBoard").then((m) => ({ default: m.TaskBoard }))
);
const TaskDetails = lazy(() =>
  import("./components/TaskDetails").then((m) => ({ default: m.TaskDetails }))
);
const Projects = lazy(() =>
  import("./components/Projects").then((m) => ({ default: m.Projects }))
);
const AttendanceManagement = lazy(() =>
  import("./components/AttendanceManagement").then((m) => ({
    default: m.AttendanceManagement,
  }))
);
const TimeTracking = lazy(() =>
  import("./components/TimeTracking").then((m) => ({ default: m.TimeTracking }))
);
const Reports = lazy(() =>
  import("./components/Reports").then((m) => ({ default: m.Reports }))
);
const UserManagement = lazy(() =>
  import("./components/UserManagement").then((m) => ({
    default: m.UserManagement,
  }))
);
const PayrollManagement = lazy(() =>
  import("./components/PayrollManagement").then((m) => ({
    default: m.PayrollManagement,
  }))
);
const MyPayslips = lazy(() =>
  import("./components/MyPayslips").then((m) => ({
    default: m.MyPayslips,
  }))
);
const Settings = lazy(() =>
  import("./components/Settings").then((m) => ({ default: m.Settings }))
);

const PAGE_TO_PATH: Record<string, string> = {
  dashboard: "/",
  tasks: "/tasks",
  projects: "/projects",
  attendance: "/attendance",
  timetracking: "/timetracking",
  payroll: "/payroll",
  "my-payslips": "/my-payslips",
  reports: "/reports",
  users: "/users",
  settings: "/settings",
  profile: "/settings",
  "employee-dashboard": "/employee-dashboard",
};

function pathToPage(pathname: string): string {
  const clean = pathname.replace(/^\/+|\/+$/g, "");
  if (!clean) return "dashboard";
  const first = clean.split("/")[0];
  return first || "dashboard";
}

function ProtectedRoute({
  user,
  allowedRoles,
  children,
}: {
  user: User;
  allowedRoles?: UserRole[];
  children: JSX.Element;
}) {
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/" replace />;
  }
  return children;
}

function TaskDetailsRoute({ currentUser }: { currentUser: User }) {
  const { taskId } = useParams<{ taskId: string }>();
  const navigate = useNavigate();

  if (!taskId) return <Navigate to="/tasks" replace />;

  return (
    <TaskDetails
      taskId={taskId}
      currentUser={currentUser}
      onBack={() => navigate("/tasks")}
    />
  );
}

function PageLoader() {
  return (
    <div className="flex h-64 flex-col items-center justify-center gap-3">
      <LogoLoader size={72} label="Loading page..." />
      <p className="text-sm text-muted-foreground">Loading...</p>
    </div>
  );
}

function App() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const cachedUser = localStorage.getItem("user");
    if (cachedUser) {
      try {
        setCurrentUser(JSON.parse(cachedUser));
      } catch {
        localStorage.removeItem("user");
      }
    }

    const token = localStorage.getItem("accessToken");
    if (!token) {
      setAuthLoading(false);
      return;
    }

    getProfileApi()
      .then((user) => {
        setCurrentUser(user);
      })
      .catch(() => {
        localStorage.removeItem("accessToken");
        localStorage.removeItem("refreshToken");
        localStorage.removeItem("user");
        setCurrentUser(null);
      })
      .finally(() => setAuthLoading(false));
  }, []);

  useEffect(() => {
    const handleAuthExpired = () => {
      setCurrentUser(null);
      navigate("/login", { replace: true });
    };
    window.addEventListener("auth:expired", handleAuthExpired);
    return () => window.removeEventListener("auth:expired", handleAuthExpired);
  }, [navigate]);

  const handleLogin = useCallback(
    (user: User) => {
      setCurrentUser(user);
      navigate("/", { replace: true });
    },
    [navigate]
  );

  const handleLogout = useCallback(async () => {
    await logoutApi().catch(() => {});
    setCurrentUser(null);
    navigate("/login", { replace: true });
  }, [navigate]);

  const handleNavigate = useCallback(
    (page: string) => {
      const target = PAGE_TO_PATH[page] || (page.startsWith("/") ? page : `/${page}`);
      navigate(target);
    },
    [navigate]
  );

  const handleTaskClick = useCallback(
    (taskId: string, projectId?: string) => {
      if (projectId) {
        navigate(`/projects/${projectId}/tasks/${taskId}`);
      } else {
        navigate(`/tasks/${taskId}`);
      }
    },
    [navigate]
  );

  useGlobalShortcuts({
    enabled: Boolean(currentUser),
    isAdmin:
      currentUser?.role === "Super Admin" || currentUser?.role === "Admin",
    onNavigate: handleNavigate,
  });

  if (authLoading) {
    return (
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
        <div className="flex h-screen flex-col items-center justify-center gap-3 bg-background text-foreground">
          <LogoLoader size={96} label="Loading application..." />
          <p className="text-sm text-muted-foreground">Loading...</p>
        </div>
        <Toaster richColors position="top-right" closeButton />
      </ThemeProvider>
    );
  }

  if (!currentUser) {
    return (
      <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
        <Routes>
          <Route path="/login" element={<Login onLogin={handleLogin} />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
        <Toaster richColors position="top-right" closeButton />
      </ThemeProvider>
    );
  }

  const currentPage = pathToPage(location.pathname);

  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      <QueryClientProvider client={queryClient}>
        <NotificationProvider>
          <NotificationPermission />
          <CommandPalette
            currentUser={currentUser}
            onNavigate={handleNavigate}
            onTaskClick={handleTaskClick}
          />
          <OnboardingTour
            currentUser={currentUser}
            currentPage={currentPage}
            onNavigate={handleNavigate}
          />
          <div className="flex h-[100dvh] overflow-hidden bg-background text-foreground">
            <Sidebar
              currentPage={currentPage}
              userRole={currentUser.role}
              userDepartment={currentUser.department || ""}
              onNavigate={handleNavigate}
            />
            <div className="flex flex-1 flex-col min-w-0 overflow-hidden">
              <Navbar
                currentUser={currentUser}
                currentPage={currentPage}
                onLogout={handleLogout}
                onNavigate={handleNavigate}
              />
              <main className="flex-1 overflow-y-auto overflow-x-hidden p-3 sm:p-4 md:p-6">
                <div className="md:hidden">
                  <AppBreadcrumbs />
                </div>
                <Suspense fallback={<PageLoader />}>
                <Routes>
                  <Route path="/login" element={<Navigate to="/" replace />} />
                  <Route
                    path="/"
                    element={
                      currentUser.role === "employee" ? (
                        <EmployeeDashboard
                          currentUser={currentUser}
                          onNavigate={handleNavigate}
                        />
                      ) : (
                        <Dashboard
                          currentUser={currentUser}
                          onNavigate={handleNavigate}
                        />
                      )
                    }
                  />
                  <Route path="/dashboard" element={<Navigate to="/" replace />} />
                  <Route
                    path="/employee-dashboard"
                    element={
                      <EmployeeDashboard
                        currentUser={currentUser}
                        onNavigate={handleNavigate}
                      />
                    }
                  />
                  <Route
                    path="/tasks"
                    element={
                      <TaskBoard
                        currentUser={currentUser}
                        onTaskClick={handleTaskClick}
                      />
                    }
                  />
                  <Route
                    path="/tasks/:taskId"
                    element={<TaskDetailsRoute currentUser={currentUser} />}
                  />
                  <Route
                    path="/projects/:projectId/tasks/:taskId"
                    element={<TaskDetailsRoute currentUser={currentUser} />}
                  />
                  <Route
                    path="/projects"
                    element={<Projects currentUser={currentUser} />}
                  />
                  <Route
                    path="/attendance"
                    element={<AttendanceManagement currentUser={currentUser} />}
                  />
                  <Route
                    path="/timetracking"
                    element={<TimeTracking currentUser={currentUser} />}
                  />
                  <Route
                    path="/payroll"
                    element={
                      <ProtectedRoute
                        user={currentUser}
                        allowedRoles={["Super Admin", "Admin"]}
                      >
                        <PayrollManagement />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/my-payslips"
                    element={<MyPayslips />}
                  />
                  <Route
                    path="/reports"
                    element={
                      <ProtectedRoute
                        user={currentUser}
                        allowedRoles={["Super Admin", "Admin"]}
                      >
                        <Reports />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/users"
                    element={
                      <ProtectedRoute
                        user={currentUser}
                        allowedRoles={["Super Admin", "Admin"]}
                      >
                        <UserManagement currentUser={currentUser} />
                      </ProtectedRoute>
                    }
                  />
                  <Route
                    path="/settings"
                    element={
                      <Settings
                        currentUser={currentUser}
                        onUserUpdated={(updated) => {
                          setCurrentUser(updated);
                          localStorage.setItem("user", JSON.stringify(updated));
                        }}
                      />
                    }
                  />
                  <Route path="/profile" element={<Navigate to="/settings" replace />} />
                  <Route path="*" element={<NotFound />} />
                </Routes>
              </Suspense>
              </main>
            </div>
          </div>
        </NotificationProvider>
      </QueryClientProvider>
      <Toaster richColors position="top-right" closeButton />
    </ThemeProvider>
  );
}

export default App;
