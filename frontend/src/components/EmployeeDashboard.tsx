// src/components/EmployeeDashboard.tsx
import { useState, useEffect } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Info, AlertTriangle, CheckCircle } from "lucide-react";
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { updateTaskApi } from "../components/service/task";
import {
  Clock,
  LogIn,
  LogOut,
  Coffee,
  CheckCircle2,
  PlayCircle,
  Calendar,
  TrendingUp,
  Activity,
  Bell,
  BarChart3,
  ListTodo,
  AlertCircle,
} from 'lucide-react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { Alert, AlertDescription } from './ui/alert';
import type { User, Task } from '../types';

import {
  createAttendanceApi,
  getTodayAttendanceApi,
  type Attendance,
  type CheckTime,
} from '../components/service/attendanceService';
import { getEmployeeDashboardApi } from '../components/service/dashboardService';
import { useNotification } from '../context/NotificationContext';
import { Progress } from './ui/progress';
import { ConfirmDialog } from './common/ConfirmDialog';
import { toast } from 'sonner';

interface EmployeeDashboardProps {
  currentUser: User;
  tasks?: Task[];
  attendance?: Attendance[];
  onNavigate: (page: string) => void;
}

export function EmployeeDashboard({
  currentUser,
  tasks = [],
  attendance: _attendance = [],
  onNavigate,
}: EmployeeDashboardProps) {
  const [currentTime, setCurrentTime] = useState(new Date());
  const [isCheckedIn, setIsCheckedIn] = useState(false);
  const [checkInTime, setCheckInTime] = useState<Date | null>(null);
  const [checkOutTime, setCheckOutTime] = useState<Date | null>(null);
  const [totalHours, setTotalHours] = useState<number>(0);
  const [isOnBreak, setIsOnBreak] = useState(false);
  const [, setBreakStartTime] = useState<Date | null>(null);
  const [showCheckoutReminder, setShowCheckoutReminder] = useState(false);
  const [loadingToday, setLoadingToday] = useState(false);
  const [dashboardStats, setDashboardStats] = useState<any>(null);
  const [, setLoadingStats] = useState(true);

  // --- New state for pending task notes modal ---
  const [pendingTaskId, setPendingTaskId] = useState<string | null>(null);
  const [showTaskModal, setShowTaskModal] = useState(false);
  const [taskNotesInput, setTaskNotesInput] = useState('');
  const [taskUpdateLoading, setTaskUpdateLoading] = useState(false);
  const [taskUpdateError, setTaskUpdateError] = useState<string | null>(null);
  const [taskUpdateSuccess, setTaskUpdateSuccess] = useState<string | null>(null);
  const [signOutRetrying, setSignOutRetrying] = useState(false); // ensure single retry
  const [checkoutConfirmOpen, setCheckoutConfirmOpen] = useState(false);
  const { notifications: liveNotifications, unreadCount, markAsRead } = useNotification();

  // ---------- Helpers ----------

  // Normalize API wrapper shapes (some of your APIs return { data } or direct object)
  const normalizeResponseToAttendance = (res: any): Attendance | null => {
    if (!res) return null;
    // If the service already returned the attendance object:
    if (typeof res === 'object' && (res.check_time || res.date || res.employee_id)) return res as Attendance;
    // If wrapper { data: attendance, ... }
    if (res.data && (res.data.check_time || res.data.date || res.data.employee_id)) return res.data as Attendance;
    // Some wrappers use { data: { data: attendance } }
    if (res.data?.data && (res.data.data.check_time || res.data.data.date)) return res.data.data as Attendance;
    return null;
  };

  const todayDateString = () => {
    const d = new Date();
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };

  // Parse a time string returned by backend into a Date instance for today (handles "HH:mm"|"HH:mm:ss" or ISO)
  const parseTimeToDate = (dateOnly: string, timeLike?: string | null): Date | null => {
    if (!timeLike) return null;
    try {
      // ISO-like
      if (timeLike.includes('T')) {
        const maybe = new Date(timeLike);
        if (!isNaN(maybe.getTime())) return maybe;
      }
      // If includes timezone offset (e.g. 2025-12-27T08:30:00+05:30)
      if (/^\d{4}-\d{2}-\d{2}T/.test(timeLike)) {
        const iso = new Date(timeLike);
        if (!isNaN(iso.getTime())) return iso;
      }
      // Otherwise treat as time-only "HH:mm" or "HH:mm:ss" for the provided dateOnly
      const parts = (timeLike || '').split(':').map((p) => parseInt(p, 10) || 0);
      const yyyy = parseInt(dateOnly.slice(0, 4), 10);
      const mm = parseInt(dateOnly.slice(5, 7), 10) - 1;
      const dd = parseInt(dateOnly.slice(8, 10), 10);
      const hh = parts[0] ?? 0;
      const min = parts[1] ?? 0;
      const ss = parts[2] ?? 0;
      const d = new Date(yyyy, mm, dd, hh, min, ss);
      return d;
    } catch {
      return null;
    }
  };

  const computeHoursFromAttendance = (att: Attendance | null): number => {
    if (!att) return 0;
    // Prefer duration_hours if backend calculated
    if (typeof att.duration_hours === 'number') return att.duration_hours;
    // fallback: compute from sign_in / sign_out
    const dateOnly = att.date ?? todayDateString();
    const signIn = parseTimeToDate(dateOnly, att.sign_in ?? (Array.isArray(att.check_time) ? att.check_time[0]?.check_in : undefined));
    // find last check_out
    let lastOut: Date | null = null;
    if (Array.isArray(att.check_time)) {
      for (const e of att.check_time as CheckTime[]) {
        if (e && e.check_out) {
          const d = parseTimeToDate(dateOnly, e.check_out);
          if (d && (!lastOut || d.getTime() > lastOut.getTime())) lastOut = d;
        }
      }
    }
    if (!lastOut && att.sign_out) lastOut = parseTimeToDate(dateOnly, att.sign_out);
    if (signIn && lastOut) {
      return Math.round(((lastOut.getTime() - signIn.getTime()) / (1000 * 60 * 60)) * 100) / 100;
    }
    // if only signIn present, compute hours until now
    if (signIn && !lastOut) {
      return Math.round(((new Date().getTime() - signIn.getTime()) / (1000 * 60 * 60)) * 100) / 100;
    }
    return 0;
  };

  // ---------- Load today's attendance from API ----------
  const loadTodayAttendance = async () => {
    setLoadingToday(true);
    try {
      const res = await getTodayAttendanceApi();
      const att = normalizeResponseToAttendance(res);
      if (!att) {
        // no attendance record found -> reset
        setCheckInTime(null);
        setCheckOutTime(null);
        setIsCheckedIn(false);
        setTotalHours(0);
        setShowCheckoutReminder(false);
        setIsOnBreak(false);
        setBreakStartTime(null);
        return;
      }

      // Parse sign-in / sign-out or check_time
      const dateOnly = att.date ?? todayDateString();

      // Attempt to find the last check_time entry
      const lastEntry: CheckTime | undefined =
        Array.isArray(att.check_time) && att.check_time.length > 0
          ? att.check_time[att.check_time.length - 1]
          : undefined;

      // Default signInDate prefers att.sign_in, fallback to first check_time check_in
      const signInDate = parseTimeToDate(
        dateOnly,
        att.sign_in ?? (Array.isArray(att.check_time) ? att.check_time[0]?.check_in : undefined)
      );

      // New logic:
      // - If att.sign_out exists => user signed out
      // - Else if lastEntry exists:
      //     - if lastEntry has only check_in (no check_out) => user is currently checked in (resumed)
      //     - if lastEntry has check_out (and sign_out is null) => user is on break (break started at that check_out)
      // - Else => fallback (no out time)
      let signOutDate: Date | null = null;
      let onBreak = false;
      let breakStart: Date | null = null;
      let effectiveCheckIn: Date | null = signInDate;

      if (att.sign_out) {
        // explicit sign_out from server -> user fully signed out
        signOutDate = parseTimeToDate(dateOnly, att.sign_out);
        onBreak = false;
        breakStart = null;
        // effectiveCheckIn remains signInDate (server provided)
      } else if (lastEntry) {
        // examine last entry
        if (lastEntry.check_in && !lastEntry.check_out) {
          // last entry is a pure check_in -> treated as current active check_in (resumed)
          const resumed = parseTimeToDate(dateOnly, lastEntry.check_in);
          if (resumed) effectiveCheckIn = resumed;
          signOutDate = null;
          onBreak = false;
          breakStart = null;
        } else if (lastEntry.check_out && !lastEntry.check_in) {
          // last entry is pure check_out (rare) -> treat as break start
          const out = parseTimeToDate(dateOnly, lastEntry.check_out);
          if (out) {
            signOutDate = out;
            onBreak = true;
            breakStart = out;
            // effectiveCheckIn remains signInDate (if available)
          }
        } else if (lastEntry.check_out && lastEntry.check_in) {
          // last entry has both; if it's the final entry with both, user might have closed a session,
          // but since att.sign_out is null, we treat lastEntry.check_out as potential break start only if it's the final moment.
          // We'll treat it as break start (consistent with earlier logic).
          const out = parseTimeToDate(dateOnly, lastEntry.check_out);
          if (out) {
            signOutDate = out;
            onBreak = true;
            breakStart = out;
          }
        } else {
          // fallback: no info
          signOutDate = null;
          onBreak = false;
          breakStart = null;
        }
      } else {
        // no check_time entries: nothing to show
        signOutDate = null;
        onBreak = false;
        breakStart = null;
      }

      // Apply to state:
      setCheckInTime(effectiveCheckIn);
      setCheckOutTime(signOutDate);
      setIsOnBreak(onBreak);
      setBreakStartTime(breakStart);
      // If user has sign_in (or resumed) and no final sign_out and not on break, they are active
      setIsCheckedIn(!!effectiveCheckIn && !signOutDate && !onBreak);
      // compute hours from server-provided data or fallback
      setTotalHours(computeHoursFromAttendance(att));
      // don't show checkout reminder while on break
      setShowCheckoutReminder(!onBreak && !!effectiveCheckIn && !signOutDate && computeHoursFromAttendance(att) > 9);

    } catch (err) {
      console.error('Failed to load today attendance', err);
    } finally {
      setLoadingToday(false);
    }
  };

  // ---------- Effects ----------
  // Update current time every second
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Load today's attendance at mount and when current user changes
  useEffect(() => {
    loadTodayAttendance();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.id]);

  // Load dashboard stats
  useEffect(() => {
    const fetchStats = async () => {
      try {
        setLoadingStats(true);
        const res = await getEmployeeDashboardApi();
        setDashboardStats(res.data?.data || res.data);
      } catch (error) {
        console.error("Failed to load dashboard stats", error);
      } finally {
        setLoadingStats(false);
      }
    };
    fetchStats();
  }, [currentUser?.id]);

  // Check if user needs checkout reminder (after 9 hours)
  useEffect(() => {
    if (isCheckedIn && checkInTime) {
      const hoursWorked = (currentTime.getTime() - checkInTime.getTime()) / (1000 * 60 * 60);
      if (hoursWorked > 9 && !checkOutTime) {
        setShowCheckoutReminder(true);
      } else {
        setShowCheckoutReminder(false);
      }
    } else {
      setShowCheckoutReminder(false);
    }
  }, [currentTime, isCheckedIn, checkInTime, checkOutTime]);

  // Calculate total hours live (if not provided by backend)
  useEffect(() => {
    if (checkInTime && !checkOutTime) {
      const hours = (currentTime.getTime() - checkInTime.getTime()) / (1000 * 60 * 60);
      setTotalHours(Math.round(hours * 100) / 100);
    } else if (checkInTime && checkOutTime) {
      const hours = (checkOutTime.getTime() - checkInTime.getTime()) / (1000 * 60 * 60);
      setTotalHours(Math.round(hours * 100) / 100);
    } else {
      setTotalHours(0);
    }
  }, [currentTime, checkInTime, checkOutTime]);

  // ---------- Error parsing helper ----------
  const extractPendingTaskIdFromError = (err: any): string | null => {
    // many axios/fetch shapes => check multiple places
    try {
      // axios style: err.response.data.pendingTask.id
      if (err?.response?.data?.pendingTask?.id) return String(err.response.data.pendingTask.id);

      // axios style: err.response.data.message includes ID
      const msg1 = err?.response?.data?.message || err?.response?.data?.msg || null;
      if (typeof msg1 === 'string') {
        const m = msg1.match(/Pending Task ID[:\s]*([0-9a-fA-F-]{8,36})/i);
        if (m) return m[1];
      }

      // direct thrown Error with message
      const msg2 = err?.message || err;
      if (typeof msg2 === 'string') {
        const m2 = msg2.match(/Pending Task ID[:\s]*([0-9a-fA-F-]{8,36})/i);
        if (m2) return m2[1];
      }

      // sometimes server returns { message: '...ID: <id>' }
      const msg3 = err?.data?.message || err?.data?.msg;
      if (typeof msg3 === 'string') {
        const m3 = msg3.match(/Pending Task ID[:\s]*([0-9a-fA-F-]{8,36})/i);
        if (m3) return m3[1];
      }
    } catch (e) {
      // ignore parsing errors
    }
    return null;
  };

  // ---------- Action handlers (call API) ----------
  // NOTE: According to your request:
  // - Click "Check In" => send action: "sign_in"
  // - Click "Check Out" => send action: "sign_out"
  // - "Start Break" => send action: "check_out" (marks break start by checking out)
  // - "End Break" => send action: "check_in" (resumes by checking in)
  // Also: do NOT send employee_id; backend will use token to determine the employee.

  const handleCheckIn = async () => {
    try {
      const payload = {
        date: todayDateString(),
        action: 'sign_in' as const, // backend will use token to get employee
      };
      const res = await createAttendanceApi(payload);
      const att = normalizeResponseToAttendance(res);
      if (att) {
        const parsed = parseTimeToDate(att.date ?? todayDateString(), att.sign_in ?? (Array.isArray(att.check_time) ? att.check_time[0]?.check_in : undefined));
        setCheckInTime(parsed);
        setCheckOutTime(att.sign_out ? parseTimeToDate(att.date ?? todayDateString(), att.sign_out) : null);
        setIsCheckedIn(!!parsed && !att.sign_out);
        setTotalHours(computeHoursFromAttendance(att));
        setShowCheckoutReminder(computeHoursFromAttendance(att) > 9 && !att.sign_out);
        // If we signed in after a break end, ensure break state cleared
        setIsOnBreak(false);
        setBreakStartTime(null);
      } else {
        const now = new Date();
        setCheckInTime(now);
        setIsCheckedIn(true);
        setCheckOutTime(null);
        setTotalHours(0);
        setIsOnBreak(false);
        setBreakStartTime(null);
      }
      toast.success('Checked in for today');
    } catch (err: any) {
      console.error('Check-in failed', err);
      toast.error(err?.response?.data?.message || err?.message || 'Failed to check in');
    }
  };

  // central sign-out function with optional modal showing
  const doSignOut = async (allowShowModal = true): Promise<void> => {
    try {
      const payload = {
        date: todayDateString(),
        action: 'sign_out' as const,
      };
      const res = await createAttendanceApi(payload);
      const att = normalizeResponseToAttendance(res);
      if (att) {
        const parsedSignIn = parseTimeToDate(att.date ?? todayDateString(), att.sign_in ?? (Array.isArray(att.check_time) ? att.check_time[0]?.check_in : undefined));
        const parsedSignOut = att.sign_out ? parseTimeToDate(att.date ?? todayDateString(), att.sign_out) : null;
        setCheckInTime(parsedSignIn);
        setCheckOutTime(parsedSignOut);
        setIsCheckedIn(!!parsedSignIn && !parsedSignOut);
        setTotalHours(computeHoursFromAttendance(att));
        setShowCheckoutReminder(false);
        // sign_out ends any break state
        setIsOnBreak(false);
        setBreakStartTime(null);
        // clear any pending modal state
        setPendingTaskId(null);
        setShowTaskModal(false);
        setTaskUpdateError(null);
        setTaskUpdateSuccess(null);
      } else {
        const now = new Date();
        setCheckOutTime(now);
        setIsCheckedIn(false);
        setIsOnBreak(false);
        setShowCheckoutReminder(false);
        setBreakStartTime(null);
      }
    } catch (err: any) {
      console.error('Check-out failed', err);

      // try to extract pending task id
      const id = extractPendingTaskIdFromError(err);

      // if we found a pending task id and allowed to show modal, open modal to update notes
      if (id && allowShowModal && !signOutRetrying) {
        setPendingTaskId(id);
        // try to prefill existing notes from tasks prop if present
        const localTask = tasks?.find((t: any) => String(t.id) === String(id)) as any;
        setTaskNotesInput(localTask?.notes ?? '');
        setTaskUpdateError(null);
        setTaskUpdateSuccess(null);
        setShowTaskModal(true);
        return;
      }

      // fallback toast using possible server message
      const serverMsg =
        err?.response?.data?.message || err?.response?.data?.msg || err?.data?.message || err?.message;
      toast.error(serverMsg || 'Your Task due today is not completed');
    }
  };

  const handleCheckOut = () => {
    setCheckoutConfirmOpen(true);
  };

  const confirmCheckOut = async () => {
    setCheckoutConfirmOpen(false);
    await doSignOut(true);
  };

  const handleBreakStart = async () => {
    try {
      // Start break: treat as a check_out action
      const payload = {
        date: todayDateString(),
        action: 'check_out' as const, // backend will use token to get employee
      };
      const res = await createAttendanceApi(payload);
      const att = normalizeResponseToAttendance(res);
      if (att) {
        // On break start we expect a sign_out or a last check_out recorded
        // derive break start time from latest check_out or sign_out
        let breakTime: Date | null = null;
        if (att.sign_out) breakTime = parseTimeToDate(att.date ?? todayDateString(), att.sign_out);
        else if (Array.isArray(att.check_time)) {
          // take last check_out
          for (const e of (att.check_time as CheckTime[])) {
            if (e?.check_out) {
              const d = parseTimeToDate(att.date ?? todayDateString(), e.check_out);
              if (d && (!breakTime || d.getTime() > breakTime.getTime())) breakTime = d;
            }
          }
        }
        setIsOnBreak(true);
        setBreakStartTime(breakTime ?? new Date());
        // update checkOutTime to show user is checked out for break
        setCheckOutTime(breakTime ?? new Date());
        // set checkedIn state accordingly
        setIsCheckedIn(false);
        setTotalHours(computeHoursFromAttendance(att));
        setShowCheckoutReminder(false);
      } else {
        const now = new Date();
        setIsOnBreak(true);
        setBreakStartTime(now);
        setCheckOutTime(now);
        setIsCheckedIn(false);
        setShowCheckoutReminder(false);
      }
      toast.info('Break started');
    } catch (err: any) {
      console.error('Start break failed', err);
      toast.error(err?.response?.data?.message || err?.message || 'Failed to start break');
    }
  };

  const handleBreakEnd = async () => {
    try {
      // End break: treat as a check_in action
      const payload = {
        date: todayDateString(),
        action: 'check_in' as const, // backend will use token to get employee
      };
      const res = await createAttendanceApi(payload);
      const att = normalizeResponseToAttendance(res);
      if (att) {
        // On break end we expect a new sign_in or a last check_in recorded
        let resumedAt: Date | null = null;
        if (att.sign_in) resumedAt = parseTimeToDate(att.date ?? todayDateString(), att.sign_in);
        else if (Array.isArray(att.check_time)) {
          // take last check_in
          for (const e of (att.check_time as CheckTime[])) {
            if (e?.check_in) {
              const d = parseTimeToDate(att.date ?? todayDateString(), e.check_in);
              if (d && (!resumedAt || d.getTime() > resumedAt.getTime())) resumedAt = d;
            }
          }
        }
        setIsOnBreak(false);
        setBreakStartTime(null);
        // update checkInTime if resumedAt exists
        if (resumedAt) setCheckInTime(resumedAt);
        // clear checkOutTime because user resumed
        setCheckOutTime(null);
        setIsCheckedIn(!!resumedAt && true);
        setTotalHours(computeHoursFromAttendance(att));
        setShowCheckoutReminder(computeHoursFromAttendance(att) > 9 && !att.sign_out);
      } else {
        const now = new Date();
        setIsOnBreak(false);
        setBreakStartTime(null);
        setCheckInTime(now);
        setCheckOutTime(null);
        setIsCheckedIn(true);
        setTotalHours(0);
      }
      toast.success('Break ended — welcome back!');
    } catch (err: any) {
      console.error('End break failed', err);
      toast.error(err?.response?.data?.message || err?.message || 'Failed to end break');
    }
  };

  // ---------- Task notes update flow ----------
  // Tries to PATCH /api/v1/task/:id with { notes } — adjust endpoint if your backend differs.
  const updateTaskNotes = async (id: string, notes: string) => {
    setTaskUpdateLoading(true);
    setTaskUpdateError(null);
    setTaskUpdateSuccess(null);

    try {
      await updateTaskApi(id, { notes }); // ✅ using task.ts

      setTaskUpdateSuccess("Notes updated successfully.");

      // close modal and retry sign-out
      setTimeout(() => {
        setShowTaskModal(false);
        setPendingTaskId(null);
        setTaskUpdateLoading(false);
        setTaskUpdateError(null);

        // retry sign-out once
        if (!signOutRetrying) {
          setSignOutRetrying(true);
          doSignOut(false).finally(() => setSignOutRetrying(false));
        }
      }, 700);

    } catch (err: any) {
      console.error("Failed to update task notes", err);

      const serverMsg =
        err?.response?.data?.message ||
        err?.response?.data?.msg ||
        err?.message ||
        "Failed to update task notes";

      setTaskUpdateError(serverMsg);
      setTaskUpdateLoading(false);
    }
  };


  // ---------- Helper for display time ----------
  const formatTime = (date: Date | null) => {
    if (!date) return '—';
    return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  };

  // ---------- Derived task metrics ----------
  const myTasks = tasks.filter((task) => task.assignedTo?.includes(currentUser.id));

  const todayTasks = dashboardStats ? {
    pending: dashboardStats.tasks?.pending || 0,
    inProgress: dashboardStats.tasks?.inProgress || 0,
    completed: dashboardStats.tasks?.completed || 0,
    total: dashboardStats.tasks?.total || 0
  } : {
    pending: myTasks.filter((t) => t.status === 'Not Started').length,
    inProgress: myTasks.filter((t) => t.status === 'In Progress').length,
    completed: myTasks.filter((t) => t.status === 'Completed').length,
    total: myTasks.length
  };

  // Ensure overdueTasks has a .length property for JSX compatibility
  const overdueTasksCount = dashboardStats
    ? (dashboardStats.tasks?.overdue || 0)
    : myTasks.filter(
        (t) => Boolean(t.dueDate) && new Date(t.dueDate!).getTime() < Date.now() && t.status !== 'Completed'
      ).length;

  const overdueTasks = { length: overdueTasksCount };

  // Mock data for performance chart (unchanged)
  // Dynamic performance data
  const weeklyPerformance = dashboardStats?.tasks?.completionTrend?.map((item: any) => {
    const d = new Date(item.date);
    const dayName = d.toLocaleDateString('en-US', { weekday: 'short' });
    return {
      day: dayName,
      tasks: item.completed,
      hours: 0 // Backend doesn't provide historical hours yet
    };
  }) || [
      { day: 'Mon', tasks: 0, hours: 0 },
      { day: 'Tue', tasks: 0, hours: 0 },
      { day: 'Wed', tasks: 0, hours: 0 },
      { day: 'Thu', tasks: 0, hours: 0 },
      { day: 'Fri', tasks: 0, hours: 0 },
      { day: 'Sat', tasks: 0, hours: 0 },
      { day: 'Sun', tasks: 0, hours: 0 },
    ];

  // Recent tasks from API
  const recentActivities: Array<{
    id: string;
    action: string;
    time: string;
    icon: typeof CheckCircle2;
    color: string;
  }> =
    dashboardStats?.recentTasks?.map((task: any) => ({
      id: task.id,
      action: `Worked on "${task.title}"`,
      time: new Date(task.updatedAt).toLocaleDateString(),
      icon: task.status === 'Completed' ? CheckCircle2 : PlayCircle,
      color: task.status === 'Completed' ? 'text-green-600' : 'text-blue-600',
    })) || [];

  // ---------- Render ----------
  return (
    <div className="space-y-6">
      {/* Welcome Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Welcome back, {currentUser.username}!
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            {currentTime.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
          </p>
        </div>
        <div className="sm:text-right">
          <div className="text-2xl lg:text-3xl font-bold tabular-nums text-foreground">
            {formatTime(currentTime)}
          </div>
          <p className="text-muted-foreground text-xs mt-0.5">Current Time</p>
        </div>
      </div>

      {/* Checkout Reminder Alert */}
      {showCheckoutReminder && (
        <Alert className="bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-700 border">
          <AlertTriangle className="h-4 w-4 text-amber-600 dark:text-amber-400" />
          <AlertDescription className="text-amber-950 dark:text-amber-100 font-medium">
            You've been working for over 9 hours. Don't forget to check out!
          </AlertDescription>
        </Alert>
      )}

      {/* Attendance Section */}
      <Card data-tour="attendance-bar" className="bg-card border-border shadow-sm">
        <CardHeader className="border-b border-border">
          <div className="flex items-center justify-between">
            <CardTitle className="text-foreground flex items-center gap-2">
              <Clock className="h-5 w-5 text-primary" />
              Today's Attendance
            </CardTitle>
            <div className="flex items-center gap-2">
              <div
                className={`h-2.5 w-2.5 rounded-full ${
                  isOnBreak
                    ? 'bg-amber-500'
                    : isCheckedIn && !checkOutTime
                    ? 'bg-emerald-500 animate-pulse'
                    : 'bg-muted-foreground/40'
                }`}
              />
              <span className="text-sm font-medium text-muted-foreground">
                {isOnBreak ? 'On Break' : isCheckedIn && !checkOutTime ? 'Active' : 'Checked Out'}
              </span>
            </div>
          </div>
          {checkInTime && (
            <div className="mt-3 space-y-1">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Daily Shift Progress (8h goal)</span>
                <span className="font-semibold tabular-nums text-foreground">
                  {Math.min(100, Math.round((totalHours / 8) * 100))}%
                </span>
              </div>
              <Progress value={Math.min(100, (totalHours / 8) * 100)} className="h-2" />
            </div>
          )}
        </CardHeader>

        <CardContent className="pt-5 sm:pt-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 mb-5">
            {/* Check In */}
            <div className="bg-muted/40 p-4 rounded-xl border border-border">
              <div className="flex items-center justify-between mb-3">
                <span className="text-muted-foreground text-xs font-medium uppercase tracking-wide">In Time</span>
                <LogIn className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              </div>
              {checkInTime ? (
                <div className="text-2xl font-bold tabular-nums text-foreground">{formatTime(checkInTime)}</div>
              ) : (
                <Button
                  onClick={handleCheckIn}
                  className="w-full bg-emerald-600 hover:bg-emerald-700 text-white"
                  disabled={isCheckedIn || loadingToday}
                >
                  <LogIn className="mr-2 h-4 w-4" />
                  Check In
                </Button>
              )}
            </div>

            {/* Check Out */}
            <div className="bg-muted/40 p-4 rounded-xl border border-border">
              <div className="flex items-center justify-between mb-3">
                <span className="text-muted-foreground text-xs font-medium uppercase tracking-wide">Out Time</span>
                <LogOut className="h-4 w-4 text-rose-600 dark:text-rose-400" />
              </div>
              {checkOutTime ? (
                <div className="text-2xl font-bold tabular-nums text-foreground">{formatTime(checkOutTime)}</div>
              ) : (
                <Button
                  onClick={handleCheckOut}
                  variant="destructive"
                  className="w-full"
                  disabled={!isCheckedIn || !!checkOutTime || loadingToday}
                >
                  <LogOut className="mr-2 h-4 w-4" />
                  Check Out
                </Button>
              )}
            </div>

            {/* Total Hours */}
            <div className="bg-muted/40 p-4 rounded-xl border border-border">
              <div className="flex items-center justify-between mb-3">
                <span className="text-muted-foreground text-xs font-medium uppercase tracking-wide">Total Hours</span>
                <Clock className="h-4 w-4 text-primary" />
              </div>
              <div className="text-2xl font-bold tabular-nums text-foreground">{totalHours.toFixed(1)}h</div>
              <div className="text-xs text-muted-foreground mt-1">
                {totalHours >= 8 ? 'Full day completed' : `${Math.max(0, 8 - totalHours).toFixed(1)}h remaining`}
              </div>
            </div>

            {/* Status / Break */}
            <div className="bg-muted/40 p-4 rounded-xl border border-border">
              <div className="flex items-center justify-between mb-3">
                <span className="text-muted-foreground text-xs font-medium uppercase tracking-wide">Break</span>
                <Coffee className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              </div>
              {isOnBreak ? (
                <div>
                  <div className="text-xs font-medium text-amber-600 dark:text-amber-400 mb-2">Currently on break</div>
                  <Button
                    onClick={handleBreakEnd}
                    size="sm"
                    className="w-full"
                  >
                    End Break
                  </Button>
                </div>
              ) : (
                <Button
                  onClick={handleBreakStart}
                  size="sm"
                  variant="outline"
                  className="w-full border-amber-500/40 text-amber-700 dark:text-amber-300 hover:bg-amber-500/10"
                  disabled={!isCheckedIn || !!checkOutTime}
                >
                  <Coffee className="mr-2 h-4 w-4" />
                  Start Break
                </Button>
              )}
            </div>
          </div>

          {/* Attendance History Link */}
          <div className="flex justify-end">
            <Button
              variant="ghost"
              size="sm"
              className="text-muted-foreground hover:text-foreground"
              onClick={() => onNavigate('attendance')}
            >
              <Calendar className="mr-2 h-4 w-4" />
              View Attendance History
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Dashboard Widgets - 2x2 Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Activities */}
        <Card className="bg-card border-border shadow-sm overflow-hidden">
          <CardHeader className="border-b border-border">
            <CardTitle className="text-foreground flex items-center gap-2">
              <Activity className="h-5 w-5 text-primary" />
              Recent Activities
            </CardTitle>
          </CardHeader>

          <CardContent className="pt-6">
            <div className="space-y-3">
              {recentActivities.map((activity) => {
                const Icon = activity.icon;
                return (
                  <div
                    key={activity.id}
                    className="flex items-start gap-3.5 p-3 bg-muted/40 rounded-lg border border-border transition-colors hover:bg-muted/70"
                  >
                    <div className="h-9 w-9 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-foreground text-sm font-medium">
                        {activity.action}
                      </p>
                      <p className="text-muted-foreground text-xs mt-0.5">
                        {activity.time}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* Performance Chart */}
        <Card className="bg-card border-border shadow-sm overflow-hidden">
          <CardHeader className="border-b border-border">
            <CardTitle className="text-foreground flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-primary" />
              Weekly Performance
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-6">
            <ResponsiveContainer width="100%" height={280}>
              <LineChart data={weeklyPerformance}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis dataKey="day" stroke="var(--muted-foreground)" tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }} />
                <YAxis stroke="var(--muted-foreground)" tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--popover)',
                    border: '1px solid var(--border)',
                    borderRadius: '0.5rem',
                    color: 'var(--popover-foreground)',
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="tasks"
                  name="Tasks Completed"
                  stroke="#4f46e5"
                  strokeWidth={2.5}
                  dot={{ fill: '#4f46e5', r: 4 }}
                  activeDot={{ r: 6, fill: '#4f46e5' }}
                />
                <Line
                  type="monotone"
                  dataKey="hours"
                  name="Hours Worked"
                  stroke="#10b981"
                  strokeWidth={2.5}
                  dot={{ fill: '#10b981', r: 4 }}
                  activeDot={{ r: 6, fill: '#10b981' }}
                />
              </LineChart>
            </ResponsiveContainer>
            <div className="flex justify-center gap-6 mt-4">
              <div className="flex items-center gap-2">
                <div className="h-2.5 w-2.5 rounded-full bg-[#4f46e5]" />
                <span className="text-xs font-medium text-muted-foreground">Tasks Completed</span>
              </div>
              <div className="flex items-center gap-2">
                <div className="h-2.5 w-2.5 rounded-full bg-[#10b981]" />
                <span className="text-xs font-medium text-muted-foreground">Hours Worked</span>
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Today's Tasks */}
        <Card data-tour="employee-today-tasks" className="bg-card border-border shadow-sm overflow-hidden">
          <CardHeader className="border-b border-border">
            <CardTitle className="text-foreground flex items-center gap-2">
              <ListTodo className="h-5 w-5 text-primary" />
              Today's Tasks
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between p-4 bg-muted/40 rounded-lg border border-border">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-lg bg-slate-500/10 text-slate-600 dark:text-slate-300 flex items-center justify-center">
                    <Clock className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-medium text-foreground">Pending</div>
                    <div className="text-xs text-muted-foreground">To be started</div>
                  </div>
                </div>
                <div className="text-2xl font-bold tabular-nums text-foreground">{todayTasks.pending}</div>
              </div>

              <div className="flex items-center justify-between p-4 bg-muted/40 rounded-lg border border-border">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                    <PlayCircle className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-medium text-foreground">In Progress</div>
                    <div className="text-xs text-muted-foreground">Currently working</div>
                  </div>
                </div>
                <div className="text-2xl font-bold tabular-nums text-foreground">{todayTasks.inProgress}</div>
              </div>

              <div className="flex items-center justify-between p-4 bg-muted/40 rounded-lg border border-border">
                <div className="flex items-center gap-3">
                  <div className="h-10 w-10 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                    <CheckCircle2 className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-medium text-foreground">Completed</div>
                    <div className="text-xs text-muted-foreground">Done today</div>
                  </div>
                </div>
                <div className="text-2xl font-bold tabular-nums text-foreground">{todayTasks.completed}</div>
              </div>

              {overdueTasks.length > 0 && (
                <div className="flex items-center justify-between p-4 bg-rose-500/10 rounded-lg border border-rose-500/20">
                  <div className="flex items-center gap-3">
                    <div className="h-10 w-10 rounded-lg bg-rose-500/15 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                      <AlertCircle className="h-5 w-5" />
                    </div>
                    <div className="text-sm font-medium text-rose-700 dark:text-rose-300">Overdue Tasks</div>
                  </div>
                  <div className="text-2xl font-bold tabular-nums text-rose-700 dark:text-rose-300">
                    {overdueTasks.length}
                  </div>
                </div>
              )}
            </div>

            <Button
              variant="outline"
              className="w-full mt-4"
              onClick={() => onNavigate('tasks')}
            >
              View All Tasks
            </Button>
          </CardContent>
        </Card>

        {/* Notifications (Live from NotificationContext) */}
        <Card className="bg-card border-border shadow-sm overflow-hidden">
          <CardHeader className="border-b border-border">
            <CardTitle className="text-foreground flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell className="h-5 w-5 text-primary" />
                Notifications
              </div>
              <Badge variant={unreadCount > 0 ? "default" : "secondary"}>
                {unreadCount} unread
              </Badge>
            </CardTitle>
          </CardHeader>

          <CardContent className="pt-4">
            <div className="space-y-2.5">
              {liveNotifications.slice(0, 4).map((notification) => (
                <button
                  key={notification.id}
                  type="button"
                  onClick={() => {
                    if (!notification.is_read) {
                      void markAsRead(notification.id);
                    }
                    if (notification.task_id) {
                      onNavigate(
                        notification.project_id
                          ? `/projects/${notification.project_id}/tasks/${notification.task_id}`
                          : `/tasks/${notification.task_id}`
                      );
                    } else {
                      onNavigate('tasks');
                    }
                  }}
                  className={`flex w-full justify-between items-start gap-3 p-3.5 rounded-xl border text-left transition-colors ${
                    notification.is_read
                      ? 'border-border bg-muted/25 hover:bg-muted/50'
                      : 'border-primary/25 bg-primary/5 hover:bg-primary/10'
                  }`}
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="flex items-center justify-center bg-card border border-border p-2 rounded-full shrink-0">
                      {notification.type === 'TASK_DELETED' ? (
                        <AlertTriangle className="h-4 w-4 text-rose-500" />
                      ) : notification.type === 'TASK_STATUS_UPDATED' ? (
                        <CheckCircle className="h-4 w-4 text-emerald-500" />
                      ) : (
                        <Info className="h-4 w-4 text-primary" />
                      )}
                    </div>

                    <div className="flex flex-col min-w-0">
                      <p className="text-sm font-semibold text-foreground truncate">
                        {notification.title}
                      </p>
                      <p className="text-xs text-muted-foreground line-clamp-2 mt-0.5">
                        {notification.message}
                      </p>
                      <span className="text-[11px] text-muted-foreground mt-1">
                        {new Date(notification.createdAt).toLocaleString()}
                      </span>
                    </div>
                  </div>
                  {!notification.is_read && (
                    <span className="h-2 w-2 rounded-full bg-primary shrink-0 mt-1.5" />
                  )}
                </button>
              ))}

              {liveNotifications.length === 0 && (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                  <CheckCircle className="h-8 w-8 text-emerald-500 mb-2" />
                  <p className="text-sm font-medium text-foreground">All caught up!</p>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    New task assignments and updates will appear here.
                  </p>
                </div>
              )}
            </div>

            <Button
              variant="outline"
              className="w-full mt-4"
              onClick={() => onNavigate('tasks')}
            >
              Go to My Tasks
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Productivity Metrics (Live computed from dashboard stats) */}
      <Card className="bg-card border-border shadow-sm">
        <CardHeader className="border-b border-border">
          <CardTitle className="text-foreground flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-primary" />
            Productivity Insights
          </CardTitle>
        </CardHeader>
        <CardContent className="pt-6">
          {(() => {
            const totalAssigned =
              (todayTasks.pending || 0) +
              (todayTasks.inProgress || 0) +
              (todayTasks.completed || 0);
            const completionRate =
              totalAssigned > 0
                ? Math.round(((todayTasks.completed || 0) / totalAssigned) * 100)
                : 0;
            return (
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <div className="bg-muted/40 p-3.5 sm:p-5 rounded-xl border border-border text-center">
                  <div className="text-2xl sm:text-3xl font-bold tabular-nums text-foreground mb-1">
                    {completionRate}%
                  </div>
                  <div className="text-muted-foreground text-xs font-medium">
                    Completion Rate
                  </div>
                </div>
                <div className="bg-muted/40 p-3.5 sm:p-5 rounded-xl border border-border text-center">
                  <div className="text-2xl sm:text-3xl font-bold tabular-nums text-foreground mb-1">
                    {totalHours.toFixed(1)}h
                  </div>
                  <div className="text-muted-foreground text-xs font-medium">
                    Hours Logged Today
                  </div>
                </div>
                <div className="bg-muted/40 p-3.5 sm:p-5 rounded-xl border border-border text-center">
                  <div className="text-2xl sm:text-3xl font-bold tabular-nums text-foreground mb-1">
                    {todayTasks.completed}
                  </div>
                  <div className="text-muted-foreground text-xs font-medium">
                    Completed Tasks
                  </div>
                </div>
                <div className="bg-muted/40 p-3.5 sm:p-5 rounded-xl border border-border text-center">
                  <div className="text-2xl sm:text-3xl font-bold tabular-nums text-foreground mb-1">
                    {overdueTasks.length}
                  </div>
                  <div className="text-muted-foreground text-xs font-medium">
                    Overdue Tasks
                  </div>
                </div>
              </div>
            );
          })()}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={checkoutConfirmOpen}
        onOpenChange={setCheckoutConfirmOpen}
        title="Check Out for Today?"
        description="Confirming check-out will end your current workday session. Make sure any tasks due today are updated."
        confirmLabel="Check Out"
        variant="destructive"
        onConfirm={confirmCheckOut}
      />

      {/* ---------------- Task Notes Modal ---------------- */}
      {showTaskModal && pendingTaskId && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          <div className="fixed inset-0 bg-black/50 backdrop-blur-xs" onClick={() => setShowTaskModal(false)} />
          <div className="relative w-full max-w-xl max-h-[90dvh] overflow-y-auto bg-card text-card-foreground border border-border rounded-xl shadow-lg p-4 sm:p-6 z-10">
            <h3 className="text-lg font-semibold text-foreground mb-2">Pending Task — Notes required</h3>
            <p className="text-sm text-muted-foreground mb-4">
              You have a pending task that blocks sign-out. Update the task notes to mark progress (Task ID: <span className="font-mono text-foreground">{pendingTaskId}</span>).
            </p>

            <label className="text-xs font-medium text-muted-foreground">Notes</label>
            <textarea
              value={taskNotesInput}
              onChange={(e) => setTaskNotesInput(e.target.value)}
              rows={6}
              className="w-full mt-2 p-3 bg-background text-foreground border border-input rounded-md focus:outline-none focus:ring-2 focus:ring-ring"
              placeholder="Describe work done / reason why it's not completed..."
            />

            {taskUpdateError && <div className="text-sm text-destructive mt-2">{taskUpdateError}</div>}
            {taskUpdateSuccess && <div className="text-sm text-emerald-600 dark:text-emerald-400 mt-2">{taskUpdateSuccess}</div>}

            <div className="flex flex-col-reverse sm:flex-row sm:items-center sm:justify-end gap-2 sm:gap-3 mt-4">
              <Button
                variant="ghost"
                onClick={() => {
                  setShowTaskModal(false);
                  setPendingTaskId(null);
                }}
                disabled={taskUpdateLoading}
              >
                Cancel
              </Button>

              <Button
                onClick={() => updateTaskNotes(pendingTaskId, taskNotesInput)}
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
                disabled={taskUpdateLoading || taskNotesInput.trim().length === 0}
              >
                {taskUpdateLoading ? 'Updating...' : 'Update Notes & Retry Sign Out'}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
