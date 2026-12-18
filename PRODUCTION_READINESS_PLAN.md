# Production Readiness Implementation Plan

This document outlines a phased, prioritized plan to bring the Task Management System (`Backend/` and `frontend/`) to production quality. Every item below maps directly to findings in the current codebase.

---

## Phase 0 — Security & Authentication Blockers (Must Complete Before Any Production Deploy)

### 0.1 Externalize All Secrets & Database Credentials
- **Problem:**
  - `Backend/src/db/index.js` hardcodes the MySQL connection string (`mysql://tms:...@167.71.229.209:3306/tms`).
  - `Backend/src/middleware/auth.js` (`"your_jwt_secret_key"`), `Backend/src/utils/token.js` (`"your_fallback_secret"`, `"your_refresh_secret"`), and `Backend/src/tms/notification/service/pushNotification.service.js` (default VAPID public/private keys) contain hardcoded fallback secrets.
  - `Backend/src/utils/admin_user_init.js` seeds a default Super Admin with a hardcoded weak password (`admin@123`).
  - `Backend/.gitignore` only ignores `node_modules` (does not ignore `.env`, `uploads/`, or logs), and neither `Backend/` nor `frontend/` has an `.env.example`.
- **Implementation Steps:**
  1. Update `Backend/src/db/index.js` to read `DATABASE_URL` (or `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASS`) from `process.env`, with connection pooling configured (`pool: { max, min, acquire, idle }`).
  2. Create a centralized `Backend/src/config/env.js` that loads `dotenv` once at startup and throws immediately if required secrets (`DATABASE_URL`, `JWT_SECRET`, `REFRESH_SECRET`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `SMTP_USER`, `SMTP_PASS`, `DO_SPACES_*`) are missing in `NODE_ENV=production`.
  3. Remove all fallback secret strings from `auth.js`, `token.js`, and `pushNotification.service.js` so all modules import from `config/env.js`.
  4. Move `initializeSuperAdmin` out of runtime server boot (`Backend/run.js`) into a standalone one-time seed script (`Backend/scripts/seedAdmin.js`) that reads `ADMIN_EMAIL` / `ADMIN_PASSWORD` from env and refuses weak passwords.
  5. Update `Backend/.gitignore` to ignore `.env`, `.env.*`, `uploads/`, and `*.log`. Add `Backend/.env.example` and `frontend/.env.example`.
  6. Rotate all credentials previously stored in `Backend/.env` and hardcoded in `db/index.js` and `pushNotification.service.js`.
- **Acceptance Criteria:** App fails fast if secrets are unset; zero credentials or fallback secrets exist in source files; `.env` is excluded from git.

### 0.2 Fix Auth Flows (Refresh Tokens, Logout, Revocation, OTP)
- **Problem:**
  - `Backend/src/user/routes/user.routes.js` exposes `POST /refresh-token` and `POST /logout` without authentication, yet `user.controller.js` (`refreshAccessToken`, `logoutUser`) accesses `req.user.id`, causing runtime errors.
  - `userService.loginUser` (`Backend/src/user/service/user.service.js`) only returns a 7-day `token` and omits `refreshToken`, while `frontend/src/components/Login.tsx` stores `res.refreshToken` in `localStorage`.
  - `POST /send-otp` (`user.controller.js`) returns the plaintext `otp` in the JSON response.
  - `sendPasswordResetOtp` stores OTPs in an in-memory `Map` (`otpStore` in `user.service.js`), which breaks on server restarts or horizontal scaling.
  - `verifyToken` (`Backend/src/middleware/auth.js`) only verifies the JWT signature and does not check `user.is_active` or token revocation on logout/password change.
- **Implementation Steps:**
  1. Issue a short-lived access token (e.g., `15m`) and a separate refresh token (e.g., `7d`) signed with `REFRESH_SECRET`. Store a hash of active refresh tokens in a `user_sessions` (or `refresh_tokens`) table with `expires_at` and `revoked_at`.
  2. Protect `POST /logout` with `verifyToken()` and invalidate the session/refresh token on logout and password change/reset.
  3. Implement `POST /refresh-token` to verify the refresh token signature via `decodeRefreshToken`, check DB session validity, and rotate the refresh token. (Prefer `HttpOnly`, `Secure`, `SameSite=Lax` cookies over `localStorage` if deployment topology permits.)
  4. Remove `POST /send-otp` (or remove `otp` from the response body) and persist password-reset OTP hashes in DB or Redis with `attempts` counter and TTL.
  5. In `verifyToken`, reject deactivated users (`is_active === false`) and check token `iat` against `password_changed_at` / session status.
- **Acceptance Criteria:** Login returns valid access + refresh flow; refresh & logout work end-to-end; deactivated or logged-out users cannot use old tokens; OTPs never appear in HTTP responses or rely on process memory.

### 0.3 Lock Down CORS, Rate Limiting, TLS, Logging, RBAC & File Uploads
- **Problem:**
  - `Backend/src/index.js` sets `cors({ origin: "*" })` and serves `/uploads` publicly with `Access-Control-Allow-Origin: *`.
  - `express-rate-limit` is in `Backend/package.json` but unused.
  - `Backend/src/utils/mailer.js` and `Backend/src/user/service/user.service.js` set `tls: { rejectUnauthorized: false }`.
  - `user.controller.js` (`loginUser`) and `validate.js` `console.log(req.body)`, logging plaintext passwords.
  - Missing role/ownership checks on `attendance.routes.js` (`GET /attendance`, `GET /attendance/:id`, `PUT /attendance/:id`), `task.routes.js` (`GET /task`, `GET /task/:id`, `PUT /task/:id` for `employee`), `dashboard.routes.js` (`GET /admin`, `GET /employee/:employeeId`), and `notification.routes.js` (`/push/diagnostics`, `/push/test`, `/push/test-employee`).
  - `Backend/src/middleware/uploadDocument.js` uploads attachments with `ACL: "public-read"` and no MIME/extension allowlist.
- **Implementation Steps:**
  1. Configure `cors` in `Backend/src/index.js` using an explicit allowlist from `process.env.CORS_ORIGINS`.
  2. Add `express-rate-limit` middleware: strict limits on `/api/v1/login`, `/forgot-password`, `/reset-password`, `/send-otp`, and `/exists`, plus a general API rate limiter.
  3. Remove `tls: { rejectUnauthorized: false }` from both mail transporters and consolidate mail transport into `Backend/src/utils/mailer.js` only.
  4. Remove `console.log(req.body)` from `user.controller.js` and `validate.js`.
  5. Audit and enforce RBAC + resource ownership across all routes:
     - Restrict `GET /tms/dashboard/admin` to `["Admin", "Super Admin"]` and `GET /tms/dashboard/employee/:employeeId` to self or admins.
     - Restrict `GET /attendance` and `PUT /attendance/:id` so employees only access/update their own records (or require Admin approval for edits).
     - Restrict `PUT /task/:id` for `employee` to status/notes updates on tasks assigned to them, preventing arbitrary reassignment or project edits.
     - Restrict `/push/diagnostics`, `/push/test`, and `/push/test-employee` to `["Admin", "Super Admin"]` (or disable test routes when `NODE_ENV=production`).
  6. Update `uploadDocument.js` (and `uploadProductImage.js`) to validate MIME types and magic bytes/extensions against an allowlist, use private ACL in DigitalOcean Spaces, and serve files via short-lived pre-signed URLs after auth checks. Remove public `express.static("uploads")`.
- **Acceptance Criteria:** Unauthorized roles/users receive `403`; auth endpoints throttle brute force; no plaintext passwords in logs; uploaded documents are private and type-validated.

---

## Phase 1 — Data Integrity, Schema & Backend Reliability
  
### 1.1 Fix `Task.assigned_to` Schema & Association Mismatch
- **Problem:**
  - `Backend/src/tms/task/dto/task.dto.js` validates `assigned_to` as `z.array(z.string().uuid())`.
  - `Backend/src/tms/task/models/task.models.js` defines `assigned_to` as `DataTypes.TEXT`, while `Backend/src/tms/task/models/index.js` comments out `Task.belongsTo(Employee, { foreignKey: "assigned_to", as: "assignee" })`.
  - `Backend/src/tms/task/service/task.service.js` still calls `Employee.findByPk(data.assigned_to)`, queries `where: { assigned_to: employee_id }`, and includes `{ model: Employee, as: "assignee" }`.
- **Implementation Steps:**
  1. Decide whether tasks support single or multiple assignees (the UI uses `MultiSelect` in `TaskBoard.tsx`, so multi-assignee is expected).
  2. Create a `task_assignees` join table (`task_id`, `employee_id`) with foreign keys and `Task.belongsToMany(Employee, { through: TaskAssignee, as: "assignees" })`.
  3. Update `task.service.js` (`create`, `update`, `getAll`, `getById`, `getByEmployee`) to persist and query assignees through the join table, and send assignment emails/push notifications to all assignees.
  4. Update `frontend/src/components/service/task.ts` and `TaskBoard.tsx` / `TaskDetails.tsx` to consume the normalized `assignees` array.
- **Acceptance Criteria:** Creating, updating, filtering, and querying tasks by employee work cleanly for 1 or N assignees with proper relational integrity.

### 1.2 Fix Multi-Day Time Tracking & Timezone Handling
- **Problem:**
  - `Backend/src/tms/task/models/tasktiming.models.js` stores `start_time` and `end_time` as `DataTypes.TIME` (time-of-day without date) in IST (`task.service.js` lines 45–60, 342–352). Tasks active across >24 hours wrap modulo 24h and lose entire days.
- **Implementation Steps:**
  1. Change `start_time` and `end_time` on `Tasktiming` to `DataTypes.DATE` (UTC timestamps).
  2. Compute `duration_hours` from `(end_time.getTime() - start_time.getTime()) / 3_600_000`.
  3. Wrap status transition + `Tasktiming` creation/closure + `total_hours`/`timetaken` + `updateProjectTimeTaken` in a Sequelize transaction to prevent race conditions.
- **Acceptance Criteria:** Multi-day task timings calculate accurate durations; concurrent updates cannot leave duplicate open `Tasktiming` rows.

### 1.3 Unify Entry Points & Replace `sequelize.sync({ alter: true })` with Migrations
- **Problem:**
  - `Backend/index.js` (`npm start`) calls `sequelize.sync()` without `dotenv.config()`, whereas `Backend/run.js` (`npm run dev`) calls `dotenv.config()`, `initializeSuperAdmin()`, and `sequelize.sync({ alter: true })`.
- **Implementation Steps:**
  1. Standardize on a single server entry point (`Backend/src/server.js` or `Backend/index.js`) used by both `dev` and `start`.
  2. Introduce `sequelize-cli` (or `umzug`) migrations under `Backend/src/db/migrations/` generated from current models, and remove `sequelize.sync({ alter: true })` from runtime startup.
  3. Run migrations explicitly in CI/CD before starting the app (`npx sequelize-cli db:migrate`).
- **Acceptance Criteria:** `dev` and `start` share identical bootstrap behavior; schema changes are tracked in versioned migrations.

### 1.4 Global Error Handling, Query Hardening & Notification Reliability
- **Problem:**
  - `Backend/src/index.js` lacks an Express error middleware `(err, req, res, next)`.
  - `task.service.js` passes `sort_by`/`sort_order` directly to Sequelize `order`, and `getUsers`, `getByProject`, `getByEmployee` lack pagination limits.
  - Task creation/update emails and push notifications run in unawaited IIFEs with no retry or dead-letter handling.
- **Implementation Steps:**
  1. Add an `AppError` class and global Express error handler in `Backend/src/index.js` that maps validation, auth, not-found, and DB errors to proper 4xx/5xx codes without leaking stack traces in production.
  2. Allowlist `sort_by` and `sort_order` fields in all list services and enforce max `limit` (e.g., `<= 100`) and bounded `days` on `getRecentNotifications`.
  3. Add `/health` (liveness) and `/ready` (DB `sequelize.authenticate()`) endpoints, plus `SIGTERM`/`SIGINT` handlers to drain HTTP connections and close the DB pool gracefully.
  4. Move email and push delivery to a background worker/queue (e.g., BullMQ + Redis, or a `notification_jobs` outbox table with retries).
- **Acceptance Criteria:** All errors return consistent JSON with accurate HTTP status codes; list endpoints cannot be abused with unbounded queries; shutdown drains cleanly.

---

## Phase 2 — Frontend Production Readiness

### 2.1 Remove `mockData.ts` & Wire Remaining Views to Live APIs
- **Problem:**
  - `frontend/src/App.tsx` still imports mock `users`, `tasks`, `attendanceRecords`, `projects`, `departments`, `timeEntries`, `leads`, `customers`, `deals`, and `salesActivities` from `frontend/src/lib/mockData.ts` and passes them as props to views.
  - `Reports.tsx` relies on mock props; `Settings.tsx` keeps notification preferences in ephemeral local state; CRM routes (`SalesDashboard`, `LeadManagement`, `SalesPipeline`, `CustomerManagement`, `CRMReports`) operate on static mock data; `Login.tsx` still has a `quickLogin` helper for mock users.
- **Implementation Steps:**
  1. Audit every component receiving props from `mockData.ts` in `App.tsx`:
     - Replace `Reports.tsx` mock props with backend reporting endpoints.
     - Persist `Settings.tsx` profile/password/notification preferences via user APIs.
     - Remove `quickLogin` and the `users` prop from `Login.tsx`.
     - Either implement backend CRUD APIs for the CRM modules (`leads`, `deals`, `customers`, `salesActivities`) or feature-flag/remove them from the sidebar and router until backed by real data.
  2. Delete `frontend/src/lib/mockData.ts` once all references are removed.
- **Acceptance Criteria:** Zero imports from `mockData.ts`; every visible screen reads and mutates real backend state.

### 2.2 Centralize HTTP Client & Reconcile TypeScript Types
- **Problem:**
  - Each service (`auth.ts`, `task.ts`, `notificationService.ts`, `projectService.ts`, `employeeService.ts`, `attendanceService.ts`, `dashboardService.ts`) creates a separate `axios.create(...)` instance with duplicated request interceptors and no 401/403 refresh or logout interceptor.
  - `frontend/src/types/index.ts` defines `TaskStatus` (`'To Do'`), `TaskPriority` (`'Urgent'`), and `UserRole` (`'Manager' | 'Client'`) that do not match backend Sequelize enums.
- **Implementation Steps:**
  1. Create a single `frontend/src/lib/apiClient.ts` with `baseURL`, request timeout, auth header injection, and a response interceptor that refreshes expired access tokens (queuing concurrent 401 requests) or clears session and redirects to `/login` on refresh failure.
  2. Refactor all files under `frontend/src/components/service/` to use `apiClient`.
  3. Align `frontend/src/types/index.ts` with the exact backend DTO/model shapes and enable `"strict": true` in `frontend/tsconfig.json`.
- **Acceptance Criteria:** Single Axios client handles auth/errors uniformly; `npx tsc --noEmit` passes with zero errors.

### 2.3 Real Routing, Error Boundaries & Build Hygiene
- **Problem:**
  - `App.tsx` uses manual `window.history.pushState` + `popstate` switching with no route guards or 404 view.
  - `frontend/vite.config.ts` has hardcoded version-pinned aliases (`'vaul@1.1.2': 'vaul'`, etc.).
  - `frontend/public/` contains `push-test.html` and `favicon_io.zip`.
- **Implementation Steps:**
  1. Migrate navigation in `App.tsx` to `react-router-dom` with `<ProtectedRoute allowedRoles={...}>` wrappers, lazy-loaded route chunks (`React.lazy` + `Suspense`), and a 404 fallback page.
  2. Add a top-level React Error Boundary with a clean recovery UI.
  3. Clean up `vite.config.ts` version-pinned aliases, ensure SPA rewrite rules work (`_redirects` / Nginx `try_files`), and remove `frontend/public/push-test.html` and `frontend/public/favicon_io.zip`.
- **Acceptance Criteria:** Deep links and browser navigation work with role-based route protection; production bundle builds cleanly without debug files.

---

## Phase 3 — Testing, Observability, Cleanup & DevOps

### 3.1 Automated Testing & CI Pipeline
- **Problem:** `Backend/package.json` configures Jest (`"test": "jest"`) with zero test files; `frontend/package.json` has no `lint`, `typecheck`, or `test` scripts.
- **Implementation Steps:**
  1. Add backend integration tests (Jest + Supertest against a test MySQL DB) covering:
     - Auth (login, refresh, logout, deactivated user rejection, password reset OTP).
     - RBAC (employee vs. Admin/Super Admin boundaries on tasks, projects, attendance, dashboards, notifications).
     - Task lifecycle & `Tasktiming` multi-day calculation.
  2. Add frontend `typecheck` (`tsc --noEmit`), ESLint, and smoke/component tests (Vitest + React Testing Library).
  3. Add a GitHub Actions workflow running `typecheck`, `lint`, `test`, and `build` on every PR.

### 3.2 Structured Logging & Monitoring
- **Problem:** `winston` is installed in `Backend/package.json` but unused; logs are unstructured `console.log` statements.
- **Implementation Steps:**
  1. Configure `winston` with JSON output in production, correlation/request IDs (`req.id`), and field redaction (`password`, `token`, `authorization`, `otp`).
  2. Integrate error tracking (e.g., Sentry) on both Express and React Error Boundary.

### 3.3 Dead Code & Dependency Cleanup
- **Problem:** `Backend/src/gms/` (Gym Management System) is unmounted in `Backend/src/index.js`, and `Backend/package.json` includes unused packages (`puppeteer`, `razorpay`, `twilio`, `prisma`, `aws-sdk` v2 alongside `@aws-sdk/client-s3` v3, `@vitalets/google-translate-api`, `xlsx`, `csv-parse`).
- **Implementation Steps:**
  1. Archive or remove `Backend/src/gms/` if this repository is solely the Task Management System.
  2. Run `depcheck` / audit `Backend/package.json` and remove unused dependencies, then run `npm audit` and resolve high/critical vulnerabilities.

### 3.4 Containerization & Deployment Readiness
- **Implementation Steps:**
  1. Add multi-stage `Dockerfile`s for `Backend` and `frontend` (served behind Nginx with `try_files $uri /index.html` and gzip/cache headers) plus a `docker-compose.yml` (App + MySQL + Redis) for staging parity.
  2. Ensure HTTPS termination in production (required for Web Push / Service Workers in `frontend/public/sw.js`) and verify `VAPID_*` keys match the deployed origin.

---

## Verification Checklist Before Go-Live
- [ ] All secrets rotated and loaded exclusively from environment/secret manager; `.env` not tracked in git.
- [ ] `npm test` (Backend) passes auth, RBAC, and task/timing integration suites.
- [ ] `tsc --noEmit` and `npm run build` (Frontend) succeed with zero `mockData` references.
- [ ] `GET /health` and `GET /ready` return `200 OK` against migrated production DB.
- [ ] Manual E2E check on staging over HTTPS: login, token refresh, logout, task create/assign/status-timer, attachment upload/download, and Web Push delivery.
