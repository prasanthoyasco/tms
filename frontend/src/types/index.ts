export type UserRole = 'Super Admin' | 'Admin' | 'employee';

export type TaskStatus =
  | 'Not Started'
  | 'In Progress'
  | 'Completed'
  | 'On Hold'
  | 'Cancelled';

export type TaskPriority = 'Low' | 'Medium' | 'High';

export interface User {
  id: string;
  _id?: string;
  username: string;
  name?: string;
  email: string;
  phone?: string;
  role: UserRole;
  department?: string;
  position?: string;
  avatar?: string;
  isActive?: boolean;
  is_active?: boolean;
  totp_enabled?: boolean;
  employee_id?: string | null;
  employee_profile?: {
    id: string;
    name?: string;
    email?: string;
    department?: string;
    position?: string;
  } | null;
  createdAt?: string;
}

export interface AttendanceRecord {
  id: string;
  userId: string;
  userName: string;
  checkIn: string;
  checkOut?: string;
  totalHours?: number;
  status: 'present' | 'absent' | 'pending' | 'manual';
  date: string;
  notes?: string;
}

export interface Task {
  id: string;
  title: string;
  description: string;
  status: TaskStatus;
  priority: TaskPriority;
  assignedTo: string[];
  assignedBy?: string;
  createdAt: string;
  dueDate?: string | null;
  project: string;
  department?: string | null;
  tags: string[];
  subtasks?: Subtask[];
  attachments?: Attachment[];
  comments?: Comment[];
  timeSpent?: number;
  estimatedTime?: number;
  estimated_hours?: number | null;
  total_hours?: number | null;
  timetaken?: string | null;
  assignees?: { id: string; name: string; email: string }[];
  assignee?: { id: string; name: string; email: string } | null;
  created_by_name?: string | null;
  project_id?: string;
  project_obj?: {
    id: string;
    name: string;
    status?: string;
    timetaken?: string;
    total_hours?: number;
    project_lead?: string;
  } | null;
  dependencies?: TaskDependency[];
  recurrence_rule?: RecurrenceRule | null;
}

export interface Subtask {
  id: string;
  task_id?: string;
  title: string;
  completed: boolean;
  is_completed?: boolean;
  sort_order?: number;
  completed_by?: string | null;
  completed_at?: string | null;
}

export interface TaskDependency {
  id: string;
  task_id: string;
  depends_on_task_id: string;
  prerequisite?: {
    id: string;
    title: string;
    status: TaskStatus;
    priority?: TaskPriority;
    due_date_and_time?: string | null;
  } | null;
}

export interface RecurrenceRule {
  frequency: 'daily' | 'weekly' | 'monthly';
  interval: number;
  next_run_at?: string;
  last_run_at?: string;
  end_date?: string | null;
  active?: boolean;
}

export interface TaskTiming {
  id: string;
  task_id: string;
  employee_id?: string | null;
  source?: 'auto' | 'manual';
  notes?: string | null;
  start_time?: string | null;
  end_time?: string | null;
  duration_hours?: number | null;
  createdAt?: string;
  employee?: {
    id: string;
    name: string;
    email: string;
  } | null;
}

export interface Attachment {
  id?: string;
  name: string;
  url: string;
  key?: string;
  type?: string;
  uploadedBy?: string;
  uploadedAt?: string;
}

export interface Comment {
  id: string;
  userId: string;
  userName: string;
  content: string;
  createdAt: string;
  mentions?: string[];
}

export interface TimeEntry {
  id: string;
  taskId: string;
  userId: string;
  startTime: string;
  endTime?: string;
  duration?: number;
  notes?: string;
}

export interface Project {
  id: string;
  name: string;
  department: string;
  status: 'Active' | 'On Hold' | 'Completed';
  startDate: string;
  endDate?: string;
}

export interface Department {
  id: string;
  name: string;
  managerId?: string;
}

// Optional CRM Types (feature-flagged behind VITE_ENABLE_CRM)
export type LeadStatus = 'New' | 'Contacted' | 'Qualified' | 'Proposal' | 'Won' | 'Lost';
export type LeadSource = 'Website' | 'Referral' | 'Cold Call' | 'Email Campaign' | 'Social Media' | 'Trade Show' | 'Partner' | 'Other';
export type DealStage = 'Prospecting' | 'Qualification' | 'Proposal' | 'Negotiation' | 'Closed Won' | 'Closed Lost';

export interface Lead {
  id: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  source: LeadSource;
  status: LeadStatus;
  assignedTo: string;
  assignedBy: string;
  createdAt: string;
  lastContactDate?: string;
  tags: string[];
  notes?: string;
  value?: number;
  industry?: string;
  region?: string;
}

export interface Customer {
  id: string;
  name: string;
  company: string;
  email: string;
  phone: string;
  address?: string;
  industry: string;
  region: string;
  assignedTo: string;
  createdAt: string;
  totalValue: number;
  lastContactDate?: string;
  tags: string[];
  notes: CustomerNote[];
  status: 'Active' | 'Inactive' | 'VIP';
}

export interface CustomerNote {
  id: string;
  userId: string;
  userName: string;
  content: string;
  createdAt: string;
  type: 'call' | 'email' | 'meeting' | 'note';
}

export interface Deal {
  id: string;
  title: string;
  customerId: string;
  customerName: string;
  amount: number;
  expectedCloseDate: string;
  stage: DealStage;
  probability: number;
  assignedTo: string;
  createdAt: string;
  updatedAt: string;
  product?: string;
  campaign?: string;
  notes?: string;
  tags: string[];
}

export interface SalesActivity {
  id: string;
  userId: string;
  userName: string;
  type: 'call' | 'email' | 'meeting' | 'demo';
  leadId?: string;
  customerId?: string;
  dealId?: string;
  date: string;
  duration?: number;
  notes: string;
  outcome?: string;
}
