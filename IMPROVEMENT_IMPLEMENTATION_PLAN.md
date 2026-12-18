# Task Management System — Feature & Scale Implementation Plan

This roadmap builds on the security, data integrity, frontend cleanup, and DevOps baseline completed in [PRODUCTION_READINESS_PLAN.md](./PRODUCTION_READINESS_PLAN.md). It organizes the next set of product, scalability, and UX improvements into five concrete phases with target files, schema changes, and acceptance criteria.

---

## Phase 4 — Core Task, Project & Time-Tracking Enhancements

### 4.1 Subtasks, Estimates & Tags (`Task` Parity with Frontend)
- **Problem:** `frontend/src/types/index.ts` and `frontend/src/components/TaskDetails.tsx` calculate subtask progress and estimated-vs-actual hours (`estimatedTime`), and model `tags`, while `Backend/src/tms/task/models/task.models.js` lacks `subtasks`, `estimated_hours`, and `tags`.
- **Implementation Steps:**
  1. Add migration creating `task_subtasks` (`id`, `task_id` FK, `title`, `is_completed`, `sort_order`, `completed_by`, `completed_at`, timestamps) and adding `estimated_hours` (`FLOAT`, nullable) and `tags` (`JSON`, default `[]`) to `task`.
  2. Create `Backend/src/tms/task/models/taskSubtask.model.js`, associate `Task.hasMany(TaskSubtask, { as: "subtasks" })` in `Backend/src/tms/task/models/index.js`, and add CRUD/toggle endpoints under `Backend/src/tms/task/routes/task.routes.js` (`POST /task/:id/subtasks`, `PATCH /task/:id/subtasks/:subtaskId`, `DELETE /task/:id/subtasks/:subtaskId`) with employee ownership checks.
  3. Update `Backend/src/tms/task/dto/task.dto.js`, `task.service.js`, `frontend/src/components/service/task.ts`, `TaskBoard.tsx`, and `TaskDetails.tsx` to persist and display subtasks, tags, and `estimated_hours`.
- **Acceptance Criteria:** Subtasks, tags, and time estimates round-trip through the API and update progress bars in `TaskDetails.tsx`.

### 4.2 Per-Employee Time Attribution (`Tasktiming.employee_id`)
- **Problem:** `Backend/src/tms/task/models/tasktiming.models.js` stores `task_id`, `start_time`, and `end_time`, without `employee_id`. On multi-assignee tasks (`task_assignees`), `getProjectTimeReport` in `Backend/src/tms/project/service/project.service.js` cannot distinguish which assignee logged the time.
- **Implementation Steps:**
  1. Add nullable `employee_id` (`UUID` FK -> `employees.id`) and `source` (`ENUM('auto', 'manual')`, default `'auto'`) to `tasktimings` via migration.
  2. Populate `employee_id` when `task.service.js` opens/closes a `Tasktiming` on `"In Progress"` transitions (resolving from `user.email` / `user.employee_id`), and add a manual time-log endpoint (`POST /tms/task/task/:id/timings`) with Zod validation.
  3. Update `getProjectTimeReport` in `Backend/src/tms/project/service/project.service.js` to group `tasktimings` by `COALESCE(tt.employee_id, ta.employee_id, t.assigned_to)`.
- **Acceptance Criteria:** Multi-assignee tasks attribute logged hours to the actual employee who worked the task.

### 4.3 Normalize `Project.team_members`, Fix `Project.timetaken` & Reconcile `Project Lead`
- **Problem:** `Backend/src/tms/project/models/project.models.js` stores `team_members` as a `JSON` array and `timetaken` as `DataTypes.TIME`, while `GET /tms/project/project` returns all projects to all users. Additionally, `task.routes.js` references `"Project Lead"` while `Backend/src/user/models/user.model.js` only allows `'Super Admin' | 'Admin' | 'employee'`.
- **Implementation Steps:**
  1. Add `project_members` join table (`id`, `project_id` FK, `employee_id` FK, unique `(project_id, employee_id)`) and `total_hours` (`FLOAT`, default `0`) on `project`, backfilling from `project.team_members`.
  2. Scope `projectService.getAll` / `getById` for `employee` users to projects where they are `project_lead` or in `project_members`.
  3. Grant project-scoped task creation/update and project time-report access when `req.user.employee_id === project.project_lead` (or formalize `'Project Lead'` in `User.role` enum if desired as a global role).
- **Acceptance Criteria:** Employees only see projects they belong to; project leads can manage tasks and view time reports for their own projects; large project hour totals never overflow MySQL `TIME`.

### 4.4 Task Dependencies & Recurring Tasks
- **Implementation Steps:**
  1. Add `task_dependencies` (`task_id`, `depends_on_task_id`) with cycle detection in `task.service.js` and block moving a task to `"In Progress"`/`"Completed"` when prerequisites are incomplete (or warn in UI).
  2. Add `recurrence_rule` (`JSON`: frequency, interval, next_run_at) on `task` plus a scheduled worker job to generate recurring task instances.
- **Acceptance Criteria:** Dependent tasks enforce prerequisites; recurring tasks spawn cleanly on schedule.

---

## Phase 5 — Real-Time Collaboration & Smart Notifications

### 5.1 Live Updates via WebSockets / Server-Sent Events (SSE)
- **Problem:** `NotificationContext.tsx`, `TaskBoard.tsx`, and `TaskDetails.tsx` require manual refresh/navigation to reflect updates made by other users.
- **Implementation Steps:**
  1. Add an authenticated SSE endpoint (`GET /api/v1/tms/events`) or Socket.IO server attached to `Backend/src/server.js`, authenticating via JWT session (`UserSession`).
  2. Emit domain events (`notification:created`, `task:updated`, `discussion:created`) scoped to relevant user IDs / project rooms.
  3. Subscribe in `frontend/src/context/NotificationContext.tsx` and task views to update unread counts, Kanban cards, and discussion threads in real time.
- **Acceptance Criteria:** Status changes, comments, and notifications appear live across connected browsers without page reload.

### 5.2 Comment Notifications, `@mentions` & Server-Persisted Preferences
- **Problem:** `TaskDiscussion` (`taskdiscussion.controller.js`) does not trigger notifications on new comments/mentions, and `Settings.tsx` stores notification preferences in `localStorage` only.
- **Implementation Steps:**
  1. Create `user_preferences` table (`user_id` PK/FK, `email_notifications`, `task_notifications`, `mention_notifications`, `attendance_reminders`, `daily_digest`, `timezone`, `preferences_json`) with `GET/PUT /api/v1/user/preferences`.
  2. Update `frontend/src/components/Settings.tsx` to load/save preferences via the API instead of `localStorage`-only state.
  3. Update `Backend/src/tms/task/service/taskdiscussion.service.js` to parse `@mentions` and enqueue `Notification` + `NotificationOutbox` (`email` / `push`) jobs for task assignees, task creator, and mentioned users (respecting `user_preferences`).
  4. Add a scheduled reminder sweep in `notificationOutbox.service.js` (or dedicated cron job) for upcoming due dates, overdue tasks, and configured `daily_digest` emails.
- **Acceptance Criteria:** Comments and `@mentions` notify recipients according to their persisted preferences; users receive due-date and digest notifications reliably.

---

## Phase 6 — Server-Side Reporting, Attendance & API Standardization

### 6.1 Server-Side Reporting & Exports
- **Problem:** `frontend/src/components/Reports.tsx` currently fetches up to `limit: 100` tasks, employees, and attendance rows and aggregates metrics in the browser, truncating larger datasets.
- **Implementation Steps:**
  1. Add `Backend/src/tms/reports/` (`report.routes.js`, `report.controller.js`, `report.service.js`) restricted to `Admin` / `Super Admin` (plus project leads for their projects).
  2. Implement SQL-aggregated endpoints:
     - `GET /api/v1/tms/reports/summary?from=&to=&department=` (totals, completion rate, status/priority breakdowns, weekly/monthly trends, department metrics, top performers).
     - `GET /api/v1/tms/reports/export?format=csv|xlsx&...` using `xlsx` to stream full filtered datasets.
  3. Refactor `frontend/src/components/Reports.tsx` to consume the server-side endpoints and download server-generated exports.
- **Acceptance Criteria:** Reports reflect 100% of matching DB rows regardless of table size; CSV/XLSX exports include complete filtered results.

### 6.2 Unified API Response Envelope & UTC Attendance Normalization
- **Problem:** `user.controller.js` returns raw JSON payloads while `tms/*` uses `responseHelper.js` (`{ status, message, data }`), forcing multi-level `extractData` heuristics on the frontend. Also `attendance.service.js` hardcodes `TZ = 'Asia/Kolkata'`.
- **Implementation Steps:**
  1. Standardize `user.controller.js` responses on `res.sendSuccess(...)` / `res.sendError(...)` and replace custom `extractData` helpers in frontend components with a single typed response unwrapper in `frontend/src/lib/apiClient.ts`.
  2. Store attendance `check_in`/`check_out` timestamps in UTC ISO format (supporting org/user timezone from `user_preferences` for daily boundaries and email summaries).
- **Acceptance Criteria:** Every `/api/v1` endpoint shares one envelope; attendance calculations work cleanly across timezones.

---

## Phase 7 — Frontend UX, Server-State Caching & Cleanup

### 7.1 Server-State Caching (`@tanstack/react-query`) & Richer Task Views
- **Implementation Steps:**
  1. Install `@tanstack/react-query` and wrap `App.tsx` in `<QueryClientProvider>`, replacing manual `useState` + `useEffect` fetchers in `Dashboard.tsx`, `EmployeeDashboard.tsx`, `TaskBoard.tsx`, `TaskDetails.tsx`, `Projects.tsx`, `Reports.tsx`, and `UserManagement.tsx`.
  2. Add drag-and-drop Kanban status transitions on `TaskBoard.tsx` with optimistic cache updates and rollback on error.
  3. Add a Calendar/Timeline view for task due dates and a `Cmd+K` global search/navigation palette using the already-installed `cmdk` package.
- **Acceptance Criteria:** Back/forward navigation serves cached views immediately and revalidates in background; Kanban drag-and-drop updates task status and timings smoothly.

### 7.2 Pre-Signed Object URLs, Attachment Deletion & CRM Decision
- **Implementation Steps:**
  1. Add `@aws-sdk/s3-request-presigner` to `Backend/package.json` and update `Backend/src/tms/files/file.routes.js` (`GET /api/v1/tms/files/signed-url?key=...`) to issue short-lived (e.g., 60s) pre-signed Spaces URLs after verifying task/project authorization, offloading download bandwidth from Node.
  2. Add `DELETE /api/v1/tms/task/task/:id/attachments` and `DELETE /api/v1/tms/project/project/:id/attachments` to remove attachment metadata and delete the object from DigitalOcean Spaces (`DeleteObjectCommand`).
  3. Decide on the feature-flagged CRM UI (`SalesDashboard.tsx`, `LeadManagement.tsx`, `SalesPipeline.tsx`, `CustomerManagement.tsx`, `CRMReports.tsx`): either implement `Backend/src/crm/` CRUD APIs & migrations or remove the unused CRM components.
- **Acceptance Criteria:** Attachment downloads stream directly from Spaces via authorized short-lived URLs; deleting attachments cleans up storage; no dead UI code remains.

---

## Phase 8 — Auditability, Session Management & Horizontal Scale

### 8.1 Immutable Activity & Audit Log
- **Problem:** Models only keep the latest `created_by`, `updated_by`, and `deleted_by` fields, losing change history.
- **Implementation Steps:**
  1. Create `activity_logs` table (`id`, `entity_type`, `entity_id`, `action`, `actor_id`, `actor_name`, `changes_json`, `ip_address`, `createdAt`).
  2. Emit audit entries inside transactions for task status/assignee/due-date changes, project edits, attendance edits, and user role/status changes.
  3. Expose `GET /api/v1/tms/activity?entity_type=&entity_id=` and render an Activity Timeline tab inside `TaskDetails.tsx` and an admin audit view.
- **Acceptance Criteria:** Every critical state mutation has an immutable before/after audit record visible to authorized users.

### 8.2 Active Sessions UI, Profile Editing & Optional 2FA
- **Implementation Steps:**
  1. Add `GET /api/v1/user/sessions` and `DELETE /api/v1/user/sessions/:id` backed by `UserSession` (`user_sessions`) and wire an **Active Sessions** panel in `Settings.tsx` allowing users to revoke other devices.
  2. Add `PATCH /api/v1/user/me/profile` (`username`, `phone`) and wire editable profile fields in `Settings.tsx`.
  3. Add optional TOTP 2FA enrollment/verification (`speakeasy`/`otpauth` + encrypted secret) for `Admin` and `Super Admin` accounts.
- **Acceptance Criteria:** Users can update allowed profile details, inspect/revoke active sessions, and Admins can enable 2FA.

### 8.3 Distributed Scale, Monitoring & Automated Backups
- **Implementation Steps:**
  1. Back `Backend/src/middleware/rateLimiters.js` with Redis (`rate-limit-redis`) and switch `notificationOutbox.service.js` to Redis/BullMQ for multi-instance deployments.
  2. Integrate Sentry (Express + React `ErrorBoundary.tsx`) and OpenTelemetry/Prometheus `/metrics` scraping.
  3. Automate daily MySQL backups (`mysqldump` to encrypted off-site object storage) with documented restore verification.
- **Acceptance Criteria:** Multiple backend replicas run safely with shared rate-limit state, centralized alerting, and verified backup recovery.
