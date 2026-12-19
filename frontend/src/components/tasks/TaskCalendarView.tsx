import { useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Calendar as CalendarIcon,
  CheckCircle2,
  Circle,
  Plus,
  Clock,
  AlertCircle,
  CheckSquare,
  ExternalLink,
  FolderKanban,
} from "lucide-react";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import { Card } from "../ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import type { Task as TaskType } from "../../types";

interface TaskCalendarViewProps {
  tasks: TaskType[];
  onSelectTask: (task: TaskType) => void;
  onToggleComplete?: (task: TaskType) => void;
  onCreateForDate?: (date: Date) => void;
  canCreateTask?: boolean;
}

type CalendarMode = "month" | "week" | "day" | "schedule";

const WEEKDAYS_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const HOURS = Array.from({ length: 13 }, (_, i) => i + 8); // 8 AM -> 8 PM

function toDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function startOfWeek(d: Date): Date {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  copy.setDate(copy.getDate() - copy.getDay());
  return copy;
}

function addDays(d: Date, days: number): Date {
  const copy = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  copy.setDate(copy.getDate() + days);
  return copy;
}

function formatHourLabel(hour: number): string {
  if (hour === 12) return "12 PM";
  if (hour > 12) return `${hour - 12} PM`;
  return `${hour} AM`;
}

function getTaskTone(task: TaskType) {
  if (task.status === "Completed") {
    return {
      pill: "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300 border-emerald-500/25 line-through opacity-75",
      block: "bg-emerald-500/15 border-l-emerald-500 text-emerald-900 dark:text-emerald-200 line-through opacity-75",
      dot: "bg-emerald-500",
    };
  }
  const overdue =
    task.dueDate &&
    task.status !== "Cancelled" &&
    new Date(task.dueDate).getTime() < Date.now();
  if (overdue) {
    return {
      pill: "bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30",
      block: "bg-rose-500/15 border-l-rose-500 text-rose-950 dark:text-rose-100",
      dot: "bg-rose-500",
    };
  }
  if (task.priority === "High") {
    return {
      pill: "bg-indigo-600/15 text-indigo-700 dark:text-indigo-200 border-indigo-500/30",
      block: "bg-indigo-600/15 border-l-indigo-600 text-indigo-950 dark:text-indigo-100",
      dot: "bg-indigo-600",
    };
  }
  if (task.priority === "Medium") {
    return {
      pill: "bg-sky-500/15 text-sky-700 dark:text-sky-300 border-sky-500/30",
      block: "bg-sky-500/15 border-l-sky-500 text-sky-950 dark:text-sky-100",
      dot: "bg-sky-500",
    };
  }
  return {
    pill: "bg-muted text-foreground border-border",
    block: "bg-muted/80 border-l-slate-400 text-foreground",
    dot: "bg-slate-400",
  };
}

export function TaskCalendarView({
  tasks,
  onSelectTask,
  onToggleComplete,
  onCreateForDate,
  canCreateTask = false,
}: TaskCalendarViewProps) {
  const [mode, setMode] = useState<CalendarMode>("month");
  const [anchorDate, setAnchorDate] = useState<Date>(() => new Date());
  const [selectedDayKey, setSelectedDayKey] = useState<string | null>(null);
  const [highlightedTaskId, setHighlightedTaskId] = useState<string | null>(null);

  const openDayModal = (dayKey: string, focusTaskId?: string) => {
    setSelectedDayKey(dayKey);
    setHighlightedTaskId(focusTaskId ?? null);
  };

  const now = new Date();
  const todayKey = toDateKey(now);
  const currentHourFloat = now.getHours() + now.getMinutes() / 60;

  const { tasksByDay, overdueTasks, unscheduledTasks } = useMemo(() => {
    const map = new Map<string, TaskType[]>();
    const overdue: TaskType[] = [];
    const noDate: TaskType[] = [];

    for (const task of tasks) {
      if (!task.dueDate) {
        noDate.push(task);
        continue;
      }
      const parsed = new Date(task.dueDate);
      if (Number.isNaN(parsed.getTime())) {
        noDate.push(task);
        continue;
      }
      const key = toDateKey(parsed);
      const arr = map.get(key) || [];
      arr.push(task);
      map.set(key, arr);

      if (
        task.status !== "Completed" &&
        task.status !== "Cancelled" &&
        parsed.getTime() < Date.now()
      ) {
        overdue.push(task);
      }
    }

    // Sort tasks inside each day by due time
    for (const [k, list] of map.entries()) {
      list.sort(
        (a, b) =>
          new Date(a.dueDate || 0).getTime() - new Date(b.dueDate || 0).getTime()
      );
      map.set(k, list);
    }

    return {
      tasksByDay: map,
      overdueTasks: overdue,
      unscheduledTasks: noDate,
    };
  }, [tasks]);

  // Month grid cells (used for both main Month view and left Mini Calendar)
  const monthCells = useMemo(() => {
    const year = anchorDate.getFullYear();
    const month = anchorDate.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const cells: Array<{ date: Date; inMonth: boolean; key: string }> = [];

    for (let i = firstDay - 1; i >= 0; i--) {
      const d = new Date(year, month, -i);
      cells.push({ date: d, inMonth: false, key: toDateKey(d) });
    }
    for (let day = 1; day <= daysInMonth; day++) {
      const d = new Date(year, month, day);
      cells.push({ date: d, inMonth: true, key: toDateKey(d) });
    }
    while (cells.length % 7 !== 0) {
      const nextOffset = cells.length - firstDay - daysInMonth + 1;
      const d = new Date(year, month + 1, nextOffset);
      cells.push({ date: d, inMonth: false, key: toDateKey(d) });
    }
    return cells;
  }, [anchorDate]);

  const weekDays = useMemo(() => {
    const start = startOfWeek(anchorDate);
    return Array.from({ length: 7 }, (_, i) => {
      const date = addDays(start, i);
      return { date, key: toDateKey(date) };
    });
  }, [anchorDate]);

  const navigateStep = (direction: -1 | 1) => {
    if (mode === "month") {
      setAnchorDate(
        new Date(anchorDate.getFullYear(), anchorDate.getMonth() + direction, 1)
      );
    } else if (mode === "week") {
      setAnchorDate(addDays(anchorDate, direction * 7));
    } else if (mode === "day") {
      setAnchorDate(addDays(anchorDate, direction));
    } else {
      setAnchorDate(addDays(anchorDate, direction * 14));
    }
  };

  const headerTitle = useMemo(() => {
    if (mode === "month") {
      return anchorDate.toLocaleDateString(undefined, {
        month: "long",
        year: "numeric",
      });
    }
    if (mode === "day") {
      return anchorDate.toLocaleDateString(undefined, {
        weekday: "long",
        month: "long",
        day: "numeric",
        year: "numeric",
      });
    }
    if (mode === "week") {
      const first = weekDays[0].date;
      const last = weekDays[6].date;
      const sameMonth = first.getMonth() === last.getMonth();
      if (sameMonth) {
        return `${first.toLocaleDateString(undefined, {
          month: "long",
        })} ${first.getDate()} – ${last.getDate()}, ${last.getFullYear()}`;
      }
      return `${first.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
      })} – ${last.toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      })}`;
    }
    return "Upcoming Task Schedule";
  }, [mode, anchorDate, weekDays]);

  const renderTaskCheckbox = (task: TaskType, stopPropagation = true) => {
    const done = task.status === "Completed";
    return (
      <button
        type="button"
        title={done ? "Mark as In Progress" : "Mark as Completed"}
        aria-label={done ? `Reopen ${task.title}` : `Complete ${task.title}`}
        onClick={(e) => {
          if (stopPropagation) e.stopPropagation();
          onToggleComplete?.(task);
        }}
        className="shrink-0 text-current opacity-80 hover:opacity-100 transition-opacity"
      >
        {done ? (
          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
        ) : (
          <Circle className="h-3.5 w-3.5" />
        )}
      </button>
    );
  };

  // Helper to split a day's tasks into timed (8:00-20:59) vs all-day/off-hours
  const splitDayTasks = (dayKey: string) => {
    const list = tasksByDay.get(dayKey) || [];
    const allDay: TaskType[] = [];
    const byHour = new Map<number, TaskType[]>();

    for (const t of list) {
      if (!t.dueDate) {
        allDay.push(t);
        continue;
      }
      const d = new Date(t.dueDate);
      const hr = d.getHours();
      if (hr < 8 || hr > 20 || (hr === 0 && d.getMinutes() === 0)) {
        allDay.push(t);
      } else {
        const arr = byHour.get(hr) || [];
        arr.push(t);
        byHour.set(hr, arr);
      }
    }
    return { allDay, byHour };
  };

  // Chronological schedule entries sorted by date
  const scheduleGroups = useMemo(() => {
    const entries = Array.from(tasksByDay.entries()).sort(([a], [b]) =>
      a.localeCompare(b)
    );
    return entries;
  }, [tasksByDay]);

  const renderTimeGrid = (days: Array<{ date: Date; key: string }>) => {
    const showNowLine =
      currentHourFloat >= 8 && currentHourFloat <= 20.99;
    const nowTopPercent = ((currentHourFloat - 8) / HOURS.length) * 100;

    return (
      <div className="overflow-x-auto">
        <div className={days.length > 1 ? "min-w-[760px]" : "min-w-[340px]"}>
          {/* Day Column Headers */}
          <div
            className="grid border-b border-border bg-card sticky top-0 z-10"
            style={{
              gridTemplateColumns: `64px repeat(${days.length}, minmax(0, 1fr))`,
            }}
          >
            <div className="border-r border-border p-2 text-[10px] font-medium uppercase text-muted-foreground flex items-end justify-center">
              GMT
            </div>
            {days.map(({ date, key }) => {
              const isToday = key === todayKey;
              return (
                <div
                  key={key}
                  className={`border-r last:border-r-0 border-border px-2 py-2.5 text-center ${
                    isToday ? "bg-primary/5" : ""
                  }`}
                >
                  <div
                    className={`text-[11px] font-semibold uppercase tracking-wide ${
                      isToday ? "text-primary" : "text-muted-foreground"
                    }`}
                  >
                    {WEEKDAYS_SHORT[date.getDay()]}
                  </div>
                  <div className="mt-1 flex items-center justify-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setAnchorDate(date);
                        if (mode === "week") setMode("day");
                      }}
                      className={`inline-flex h-8 w-8 items-center justify-center rounded-full text-base font-semibold tabular-nums transition-colors ${
                        isToday
                          ? "bg-primary text-primary-foreground"
                          : "text-foreground hover:bg-muted"
                      }`}
                    >
                      {date.getDate()}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {/* All-Day / Off-Hours Tasks Strip (Google Calendar Tasks style) */}
          <div
            className="grid border-b border-border bg-muted/20"
            style={{
              gridTemplateColumns: `64px repeat(${days.length}, minmax(0, 1fr))`,
            }}
          >
            <div className="border-r border-border px-1.5 py-2 text-[10px] font-medium text-muted-foreground text-center">
              All day
            </div>
            {days.map(({ date, key }) => {
              const { allDay } = splitDayTasks(key);
              return (
                <div
                  key={key}
                  className="border-r last:border-r-0 border-border p-1.5 space-y-1 min-h-[38px]"
                >
                  {allDay.map((task) => {
                    const tone = getTaskTone(task);
                    return (
                      <div
                        key={task.id}
                        role="button"
                        tabIndex={0}
                        onClick={() => onSelectTask(task)}
                        onKeyDown={(e) => e.key === "Enter" && onSelectTask(task)}
                        className={`flex items-center gap-1.5 rounded-md border px-2 py-1 text-[11px] font-medium cursor-pointer transition-opacity hover:opacity-90 ${tone.pill}`}
                      >
                        {onToggleComplete && renderTaskCheckbox(task)}
                        <span className="truncate">{task.title}</span>
                      </div>
                    );
                  })}
                  {canCreateTask && onCreateForDate && allDay.length === 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        const d = new Date(date);
                        d.setHours(17, 0, 0, 0);
                        onCreateForDate(d);
                      }}
                      className="w-full h-6 rounded text-[10px] text-transparent hover:text-muted-foreground hover:bg-muted/60 transition-colors flex items-center justify-center gap-1"
                    >
                      <Plus className="h-3 w-3" /> Add
                    </button>
                  )}
                </div>
              );
            })}
          </div>

          {/* Hourly Grid (8 AM - 8 PM) */}
          <div className="relative">
            {showNowLine && days.some((d) => d.key === todayKey) && (
              <div
                className="pointer-events-none absolute left-[64px] right-0 z-10 flex items-center"
                style={{ top: `${nowTopPercent}%` }}
              >
                <span className="h-2.5 w-2.5 -ml-1.5 rounded-full bg-rose-500" />
                <div className="h-[2px] flex-1 bg-rose-500/80" />
              </div>
            )}

            {HOURS.map((hour) => (
              <div
                key={hour}
                className="grid border-b border-border/70 last:border-b-0"
                style={{
                  gridTemplateColumns: `64px repeat(${days.length}, minmax(0, 1fr))`,
                }}
              >
                <div className="border-r border-border px-2 py-1 text-right text-[10px] font-medium text-muted-foreground tabular-nums h-14">
                  {formatHourLabel(hour)}
                </div>

                {days.map(({ date, key }) => {
                  const { byHour } = splitDayTasks(key);
                  const hourTasks = byHour.get(hour) || [];
                  const isToday = key === todayKey;

                  return (
                    <div
                      key={`${key}-${hour}`}
                      onClick={() => {
                        if (hourTasks.length === 0 && canCreateTask && onCreateForDate) {
                          const target = new Date(date);
                          target.setHours(hour, 0, 0, 0);
                          onCreateForDate(target);
                        }
                      }}
                      className={`group relative border-r last:border-r-0 border-border/70 p-1 min-h-14 space-y-1 transition-colors ${
                        isToday ? "bg-primary/[0.02]" : ""
                      } ${
                        canCreateTask && onCreateForDate && hourTasks.length === 0
                          ? "hover:bg-muted/40 cursor-pointer"
                          : ""
                      }`}
                    >
                      {hourTasks.map((task) => {
                        const tone = getTaskTone(task);
                        const timeLabel = task.dueDate
                          ? new Date(task.dueDate).toLocaleTimeString([], {
                              hour: "numeric",
                              minute: "2-digit",
                            })
                          : "";
                        return (
                          <div
                            key={task.id}
                            role="button"
                            tabIndex={0}
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelectTask(task);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.stopPropagation();
                                onSelectTask(task);
                              }
                            }}
                            className={`rounded-md border border-border/60 border-l-[3px] px-2 py-1.5 text-xs shadow-2xs cursor-pointer transition-all hover:shadow-sm ${tone.block}`}
                          >
                            <div className="flex items-start gap-1.5">
                              {onToggleComplete && (
                                <div className="mt-0.5">{renderTaskCheckbox(task)}</div>
                              )}
                              <div className="min-w-0 flex-1">
                                <p className="font-semibold leading-tight line-clamp-2">
                                  {task.title}
                                </p>
                                <div className="mt-0.5 flex items-center gap-1.5 text-[10px] opacity-80 tabular-nums">
                                  <Clock className="h-2.5 w-2.5 shrink-0" />
                                  <span>{timeLabel}</span>
                                  {task.project && (
                                    <span className="truncate">• {task.project}</span>
                                  )}
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="grid gap-4 xl:grid-cols-[260px_minmax(0,1fr)] items-start">
      {/* Left Google Calendar Mini-Sidebar (below main calendar on mobile/tablet) */}
      <div className="space-y-4 order-2 xl:order-1">
        {/* Mini Month Navigator (desktop sidebar only — mobile already has full Month grid above) */}
        <Card className="hidden xl:block border-border bg-card p-3.5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-foreground">
              {anchorDate.toLocaleDateString(undefined, {
                month: "long",
                year: "numeric",
              })}
            </span>
            <div className="flex items-center gap-0.5">
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6"
                aria-label="Previous month"
                onClick={() =>
                  setAnchorDate(
                    new Date(anchorDate.getFullYear(), anchorDate.getMonth() - 1, 1)
                  )
                }
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </Button>
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6"
                aria-label="Next month"
                onClick={() =>
                  setAnchorDate(
                    new Date(anchorDate.getFullYear(), anchorDate.getMonth() + 1, 1)
                  )
                }
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-0.5 text-center mb-1">
            {["S", "M", "T", "W", "T", "F", "S"].map((letter, idx) => (
              <span
                key={idx}
                className="text-[10px] font-semibold text-muted-foreground py-0.5"
              >
                {letter}
              </span>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-0.5 text-center">
            {monthCells.map(({ date, inMonth, key }) => {
              const isToday = key === todayKey;
              const isSelected = key === toDateKey(anchorDate);
              const count = (tasksByDay.get(key) || []).length;

              return (
                <button
                  key={key}
                  type="button"
                  onClick={() => {
                    setAnchorDate(date);
                    if (count > 0 || mode === "month") {
                      openDayModal(key);
                    }
                  }}
                  className={`relative mx-auto flex h-7 w-7 flex-col items-center justify-center rounded-full text-[11px] tabular-nums transition-colors ${
                    isToday
                      ? "bg-primary text-primary-foreground font-bold"
                      : isSelected
                      ? "bg-primary/15 text-primary font-semibold"
                      : inMonth
                      ? "text-foreground hover:bg-muted"
                      : "text-muted-foreground/40 hover:bg-muted/50"
                  }`}
                >
                  <span>{date.getDate()}</span>
                  {count > 0 && !isToday && (
                    <span className="absolute bottom-0.5 h-1 w-1 rounded-full bg-primary" />
                  )}
                </button>
              );
            })}
          </div>
        </Card>

        {/* Overdue Attention List */}
        {overdueTasks.length > 0 && (
          <Card className="border-rose-500/25 bg-rose-500/[0.04] p-3.5 shadow-xs space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600 dark:text-rose-400">
                <AlertCircle className="h-3.5 w-3.5" />
                Overdue Tasks
              </span>
              <Badge variant="destructive" className="h-5 px-1.5 text-[10px]">
                {overdueTasks.length}
              </Badge>
            </div>
            <div className="space-y-1.5">
              {overdueTasks.slice(0, 5).map((task) => (
                <div
                  key={task.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelectTask(task)}
                  onKeyDown={(e) => e.key === "Enter" && onSelectTask(task)}
                  className="flex items-start gap-2 rounded-lg border border-rose-500/20 bg-card p-2 text-xs cursor-pointer hover:border-rose-500/40 transition-colors"
                >
                  {onToggleComplete && (
                    <div className="mt-0.5">{renderTaskCheckbox(task)}</div>
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-foreground line-clamp-1">
                      {task.title}
                    </p>
                    <p className="text-[10px] text-rose-600 dark:text-rose-400 tabular-nums">
                      Due{" "}
                      {task.dueDate
                        ? new Date(task.dueDate).toLocaleDateString(undefined, {
                            month: "short",
                            day: "numeric",
                          })
                        : ""}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        )}

        {/* Unscheduled Tasks Tray */}
        {unscheduledTasks.length > 0 && (
          <Card className="border-border bg-card p-3.5 shadow-xs space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-foreground">
                No Due Date
              </span>
              <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">
                {unscheduledTasks.length}
              </Badge>
            </div>
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {unscheduledTasks.map((task) => (
                <div
                  key={task.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => onSelectTask(task)}
                  onKeyDown={(e) => e.key === "Enter" && onSelectTask(task)}
                  className="flex items-center gap-2 rounded-lg border border-border bg-muted/30 px-2 py-1.5 text-xs cursor-pointer hover:bg-muted/60 transition-colors"
                >
                  {onToggleComplete && renderTaskCheckbox(task)}
                  <span className="truncate text-foreground">{task.title}</span>
                </div>
              ))}
            </div>
          </Card>
        )}
      </div>

      {/* Main Google Calendar Canvas */}
      <Card className="border-border bg-card overflow-hidden shadow-xs order-1 xl:order-2 min-w-0">
        {/* Google Calendar Style Top Toolbar */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center sm:justify-between gap-2.5 border-b border-border px-3 sm:px-4 py-3">
          <div className="flex items-center justify-between sm:justify-start gap-2 min-w-0">
            <div className="flex items-center gap-1.5 shrink-0">
              <Button
                variant="outline"
                size="sm"
                className="h-8 px-2.5 sm:px-3 text-xs font-semibold"
                onClick={() => setAnchorDate(new Date())}
              >
                Today
              </Button>
              <div className="flex items-center gap-0.5">
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  aria-label="Previous period"
                  onClick={() => navigateStep(-1)}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8"
                  aria-label="Next period"
                  onClick={() => navigateStep(1)}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
            <h2 className="text-sm sm:text-base font-semibold text-foreground flex items-center gap-2 ml-1 truncate">
              <CalendarIcon className="h-4 w-4 text-primary hidden sm:inline shrink-0" />
              <span className="truncate">{headerTitle}</span>
            </h2>
          </div>

          <div className="grid grid-cols-4 w-full sm:w-auto sm:inline-flex items-center rounded-lg border border-border bg-muted/40 p-0.5">
            {(
              [
                { id: "month", label: "Month" },
                { id: "week", label: "Week" },
                { id: "day", label: "Day" },
                { id: "schedule", label: "Schedule" },
              ] as const
            ).map((tab) => (
              <Button
                key={tab.id}
                type="button"
                variant={mode === tab.id ? "default" : "ghost"}
                size="sm"
                className="h-7 px-2 sm:px-2.5 text-xs"
                onClick={() => setMode(tab.id)}
              >
                {tab.label}
              </Button>
            ))}
          </div>
        </div>

        {/* Canvas Body */}
        {mode === "week" && renderTimeGrid(weekDays)}

        {mode === "day" &&
          renderTimeGrid([{ date: anchorDate, key: toDateKey(anchorDate) }])}

        {mode === "month" && (
          <div className="w-full min-w-0">
            <div className="w-full min-w-0">
              <div className="grid grid-cols-7 border-b border-border bg-muted/30">
                {WEEKDAYS_SHORT.map((day) => (
                  <div
                    key={day}
                    className="px-1 sm:px-2 py-2 text-center text-[11px] font-semibold uppercase tracking-wide text-muted-foreground"
                  >
                    <span className="sm:hidden">{day.slice(0, 1)}</span>
                    <span className="hidden sm:inline">{day}</span>
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 divide-x divide-y divide-border">
                {monthCells.map(({ date, inMonth, key }) => {
                  const dayTasks = tasksByDay.get(key) || [];
                  const isToday = key === todayKey;
                  const hasTasks = dayTasks.length > 0;
                  return (
                    <div
                      key={key}
                      role="button"
                      tabIndex={0}
                      onClick={() => openDayModal(key)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          openDayModal(key);
                        }
                      }}
                      className={`group min-h-[68px] sm:min-h-[124px] p-1 sm:p-2 cursor-pointer transition-colors min-w-0 ${
                        inMonth ? "bg-card hover:bg-muted/35" : "bg-muted/20 text-muted-foreground/60 hover:bg-muted/35"
                      } ${isToday ? "bg-primary/[0.04] ring-1 ring-inset ring-primary/30" : ""}`}
                    >
                      <div className="mb-1 sm:mb-1.5 flex items-center justify-between px-0.5">
                        <span
                          className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${
                            isToday
                              ? "bg-primary text-primary-foreground"
                              : inMonth
                              ? "text-foreground"
                              : "text-muted-foreground"
                          }`}
                        >
                          {date.getDate()}
                        </span>
                        <div className="flex items-center gap-1">
                          {hasTasks && (
                            <span className="rounded-full bg-primary/10 px-1 sm:px-1.5 py-0.5 text-[10px] font-semibold text-primary tabular-nums">
                              {dayTasks.length}
                            </span>
                          )}
                          {canCreateTask && onCreateForDate && (
                            <button
                              type="button"
                              title={`Add task for ${date.toLocaleDateString()}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                const target = new Date(date);
                                target.setHours(17, 0, 0, 0);
                                onCreateForDate(target);
                              }}
                              className="hidden sm:flex opacity-0 group-hover:opacity-100 h-5 w-5 rounded hover:bg-muted items-center justify-center text-muted-foreground transition-opacity"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Mobile compact priority dots (tap day to open Day Tasks Modal) */}
                      {hasTasks && (
                        <div className="flex sm:hidden flex-wrap items-center justify-center gap-1 pt-1">
                          {dayTasks.slice(0, 4).map((task) => {
                            const tone = getTaskTone(task);
                            return (
                              <span
                                key={task.id}
                                className={`h-1.5 w-1.5 rounded-full ${tone.dot}`}
                              />
                            );
                          })}
                          {dayTasks.length > 4 && (
                            <span className="text-[9px] font-bold text-primary leading-none">
                              +{dayTasks.length - 4}
                            </span>
                          )}
                        </div>
                      )}

                      {/* Desktop / Tablet titled task pills */}
                      <div className="hidden sm:block space-y-1">
                        {dayTasks.slice(0, 3).map((task) => {
                          const tone = getTaskTone(task);
                          return (
                            <div
                              key={task.id}
                              role="button"
                              tabIndex={0}
                              onClick={(e) => {
                                e.stopPropagation();
                                openDayModal(key, task.id);
                              }}
                              onKeyDown={(e) => {
                                if (e.key === "Enter") {
                                  e.stopPropagation();
                                  openDayModal(key, task.id);
                                }
                              }}
                              title={`${task.title} (${task.status}) — Click to view day tasks`}
                              className={`flex items-center gap-1.5 rounded-md border px-1.5 py-1 text-[11px] font-medium cursor-pointer transition-opacity hover:opacity-85 ${tone.pill}`}
                            >
                              {onToggleComplete && renderTaskCheckbox(task)}
                              <span className="truncate">{task.title}</span>
                            </div>
                          );
                        })}
                        {dayTasks.length > 3 && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openDayModal(key);
                            }}
                            className="w-full px-1 text-left text-[11px] font-semibold text-primary hover:underline"
                          >
                            +{dayTasks.length - 3} more
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {mode === "schedule" && (
          <div className="divide-y divide-border">
            {scheduleGroups.length === 0 ? (
              <div className="py-12 text-center text-sm text-muted-foreground">
                No scheduled tasks with due dates found.
              </div>
            ) : (
              scheduleGroups.map(([dateKey, items]) => {
                const dateObj = new Date(`${dateKey}T12:00:00`);
                const isToday = dateKey === todayKey;
                return (
                  <div
                    key={dateKey}
                    className={`flex flex-col sm:flex-row gap-3 sm:gap-6 px-4 py-3.5 ${
                      isToday ? "bg-primary/[0.03]" : ""
                    }`}
                  >
                    <div className="sm:w-32 shrink-0 flex sm:flex-col items-baseline sm:items-start gap-2 sm:gap-0">
                      <span
                        className={`text-xs font-semibold uppercase tracking-wide ${
                          isToday ? "text-primary" : "text-muted-foreground"
                        }`}
                      >
                        {dateObj.toLocaleDateString(undefined, { weekday: "short" })}
                      </span>
                      <span className="text-lg font-bold tabular-nums text-foreground">
                        {dateObj.toLocaleDateString(undefined, {
                          month: "short",
                          day: "numeric",
                        })}
                      </span>
                      {isToday && (
                        <Badge className="mt-1 h-4 px-1.5 text-[10px]">Today</Badge>
                      )}
                    </div>

                    <div className="flex-1 space-y-2">
                      {items.map((task) => {
                        const tone = getTaskTone(task);
                        const timeStr = task.dueDate
                          ? new Date(task.dueDate).toLocaleTimeString([], {
                              hour: "numeric",
                              minute: "2-digit",
                            })
                          : "All day";
                        return (
                          <div
                            key={task.id}
                            role="button"
                            tabIndex={0}
                            onClick={() => onSelectTask(task)}
                            onKeyDown={(e) => e.key === "Enter" && onSelectTask(task)}
                            className={`flex items-center justify-between gap-3 rounded-lg border border-border/70 border-l-[3px] px-3 py-2.5 cursor-pointer transition-all hover:shadow-xs ${tone.block}`}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              {onToggleComplete && renderTaskCheckbox(task)}
                              <div className="min-w-0">
                                <p className="text-sm font-semibold truncate">
                                  {task.title}
                                </p>
                                <p className="text-xs opacity-75 truncate">
                                  {timeStr}
                                  {task.project ? ` • ${task.project}` : ""}
                                </p>
                              </div>
                            </div>
                            <Badge variant="secondary" className="shrink-0 text-[11px]">
                              {task.status}
                            </Badge>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </Card>

      {/* Google Calendar-style Day Tasks Modal */}
      {(() => {
        const selectedDateObj = selectedDayKey
          ? new Date(`${selectedDayKey}T12:00:00`)
          : null;
        const selectedDayTasks = selectedDayKey
          ? tasksByDay.get(selectedDayKey) || []
          : [];
        const isSelectedToday = selectedDayKey === todayKey;

        return (
          <Dialog
            open={Boolean(selectedDayKey)}
            onOpenChange={(open) => {
              if (!open) {
                setSelectedDayKey(null);
                setHighlightedTaskId(null);
              }
            }}
          >
            <DialogContent className="sm:max-w-xl max-h-[85dvh] flex flex-col p-0 overflow-hidden">
              <DialogHeader className="border-b border-border px-4 sm:px-5 py-3.5 sm:py-4 bg-card text-left">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5 pr-7">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <DialogTitle className="text-base sm:text-lg font-bold text-foreground leading-snug">
                        {selectedDateObj
                          ? selectedDateObj.toLocaleDateString(undefined, {
                              weekday: "long",
                              month: "long",
                              day: "numeric",
                              year: "numeric",
                            })
                          : ""}
                      </DialogTitle>
                      {isSelectedToday && (
                        <Badge className="h-5 px-2 text-[10px]">Today</Badge>
                      )}
                    </div>
                    <DialogDescription className="mt-1 text-xs">
                      {selectedDayTasks.length === 0
                        ? "No tasks scheduled for this date."
                        : `${selectedDayTasks.length} ${
                            selectedDayTasks.length === 1 ? "task" : "tasks"
                          } scheduled on this day`}
                    </DialogDescription>
                  </div>

                  {canCreateTask && onCreateForDate && selectedDateObj && (
                    <Button
                      size="sm"
                      className="h-8 text-xs shrink-0"
                      onClick={() => {
                        const target = new Date(selectedDateObj);
                        target.setHours(17, 0, 0, 0);
                        setSelectedDayKey(null);
                        onCreateForDate(target);
                      }}
                    >
                      <Plus className="mr-1.5 h-3.5 w-3.5" />
                      Add Task
                    </Button>
                  )}
                </div>
              </DialogHeader>

              <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-3 bg-background">
                {selectedDayTasks.length === 0 ? (
                  <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-border bg-card/50 py-10 px-4 text-center">
                    <CalendarIcon className="h-9 w-9 text-muted-foreground/50 mb-2.5" />
                    <p className="text-sm font-semibold text-foreground">
                      Clear schedule for this day
                    </p>
                    <p className="text-xs text-muted-foreground mt-1 max-w-xs">
                      No tasks are due on this date yet.
                    </p>
                    {canCreateTask && onCreateForDate && selectedDateObj && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="mt-4"
                        onClick={() => {
                          const target = new Date(selectedDateObj);
                          target.setHours(17, 0, 0, 0);
                          setSelectedDayKey(null);
                          onCreateForDate(target);
                        }}
                      >
                        <Plus className="mr-1.5 h-3.5 w-3.5" />
                        Schedule a Task
                      </Button>
                    )}
                  </div>
                ) : (
                  selectedDayTasks.map((task) => {
                    const tone = getTaskTone(task);
                    const isFocused = highlightedTaskId === task.id;
                    const totalSubs = task.subtasks?.length || 0;
                    const doneSubs =
                      task.subtasks?.filter((s) => s.completed || s.is_completed)
                        .length || 0;
                    const timeStr = task.dueDate
                      ? new Date(task.dueDate).toLocaleTimeString([], {
                          hour: "numeric",
                          minute: "2-digit",
                        })
                      : "All day";

                    return (
                      <div
                        key={task.id}
                        className={`rounded-xl border bg-card p-4 shadow-2xs transition-all border-l-4 ${
                          task.status === "Completed"
                            ? "border-l-emerald-500"
                            : task.priority === "High"
                            ? "border-l-rose-500"
                            : task.priority === "Medium"
                            ? "border-l-amber-500"
                            : "border-l-slate-400"
                        } ${
                          isFocused
                            ? "ring-2 ring-primary/40 border-primary/40"
                            : "border-border hover:border-primary/30"
                        }`}
                      >
                        <div className="flex items-start gap-3">
                          {onToggleComplete && (
                            <div className="mt-1">{renderTaskCheckbox(task)}</div>
                          )}

                          <div className="min-w-0 flex-1 space-y-2">
                            <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-1.5 sm:gap-2">
                              <h4
                                className={`text-sm font-semibold leading-snug text-foreground break-words ${
                                  task.status === "Completed"
                                    ? "line-through opacity-70"
                                    : ""
                                }`}
                              >
                                {task.title}
                              </h4>
                              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                <Badge variant="secondary" className="text-[10px]">
                                  {task.status}
                                </Badge>
                                <span
                                  className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${tone.pill}`}
                                >
                                  {task.priority}
                                </span>
                              </div>
                            </div>

                            {task.description && (
                              <p className="text-xs text-muted-foreground leading-relaxed line-clamp-2">
                                {task.description}
                              </p>
                            )}

                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground pt-1">
                              <span className="inline-flex items-center gap-1 tabular-nums">
                                <Clock className="h-3.5 w-3.5" />
                                Due {timeStr}
                              </span>
                              {task.project && (
                                <span className="inline-flex items-center gap-1 truncate max-w-[220px]">
                                  <FolderKanban className="h-3.5 w-3.5 shrink-0" />
                                  <span className="truncate">{task.project}</span>
                                </span>
                              )}
                              {totalSubs > 0 && (
                                <span className="inline-flex items-center gap-1 tabular-nums">
                                  <CheckSquare className="h-3.5 w-3.5" />
                                  {doneSubs}/{totalSubs} subtasks
                                </span>
                              )}
                              {(typeof task.timeSpent !== "undefined" ||
                                task.estimatedTime) && (
                                <span className="tabular-nums">
                                  {Number(task.timeSpent || 0).toFixed(1)}h
                                  {task.estimatedTime
                                    ? ` / ${task.estimatedTime}h est.`
                                    : ""}
                                </span>
                              )}
                            </div>

                            <div className="flex items-center justify-between pt-2 border-t border-border/60">
                              <div className="flex flex-wrap gap-1">
                                {(task.tags || []).slice(0, 3).map((tag, i) => (
                                  <Badge
                                    key={i}
                                    variant="outline"
                                    className="text-[10px] px-1.5 py-0"
                                  >
                                    {tag}
                                  </Badge>
                                ))}
                              </div>
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-7 px-2.5 text-xs text-primary hover:text-primary"
                                onClick={() => {
                                  setSelectedDayKey(null);
                                  onSelectTask(task);
                                }}
                              >
                                Open Details
                                <ExternalLink className="ml-1.5 h-3 w-3" />
                              </Button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </DialogContent>
          </Dialog>
        );
      })()}
    </div>
  );
}
