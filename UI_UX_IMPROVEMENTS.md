# Atelier Task Management System — UI/UX & Guided Tour Guide

Permanent reference for the UI/UX design system, workflows, keyboard shortcuts, and interactive onboarding tour implemented in the frontend.

---

## Key Features Implemented

### 1. Design System & Theme (Light + Dark Mode)
- **Typography**: Plus Jakarta Sans with `tabular-nums` for KPI counters, clocks, and time tables (`frontend/src/index.css`, `frontend/src/styles/globals.css`).
- **Palette**: Atelier Indigo/Blue semantic tokens (`--background`, `--card`, `--primary`, `--muted`, `--border`) with full dark-mode support via `next-themes`.
- **Theme Controls**: Instant Sun/Moon toggle in the top Navbar (`Navbar.tsx`) and persisted Light / Dark / System selector in `Settings → Preferences`.
- **Feedback**: Sonner `<Toaster />` and Radix `ConfirmDialog` replace all blocking browser `alert()` / `confirm()` dialogs across the app.
- **Loading & Empty States**: Reusable `PageHeader`, `EmptyState`, `DashboardSkeleton`, `CardGridSkeleton`, and `TableSkeleton` in `frontend/src/components/common/`.

### 2. Navigation, App Shell & Command Palette
- **Collapsible Sidebar**: Collapses between `w-60` and `w-[68px]` icon rail with hover tooltips and persisted `localStorage` state (`Sidebar.tsx`).
- **Breadcrumbs**: Automatic clickable route breadcrumbs (`AppBreadcrumbs.tsx`).
- **Quick Create**: `+ New Task` button in the Navbar opens the Task Board create modal from any screen (`/tasks?new=1`).
- **Command Palette (`Ctrl+K` / `Cmd+K`)**: Live debounced search across tasks and projects plus Quick Actions (`Create New Task`, `Open My Tasks`, `View Overdue Tasks`, `Switch Theme`, `Start Guided Interface Tour`).

### 3. Task Board & Projects
- **URL-Synced Filters & Presets**: Quick preset pills (`All Tasks`, `My Tasks`, `Due Today`, `Overdue`, `High Priority`), project/status/priority filters, and saved default view preference.
- **Views**: Kanban Board (with drag-and-drop, column `+` quick-add, priority strips, overdue alerts, subtask progress bars, and assignee avatar stacks), List View, and interactive Month Calendar Grid (`TaskCalendarView.tsx`).
- **Task Quick View Drawer**: Clicking any task opens a right-side slide-over drawer with an **Open Full Page** button so you keep your Kanban filters and scroll position.
- **Progressive Task Creation**: Essential fields upfront with a collapsible **Advanced Options** section for status, estimates, tags, subtasks, recurrence, and attachments.
- **Projects Hub**: Project cards display `On Track` / `Overdue` health badges and team avatar stacks (`Projects.tsx`).

### 4. Actionable Dashboards, Time Tracking & Attendance
- **Admin Dashboard**: Clickable KPI cards drill directly into filtered Task/Project views; clickable Recent Tasks rows; dark-mode-themed donut, line, and bar charts (`Dashboard.tsx`).
- **Employee Dashboard**: Live notifications from `NotificationContext`, 8-hour daily shift progress bar, Check-Out confirmation dialog, and computed productivity metrics (`EmployeeDashboard.tsx`).
- **Time Tracking & Attendance**: Standalone task fetching with time budget progress bars (`TimeTracking.tsx`), plus Daily / Weekly / Monthly attendance date range queries and mobile card layouts (`AttendanceManagement.tsx`, `UserManagement.tsx`).

### 5. Keyboard Shortcuts
Available anywhere outside text inputs (`frontend/src/lib/useGlobalShortcuts.ts`):

| Shortcut | Action |
| :--- | :--- |
| `Ctrl+K` or `/` | Open Command Palette search |
| `N` | Create New Task (Admin / Super Admin) |
| `G` then `D` | Go to Dashboard |
| `G` then `T` | Go to Tasks |
| `G` then `P` | Go to Projects |
| `G` then `A` | Go to Attendance |
| `G` then `S` | Go to Settings |

---

## Interactive New-User Onboarding Tour

Powered by `driver.js` (`frontend/src/components/onboarding/OnboardingTour.tsx`) with custom Light/Dark Atelier popover styling:

- **First Login Welcome Modal**: Greets new users with a 45-second role-tailored walkthrough (separate flows for **Employee** and **Admin / Super Admin**) and a skip option.
- **Contextual First-Visit Page Tips**: Highlights key controls the first time a user visits `/tasks` or `/projects`.
- **Cross-Device Persistence**: Completion and seen-page states sync to both `localStorage` and backend `preferences_json`.
- **Enable / Replay Anytime**:
  - **Navbar → Account Menu → Guided Tour**:
    - *Start Full Tour*
    - *Tour Current Page*
    - *Re-enable All Page Tips*
  - **Settings → Profile Tab → Guided Interface Tour** (*Enable Page Tips* / *Start Tour*)
  - **Command Palette (`Ctrl+K`) → Start Guided Interface Tour**
