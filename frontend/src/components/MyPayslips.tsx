import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Receipt,
  Wallet,
  TrendingUp,
  Printer,
  Building2,
  CheckCircle2,
  Clock,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "./ui/select";
import { PageHeader } from "./common/PageHeader";
import { EmptyState } from "./common/EmptyState";
import { DashboardSkeleton } from "./common/PageSkeleton";
import { PayslipPreviewModal } from "./payroll/PayslipPreviewModal";
import {
  getMyPayslipsApi,
  formatMoney,
  formatMonthYear,
  type PayslipRecord,
} from "./service/payrollService";

export function MyPayslips() {
  const [selectedYear, setSelectedYear] = useState<string>("all");
  const [previewSlip, setPreviewSlip] = useState<PayslipRecord | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["my-payslips"],
    queryFn: getMyPayslipsApi,
    staleTime: 30_000,
  });

  const payslips = data?.payslips || [];
  const ytd = data?.ytd || { gross: 0, deductions: 0, net: 0, count: 0, currency: "INR" };
  const structure = data?.salaryStructure;
  const currency = ytd.currency || "INR";

  const years = useMemo(() => {
    const set = new Set<number>();
    for (const s of payslips) {
      if (s.payrollRun?.year) set.add(s.payrollRun.year);
    }
    return Array.from(set).sort((a, b) => b - a);
  }, [payslips]);

  const filteredPayslips = useMemo(() => {
    if (selectedYear === "all") return payslips;
    return payslips.filter((s) => String(s.payrollRun?.year) === selectedYear);
  }, [payslips, selectedYear]);

  const latestSlip = payslips[0];

  if (isLoading && !data) {
    return <DashboardSkeleton />;
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="My Payslips"
        description="View your monthly salary statements, YTD earnings, and download printable PDF payslips"
      />

      {/* YTD Summary Cards */}
      <div data-tour="mypayslips-ytd" className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Card className="border-border bg-card shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 p-3.5 sm:p-6 pb-1.5 sm:pb-2">
            <CardTitle className="text-xs sm:text-sm font-medium text-muted-foreground">
              Latest Net Pay
            </CardTitle>
            <div className="flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <Wallet className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </div>
          </CardHeader>
          <CardContent className="p-3.5 sm:p-6 pt-0">
            <div className="text-lg sm:text-2xl font-bold tabular-nums text-foreground break-words">
              {latestSlip ? formatMoney(latestSlip.net_pay, latestSlip.currency) : formatMoney(0, currency)}
            </div>
            <p className="text-[11px] sm:text-xs text-muted-foreground mt-1 truncate">
              {latestSlip?.payrollRun
                ? formatMonthYear(latestSlip.payrollRun.month, latestSlip.payrollRun.year)
                : "No finalized payslip yet"}
            </p>
          </CardContent>
        </Card>

        <Card className="border-border bg-card shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 p-3.5 sm:p-6 pb-1.5 sm:pb-2">
            <CardTitle className="text-xs sm:text-sm font-medium text-muted-foreground">
              YTD Gross
            </CardTitle>
            <div className="flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <TrendingUp className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </div>
          </CardHeader>
          <CardContent className="p-3.5 sm:p-6 pt-0">
            <div className="text-lg sm:text-2xl font-bold tabular-nums text-foreground break-words">
              {formatMoney(ytd.gross, currency)}
            </div>
            <p className="text-[11px] sm:text-xs text-muted-foreground mt-1">
              Across {ytd.count} {ytd.count === 1 ? "month" : "months"} this year
            </p>
          </CardContent>
        </Card>

        <Card className="border-border bg-card shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 p-3.5 sm:p-6 pb-1.5 sm:pb-2">
            <CardTitle className="text-xs sm:text-sm font-medium text-muted-foreground">
              YTD Deductions
            </CardTitle>
            <div className="flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400">
              <Receipt className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </div>
          </CardHeader>
          <CardContent className="p-3.5 sm:p-6 pt-0">
            <div className="text-lg sm:text-2xl font-bold tabular-nums text-rose-600 dark:text-rose-400 break-words">
              {formatMoney(ytd.deductions, currency)}
            </div>
            <p className="text-[11px] sm:text-xs text-muted-foreground mt-1">
              PF, PT, Tax & LOP
            </p>
          </CardContent>
        </Card>

        <Card className="border-primary/25 bg-primary/5 shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 p-3.5 sm:p-6 pb-1.5 sm:pb-2">
            <CardTitle className="text-xs sm:text-sm font-semibold text-primary">
              YTD Net Paid
            </CardTitle>
            <div className="flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
              <CheckCircle2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </div>
          </CardHeader>
          <CardContent className="p-3.5 sm:p-6 pt-0">
            <div className="text-lg sm:text-2xl font-extrabold tabular-nums text-primary break-words">
              {formatMoney(ytd.net, currency)}
            </div>
            <p className="text-[11px] sm:text-xs text-muted-foreground mt-1">
              Total take-home
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Current Compensation Snapshot */}
      {structure && (
        <Card data-tour="mypayslips-structure" className="border-border bg-card">
          <CardHeader className="pb-3">
            <CardTitle className="text-base font-semibold flex items-center gap-2">
              <Building2 className="h-4 w-4 text-primary" />
              Current Salary Structure
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm tabular-nums">
              <div className="rounded-lg border border-border bg-muted/35 p-3">
                <span className="text-xs text-muted-foreground block">Basic</span>
                <span className="font-bold text-foreground">
                  {formatMoney(structure.basic_salary, structure.currency)}
                </span>
              </div>
              <div className="rounded-lg border border-border bg-muted/35 p-3">
                <span className="text-xs text-muted-foreground block">HRA</span>
                <span className="font-bold text-foreground">
                  {formatMoney(structure.hra, structure.currency)}
                </span>
              </div>
              <div className="rounded-lg border border-border bg-muted/35 p-3">
                <span className="text-xs text-muted-foreground block">Special Allowance</span>
                <span className="font-bold text-foreground">
                  {formatMoney(structure.special_allowance, structure.currency)}
                </span>
              </div>
              <div className="rounded-lg border border-border bg-muted/35 p-3">
                <span className="text-xs text-muted-foreground block">Payout Account</span>
                <span className="font-bold text-foreground">
                  {structure.bank_name || "On file"}{" "}
                  {structure.bank_account_last4 ? `••${structure.bank_account_last4}` : ""}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Payslips History */}
      <Card data-tour="mypayslips-history" className="border-border bg-card">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2.5">
          <CardTitle className="text-base font-semibold">
            Monthly Payslips ({filteredPayslips.length})
          </CardTitle>
          {years.length > 0 && (
            <Select value={selectedYear} onValueChange={setSelectedYear}>
              <SelectTrigger className="w-32 h-8 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All Years</SelectItem>
                {years.map((y) => (
                  <SelectItem key={y} value={String(y)}>
                    {y}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </CardHeader>
        <CardContent>
          {filteredPayslips.length === 0 ? (
            <EmptyState
              icon={Receipt}
              title="No payslips available yet"
              description="Once HR / Admin approves or pays a monthly payroll cycle, your itemized payslips will appear right here."
            />
          ) : (
            <div className="space-y-3">
              {filteredPayslips.map((slip) => {
                const label = slip.payrollRun
                  ? formatMonthYear(slip.payrollRun.month, slip.payrollRun.year)
                  : slip.payslip_number;
                return (
                  <div
                    key={slip.id}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-border bg-muted/25 p-4 hover:bg-muted/45 transition-colors"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-foreground">
                          {label}
                        </span>
                        <Badge
                          variant={slip.payment_status === "Paid" ? "default" : "secondary"}
                          className="gap-1 text-[10px]"
                        >
                          {slip.payment_status === "Paid" ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : (
                            <Clock className="h-3 w-3" />
                          )}
                          {slip.payment_status}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground tabular-nums">
                        {slip.payslip_number} • Present: {slip.present_days}/{slip.working_days}d
                        {slip.overtime_hours > 0 ? ` • OT: ${slip.overtime_hours}h` : ""}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center justify-between sm:justify-end gap-3 sm:gap-4 border-t sm:border-t-0 border-border/60 pt-2.5 sm:pt-0">
                      <div className="text-left sm:text-right tabular-nums min-w-0">
                        <div className="text-base font-extrabold text-primary">
                          {formatMoney(slip.net_pay, slip.currency)}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          Gross {formatMoney(slip.gross_pay, slip.currency)}
                        </div>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        className="shrink-0"
                        onClick={() => setPreviewSlip(slip)}
                      >
                        <Printer className="mr-1.5 h-3.5 w-3.5" />
                        View / PDF
                      </Button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>

      <PayslipPreviewModal
        payslip={previewSlip}
        open={Boolean(previewSlip)}
        onOpenChange={(open) => !open && setPreviewSlip(null)}
      />
    </div>
  );
}

export default MyPayslips;
