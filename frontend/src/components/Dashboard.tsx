import { useQuery } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import {
  CheckCircle2,
  Clock,
  AlertCircle,
  TrendingUp,
  Users,
  FolderKanban,
  Calendar,
  ArrowRight,
  Loader2,
} from 'lucide-react';

import {
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import type { User } from '../types';
import { getAdminDashboardApi } from './service/dashboardService';
import { unwrapResponse } from '../lib/apiClient';
import { DashboardSkeleton } from './common/PageSkeleton';
import { PageHeader } from './common/PageHeader';

interface DashboardProps {
  currentUser: User;
  onNavigate: (page: string) => void;
}

const COLORS = ['#4f46e5', '#10b981', '#f59e0b', '#ef4444', '#06b6d4'];

const CHART_TOOLTIP_STYLE = {
  backgroundColor: 'var(--popover)',
  border: '1px solid var(--border)',
  borderRadius: '0.5rem',
  color: 'var(--popover-foreground)',
  fontSize: '12px',
};

export function Dashboard({ currentUser, onNavigate }: DashboardProps) {
  const {
    data: dashboardData,
    isLoading: loading,
    error: queryError,
    refetch: fetchDashboardData,
  } = useQuery({
    queryKey: ['admin-dashboard'],
    queryFn: async () => {
      const response = await getAdminDashboardApi();
      return unwrapResponse<any>(response);
    },
    staleTime: 30_000,
  });

  const error = queryError
    ? (queryError as any)?.response?.data?.message ||
      (queryError as Error)?.message ||
      'Failed to load dashboard data'
    : null;

  if (loading && !dashboardData) {
    return <DashboardSkeleton />;
  }

  if (error) {
    return (
      <div className="flex flex-col items-center justify-center h-96">
        <AlertCircle className="h-12 w-12 text-destructive mb-4" />
        <p className="text-destructive mb-4">{error}</p>
        <Button onClick={() => fetchDashboardData()}>Retry</Button>
      </div>
    );
  }

  if (!dashboardData) {
    return (
      <div className="flex items-center justify-center h-96">
        <p className="text-muted-foreground">No dashboard data available</p>
      </div>
    );
  }

  const { tasks, projects, employees, recentTasks } = dashboardData;

  return (
    <div className="space-y-6">
      {/* Welcome Section */}
      <PageHeader
        title={`Welcome back, ${currentUser.username}!`}
        description="Here's what's happening with your workspace today."
      />

      {/* Stats Cards */}
      <div data-tour="admin-kpis" className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Card
          role="button"
          tabIndex={0}
          onClick={() => onNavigate('/tasks')}
          onKeyDown={(e) => e.key === 'Enter' && onNavigate('/tasks')}
          className="cursor-pointer border-border bg-card shadow-sm hover:shadow-md hover:border-primary/40 transition-all group"
        >
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Tasks</CardTitle>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 group-hover:scale-105 transition-transform">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums text-foreground">{tasks?.total || 0}</div>
            <p className="text-xs text-muted-foreground mt-1 flex items-center justify-between">
              <span>{tasks?.completed || 0} completed</span>
              <ArrowRight className="h-3.5 w-3.5 opacity-0 group-hover:opacity-100 transition-opacity text-primary" />
            </p>
          </CardContent>
        </Card>

        <Card
          role="button"
          tabIndex={0}
          onClick={() => onNavigate('/tasks?status=In%20Progress')}
          onKeyDown={(e) => e.key === 'Enter' && onNavigate('/tasks?status=In%20Progress')}
          className="cursor-pointer border-border bg-card shadow-sm hover:shadow-md hover:border-amber-500/40 transition-all group"
        >
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">In Progress</CardTitle>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 group-hover:scale-105 transition-transform">
              <Clock className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums text-foreground">{tasks?.inProgress || 0}</div>
            <p className="text-xs text-muted-foreground mt-1 flex items-center justify-between">
              <span>{tasks?.notStarted || 0} pending</span>
              <ArrowRight className="h-3.5 w-3.5 opacity-0 group-hover:opacity-100 transition-opacity text-amber-500" />
            </p>
          </CardContent>
        </Card>

        <Card
          role="button"
          tabIndex={0}
          onClick={() => onNavigate('/tasks?preset=overdue')}
          onKeyDown={(e) => e.key === 'Enter' && onNavigate('/tasks?preset=overdue')}
          className="cursor-pointer border-border bg-card shadow-sm hover:shadow-md hover:border-rose-500/40 transition-all group"
        >
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Overdue</CardTitle>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 group-hover:scale-105 transition-transform">
              <AlertCircle className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums text-foreground">{tasks?.overdue || 0}</div>
            <p className="text-xs text-muted-foreground mt-1 flex items-center justify-between">
              <span>Require immediate attention</span>
              <ArrowRight className="h-3.5 w-3.5 opacity-0 group-hover:opacity-100 transition-opacity text-rose-500" />
            </p>
          </CardContent>
        </Card>

        <Card
          role="button"
          tabIndex={0}
          onClick={() => onNavigate('/projects?status=Active')}
          onKeyDown={(e) => e.key === 'Enter' && onNavigate('/projects?status=Active')}
          className="cursor-pointer border-border bg-card shadow-sm hover:shadow-md hover:border-emerald-500/40 transition-all group"
        >
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Active Projects</CardTitle>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 group-hover:scale-105 transition-transform">
              <FolderKanban className="h-4 w-4" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums text-foreground">{projects?.active || 0}</div>
            <p className="text-xs text-muted-foreground mt-1 flex items-center justify-between">
              <span>{projects?.total || 0} total projects</span>
              <ArrowRight className="h-3.5 w-3.5 opacity-0 group-hover:opacity-100 transition-opacity text-emerald-500" />
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Main Content Grid */}
      <div className="grid gap-6 lg:grid-cols-2">
        {/* Recent Tasks */}
        <Card data-tour="admin-recent-tasks" className="border-border bg-card">
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base font-semibold">Recent Tasks</CardTitle>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onNavigate('tasks')}
            >
              View All
              <ArrowRight className="ml-1.5 h-4 w-4" />
            </Button>
          </CardHeader>
          <CardContent>
            <div className="divide-y divide-border">
              {(recentTasks || []).slice(0, 5).map((task: any) => (
                <button
                  key={task.id}
                  type="button"
                  onClick={() =>
                    onNavigate(
                      task.project_id
                        ? `/projects/${task.project_id}/tasks/${task.id}`
                        : `/tasks/${task.id}`
                    )
                  }
                  className="flex w-full items-start justify-between gap-3 py-3 px-2 -mx-2 rounded-lg text-left hover:bg-muted/60 transition-colors"
                >
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-foreground truncate">
                      {task.title}
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <Badge
                        variant={
                          task.status === 'Completed'
                            ? 'default'
                            : task.status === 'In Progress'
                            ? 'secondary'
                            : task.status === 'On Hold'
                            ? 'outline'
                            : 'destructive'
                        }
                        className="text-[11px]"
                      >
                        {task.status}
                      </Badge>
                      <span className="text-xs text-muted-foreground truncate">
                        {task.project?.name || 'No project'}
                      </span>
                    </div>
                  </div>
                  <Badge
                    variant={
                      task.priority === 'High'
                        ? 'destructive'
                        : task.priority === 'Medium'
                        ? 'secondary'
                        : 'outline'
                    }
                    className="shrink-0 text-[11px]"
                  >
                    {task.priority}
                  </Badge>
                </button>
              ))}
              {(!recentTasks || recentTasks.length === 0) && (
                <p className="text-sm text-muted-foreground text-center py-8">
                  No recent tasks yet
                </p>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Task Completion Trend */}
        <Card className="border-border bg-card">
          <CardHeader>
            <CardTitle className="text-base font-semibold">
              Task Completion Trend (Last 7 Days)
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={280}>
              <LineChart data={tasks?.completionTrend || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis
                  dataKey="date"
                  stroke="var(--muted-foreground)"
                  tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
                />
                <YAxis
                  stroke="var(--muted-foreground)"
                  tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
                />
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                <Legend />
                <Line
                  type="monotone"
                  dataKey="completed"
                  stroke="#10b981"
                  name="Completed Tasks"
                  strokeWidth={2.5}
                  dot={{ fill: '#10b981', r: 4 }}
                  activeDot={{ r: 6 }}
                />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Task Status Distribution */}
        <Card className="border-border bg-card">
          <CardHeader>
            <CardTitle className="text-base font-semibold">Task Status Distribution</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie
                  data={tasks?.byStatus || []}
                  cx="50%"
                  cy="45%"
                  innerRadius={56}
                  outerRadius={88}
                  paddingAngle={3}
                  dataKey="value"
                >
                  {(tasks?.byStatus || []).map((_entry: any, index: number) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                <Legend verticalAlign="bottom" height={36} />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        {/* Task Priority Distribution */}
        <Card className="border-border bg-card">
          <CardHeader>
            <CardTitle className="text-base font-semibold">Task Priority Distribution</CardTitle>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={tasks?.byPriority || []}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
                <XAxis
                  dataKey="priority"
                  stroke="var(--muted-foreground)"
                  tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
                />
                <YAxis
                  stroke="var(--muted-foreground)"
                  tick={{ fill: 'var(--muted-foreground)', fontSize: 12 }}
                />
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} />
                <Bar dataKey="count" fill="#4f46e5" name="Tasks" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Team Overview (Admin/Manager view) */}
      {(currentUser.role === 'Super Admin' || currentUser.role === 'Admin') && (
        <div className="grid gap-3 sm:gap-6 grid-cols-1 sm:grid-cols-3">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm">Total Employees</CardTitle>
              <Users className="h-4 w-4 text-blue-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{employees?.total || 0}</div>
              <p className="text-xs text-gray-500">
                {employees?.active || 0} active
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm">Present Today</CardTitle>
              <Calendar className="h-4 w-4 text-green-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{employees?.presentToday || 0}</div>
              <p className="text-xs text-gray-500">
                Attendance marked
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm">Tasks Created Today</CardTitle>
              <TrendingUp className="h-4 w-4 text-purple-600" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{tasks?.createdToday || 0}</div>
              <p className="text-xs text-gray-500">
                {tasks?.createdThisWeek || 0} this week
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      {/* Quick Actions */}
      <Card>
        <CardHeader>
          <CardTitle>Quick Actions</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid gap-2.5 sm:gap-4 grid-cols-1 md:grid-cols-4">
            <Button
              variant="outline"
              className="flex items-center justify-start"
              onClick={() => onNavigate('tasks')}
            >
              <FolderKanban className="mr-2 h-4 w-4" />
              View All Tasks
            </Button>
            <Button
              variant="outline"
              className="flex items-center justify-start"
              onClick={() => onNavigate('attendance')}
            >
              <Calendar className="mr-2 h-4 w-4" />
              Check Attendance
            </Button>
            <Button
              variant="outline"
              className="flex items-center justify-start"
              onClick={() => onNavigate('timetracking')}
            >
              <Clock className="mr-2 h-4 w-4" />
              Track Time
            </Button>
            {(currentUser.role === 'Super Admin' || currentUser.role === 'Admin') && (
              <Button
                variant="outline"
                className="flex items-center justify-start"
                onClick={() => onNavigate('users')}
              >
                <Users className="mr-2 h-4 w-4" />
                Manage Users
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
