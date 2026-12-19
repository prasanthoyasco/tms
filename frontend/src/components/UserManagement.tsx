import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Card, CardContent, CardHeader, CardTitle } from './ui/card';
import { Badge } from './ui/badge';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Label } from './ui/label';
import {
  Table, TableBody, TableCell,
  TableHead, TableHeader, TableRow,
} from './ui/table';
import { Eye, EyeOff, RefreshCw } from "lucide-react";
import {
  Select, SelectContent, SelectItem,
  SelectTrigger, SelectValue
} from './ui/select';
import {
  Dialog, DialogContent, DialogDescription,
  DialogHeader, DialogTitle, DialogTrigger
} from './ui/dialog';

import { Plus, Search, Edit, Trash2, UserX, UserCheck } from 'lucide-react';

import type { User, UserRole, Department } from '../types';
import {
  getUsersApi,
  createUserApi,
  updateUserApi,
  deleteUserApi,
} from "./service/auth";
import { toast } from "sonner";
import { ConfirmDialog } from "./common/ConfirmDialog";
import { PageHeader } from "./common/PageHeader";

/* ---------------- Helper: Generate Password ---------------- */
const generatePassword = (length = 12) => {
  const chars =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*()_+[]{}<>?";
  let password = "";
  for (let i = 0; i < length; i++) {
    password += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return password;
};

/* ---------------- UserForm Component ---------------- */
interface UserFormProps {
  user?: User;
  onClose: () => void;
  departments: Department[];
  currentUser: User;
  onSuccess: () => void;
}

function UserForm({ user, onClose, departments, currentUser, onSuccess }: UserFormProps) {
  // Use controlled state for all fields
  const [username, setUsername] = useState(user?.username || '');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [role, setRole] = useState<UserRole>(user?.role || 'employee');
  const [department, setDepartment] = useState(user?.department || '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  // Generate a random password if creating a new user and password is empty
  const handleGeneratePassword = () => {
    setPassword(generatePassword());
  };

  const handleSubmit = async () => {
    setLoading(true);
    try {
      const formData = {
        username,
        email,
        phone,
        role,
        department,
        password: !user ? password : undefined, // Only send password if creating new user
      };

      if (user) {
        // Use user.id (or fallback to _id if necessary, to prevent 'undefined')
        const userId = user.id || user._id;
        if (!userId) {
          toast.error("Error: User ID is missing");
          return;
        }
        await updateUserApi(userId, formData);
        toast.success("User updated successfully");
      } else {
        await createUserApi(formData);
        toast.success("User created successfully");
      }

      onSuccess();
      onClose();
    } catch (error: any) {
      console.error("Failed to save user", error);
      toast.error("Failed to save user: " + (error.response?.data?.message || error.message));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="space-y-2">
        <Label>Full Name</Label>
        <Input
          id="name"
          placeholder="John Doe"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
        />
      </div>

      <div className="space-y-2">
        <Label>Email</Label>
        <Input
          id="email"
          type="email"
          placeholder="user@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
      </div>

      <div className="space-y-2">
        <Label>Phone</Label>
        <Input
          id="phone"
          type="tel"
          placeholder="83456 87890"
          value={phone}
          onChange={(e) => setPhone(e.target.value)}
        />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="space-y-2">
          <Label>Role</Label>
          <Select value={role} onValueChange={(value) => setRole(value as UserRole)}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              {currentUser.role === 'Super Admin' && <SelectItem value="Super Admin">Super Admin</SelectItem>}
              <SelectItem value="Admin">Admin</SelectItem>
              <SelectItem value="Manager">Manager</SelectItem>
              <SelectItem value="employee">Employee</SelectItem>
              <SelectItem value="Client">Client</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-2">
          <Label>Department</Label>
          <Select value={department} onValueChange={setDepartment}>
            <SelectTrigger><SelectValue placeholder="Select department" /></SelectTrigger>
            <SelectContent>
              {departments.map((d) => <SelectItem key={d.id} value={d.name}>{d.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
      </div>

      {!user && (
        <div className="space-y-2">
          <Label>Initial Password</Label>

          <div className="relative">
            <Input
              id="password"
              type={showPassword ? "text" : "password"}
              placeholder="Enter password"
              className="pr-20" // space for icons
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />

            <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-1">
              <button
                type="button"
                onClick={handleGeneratePassword}
                className="text-gray-500 hover:text-black outline-none p-1"
                title="Generate Password"
              >
                <RefreshCw size={16} />
              </button>
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                className="text-gray-500 hover:text-black outline-none p-1"
                title={showPassword ? "Hide Password" : "Show Password"}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>
        </div>
      )}

      <div className="flex justify-end gap-2 pt-2">
        <Button variant="outline" onClick={onClose} disabled={loading}>Cancel</Button>

        <Button onClick={handleSubmit} disabled={loading}>
          {loading ? "Saving..." : (user ? "Update User" : "Create User")}
        </Button>
      </div>
    </div>
  );
}

/* ---------------- UserManagement Component ---------------- */

const DEFAULT_DEPARTMENTS: Department[] = [
  { id: 'HR', name: 'HR' },
  { id: 'Finance', name: 'Finance' },
  { id: 'IT', name: 'IT' },
  { id: 'Operations', name: 'Operations' },
  { id: 'Marketing', name: 'Marketing' },
  { id: 'Sales', name: 'Sales' },
];

export function UserManagement({ departments = DEFAULT_DEPARTMENTS, currentUser }: { departments?: Department[], currentUser: User }) {
  const queryClient = useQueryClient();
  const { data: users = [] } = useQuery({
    queryKey: ['users'],
    queryFn: () => getUsersApi(),
    staleTime: 30_000,
  });

  const [searchTerm, setSearchTerm] = useState('');
  const [roleFilter, setRoleFilter] = useState<UserRole | 'All'>('All');
  const [departmentFilter, setDepartmentFilter] = useState('All');
  const [isCreateDialogOpen, setIsCreateDialogOpen] = useState(false);
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [userToDelete, setUserToDelete] = useState<string | null>(null);
  const [deletingUser, setDeletingUser] = useState(false);

  async function fetchUsers() {
    await queryClient.invalidateQueries({ queryKey: ['users'] });
  }


  /* ---------------- API Actions ---------------- */
  async function confirmDeleteUser() {
    if (!userToDelete) return;
    setDeletingUser(true);
    try {
      await deleteUserApi(userToDelete);
      toast.success("User deleted");
      setUserToDelete(null);
      fetchUsers();
    } catch (err: any) {
      console.error("Failed to delete user", err);
      toast.error(err?.response?.data?.message || "Failed to delete user");
    } finally {
      setDeletingUser(false);
    }
  }

  /* ---------------- Filters & Stats ---------------- */
  const filteredUsers = users.filter(u => {
    const s = searchTerm.toLowerCase();
    return (
      (u.username.toLowerCase().includes(s) ||
        u.email.toLowerCase().includes(s)) &&
      (roleFilter === 'All' || u.role === roleFilter) &&
      (departmentFilter === 'All' || u.department === departmentFilter)
    );
  });

  const activeUsers = filteredUsers.filter(u => u.isActive).length;


  return (
    <div className="space-y-6">

      {/* ---------------- Header ---------------- */}
      <PageHeader
        title="User Management"
        description="Manage workspace users, roles, and department access"
        actions={
          <Dialog open={isCreateDialogOpen} onOpenChange={setIsCreateDialogOpen}>
            <DialogTrigger asChild>
              <Button><Plus className="mr-2 h-4 w-4" />Add User</Button>
            </DialogTrigger>

            <DialogContent>
              <DialogHeader>
                <DialogTitle>Create New User</DialogTitle>
                <DialogDescription>Add a new user to the system.</DialogDescription>
              </DialogHeader>

              <UserForm
                onClose={() => setIsCreateDialogOpen(false)}
                departments={departments}
                currentUser={currentUser}
                onSuccess={fetchUsers}
              />
            </DialogContent>
          </Dialog>
        }
      />

      {/* ---------------- Stats Cards ---------------- */}
      <div data-tour="users-stats" className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Card className="border-border bg-card shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Total Users</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums text-foreground">{users.length}</div>
            <p className="text-xs text-muted-foreground mt-1">{activeUsers} active</p>
          </CardContent>
        </Card>
        <Card className="border-border bg-card shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Admins</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums text-foreground">
              {users.filter(u => ["Super Admin", "Admin"].includes(u.role)).length}
            </div>
          </CardContent>
        </Card>
        <Card className="border-border bg-card shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Employees</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums text-foreground">
              {users.filter(u => u.role === "employee").length}
            </div>
          </CardContent>
        </Card>
        <Card className="border-border bg-card shadow-sm">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">Departments</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold tabular-nums text-foreground">
              {new Set(users.map(u => u.department).filter(Boolean)).size}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ---------------- Filters ---------------- */}
      <Card data-tour="users-filters" className="border-border bg-card">
        <CardContent className="p-4">
          <div className="grid gap-3 md:grid-cols-3">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground h-4 w-4" />
              <Input
                className="pl-9"
                placeholder="Search users..."
                value={searchTerm}
                onChange={e => setSearchTerm(e.target.value)}
              />
            </div>

            <Select value={roleFilter} onValueChange={(v: any) => setRoleFilter(v)}>
              <SelectTrigger><SelectValue placeholder="Role" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All Roles</SelectItem>
                <SelectItem value="Super Admin">Super Admin</SelectItem>
                <SelectItem value="Admin">Admin</SelectItem>
                <SelectItem value="employee">Employee</SelectItem>
              </SelectContent>
            </Select>

            <Select value={departmentFilter} onValueChange={setDepartmentFilter}>
              <SelectTrigger><SelectValue placeholder="Department" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All Departments</SelectItem>
                {departments.map(d => <SelectItem key={d.id} value={d.name}>{d.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* ---------------- Users Table (Desktop) + Cards (Mobile) ---------------- */}
      <Card data-tour="users-list" className="border-border bg-card">
        <CardHeader><CardTitle className="text-base font-semibold">Users ({filteredUsers.length})</CardTitle></CardHeader>
        <CardContent>
          {/* Mobile Card Fallback */}
          <div className="space-y-3 md:hidden">
            {filteredUsers.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No users found</p>
            ) : (
              filteredUsers.map(user => (
                <div
                  key={user.id || user._id}
                  className="rounded-xl border border-border bg-muted/25 p-3.5 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-foreground truncate">{user.username}</p>
                      <p className="text-xs text-muted-foreground truncate">{user.email}</p>
                    </div>
                    <Badge variant="secondary" className="shrink-0">{user.role}</Badge>
                  </div>
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>{user.department || "No department"}</span>
                    <span className="inline-flex items-center gap-1">
                      {user.isActive ? (
                        <><UserCheck className="h-3.5 w-3.5 text-emerald-500" /> Active</>
                      ) : (
                        <><UserX className="h-3.5 w-3.5 text-destructive" /> Inactive</>
                      )}
                    </span>
                  </div>
                  <div className="flex justify-end gap-2 border-t border-border/60 pt-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => { setSelectedUser(user); setIsEditDialogOpen(true); }}
                    >
                      <Edit className="mr-1.5 h-3.5 w-3.5" /> Edit
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive hover:text-destructive"
                      onClick={() => setUserToDelete(user.id || user._id || null)}
                    >
                      <Trash2 className="mr-1.5 h-3.5 w-3.5" /> Delete
                    </Button>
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
                  <TableHead>Name</TableHead><TableHead>Email</TableHead>
                  <TableHead>Role</TableHead><TableHead>Department</TableHead>
                  <TableHead>Status</TableHead><TableHead>Created</TableHead>
                  <TableHead>Actions</TableHead>
                </TableRow>
              </TableHeader>

              <TableBody>
                {filteredUsers.length === 0 && (
                  <TableRow><TableCell colSpan={7} className="text-center text-muted-foreground py-8">No Users Found</TableCell></TableRow>
                )}

                {filteredUsers.map(user => (
                  <TableRow key={user.id || user._id}>
                    <TableCell className="font-medium">{user.username}</TableCell>
                    <TableCell className="text-muted-foreground">{user.email}</TableCell>
                    <TableCell><Badge variant="secondary">{user.role}</Badge></TableCell>
                    <TableCell>{user.department || "—"}</TableCell>
                    <TableCell>{user.isActive ? <UserCheck className="h-4 w-4 text-emerald-500" /> : <UserX className="h-4 w-4 text-destructive" />}</TableCell>
                    <TableCell className="tabular-nums text-muted-foreground">{user.createdAt ? new Date(user.createdAt).toLocaleDateString() : "—"}</TableCell>

                    <TableCell className="flex gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        aria-label={`Edit ${user.username}`}
                        onClick={() => { setSelectedUser(user); setIsEditDialogOpen(true); }}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>

                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        aria-label={`Delete ${user.username}`}
                        onClick={() => setUserToDelete(user.id || user._id || null)}
                      >
                        <Trash2 className="h-4 w-4 text-destructive" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}

              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>


      {/* ---------------- Edit Modal ---------------- */}
      <Dialog open={isEditDialogOpen} onOpenChange={setIsEditDialogOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Edit User</DialogTitle></DialogHeader>
          {selectedUser && (
            <UserForm
              user={selectedUser || undefined}
              onClose={() => setIsEditDialogOpen(false)}
              departments={departments}
              currentUser={currentUser}
              onSuccess={fetchUsers}
            />
          )}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(userToDelete)}
        onOpenChange={(open) => {
          if (!open) setUserToDelete(null);
        }}
        title="Delete User"
        description="Are you sure you want to delete this user? This action cannot be undone."
        confirmLabel="Delete User"
        loading={deletingUser}
        onConfirm={confirmDeleteUser}
      />

    </div >
  );
}
