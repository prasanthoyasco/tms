import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { driver, type DriveStep } from "driver.js";
import "driver.js/dist/driver.css";
import { Compass, Sparkles, Keyboard, CheckCircle2 } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { Button } from "../ui/button";
import type { User } from "../../types";
import {
  getUserPreferencesApi,
  updateUserPreferencesApi,
} from "../service/auth";

interface OnboardingTourProps {
  currentUser: User;
  currentPage: string;
  onNavigate: (page: string) => void;
}

interface TourState {
  completed: boolean;
  seenPages: string[];
}

type TourRouteKey =
  | "dashboard"
  | "tasks"
  | "task-details"
  | "projects"
  | "attendance"
  | "timetracking"
  | "payroll"
  | "my-payslips"
  | "reports"
  | "users"
  | "settings";

const TOUR_EVENT = "tms:tour:start";
const TOUR_RESET_EVENT = "tms:tour:reset";

const PAGE_TOUR_KEYS: TourRouteKey[] = [
  "tasks",
  "task-details",
  "projects",
  "attendance",
  "timetracking",
  "payroll",
  "my-payslips",
  "reports",
  "users",
  "settings",
];

export function triggerGuidedTour(scope: "dashboard" | "current" = "dashboard") {
  window.dispatchEvent(new CustomEvent(TOUR_EVENT, { detail: { scope } }));
}

export function resetGuidedTour(launchNow = false) {
  window.dispatchEvent(new CustomEvent(TOUR_RESET_EVENT, { detail: { launchNow } }));
}

function getStorageKey(userId: string) {
  return `tms_onboarding_v1_${userId}`;
}

function readLocalTourState(userId: string): TourState {
  try {
    const raw = localStorage.getItem(getStorageKey(userId));
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        completed: Boolean(parsed?.completed),
        seenPages: Array.isArray(parsed?.seenPages) ? parsed.seenPages : [],
      };
    }
  } catch {
    // ignore
  }
  return { completed: false, seenPages: [] };
}

function writeLocalTourState(userId: string, state: TourState) {
  try {
    localStorage.setItem(getStorageKey(userId), JSON.stringify(state));
  } catch {
    // ignore
  }
}

function isElementVisible(selector: string): boolean {
  const el = document.querySelector(selector);
  if (!(el instanceof HTMLElement)) return false;
  const rect = el.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0;
}

function filterVisibleSteps(steps: DriveStep[]): DriveStep[] {
  return steps.filter((step) => {
    if (!step.element) return true;
    if (typeof step.element === "string") {
      return isElementVisible(step.element);
    }
    return true;
  });
}

function resolveRouteKey(pathname: string, currentPage: string): TourRouteKey {
  const clean = pathname.replace(/^\/+|\/+$/g, "");
  const parts = clean.split("/").filter(Boolean);

  if (
    (parts[0] === "tasks" && parts.length >= 2) ||
    (parts[0] === "projects" && parts[2] === "tasks" && parts.length >= 4)
  ) {
    return "task-details";
  }

  switch (currentPage) {
    case "tasks":
      return "tasks";
    case "projects":
      return "projects";
    case "attendance":
      return "attendance";
    case "timetracking":
      return "timetracking";
    case "payroll":
      return "payroll";
    case "my-payslips":
      return "my-payslips";
    case "reports":
      return "reports";
    case "users":
      return "users";
    case "settings":
    case "profile":
      return "settings";
    default:
      return "dashboard";
  }
}

export function OnboardingTour({
  currentUser,
  currentPage,
  onNavigate,
}: OnboardingTourProps) {
  const location = useLocation();
  const routeKey = resolveRouteKey(location.pathname, currentPage);

  const [tourState, setTourState] = useState<TourState>(() =>
    readLocalTourState(currentUser.id)
  );
  const [hydrated, setHydrated] = useState(false);
  const [welcomeOpen, setWelcomeOpen] = useState(false);
  const [pendingDashboardTour, setPendingDashboardTour] = useState(false);

  const serverPrefsJsonRef = useRef<Record<string, unknown>>({});
  const driverRef = useRef<ReturnType<typeof driver> | null>(null);

  const isEmployee = currentUser.role === "employee";

  const persistTourState = useCallback(
    async (next: TourState) => {
      setTourState(next);
      writeLocalTourState(currentUser.id, next);
      try {
        await updateUserPreferencesApi({
          preferences_json: {
            ...serverPrefsJsonRef.current,
            onboardingTourCompleted: next.completed,
            seenPageTours: next.seenPages,
          },
        });
        serverPrefsJsonRef.current = {
          ...serverPrefsJsonRef.current,
          onboardingTourCompleted: next.completed,
          seenPageTours: next.seenPages,
        };
      } catch {
        // local persistence already succeeded
      }
    },
    [currentUser.id]
  );

  // Hydrate onboarding state from backend user preferences for cross-device consistency
  useEffect(() => {
    let active = true;
    const local = readLocalTourState(currentUser.id);
    setTourState(local);

    getUserPreferencesApi()
      .then((prefs) => {
        if (!active) return;
        const extra = (prefs?.preferences_json || {}) as Record<string, unknown>;
        serverPrefsJsonRef.current = extra;
        const serverCompleted = Boolean(extra.onboardingTourCompleted);
        const serverPages = Array.isArray(extra.seenPageTours)
          ? (extra.seenPageTours as string[])
          : [];

        const merged: TourState = {
          completed: local.completed || serverCompleted,
          seenPages: Array.from(new Set([...local.seenPages, ...serverPages])),
        };
        setTourState(merged);
        writeLocalTourState(currentUser.id, merged);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setHydrated(true);
      });

    return () => {
      active = false;
    };
  }, [currentUser.id]);

  // Show welcome modal on first login once hydrated
  useEffect(() => {
    if (!hydrated || tourState.completed) return;
    if (routeKey === "dashboard") {
      const timer = window.setTimeout(() => {
        setWelcomeOpen(true);
      }, 650);
      return () => window.clearTimeout(timer);
    }
  }, [hydrated, tourState.completed, routeKey]);

  const buildDashboardSteps = useCallback((): DriveStep[] => {
    const navSelector = isElementVisible('[data-tour="sidebar-nav"]')
      ? '[data-tour="sidebar-nav"]'
      : '[data-tour="mobile-menu"]';

    if (isEmployee) {
      return filterVisibleSteps([
        {
          element: '[data-tour="attendance-bar"]',
          popover: {
            title: "Daily Attendance & Shift Progress",
            description:
              "Check in each morning, log breaks, and track your live 8-hour shift progress right from your dashboard.",
            side: "bottom",
            align: "start",
          },
        },
        {
          element: '[data-tour="employee-today-tasks"]',
          popover: {
            title: "Today's Tasks at a Glance",
            description:
              "Monitor your pending, in-progress, completed, and overdue tasks—click View All Tasks to open the full board.",
            side: "top",
            align: "start",
          },
        },
        {
          element: navSelector,
          popover: {
            title: "Workspace Navigation",
            description:
              "Switch between Dashboard, Tasks, Projects, Attendance, Time Tracking, and Settings. Collapse the sidebar anytime—hover the Atelier logo to expand it again.",
            side: "right",
            align: "start",
          },
        },
        {
          element: '[data-tour="command-search"]',
          popover: {
            title: "Instant Search (Ctrl+K or /)",
            description:
              "Find any task, project, or page in seconds, or run quick actions straight from your keyboard.",
            side: "bottom",
            align: "end",
          },
        },
        {
          element: '[data-tour="notifications"]',
          popover: {
            title: "Live Notifications & Theme",
            description:
              "Real-time alerts appear here whenever tasks are assigned or updated. You can also toggle Light/Dark mode right next to it.",
            side: "bottom",
            align: "end",
          },
        },
        {
          element: '[data-tour="user-menu"]',
          popover: {
            title: "Profile & Guided Tour Menu",
            description:
              "Open Guided Tour right under your profile anytime to tour the current page, restart the full tour, or re-enable page tips.",
            side: "bottom",
            align: "end",
          },
        },
      ]);
    }

    return filterVisibleSteps([
      {
        element: '[data-tour="admin-kpis"]',
        popover: {
          title: "Clickable Workspace KPIs",
          description:
            "Every metric card is interactive—click Overdue, In Progress, or Active Projects to jump straight to pre-filtered views.",
          side: "bottom",
          align: "start",
        },
      },
      {
        element: '[data-tour="admin-recent-tasks"]',
        popover: {
          title: "Recent Task Activity",
          description:
            "Click any recent task row to inspect its details, subtasks, time logs, and discussions.",
          side: "right",
          align: "start",
        },
      },
      {
        element: navSelector,
        popover: {
          title: "Operations & Admin Controls",
          description:
            "Navigate Tasks, Projects, Attendance, Reports, and Users. Collapse the sidebar for extra room—hover the Atelier logo to expand it back.",
          side: "right",
          align: "start",
        },
      },
      {
        element: '[data-tour="quick-create"]',
        popover: {
          title: "Quick + New Task (or press N)",
          description:
            "Create a task from anywhere in the workspace with essential fields upfront and optional advanced settings.",
          side: "bottom",
          align: "end",
        },
      },
      {
        element: '[data-tour="command-search"]',
        popover: {
          title: "Power-User Command Palette (Ctrl+K)",
          description:
            "Search across tasks and projects live, switch themes, or jump to views without lifting your hands off the keyboard.",
          side: "bottom",
          align: "end",
        },
      },
      {
        element: '[data-tour="user-menu"]',
        popover: {
          title: "Account & Guided Tour Menu",
          description:
            "Access Profile, Settings, and the Guided Tour submenu anytime to tour any page or re-enable walkthrough tips.",
          side: "bottom",
          align: "end",
        },
      },
    ]);
  }, [isEmployee]);

  const buildPageSteps = useCallback(
    (key: TourRouteKey): DriveStep[] => {
      switch (key) {
        case "dashboard":
          return buildDashboardSteps();

        case "tasks": {
          const steps: DriveStep[] = [
            {
              element: '[data-tour="task-board-filters"]',
              popover: {
                title: "Quick Presets & View Switcher",
                description:
                  "Filter instantly with My Tasks, Due Today, Overdue, or High Priority, and switch between Board, 3-Column Priority List, and Monthly Calendar views.",
                side: "bottom",
                align: "start",
              },
            },
          ];

          if (isElementVisible('[data-tour="task-board-kanban"]')) {
            steps.push({
              element: '[data-tour="task-board-kanban"]',
              popover: {
                title: "Drag, Drop & Instant Quick View",
                description:
                  "Drag task cards across status columns to update progress, click + in any header to add a task, or click a card to open the right-side quick view drawer.",
                side: "top",
                align: "center",
              },
            });
          } else if (isElementVisible('[data-tour="task-board-list"]')) {
            steps.push({
              element: '[data-tour="task-board-list"]',
              popover: {
                title: "3-Column Priority List",
                description:
                  "Tasks are organized into High, Medium, and Low Priority columns. Drag cards between columns to reprioritize or update status inline.",
                side: "top",
                align: "center",
              },
            });
          } else if (isElementVisible('[data-tour="task-board-calendar"]')) {
            steps.push({
              element: '[data-tour="task-board-calendar"]',
              popover: {
                title: "Monthly Calendar & Day Tasks Modal",
                description:
                  "Click any day cell (or task pill) to open that day's Google Calendar-style tasks modal, check off completed tasks, or schedule new ones.",
                side: "top",
                align: "center",
              },
            });
          }

          return filterVisibleSteps(steps);
        }

        case "task-details":
          return filterVisibleSteps([
            {
              element: '[data-tour="task-details-header"]',
              popover: {
                title: "Task Overview & Status",
                description:
                  "See the task's project, priority, recurrence schedule, and current status at a glance.",
                side: "bottom",
                align: "start",
              },
            },
            {
              element: '[data-tour="task-details-subtasks"]',
              popover: {
                title: "Interactive Subtasks Checklist",
                description:
                  "Break work into checkable milestones and track live completion progress.",
                side: "top",
                align: "start",
              },
            },
            {
              element: '[data-tour="task-details-time"]',
              popover: {
                title: "Time Logs & Progress",
                description:
                  "Log manual hours against estimates and review recorded time sessions for this task.",
                side: "left",
                align: "start",
              },
            },
          ]);

        case "projects":
          return filterVisibleSteps([
            {
              element: '[data-tour="projects-stats"]',
              popover: {
                title: "Project Portfolio Summary",
                description:
                  "Track Total, Active, On Hold, and Completed projects across your workspace.",
                side: "bottom",
                align: "start",
              },
            },
            {
              element: '[data-tour="projects-filters"]',
              popover: {
                title: "Search & Filter by Status",
                description:
                  "Quickly search projects by name or narrow the grid to Active, On Hold, or Completed work.",
                side: "bottom",
                align: "start",
              },
            },
            {
              element: '[data-tour="projects-grid"]',
              popover: {
                title: "Project Health & Team Overview",
                description:
                  "Spot On Track vs Overdue badges, progress bars, and team member stacks—click any card to inspect details or project tasks.",
                side: "top",
                align: "center",
              },
            },
          ]);

        case "attendance":
          return filterVisibleSteps([
            {
              element: '[data-tour="attendance-stats"]',
              popover: {
                title: "Daily Attendance Snapshot",
                description:
                  "Monitor Present Today, Average Working Hours, and Pending Check-Outs at a glance.",
                side: "bottom",
                align: "start",
              },
            },
            {
              element: '[data-tour="attendance-filters"]',
              popover: {
                title: "Daily, Weekly & Monthly Ranges",
                description:
                  "Switch between Daily, Weekly, and Monthly attendance windows or filter by specific team members.",
                side: "bottom",
                align: "start",
              },
            },
            {
              element: '[data-tour="attendance-records"]',
              popover: {
                title: "Attendance Logs & CSV Export",
                description:
                  "Review check-in/out times and total logged hours—use Export CSV in the top-right whenever you need a spreadsheet.",
                side: "top",
                align: "center",
              },
            },
          ]);

        case "timetracking":
          return filterVisibleSteps([
            {
              element: '[data-tour="timetracking-stats"]',
              popover: {
                title: "Hours & Daily Target",
                description:
                  "Track today's hours toward your 8-hour goal alongside weekly/monthly totals and active tasks.",
                side: "bottom",
                align: "start",
              },
            },
            {
              element: '[data-tour="timetracking-budgets"]',
              popover: {
                title: "Task Time Budgets",
                description:
                  "Compare logged hours vs estimated hours for each task—click any row to jump straight to its details and log more time.",
                side: "top",
                align: "center",
              },
            },
            {
              element: '[data-tour="timetracking-summary"]',
              popover: {
                title: "Timesheet Breakdown",
                description:
                  "Inspect daily attendance totals side-by-side with project-level logged hours.",
                side: "top",
                align: "center",
              },
            },
          ]);

        case "payroll":
          return filterVisibleSteps([
            {
              element: '[data-tour="payroll-kpis"]',
              popover: {
                title: "Payroll Overview & Coverage",
                description:
                  "Track salary setup coverage, latest monthly payout, total paid disbursements, and draft runs awaiting review.",
                side: "bottom",
                align: "start",
              },
            },
            {
              element: '[data-tour="payroll-runs"]',
              popover: {
                title: "Monthly Payroll Runs",
                description:
                  "Generate attendance-linked runs with an optional LOP toggle, adjust individual bonuses or deductions, approve, mark paid, and export Excel or bank CSV files.",
                side: "top",
                align: "center",
              },
            },
            {
              element: '[data-tour="payroll-structures"]',
              popover: {
                title: "Employee Salary Structures",
                description:
                  "Configure monthly or hourly compensation, Basic, HRA, allowances, PF/ESI/PT/TDS deductions, and bank details with live net-pay preview.",
                side: "top",
                align: "center",
              },
            },
          ]);

        case "my-payslips":
          return filterVisibleSteps([
            {
              element: '[data-tour="mypayslips-ytd"]',
              popover: {
                title: "Year-to-Date Earnings Summary",
                description:
                  "View your YTD Net Pay, Gross Earnings, and Total Deductions across all paid salary cycles.",
                side: "bottom",
                align: "start",
              },
            },
            {
              element: '[data-tour="mypayslips-structure"]',
              popover: {
                title: "Current Salary Structure",
                description:
                  "See your active Basic, HRA, Special Allowance, statutory deductions, and registered payout bank account.",
                side: "bottom",
                align: "start",
              },
            },
            {
              element: '[data-tour="mypayslips-history"]',
              popover: {
                title: "Monthly Payslips & PDF Download",
                description:
                  "Filter by year and click View / PDF on any cycle to preview or print an official A4 payslip.",
                side: "top",
                align: "center",
              },
            },
          ]);

        case "reports":
          return filterVisibleSteps([
            {
              element: '[data-tour="reports-exports"]',
              popover: {
                title: "One-Click CSV & XLSX Exports",
                description:
                  "Download server-aggregated reports directly to CSV or Excel matching your active date and department filters.",
                side: "bottom",
                align: "end",
              },
            },
            {
              element: '[data-tour="reports-filters"]',
              popover: {
                title: "Period, Department & Date Range",
                description:
                  "Slice performance metrics by Weekly/Monthly periods, department, or custom start/end dates.",
                side: "bottom",
                align: "start",
              },
            },
            {
              element: '[data-tour="reports-kpis"]',
              popover: {
                title: "Performance KPIs & Charts",
                description:
                  "Review completion rates, overdue counts, logged hours, and visual breakdowns across teams.",
                side: "top",
                align: "center",
              },
            },
          ]);

        case "users":
          return filterVisibleSteps([
            {
              element: '[data-tour="users-stats"]',
              popover: {
                title: "Organization Roster",
                description:
                  "See total users, active accounts, Admins, Employees, and represented departments.",
                side: "bottom",
                align: "start",
              },
            },
            {
              element: '[data-tour="users-filters"]',
              popover: {
                title: "Search, Role & Department Filters",
                description:
                  "Quickly locate team members by name/email or filter by Admin/Employee role and department.",
                side: "bottom",
                align: "start",
              },
            },
            {
              element: '[data-tour="users-list"]',
              popover: {
                title: "Manage Users & Access",
                description:
                  "Edit profiles, update roles, or remove users with safe confirmation dialogs.",
                side: "top",
                align: "center",
              },
            },
          ]);

        case "settings":
          return filterVisibleSteps([
            {
              element: '[data-tour="settings-tabs"]',
              popover: {
                title: "Account, Security & Preferences",
                description:
                  "Switch tabs to edit your Profile, Notification toggles, Password & 2FA/Active Sessions, or Light/Dark theme and Default Task View.",
                side: "bottom",
                align: "start",
              },
            },
            {
              element: '[data-tour="settings-tour-card"]',
              popover: {
                title: "Control Your Guided Tour Anytime",
                description:
                  "Restart the full walkthrough or re-enable first-visit page tips across all screens from right here.",
                side: "top",
                align: "start",
              },
            },
          ]);
      }
    },
    [buildDashboardSteps]
  );

  const runDriver = useCallback(
    (steps: DriveStep[], onFinish?: () => void) => {
      if (steps.length === 0) {
        onFinish?.();
        return;
      }
      driverRef.current?.destroy();
      const instance = driver({
        showProgress: true,
        animate: true,
        allowClose: true,
        overlayOpacity: 0.55,
        stagePadding: 6,
        stageRadius: 10,
        popoverClass: "atelier-tour-popover",
        nextBtnText: "Next",
        prevBtnText: "Back",
        doneBtnText: "Got it!",
        steps,
        onDestroyed: () => {
          onFinish?.();
        },
      });
      driverRef.current = instance;
      instance.drive();
    },
    []
  );

  const startDashboardTour = useCallback(() => {
    setWelcomeOpen(false);
    if (routeKey !== "dashboard") {
      setPendingDashboardTour(true);
      onNavigate("dashboard");
      return;
    }

    window.setTimeout(() => {
      const steps = buildDashboardSteps();
      runDriver(steps, () => {
        void persistTourState({
          ...readLocalTourState(currentUser.id),
          completed: true,
        });
      });
    }, 300);
  }, [routeKey, onNavigate, buildDashboardSteps, runDriver, persistTourState, currentUser.id]);

  // Launch pending dashboard tour after navigating to /
  useEffect(() => {
    if (!pendingDashboardTour || routeKey !== "dashboard") return;
    setPendingDashboardTour(false);
    const timer = window.setTimeout(() => {
      const steps = buildDashboardSteps();
      runDriver(steps, () => {
        void persistTourState({
          ...readLocalTourState(currentUser.id),
          completed: true,
        });
      });
    }, 450);
    return () => window.clearTimeout(timer);
  }, [pendingDashboardTour, routeKey, buildDashboardSteps, runDriver, persistTourState, currentUser.id]);

  // Contextual first-visit page tips on ALL non-dashboard pages (after main welcome is completed/skipped)
  useEffect(() => {
    if (!hydrated || !tourState.completed) return;
    if (!PAGE_TOUR_KEYS.includes(routeKey)) return;
    if (tourState.seenPages.includes(routeKey)) return;

    const timer = window.setTimeout(() => {
      const steps = buildPageSteps(routeKey);
      if (steps.length === 0) return;
      runDriver(steps, () => {
        const latest = readLocalTourState(currentUser.id);
        void persistTourState({
          ...latest,
          seenPages: Array.from(new Set([...latest.seenPages, routeKey])),
        });
      });
    }, 650);

    return () => window.clearTimeout(timer);
  }, [hydrated, tourState.completed, tourState.seenPages, routeKey, buildPageSteps, runDriver, persistTourState, currentUser.id]);

  // Listen for manual replay & reset triggers from Profile menu, Settings, or Command Palette
  useEffect(() => {
    const onTourEvent = (evt: Event) => {
      const detail = (evt as CustomEvent<{ scope?: "dashboard" | "current" }>).detail;
      if (detail?.scope === "current") {
        const pageSteps = buildPageSteps(routeKey);
        if (pageSteps.length > 0) {
          runDriver(pageSteps);
          return;
        }
        toast.info("Wait a moment for page content to load, then try again.");
        return;
      }
      startDashboardTour();
    };

    const onResetEvent = (evt: Event) => {
      const detail = (evt as CustomEvent<{ launchNow?: boolean }>).detail;
      const freshState: TourState = { completed: true, seenPages: [] };
      void persistTourState(freshState);
      toast.success("Page tips re-enabled for all pages!");
      if (detail?.launchNow) {
        startDashboardTour();
      }
    };

    window.addEventListener(TOUR_EVENT, onTourEvent);
    window.addEventListener(TOUR_RESET_EVENT, onResetEvent);
    return () => {
      window.removeEventListener(TOUR_EVENT, onTourEvent);
      window.removeEventListener(TOUR_RESET_EVENT, onResetEvent);
      driverRef.current?.destroy();
    };
  }, [routeKey, buildPageSteps, runDriver, startDashboardTour, persistTourState]);

  const handleSkipWelcome = () => {
    setWelcomeOpen(false);
    void persistTourState({
      ...tourState,
      completed: true,
    });
  };

  return (
    <Dialog
      open={welcomeOpen}
      onOpenChange={(open) => {
        if (!open) handleSkipWelcome();
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader className="space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Sparkles className="h-6 w-6" />
          </div>
          <DialogTitle className="text-center text-xl">
            Welcome to Atelier, {currentUser.username}!
          </DialogTitle>
          <DialogDescription className="text-center text-sm leading-relaxed">
            {isEmployee
              ? "Let's take a quick 45-second tour so you know where to check in, manage your tasks, and search the workspace."
              : "Let's take a quick 45-second tour of your KPI dashboard, task board, quick actions, and team controls."}
          </DialogDescription>
        </DialogHeader>

        <div className="my-2 space-y-2 rounded-xl border border-border bg-muted/40 p-3.5 text-xs text-muted-foreground">
          <div className="flex items-center gap-2.5">
            <Compass className="h-4 w-4 text-primary shrink-0" />
            <span>Every page includes quick tips on your first visit</span>
          </div>
          <div className="flex items-center gap-2.5">
            <Keyboard className="h-4 w-4 text-indigo-500 shrink-0" />
            <span>
              Tip: Press <kbd className="rounded border border-border bg-background px-1 py-0.5 font-mono text-[10px]">Ctrl+K</kbd> anytime to search or run actions
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-4 w-4 text-emerald-500 shrink-0" />
            <span>Replay any page's tour anytime under Profile → Guided Tour</span>
          </div>
        </div>

        <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={handleSkipWelcome}>
            Skip for now
          </Button>
          <Button onClick={startDashboardTour}>
            <Compass className="mr-2 h-4 w-4" />
            Start Guided Tour
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
