import { useState } from 'react';
import {
  LayoutDashboard,
  CheckSquare,
  Users,
  Clock,
  BarChart3,
  Calendar,
  Settings,
  FolderKanban,
  UserPlus,
  TrendingUp,
  DollarSign,
  PanelLeftClose,
  PanelLeftOpen,
  Wallet,
  Receipt,
} from 'lucide-react';
import { Button } from './ui/button';
import { Separator } from './ui/separator';
import { Tooltip, TooltipContent, TooltipTrigger } from './ui/tooltip';
import type { UserRole } from '../types';

interface SidebarProps {
  currentPage: string;
  userRole: UserRole;
  userDepartment?: string;
  onNavigate: (page: string) => void;
}

const ENABLE_CRM = import.meta.env.VITE_ENABLE_CRM === 'true';
const COLLAPSE_STORAGE_KEY = 'tms_sidebar_collapsed';

export function SidebarContent({
  currentPage,
  userRole,
  userDepartment = '',
  onNavigate,
  onClose,
  collapsed = false,
}: SidebarProps & { onClose?: () => void; collapsed?: boolean }) {
  const operationsItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['Super Admin', 'Admin', 'employee'], departments: ['all'] },
    { id: 'tasks', label: 'Tasks', icon: CheckSquare, roles: ['Super Admin', 'Admin', 'employee'], departments: ['all'] },
    { id: 'projects', label: 'Projects', icon: FolderKanban, roles: ['Super Admin', 'Admin', 'employee'], departments: ['all'] },
    { id: 'attendance', label: 'Attendance', icon: Clock, roles: ['Super Admin', 'Admin', 'employee'], departments: ['all'] },
    { id: 'timetracking', label: 'Time Tracking', icon: Calendar, roles: ['Super Admin', 'Admin', 'employee'], departments: ['all'] },
    { id: 'payroll', label: 'Payroll', icon: Wallet, roles: ['Super Admin', 'Admin'], departments: ['all'] },
    { id: 'my-payslips', label: 'My Payslips', icon: Receipt, roles: ['Super Admin', 'Admin', 'employee'], departments: ['all'] },
    { id: 'reports', label: 'Reports', icon: BarChart3, roles: ['Super Admin', 'Admin'], departments: ['all'] },
    { id: 'users', label: 'User Management', icon: Users, roles: ['Super Admin', 'Admin'], departments: ['all'] },
  ];

  const crmItems = ENABLE_CRM
    ? [
        { id: 'sales-dashboard', label: 'Sales Dashboard', icon: TrendingUp, roles: ['Super Admin', 'Admin', 'employee'], departments: ['Sales', 'Management'] },
        { id: 'leads', label: 'Leads', icon: UserPlus, roles: ['Super Admin', 'Admin', 'employee'], departments: ['Sales', 'Management'] },
        { id: 'pipeline', label: 'Pipeline', icon: DollarSign, roles: ['Super Admin', 'Admin', 'employee'], departments: ['Sales', 'Management'] },
        { id: 'customers', label: 'Customers', icon: Users, roles: ['Super Admin', 'Admin', 'employee'], departments: ['Sales', 'Management'] },
        { id: 'crm-reports', label: 'CRM Reports', icon: BarChart3, roles: ['Super Admin', 'Admin'], departments: ['Sales', 'Management'] },
      ]
    : [];

  const filterItems = (items: typeof operationsItems) =>
    items.filter((item) => {
      const hasRole = item.roles.includes(userRole);
      const hasDepartment =
        item.departments.includes('all') ||
        item.departments.includes(userDepartment) ||
        userRole === 'Super Admin' ||
        userRole === 'Admin';
      return hasRole && hasDepartment;
    });

  const visibleOperationsItems = filterItems(operationsItems);
  const visibleCRMItems = filterItems(crmItems);

  const isActiveItem = (id: string) => {
    if (id === 'dashboard' && (currentPage === 'dashboard' || currentPage === 'employee-dashboard')) {
      return true;
    }
    if (id === 'settings' && (currentPage === 'settings' || currentPage === 'profile')) {
      return true;
    }
    return currentPage === id;
  };

  const renderNavButton = (item: { id: string; label: string; icon: typeof LayoutDashboard }) => {
    const Icon = item.icon;
    const active = isActiveItem(item.id);
    const button = (
      <Button
        key={item.id}
        variant="ghost"
        aria-current={active ? 'page' : undefined}
        className={`w-full transition-colors ${
          collapsed ? 'justify-center px-0 h-10' : 'justify-start px-3 h-9'
        } ${
          active
            ? 'bg-primary/10 text-primary font-semibold hover:bg-primary/15 hover:text-primary'
            : 'text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground font-medium'
        }`}
        onClick={() => {
          onNavigate(item.id);
          onClose?.();
        }}
      >
        <Icon className={`h-4 w-4 shrink-0 ${collapsed ? '' : 'mr-2.5'}`} />
        {!collapsed && <span className="truncate">{item.label}</span>}
      </Button>
    );

    if (!collapsed) return button;

    return (
      <Tooltip key={item.id}>
        <TooltipTrigger asChild>{button}</TooltipTrigger>
        <TooltipContent side="right" sideOffset={8}>
          {item.label}
        </TooltipContent>
      </Tooltip>
    );
  };

  return (
    <div className="flex flex-col flex-1 min-h-0">
      <nav className={`flex flex-col gap-1 flex-1 overflow-y-auto ${collapsed ? 'p-2' : 'p-3'}`}>
        {visibleOperationsItems.length > 0 && (
          <>
            {!collapsed && (
              <p className="mb-1.5 mt-1 px-3 text-[11px] font-semibold tracking-wider uppercase text-muted-foreground">
                Operations
              </p>
            )}
            {visibleOperationsItems.map(renderNavButton)}
          </>
        )}

        {visibleCRMItems.length > 0 && (
          <>
            <Separator className="my-2.5" />
            {!collapsed && (
              <p className="mb-1.5 px-3 text-[11px] font-semibold tracking-wider uppercase text-muted-foreground">
                Sales CRM
              </p>
            )}
            {visibleCRMItems.map(renderNavButton)}
          </>
        )}
      </nav>

      {/* Pinned Bottom Footer: Settings (in place of old Collapse button) */}
      <div className={`border-t border-sidebar-border ${collapsed ? 'p-2' : 'p-3'}`}>
        {renderNavButton({ id: 'settings', label: 'Settings', icon: Settings })}
      </div>
    </div>
  );
}

export function Sidebar(props: SidebarProps) {
  const [collapsed, setCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(COLLAPSE_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const toggleCollapsed = () => {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(COLLAPSE_STORAGE_KEY, String(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  return (
    <aside
      data-tour="sidebar-nav"
      className={`border-r border-sidebar-border bg-sidebar text-sidebar-foreground hidden md:flex flex-col shrink-0 h-screen transition-[width] duration-200 ease-in-out ${
        collapsed ? 'w-[68px]' : 'w-60'
      }`}
    >
      {/* Top Brand Header with ChatGPT-style Logo Hover Collapse/Expand */}
      <div
        className={`h-14 shrink-0 border-b border-sidebar-border flex items-center ${
          collapsed ? 'justify-center px-2' : 'justify-between px-3'
        }`}
      >
        {collapsed ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <button
                type="button"
                onClick={toggleCollapsed}
                aria-label="Open sidebar"
                className="group/logo relative flex h-10 w-10 items-center justify-center rounded-xl hover:bg-primary/10 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <img
                  src="/Dark_Logo.png"
                  alt="Atelier Logo"
                  className="h-6 w-6 object-contain dark:invert transition-opacity duration-150 group-hover/logo:opacity-0"
                />
                <PanelLeftOpen className="h-4 w-4 text-primary absolute opacity-0 transition-opacity duration-150 group-hover/logo:opacity-100" />
              </button>
            </TooltipTrigger>
            <TooltipContent side="right" sideOffset={8}>
              Open sidebar
            </TooltipContent>
          </Tooltip>
        ) : (
          <>
            <button
              type="button"
              onClick={() => props.onNavigate('dashboard')}
              className="flex items-center gap-2.5 min-w-0 text-left rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 dark:bg-primary/20 border border-primary/15">
                <img src="/Dark_Logo.png" alt="Atelier Logo" className="h-5 w-5 object-contain dark:invert" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold tracking-tight text-foreground leading-tight truncate">
                  Atelier
                </p>
                <p className="text-[10px] text-muted-foreground leading-tight truncate">
                  Task Management
                </p>
              </div>
            </button>

            <Tooltip>
              <TooltipTrigger asChild>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={toggleCollapsed}
                  aria-label="Close sidebar"
                  className="h-8 w-8 shrink-0 text-muted-foreground hover:text-foreground"
                >
                  <PanelLeftClose className="h-4 w-4" />
                </Button>
              </TooltipTrigger>
              <TooltipContent side="right" sideOffset={8}>
                Close sidebar
              </TooltipContent>
            </Tooltip>
          </>
        )}
      </div>

      <SidebarContent {...props} collapsed={collapsed} />
    </aside>
  );
}
