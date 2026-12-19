// src/components/AttendanceManagement.tsx
import React, { useEffect, useMemo, useState } from "react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "./ui/card";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Calendar } from "./ui/calendar";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "./ui/dialog";
import { LogIn, LogOut, Clock, Download, FileText, User } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "./common/PageHeader";

import {
  getAttendancesApi,
  getTodayAttendanceApi,
  createAttendanceApi,
  Attendance as APIAttendance,
  CreateAttendancePayload,
} from "../components/service/attendanceService";

type UserType = {
  id: string;
  name?: string;
  email?: string;
  phone?: string;
  position?: string;
  department?: string;
  role?: string;
  isActive?: boolean;
};

interface Props {
  /**
   * Optional: pass users & currentUser from parent.
   * If users not passed, the component will render counts based on attendances only.
   */
  users?: UserType[];
  currentUser: UserType;
}

/**
 * Normalized record used by the table/UI
 */
type AttendanceRecord = {
  id: string;
  userId: string;
  userName: string;
  date: string; // YYYY-MM-DD
  checkIn?: string | null; // ISO datetime or HH:mm
  checkOut?: string | null;
  totalHours?: number | null;
  status?: "present" | "pending" | "absent" | "manual" | string;
  raw?: APIAttendance;
};

export function AttendanceManagement({ users = [], currentUser }: Props) {
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [viewMode, setViewMode] = useState<"daily" | "weekly" | "monthly">("daily");
  const [selectedUser, setSelectedUser] = useState<string>("all");
  const [error, setError] = useState<string | null>(null);

  const todayStr = new Date().toISOString().split("T")[0];

  useEffect(() => {
    fetchAttendancesForRange();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewMode]);

  async function fetchAttendancesForRange() {
    setLoading(true);
    setError(null);
    try {
      const fromDate = new Date();
      if (viewMode === "weekly") fromDate.setDate(fromDate.getDate() - 6);
      else if (viewMode === "monthly") fromDate.setDate(fromDate.getDate() - 29);
      const fromStr = viewMode === "daily" ? todayStr : fromDate.toISOString().split("T")[0];

      const params = { from_date: fromStr, to_date: todayStr, limit: 500 };
      const res = await getAttendancesApi(params);
      const rows: APIAttendance[] = Array.isArray(res.data?.data) ? res.data?.data : (res?.data?.data ?? res) as APIAttendance[];

      const normalized = rows.map(toAttendanceRecord);
      setAttendance(normalized);
    } catch (err: any) {
      console.error("Failed to fetch attendances:", err);
      setError(err?.message || "Failed to load attendance");
    } finally {
      setLoading(false);
    }
  }

  // helper: convert APIAttendance to UI AttendanceRecord
  function toAttendanceRecord(a: APIAttendance): AttendanceRecord {
    const employee = a.employee ?? (a as any).employee ?? null;
    const checkTimes = Array.isArray(a.check_time) ? a.check_time : [];
    // first sign_in or first check_in
    const firstIn = a.sign_in ?? (checkTimes[0]?.check_in ?? null);
    // last sign_out or last check_out
    const lastOut = a.sign_out ?? (checkTimes.length ? checkTimes[checkTimes.length - 1]?.check_out ?? null : null);

    // derive status
    let status: AttendanceRecord["status"] = "absent";
    if (firstIn && !lastOut) status = "pending";
    else if (firstIn && lastOut) status = "present";
    else if (a.is_active === false) status = "manual";

    return {
      id: a.id,
      userId: a.employee_id,
      userName: employee?.name || (a as any).userName || employee?.email || "Unknown",
      date: a.date,
      checkIn: firstIn ?? null,
      checkOut: lastOut ?? null,
      totalHours: typeof a.duration_hours === "number" ? a.duration_hours : (a.duration_hours ? Number(a.duration_hours) : null),
      status,
      raw: a,
    };
  }

  // filtered attendance for UI based on selected user & role
  const filteredAttendance = useMemo(() => {
    let list = attendance;
    if (currentUser?.role?.toLowerCase() === "employee") {
      list = list.filter((a) => a.userId === currentUser.id);
    } else if (selectedUser !== "all") {
      list = list.filter((a) => a.userId === selectedUser);
    }
    return list;
  }, [attendance, currentUser, selectedUser]);

  const displayedAttendance =
    viewMode === "daily"
      ? filteredAttendance.filter((a) => a.date === todayStr)
      : filteredAttendance;

  const todayAttendance = displayedAttendance;

  const totalWorkingHours = todayAttendance.reduce((sum, a) => sum + (a.totalHours || 0), 0);
  const averageWorkingHours = todayAttendance.length > 0 ? totalWorkingHours / todayAttendance.length : 0;

  // determine if current user has checked in & not checked out
  const myToday = attendance.find((a) => a.userId === currentUser.id && a.date === todayStr);
  const isCheckedIn = !!(myToday && myToday.checkIn && !myToday.checkOut);

  // handle check-in / check-out
  async function handleCheckIn() {
    if (!currentUser?.id) {
      toast.error("No current user available");
      return;
    }
    try {
      setLoading(true);
      const payload: CreateAttendancePayload = {
        employee_id: currentUser.id,
        date: todayStr,
        action: "check_in",
        time: new Date().toLocaleTimeString("en-GB", { hour12: false }), // HH:mm:ss
      };
      await createAttendanceApi(payload);
      toast.success("Checked in successfully");
      await fetchAttendancesForRange();
    } catch (err: any) {
      console.error("Check-in failed:", err);
      setError(err?.message || "Check-in failed");
      toast.error(err?.message || "Check-in failed");
    } finally {
      setLoading(false);
    }
  }

  async function handleCheckOut() {
    if (!currentUser?.id) {
      toast.error("No current user available");
      return;
    }
    try {
      setLoading(true);
      const payload: CreateAttendancePayload = {
        employee_id: currentUser.id,
        date: todayStr,
        action: "check_out",
        time: new Date().toLocaleTimeString("en-GB", { hour12: false }),
      };
      await createAttendanceApi(payload);
      toast.success("Checked out successfully");
      await fetchAttendancesForRange();
    } catch (err: any) {
      console.error("Check-out failed:", err);
      setError(err?.message || "Check-out failed");
      toast.error(err?.message || "Check-out failed");
    } finally {
      setLoading(false);
    }
  }

  // Export CSV (works in Excel)
  function exportCsv() {
    if (!todayAttendance.length) {
      toast.info("No records to export");
      return;
    }
    const headers = ["Employee", "Date", "Check In", "Check Out", "Total Hours", "Status"];
    const rows = todayAttendance.map((r) => [
      `"${r.userName.replace(/"/g, '""')}"`,
      r.date,
      r.checkIn ?? "-",
      r.checkOut ?? "-",
      r.totalHours != null ? r.totalHours.toString() : "-",
      r.status ?? "-",
    ]);
    const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `attendance-${todayStr}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // Export / Print (simple PDF via print)
  function exportPdf() {
    window.print();
  }

  const getStatusBadge = (status: string | undefined) => {
    switch (status) {
      case "present":
        return <Badge variant="default">Present</Badge>;
      case "pending":
        return <Badge variant="secondary">Pending</Badge>;
      case "manual":
        return <Badge variant="outline">Manual Entry</Badge>;
      case "absent":
        return <Badge variant="destructive">Absent</Badge>;
      default:
        return <Badge variant="outline">{status || "Unknown"}</Badge>;
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <PageHeader
        title="Attendance Management"
        description="Track daily attendance and working hours"
        actions={
          <Button variant="outline" onClick={exportCsv}>
            <Download className="mr-2 h-4 w-4" />
            Export CSV
          </Button>
        }
      />

      {/* Stats */}
      <div data-tour="attendance-stats" className="grid gap-3 sm:gap-4 grid-cols-1 sm:grid-cols-3">
        <Card className="border-border bg-card shadow-sm hover:shadow-md transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Present Today</CardTitle>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <User className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums text-foreground">
              {todayAttendance.filter((a) => a.status === "present").length}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Out of {users.filter((u) => u.isActive !== false && u.role !== "Client").length} employees
            </p>
          </CardContent>
        </Card>

        <Card className="border-border bg-card shadow-sm hover:shadow-md transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Avg Working Hours</CardTitle>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <Clock className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums text-foreground">{averageWorkingHours.toFixed(1)}h</div>
            <p className="text-xs text-muted-foreground mt-1">Today's average</p>
          </CardContent>
        </Card>

        <Card className="border-border bg-card shadow-sm hover:shadow-md transition-shadow">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Pending Check-Out</CardTitle>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <Clock className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums text-foreground">
              {todayAttendance.filter((a) => a.status === "pending").length}
            </div>
            <p className="text-xs text-muted-foreground mt-1">Still working</p>
          </CardContent>
        </Card>
      </div>

      {/* Filters */}
      <Card data-tour="attendance-filters">
        <CardContent className="p-4 sm:pt-6">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
            <Select value={viewMode} onValueChange={(value: any) => setViewMode(value)}>
              <SelectTrigger className="w-full sm:w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="daily">Daily</SelectItem>
                <SelectItem value="weekly">Weekly</SelectItem>
                <SelectItem value="monthly">Monthly</SelectItem>
              </SelectContent>
            </Select>

            {(currentUser.role === "Super Admin" ||
              currentUser.role === "Admin" ||
              currentUser.role === "Manager") && (
              <Select value={selectedUser} onValueChange={setSelectedUser}>
                <SelectTrigger className="w-full sm:w-60">
                  <SelectValue placeholder="All Users" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Users</SelectItem>
                  {users
                    .filter((u) => u.isActive !== false && u.role !== "Client")
                    .map((user) => (
                      <SelectItem key={user.id} value={user.id}>
                        {user.name} ({user.department})
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            )}

          
          </div>
        </CardContent>
      </Card>

      {/* Attendance Table (Desktop) + Cards (Mobile) */}
      <Card data-tour="attendance-records" className="border-border bg-card">
        <CardHeader>
          <CardTitle className="text-base font-semibold">
            Attendance Records ({todayAttendance.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {/* Mobile Cards */}
          <div className="space-y-3 md:hidden">
            {todayAttendance.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                {loading ? "Loading..." : "No attendance records found"}
              </p>
            ) : (
              todayAttendance.map((record) => (
                <div
                  key={record.id}
                  className="rounded-xl border border-border bg-muted/25 p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="text-sm font-semibold text-foreground">{record.userName}</p>
                      <p className="text-xs text-muted-foreground">
                        {new Date(record.date).toLocaleDateString()}
                      </p>
                    </div>
                    {getStatusBadge(record.status)}
                  </div>
                  <div className="grid grid-cols-3 gap-2 pt-1 text-xs tabular-nums">
                    <div>
                      <span className="text-muted-foreground block">In</span>
                      <span className="font-medium text-foreground">{record.checkIn || "—"}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">Out</span>
                      <span className="font-medium text-foreground">{record.checkOut || "—"}</span>
                    </div>
                    <div>
                      <span className="text-muted-foreground block">Hours</span>
                      <span className="font-medium text-foreground">
                        {record.totalHours != null ? `${record.totalHours.toFixed(2)}h` : "—"}
                      </span>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Desktop Table */}
          <div className="hidden md:block overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Employee</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Check In</TableHead>
                  <TableHead>Check Out</TableHead>
                  <TableHead>Total Hours</TableHead>
                  <TableHead>Status</TableHead>
                  {(currentUser.role === "Super Admin" || currentUser.role === "Admin") && (
                    <TableHead>Actions</TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {todayAttendance.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-gray-500">
                      {loading ? "Loading..." : "No attendance records found"}
                    </TableCell>
                  </TableRow>
                ) : (
                  todayAttendance.map((record) => (
                    <TableRow key={record.id}>
                      <TableCell>{record.userName}</TableCell>
                      <TableCell>{new Date(record.date).toLocaleDateString()}</TableCell>
                      <TableCell>
                        {record.checkIn }
                      </TableCell>
                      <TableCell>
                        {record.checkOut }
                      </TableCell>
                      <TableCell>
                        {record.totalHours != null ? `${record.totalHours.toFixed(2)}h` : "-"}
                      </TableCell>
                      <TableCell>{getStatusBadge(record.status)}</TableCell>
                      {(currentUser.role === "Super Admin" || currentUser.role === "Admin") && (
                        <TableCell>
                          <Dialog>
                            <DialogTrigger asChild>
                              <Button variant="ghost" size="sm">
                                Edit
                              </Button>
                            </DialogTrigger>
                            <DialogContent>
                              <DialogHeader>
                                <DialogTitle>Edit Attendance</DialogTitle>
                                <DialogDescription>
                                  Manual editing placeholder for {record.userName}
                                </DialogDescription>
                              </DialogHeader>
                              <div className="space-y-4">
                                <p className="text-sm text-gray-500">
                                  Manual attendance editing would be available here.
                                </p>
                              </div>
                            </DialogContent>
                          </Dialog>
                        </TableCell>
                      )}
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {error && (
        <div className="text-sm text-red-600">
          Error: {error}
        </div>
      )}
    </div>
  );
}

export default AttendanceManagement;
