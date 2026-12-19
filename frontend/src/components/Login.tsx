import { useState } from "react";
import { useTheme } from "next-themes";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "./ui/card";
import { loginApi, forgotPasswordApi, resetPasswordApi } from "./service/auth";
import type { User } from "../types";
import {
  Eye,
  EyeOff,
  Loader2,
  CheckCircle2,
  ShieldCheck,
  Clock,
  FolderKanban,
  Sun,
  Moon,
  AlertCircle,
} from "lucide-react";

interface LoginProps {
  onLogin: (user: User) => void;
}

function getPasswordStrength(password: string): {
  score: number;
  label: string;
  color: string;
} {
  if (!password) return { score: 0, label: "", color: "bg-muted" };
  let score = 0;
  if (password.length >= 8) score++;
  if (/[A-Z]/.test(password)) score++;
  if (/[0-9]/.test(password)) score++;
  if (/[^A-Za-z0-9]/.test(password)) score++;

  if (score <= 1) return { score: 25, label: "Weak", color: "bg-rose-500" };
  if (score === 2) return { score: 50, label: "Fair", color: "bg-amber-500" };
  if (score === 3) return { score: 75, label: "Good", color: "bg-indigo-500" };
  return { score: 100, label: "Strong", color: "bg-emerald-500" };
}

export function Login({ onLogin }: LoginProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [mode, setMode] = useState<"login" | "forgot" | "reset">("login");
  const [otp, setOtp] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [success, setSuccess] = useState("");
  const [requiresTwoFactor, setRequiresTwoFactor] = useState(false);
  const [totpCode, setTotpCode] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const { resolvedTheme, setTheme } = useTheme();

  const strength = getPasswordStrength(newPassword);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setLoading(true);

    try {
      const res = await loginApi(
        email,
        password,
        requiresTwoFactor ? totpCode : undefined
      );

      if (res.requiresTwoFactor) {
        setRequiresTwoFactor(true);
        return;
      }

      localStorage.setItem("accessToken", res.token);
      localStorage.setItem("refreshToken", res.refreshToken);
      localStorage.setItem("user", JSON.stringify(res.user));

      onLogin(res.user);
    } catch (err: any) {
      setError(
        err.response?.data?.error ||
          err.response?.data?.message ||
          "Invalid email or password"
      );
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    setError("");
    setSuccess("");
    setLoading(true);

    try {
      await forgotPasswordApi(email);
      setSuccess("A 6-digit verification OTP has been sent to your email.");
      setMode("reset");
    } catch (err: any) {
      setError(err.response?.data?.error || "Failed to send OTP");
    } finally {
      setLoading(false);
    }
  };

  const handleResetPassword = async () => {
    setError("");
    setSuccess("");
    setLoading(true);

    try {
      await resetPasswordApi(email, otp, newPassword);
      setSuccess("Password reset successful. Please sign in with your new password.");
      setMode("login");
      setOtp("");
      setNewPassword("");
    } catch (err: any) {
      setError(err.response?.data?.error || "Invalid OTP or weak password");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-[100dvh] grid lg:grid-cols-2 bg-background text-foreground">
      {/* Left Brand Panel (Desktop) */}
      <div className="hidden lg:flex flex-col justify-between bg-gradient-to-br from-indigo-950 via-indigo-900 to-slate-950 p-12 text-white relative overflow-hidden">
        <div className="pointer-events-none absolute -top-24 -right-24 h-96 w-96 rounded-full bg-indigo-500/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-80 w-80 rounded-full bg-cyan-500/15 blur-3xl" />

        <div className="relative z-10 flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/10 border border-white/15 backdrop-blur">
            <img src="/Dark_Logo.png" alt="Atelier Logo" className="h-7 invert" />
          </div>
          <div>
            <p className="font-bold text-lg tracking-tight">Atelier Technologies</p>
            <p className="text-xs text-indigo-200/80">Task Management System</p>
          </div>
        </div>

        <div className="relative z-10 space-y-6 max-w-md">
          <h2 className="text-3xl font-bold leading-tight tracking-tight">
            Organize projects, track time, and deliver work on schedule.
          </h2>
          <p className="text-sm text-indigo-100/80 leading-relaxed">
            A unified workspace built for Atelier teams to manage tasks, monitor daily attendance, and collaborate in real time.
          </p>

          <div className="space-y-3.5 pt-2">
            <div className="flex items-start gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10">
                <FolderKanban className="h-4 w-4 text-indigo-200" />
              </div>
              <div>
                <p className="text-sm font-semibold">Kanban, List & Calendar Views</p>
                <p className="text-xs text-indigo-200/75">
                  Drag-and-drop workflows, subtasks, dependencies, and instant peek drawers.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10">
                <Clock className="h-4 w-4 text-emerald-300" />
              </div>
              <div>
                <p className="text-sm font-semibold">Attendance & Time Tracking</p>
                <p className="text-xs text-indigo-200/75">
                  One-click Check In, break tracking, shift progress, and exportable reports.
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/10">
                <ShieldCheck className="h-4 w-4 text-cyan-300" />
              </div>
              <div>
                <p className="text-sm font-semibold">Role-Based Access & 2FA</p>
                <p className="text-xs text-indigo-200/75">
                  Tailored dashboards for Admins and Employees with session controls.
                </p>
              </div>
            </div>
          </div>
        </div>

        <p className="relative z-10 text-xs text-indigo-200/60">
          © {new Date().getFullYear()} Atelier Technologies • Smart Software Solutions
        </p>
      </div>

      {/* Right Auth Form Panel */}
      <div className="relative flex items-center justify-center p-4 sm:p-10">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
          aria-label={resolvedTheme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
          className="absolute top-4 right-4 text-muted-foreground hover:text-foreground"
        >
          {resolvedTheme === "dark" ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </Button>

        <Card className="w-full max-w-md border-border bg-card shadow-lg">
          <CardHeader className="text-center space-y-2 pb-4">
            <div className="mx-auto mb-1 flex h-14 w-14 items-center justify-center rounded-xl bg-primary/10 border border-primary/15 lg:hidden">
              <img src="/Dark_Logo.png" alt="Atelier Logo" className="h-9 dark:invert" />
            </div>
            <CardTitle className="text-xl font-bold text-foreground">
              {mode === "login"
                ? "Sign in to your account"
                : mode === "forgot"
                ? "Reset your password"
                : "Enter verification code"}
            </CardTitle>
            <CardDescription>
              {mode === "login"
                ? "Enter your workspace credentials to continue"
                : mode === "forgot"
                ? "We'll send a one-time code to your registered email"
                : "Enter the OTP sent to your email and choose a new password"}
            </CardDescription>
          </CardHeader>

          <CardContent>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (mode === "login") handleSubmit(e);
                if (mode === "forgot") handleForgotPassword();
                if (mode === "reset") handleResetPassword();
              }}
              className="space-y-4"
            >
              <div className="space-y-1.5">
                <Label htmlFor="login-email">Email</Label>
                <Input
                  id="login-email"
                  type="email"
                  autoComplete="email"
                  placeholder="name@company.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>

              {mode === "login" && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="login-password">Password</Label>
                    <button
                      type="button"
                      onClick={() => {
                        setError("");
                        setSuccess("");
                        setMode("forgot");
                      }}
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>

                  <div className="relative w-full">
                    <Input
                      id="login-password"
                      type={showPassword ? "text" : "password"}
                      autoComplete="current-password"
                      placeholder="Enter your password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      required
                      className="pr-10"
                    />

                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? "Hide password" : "Show password"}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-muted-foreground hover:text-foreground transition-colors"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              )}

              {mode === "login" && requiresTwoFactor && (
                <div className="space-y-1.5">
                  <Label htmlFor="login-totp">Two-Factor Authentication Code</Label>
                  <Input
                    id="login-totp"
                    type="text"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="000000"
                    className="text-center tracking-[0.4em] font-mono text-base"
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value)}
                    required
                    autoFocus
                  />
                </div>
              )}

              {mode === "reset" && (
                <>
                  <div className="space-y-1.5">
                    <Label htmlFor="reset-otp">6-Digit OTP</Label>
                    <Input
                      id="reset-otp"
                      inputMode="numeric"
                      maxLength={6}
                      placeholder="000000"
                      className="text-center tracking-[0.4em] font-mono text-base"
                      value={otp}
                      onChange={(e) => setOtp(e.target.value)}
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="reset-password">New Password</Label>
                    <Input
                      id="reset-password"
                      type="password"
                      placeholder="Minimum 8 characters"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      required
                    />
                    {newPassword && (
                      <div className="space-y-1 pt-1">
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                          <div
                            className={`h-full transition-all ${strength.color}`}
                            style={{ width: `${strength.score}%` }}
                          />
                        </div>
                        <p className="text-[11px] text-muted-foreground">
                          Strength: <span className="font-medium text-foreground">{strength.label}</span>
                        </p>
                      </div>
                    )}
                  </div>
                </>
              )}

              {success && (
                <div className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{success}</span>
                </div>
              )}

              {error && (
                <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/10 p-3 text-xs text-destructive">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>{error}</span>
                </div>
              )}

              <Button type="submit" className="w-full h-10" disabled={loading}>
                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {mode === "login"
                  ? "Sign In"
                  : mode === "forgot"
                  ? "Send OTP"
                  : "Reset Password"}
              </Button>
            </form>

            {mode !== "login" && (
              <div className="mt-5 border-t border-border pt-4 text-center">
                <button
                  type="button"
                  onClick={() => {
                    setError("");
                    setSuccess("");
                    setMode("login");
                  }}
                  className="text-xs font-medium text-muted-foreground hover:text-foreground hover:underline"
                >
                  Back to sign in
                </button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
