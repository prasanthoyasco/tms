import React from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Home } from "lucide-react";
import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "../ui/breadcrumb";

const SEGMENT_LABELS: Record<string, string> = {
  dashboard: "Dashboard",
  "employee-dashboard": "Dashboard",
  tasks: "Tasks",
  projects: "Projects",
  attendance: "Attendance",
  timetracking: "Time Tracking",
  payroll: "Payroll",
  "my-payslips": "My Payslips",
  reports: "Reports",
  users: "User Management",
  settings: "Settings",
  profile: "Settings",
};

interface Crumb {
  label: string;
  path?: string;
}

export function AppBreadcrumbs({
  className = "mb-4",
  showOnRoot = false,
}: {
  className?: string;
  showOnRoot?: boolean;
}) {
  const location = useLocation();
  const navigate = useNavigate();

  const segments = location.pathname.replace(/^\/+|\/+$/g, "").split("/").filter(Boolean);
  const isRoot =
    segments.length === 0 ||
    (segments.length === 1 &&
      (segments[0] === "dashboard" || segments[0] === "employee-dashboard"));

  if (isRoot && !showOnRoot) {
    return null;
  }

  const crumbs: Crumb[] = isRoot
    ? [{ label: "Dashboard" }]
    : [{ label: "Dashboard", path: "/" }];

  if (isRoot) {
    // single root crumb
  } else if (segments[0] === "projects" && segments[2] === "tasks" && segments[3]) {
    crumbs.push({ label: "Projects", path: "/projects" });
    crumbs.push({ label: "Tasks", path: "/tasks" });
    crumbs.push({ label: "Task Details" });
  } else if (segments[0] === "tasks" && segments[1]) {
    crumbs.push({ label: "Tasks", path: "/tasks" });
    crumbs.push({ label: "Task Details" });
  } else {
    segments.forEach((seg, idx) => {
      const isLast = idx === segments.length - 1;
      const label = SEGMENT_LABELS[seg] || (seg.length > 16 ? "Details" : seg);
      const path = "/" + segments.slice(0, idx + 1).join("/");
      crumbs.push(isLast ? { label } : { label, path });
    });
  }

  return (
    <div className={className}>
      <Breadcrumb>
        <BreadcrumbList>
          {crumbs.map((crumb, index) => {
            const isLast = index === crumbs.length - 1;
            return (
              <React.Fragment key={`${crumb.label}-${index}`}>
                <BreadcrumbItem>
                  {isLast || !crumb.path ? (
                    <BreadcrumbPage className="inline-flex items-center gap-1.5 font-semibold text-foreground">
                      {index === 0 && <Home className="h-3.5 w-3.5 text-muted-foreground" />}
                      <span>{crumb.label}</span>
                    </BreadcrumbPage>
                  ) : (
                    <BreadcrumbLink asChild>
                      <button
                        type="button"
                        onClick={() => navigate(crumb.path!)}
                        className="inline-flex items-center gap-1.5 text-muted-foreground hover:text-foreground transition-colors"
                      >
                        {index === 0 && <Home className="h-3.5 w-3.5" />}
                        <span>{crumb.label}</span>
                      </button>
                    </BreadcrumbLink>
                  )}
                </BreadcrumbItem>
                {!isLast && <BreadcrumbSeparator />}
              </React.Fragment>
            );
          })}
        </BreadcrumbList>
      </Breadcrumb>
    </div>
  );
}
