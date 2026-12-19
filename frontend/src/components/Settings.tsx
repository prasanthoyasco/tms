import { useEffect, useState, useCallback } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Switch } from "./ui/switch";
import { Separator } from "./ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import { User, Bell, Lock, Palette, Shield, Monitor, Compass, RotateCcw } from "lucide-react";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { triggerGuidedTour, resetGuidedTour } from "./onboarding/OnboardingTour";
import type { User as UserType } from "../types";
import {
  changePasswordApi,
  getUserPreferencesApi,
  updateUserPreferencesApi,
  updateMyProfileApi,
  getActiveSessionsApi,
  revokeSessionApi,
  setupTwoFactorApi,
  verifyTwoFactorSetupApi,
  disableTwoFactorApi,
  type ActiveSession,
} from "./service/auth";

interface SettingsProps {
  currentUser: UserType;
  onUserUpdated?: (user: UserType) => void;
}

const DEFAULT_PREFS = {
  emailNotifications: true,
  taskNotifications: true,
  mentionNotifications: true,
  attendanceReminders: true,
  dailyDigest: "morning" as "off" | "morning" | "evening",
  language: "en",
  timezone: "Asia/Kolkata",
  dateFormat: "dmy",
  timeFormat: "12",
  theme: "light",
  defaultView: "board",
};

export function Settings({ currentUser, onUserUpdated }: SettingsProps) {
  const storageKey = `tms_prefs_${currentUser.id}`;
  const { setTheme } = useTheme();

  // Editable Profile State (Phase 8.2)
  const [profileUsername, setProfileUsername] = useState(
    currentUser.username || currentUser.name || ""
  );
  const [profilePhone, setProfilePhone] = useState(currentUser.phone || "");
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileMessage, setProfileMessage] = useState<string | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);

  // Preferences State (Phase 5.2)
  const [prefs, setPrefs] = useState(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      return saved ? { ...DEFAULT_PREFS, ...JSON.parse(saved) } : DEFAULT_PREFS;
    } catch {
      return DEFAULT_PREFS;
    }
  });
  const [prefsMessage, setPrefsMessage] = useState<string | null>(null);

  // Password State
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordLoading, setPasswordLoading] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  // Active Sessions State (Phase 8.2)
  const [sessions, setSessions] = useState<ActiveSession[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(false);

  // Optional 2FA State (Phase 8.2 - Admin / Super Admin)
  const isAdmin =
    currentUser.role === "Admin" || currentUser.role === "Super Admin";
  const [totpEnabled, setTotpEnabled] = useState(Boolean(currentUser.totp_enabled));
  const [totpSetup, setTotpSetup] = useState<{
    secret: string;
    otpauthUrl: string;
  } | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [totpBusy, setTotpBusy] = useState(false);
  const [totpMessage, setTotpMessage] = useState<string | null>(null);
  const [totpError, setTotpError] = useState<string | null>(null);

  useEffect(() => {
    if (!prefsMessage) return;
    const t = setTimeout(() => setPrefsMessage(null), 3000);
    return () => clearTimeout(t);
  }, [prefsMessage]);

  const loadSessions = useCallback(async () => {
    try {
      setSessionsLoading(true);
      const list = await getActiveSessionsApi();
      setSessions(Array.isArray(list) ? list : []);
    } catch {
      setSessions([]);
    } finally {
      setSessionsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    getUserPreferencesApi()
      .then((serverPrefs) => {
        if (!active || !serverPrefs) return;
        const extra = (serverPrefs.preferences_json || {}) as Record<string, string>;
        const merged = {
          ...DEFAULT_PREFS,
          emailNotifications:
            serverPrefs.email_notifications ?? DEFAULT_PREFS.emailNotifications,
          taskNotifications:
            serverPrefs.task_notifications ?? DEFAULT_PREFS.taskNotifications,
          mentionNotifications:
            serverPrefs.mention_notifications ?? DEFAULT_PREFS.mentionNotifications,
          attendanceReminders:
            serverPrefs.attendance_reminders ?? DEFAULT_PREFS.attendanceReminders,
          dailyDigest: (serverPrefs.daily_digest || DEFAULT_PREFS.dailyDigest) as
            | "off"
            | "morning"
            | "evening",
          timezone: serverPrefs.timezone || DEFAULT_PREFS.timezone,
          language: extra.language || DEFAULT_PREFS.language,
          dateFormat: extra.dateFormat || DEFAULT_PREFS.dateFormat,
          timeFormat: extra.timeFormat || DEFAULT_PREFS.timeFormat,
          theme: extra.theme || DEFAULT_PREFS.theme,
          defaultView: extra.defaultView || DEFAULT_PREFS.defaultView,
        };
        setPrefs(merged);
        if (merged.theme) {
          setTheme(merged.theme);
        }
        localStorage.setItem(storageKey, JSON.stringify(merged));
      })
      .catch(() => {});

    loadSessions();
    return () => {
      active = false;
    };
  }, [storageKey, loadSessions]);

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError(null);
    setProfileMessage(null);
    setProfileSaving(true);
    try {
      const updated = await updateMyProfileApi({
        username: profileUsername.trim() || undefined,
        phone: profilePhone.trim() || undefined,
      });
      onUserUpdated?.({ ...currentUser, ...updated });
      setProfileMessage("Profile updated successfully.");
    } catch (err: any) {
      setProfileError(
        err?.response?.data?.message || err?.message || "Failed to update profile"
      );
    } finally {
      setProfileSaving(false);
    }
  };

  const savePreferences = async () => {
    try {
      await updateUserPreferencesApi({
        email_notifications: prefs.emailNotifications,
        task_notifications: prefs.taskNotifications,
        mention_notifications: prefs.mentionNotifications,
        attendance_reminders: prefs.attendanceReminders,
        daily_digest: prefs.dailyDigest,
        timezone: prefs.timezone,
        preferences_json: {
          language: prefs.language,
          dateFormat: prefs.dateFormat,
          timeFormat: prefs.timeFormat,
          theme: prefs.theme,
          defaultView: prefs.defaultView,
        },
      });
      localStorage.setItem(storageKey, JSON.stringify(prefs));
      setTheme(prefs.theme || "system");
      setPrefsMessage("Preferences saved to your account.");
      toast.success("Preferences saved to your account.");
    } catch {
      localStorage.setItem(storageKey, JSON.stringify(prefs));
      setTheme(prefs.theme || "system");
      setPrefsMessage("Saved locally (failed to sync with server).");
      toast.info("Preferences saved locally.");
    }
  };

  const resetPreferences = async () => {
    setPrefs(DEFAULT_PREFS);
    setTheme(DEFAULT_PREFS.theme);
    localStorage.setItem(storageKey, JSON.stringify(DEFAULT_PREFS));
    try {
      await updateUserPreferencesApi({
        email_notifications: DEFAULT_PREFS.emailNotifications,
        task_notifications: DEFAULT_PREFS.taskNotifications,
        mention_notifications: DEFAULT_PREFS.mentionNotifications,
        attendance_reminders: DEFAULT_PREFS.attendanceReminders,
        daily_digest: DEFAULT_PREFS.dailyDigest,
        timezone: DEFAULT_PREFS.timezone,
        preferences_json: {
          language: DEFAULT_PREFS.language,
          dateFormat: DEFAULT_PREFS.dateFormat,
          timeFormat: DEFAULT_PREFS.timeFormat,
          theme: DEFAULT_PREFS.theme,
          defaultView: DEFAULT_PREFS.defaultView,
        },
      });
    } catch {
      // ignore
    }
    setPrefsMessage("Preferences reset to defaults.");
  };

  const handlePasswordUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordError(null);
    setPasswordSuccess(null);

    if (!oldPassword || !newPassword) {
      setPasswordError("Please fill in your current and new passwords.");
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError("New password must be at least 8 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("New passwords do not match.");
      return;
    }

    try {
      setPasswordLoading(true);
      await changePasswordApi(oldPassword, newPassword);
      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordSuccess("Password updated successfully.");
    } catch (err: unknown) {
      const msg =
        (
          err as {
            response?: { data?: { error?: string; message?: string } };
            message?: string;
          }
        )?.response?.data?.message ||
        (err as { response?: { data?: { error?: string } } })?.response?.data
          ?.error ||
        (err as Error)?.message ||
        "Failed to update password";
      setPasswordError(msg);
    } finally {
      setPasswordLoading(false);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    try {
      await revokeSessionApi(sessionId);
      await loadSessions();
      toast.success("Session revoked");
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to revoke session");
    }
  };

  const handleStart2faSetup = async () => {
    setTotpError(null);
    setTotpMessage(null);
    setTotpBusy(true);
    try {
      const res = await setupTwoFactorApi();
      setTotpSetup(res);
    } catch (err: any) {
      setTotpError(err?.response?.data?.message || "Failed to initialize 2FA");
    } finally {
      setTotpBusy(false);
    }
  };

  const handleConfirm2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    setTotpError(null);
    setTotpMessage(null);
    setTotpBusy(true);
    try {
      await verifyTwoFactorSetupApi(totpCode);
      setTotpEnabled(true);
      setTotpSetup(null);
      setTotpCode("");
      onUserUpdated?.({ ...currentUser, totp_enabled: true });
      setTotpMessage("Two-factor authentication is now enabled.");
    } catch (err: any) {
      setTotpError(err?.response?.data?.message || "Invalid 6-digit code");
    } finally {
      setTotpBusy(false);
    }
  };

  const handleDisable2fa = async (e: React.FormEvent) => {
    e.preventDefault();
    setTotpError(null);
    setTotpMessage(null);
    setTotpBusy(true);
    try {
      await disableTwoFactorApi(totpCode);
      setTotpEnabled(false);
      setTotpCode("");
      onUserUpdated?.({ ...currentUser, totp_enabled: false });
      setTotpMessage("Two-factor authentication has been disabled.");
    } catch (err: any) {
      setTotpError(err?.response?.data?.message || "Invalid 6-digit code");
    } finally {
      setTotpBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1>Settings</h1>
        <p className="text-gray-500">Manage your account, sessions, and preferences</p>
      </div>

      {prefsMessage && (
        <div className="rounded-md bg-green-50 border border-green-200 px-4 py-2 text-sm text-green-700">
          {prefsMessage}
        </div>
      )}

      <Tabs defaultValue="profile" className="space-y-6">
        <TabsList data-tour="settings-tabs" className="grid grid-cols-2 sm:inline-flex w-full sm:w-auto h-auto gap-1">
          <TabsTrigger value="profile" className="text-xs sm:text-sm py-1.5">
            <User className="mr-1.5 sm:mr-2 h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
            Profile
          </TabsTrigger>
          <TabsTrigger value="notifications" className="text-xs sm:text-sm py-1.5">
            <Bell className="mr-1.5 sm:mr-2 h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
            Notifications
          </TabsTrigger>
          <TabsTrigger value="security" className="text-xs sm:text-sm py-1.5">
            <Lock className="mr-1.5 sm:mr-2 h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
            Security
          </TabsTrigger>
          <TabsTrigger value="preferences" className="text-xs sm:text-sm py-1.5">
            <Palette className="mr-1.5 sm:mr-2 h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
            Preferences
          </TabsTrigger>
        </TabsList>

        <TabsContent value="profile">
          <Card>
            <CardHeader>
              <CardTitle>Profile Information</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleProfileSave} className="space-y-4">
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="name">Username</Label>
                    <Input
                      id="name"
                      value={profileUsername}
                      onChange={(e) => setProfileUsername(e.target.value)}
                      minLength={3}
                      maxLength={50}
                      required
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="email">Email</Label>
                    <Input
                      id="email"
                      type="email"
                      value={currentUser.email}
                      disabled
                    />
                  </div>
                </div>
                <div className="grid gap-4 md:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="department">Department</Label>
                    <Input
                      id="department"
                      value={currentUser.department || "—"}
                      disabled
                    />
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="role">Role</Label>
                    <Input id="role" value={currentUser.role} disabled />
                  </div>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="phone">Phone Number (10 digits)</Label>
                  <Input
                    id="phone"
                    type="tel"
                    placeholder="9876543210"
                    value={profilePhone}
                    onChange={(e) => setProfilePhone(e.target.value)}
                  />
                </div>
                {profileError && (
                  <p className="text-sm text-red-600">{profileError}</p>
                )}
                {profileMessage && (
                  <p className="text-sm text-green-600">{profileMessage}</p>
                )}
                <div className="flex justify-end">
                  <Button type="submit" disabled={profileSaving}>
                    {profileSaving ? "Saving..." : "Save Profile"}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card data-tour="settings-tour-card" className="mt-6">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Compass className="h-4 w-4 text-primary" />
                Guided Interface Tour
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="text-sm font-medium text-foreground">
                  Interactive Workspace Walkthrough
                </p>
                <p className="text-xs text-muted-foreground">
                  Launch the guided tour anytime or re-enable first-visit page tips for Tasks and Projects.
                </p>
              </div>
              <div className="flex flex-wrap gap-2 shrink-0">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => resetGuidedTour(false)}
                >
                  <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                  Enable Page Tips
                </Button>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => triggerGuidedTour("dashboard")}
                >
                  <Compass className="mr-1.5 h-3.5 w-3.5" />
                  Start Tour
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="notifications">
          <Card>
            <CardHeader>
              <CardTitle>Notification Preferences</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <Label>Email Notifications</Label>
                  <p className="text-sm text-gray-500">
                    Receive email updates about your activity
                  </p>
                </div>
                <Switch
                  checked={prefs.emailNotifications}
                  onCheckedChange={(v) =>
                    setPrefs((p: typeof DEFAULT_PREFS) => ({
                      ...p,
                      emailNotifications: v,
                    }))
                  }
                />
              </div>
              <Separator />
              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <Label>Task Assignments</Label>
                  <p className="text-sm text-gray-500">
                    Get notified when you're assigned to a task
                  </p>
                </div>
                <Switch
                  checked={prefs.taskNotifications}
                  onCheckedChange={(v) =>
                    setPrefs((p: typeof DEFAULT_PREFS) => ({
                      ...p,
                      taskNotifications: v,
                    }))
                  }
                />
              </div>
              <Separator />
              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <Label>Mentions</Label>
                  <p className="text-sm text-gray-500">
                    Get notified when someone mentions you with @username
                  </p>
                </div>
                <Switch
                  checked={prefs.mentionNotifications}
                  onCheckedChange={(v) =>
                    setPrefs((p: typeof DEFAULT_PREFS) => ({
                      ...p,
                      mentionNotifications: v,
                    }))
                  }
                />
              </div>
              <Separator />
              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <Label>Attendance Reminders</Label>
                  <p className="text-sm text-gray-500">
                    Daily reminders to check in and check out
                  </p>
                </div>
                <Switch
                  checked={prefs.attendanceReminders}
                  onCheckedChange={(v) =>
                    setPrefs((p: typeof DEFAULT_PREFS) => ({
                      ...p,
                      attendanceReminders: v,
                    }))
                  }
                />
              </div>
              <Separator />
              <div className="space-y-2">
                <Label>Daily Digest</Label>
                <Select
                  value={prefs.dailyDigest}
                  onValueChange={(v) =>
                    setPrefs((p: typeof DEFAULT_PREFS) => ({
                      ...p,
                      dailyDigest: v as "off" | "morning" | "evening",
                    }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="off">Off</SelectItem>
                    <SelectItem value="morning">Morning (9:00 AM)</SelectItem>
                    <SelectItem value="evening">Evening (6:00 PM)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={resetPreferences}>
                  Reset to Default
                </Button>
                <Button onClick={savePreferences}>Save Preferences</Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="security" className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Change Password</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handlePasswordUpdate} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="current-password">Current Password</Label>
                  <Input
                    id="current-password"
                    type="password"
                    value={oldPassword}
                    onChange={(e) => setOldPassword(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="new-password">New Password</Label>
                  <Input
                    id="new-password"
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="confirm-password">Confirm New Password</Label>
                  <Input
                    id="confirm-password"
                    type="password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                  />
                </div>

                {passwordError && (
                  <p className="text-sm text-red-600">{passwordError}</p>
                )}
                {passwordSuccess && (
                  <p className="text-sm text-green-600">{passwordSuccess}</p>
                )}

                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      setOldPassword("");
                      setNewPassword("");
                      setConfirmPassword("");
                      setPasswordError(null);
                      setPasswordSuccess(null);
                    }}
                  >
                    Cancel
                  </Button>
                  <Button type="submit" disabled={passwordLoading}>
                    {passwordLoading ? "Updating..." : "Update Password"}
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          {/* Optional TOTP 2FA for Admin / Super Admin */}
          {isAdmin && (
            <Card>
              <CardHeader>
                <CardTitle className="flex flex-wrap items-center gap-2">
                  <Shield className="h-4 w-4 text-primary shrink-0" />
                  <span>Two-Factor Authentication (TOTP)</span>
                  <Badge variant={totpEnabled ? "default" : "outline"}>
                    {totpEnabled ? "Enabled" : "Disabled"}
                  </Badge>
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                <p className="text-sm text-gray-600">
                  Protect your administrator account with an authenticator app (Google
                  Authenticator, Authy, 1Password).
                </p>

                {!totpEnabled && !totpSetup && (
                  <Button onClick={handleStart2faSetup} disabled={totpBusy}>
                    {totpBusy ? "Initializing..." : "Enable Two-Factor Authentication"}
                  </Button>
                )}

                {totpSetup && (
                  <form onSubmit={handleConfirm2fa} className="space-y-3 rounded-lg border p-4 bg-gray-50">
                    <p className="text-sm font-medium">
                      1. Add this secret key to your authenticator app:
                    </p>
                    <code className="block rounded bg-white border px-3 py-2 text-xs font-mono break-all">
                      {totpSetup.secret}
                    </code>
                    <p className="text-xs text-gray-500 break-all">
                      URI: {totpSetup.otpauthUrl}
                    </p>
                    <div className="space-y-1.5">
                      <Label htmlFor="totp-verify">
                        2. Enter the 6-digit verification code
                      </Label>
                      <div className="flex gap-2">
                        <Input
                          id="totp-verify"
                          placeholder="123456"
                          maxLength={6}
                          value={totpCode}
                          onChange={(e) => setTotpCode(e.target.value)}
                          required
                        />
                        <Button type="submit" disabled={totpBusy}>
                          Verify & Enable
                        </Button>
                      </div>
                    </div>
                  </form>
                )}

                {totpEnabled && (
                  <form onSubmit={handleDisable2fa} className="space-y-2 max-w-sm">
                    <Label htmlFor="totp-disable">
                      Enter a 6-digit code to disable 2FA
                    </Label>
                    <div className="flex gap-2">
                      <Input
                        id="totp-disable"
                        placeholder="123456"
                        maxLength={6}
                        value={totpCode}
                        onChange={(e) => setTotpCode(e.target.value)}
                        required
                      />
                      <Button
                        type="submit"
                        variant="destructive"
                        disabled={totpBusy}
                      >
                        Disable 2FA
                      </Button>
                    </div>
                  </form>
                )}

                {totpError && <p className="text-sm text-red-600">{totpError}</p>}
                {totpMessage && (
                  <p className="text-sm text-green-600">{totpMessage}</p>
                )}
              </CardContent>
            </Card>
          )}

          {/* Active Sessions Panel */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <Monitor className="h-4 w-4" />
                Active Sessions
              </CardTitle>
              <Button variant="outline" size="sm" onClick={loadSessions}>
                Refresh
              </Button>
            </CardHeader>
            <CardContent>
              {sessionsLoading ? (
                <p className="text-sm text-gray-500">Loading sessions...</p>
              ) : sessions.length === 0 ? (
                <p className="text-sm text-gray-500">No active sessions found.</p>
              ) : (
                <div className="space-y-3">
                  {sessions.map((s) => (
                    <div
                      key={s.id}
                      className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 sm:gap-4 rounded-lg border p-3 text-sm"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium truncate max-w-full sm:max-w-md">
                            {s.user_agent || "Unknown Device"}
                          </span>
                          {s.is_current && <Badge>Current Device</Badge>}
                        </div>
                        <p className="text-xs text-gray-500">
                          IP: {s.ip_address || "Unknown"} • Last active:{" "}
                          {new Date(s.updatedAt).toLocaleString()} • Expires:{" "}
                          {new Date(s.expires_at).toLocaleDateString()}
                        </p>
                      </div>
                      {!s.is_current && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleRevokeSession(s.id)}
                        >
                          Revoke
                        </Button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="preferences">
          <Card>
            <CardHeader>
              <CardTitle>Application Preferences</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="language">Language</Label>
                <Select
                  value={prefs.language}
                  onValueChange={(v) =>
                    setPrefs((p: typeof DEFAULT_PREFS) => ({ ...p, language: v }))
                  }
                >
                  <SelectTrigger id="language">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="en">English</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="timezone">Timezone</Label>
                <Select
                  value={prefs.timezone}
                  onValueChange={(v) =>
                    setPrefs((p: typeof DEFAULT_PREFS) => ({ ...p, timezone: v }))
                  }
                >
                  <SelectTrigger id="timezone">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Asia/Kolkata">
                      India Standard Time (Asia/Kolkata)
                    </SelectItem>
                    <SelectItem value="UTC">UTC</SelectItem>
                    <SelectItem value="America/New_York">
                      Eastern Time (America/New_York)
                    </SelectItem>
                    <SelectItem value="America/Los_Angeles">
                      Pacific Time (America/Los_Angeles)
                    </SelectItem>
                    <SelectItem value="Europe/London">
                      London (Europe/London)
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="date-format">Date Format</Label>
                <Select
                  value={prefs.dateFormat}
                  onValueChange={(v) =>
                    setPrefs((p: typeof DEFAULT_PREFS) => ({ ...p, dateFormat: v }))
                  }
                >
                  <SelectTrigger id="date-format">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="dmy">DD/MM/YYYY</SelectItem>
                    <SelectItem value="mdy">MM/DD/YYYY</SelectItem>
                    <SelectItem value="ymd">YYYY-MM-DD</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="time-format">Time Format</Label>
                <Select
                  value={prefs.timeFormat}
                  onValueChange={(v) =>
                    setPrefs((p: typeof DEFAULT_PREFS) => ({ ...p, timeFormat: v }))
                  }
                >
                  <SelectTrigger id="time-format">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="12">12-hour</SelectItem>
                    <SelectItem value="24">24-hour</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Separator />
              <div className="space-y-2">
                <Label htmlFor="appearance-theme">Appearance / Theme</Label>
                <Select
                  value={prefs.theme}
                  onValueChange={(v) => {
                    setPrefs((p: typeof DEFAULT_PREFS) => ({ ...p, theme: v }));
                    setTheme(v);
                  }}
                >
                  <SelectTrigger id="appearance-theme">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="light">Light</SelectItem>
                    <SelectItem value="dark">Dark</SelectItem>
                    <SelectItem value="system">System Default</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="default-view">Default Task View</Label>
                <Select
                  value={prefs.defaultView}
                  onValueChange={(v) =>
                    setPrefs((p: typeof DEFAULT_PREFS) => ({
                      ...p,
                      defaultView: v,
                    }))
                  }
                >
                  <SelectTrigger id="default-view">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="board">Board View</SelectItem>
                    <SelectItem value="list">List View</SelectItem>
                    <SelectItem value="calendar">Timeline View</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => triggerGuidedTour("dashboard")}
                >
                  <Compass className="mr-2 h-4 w-4" />
                  Restart Guided Tour
                </Button>
                <div className="flex gap-2">
                  <Button variant="outline" onClick={resetPreferences}>
                    Reset to Default
                  </Button>
                  <Button onClick={savePreferences}>Save Preferences</Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
