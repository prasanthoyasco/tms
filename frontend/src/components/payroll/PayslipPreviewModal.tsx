import { Printer, Building2, CheckCircle2, Clock } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "../ui/dialog";
import { Button } from "../ui/button";
import { Badge } from "../ui/badge";
import {
  formatMoney,
  formatMonthYear,
  type PayslipRecord,
} from "../service/payrollService";

interface PayslipPreviewModalProps {
  payslip: PayslipRecord | null;
  runMonth?: number;
  runYear?: number;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

function escapeHtml(str: string): string {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export function PayslipPreviewModal({
  payslip,
  runMonth,
  runYear,
  open,
  onOpenChange,
}: PayslipPreviewModalProps) {
  if (!payslip) return null;

  const month = runMonth ?? payslip.payrollRun?.month ?? new Date().getMonth() + 1;
  const year = runYear ?? payslip.payrollRun?.year ?? new Date().getFullYear();
  const periodLabel = formatMonthYear(month, year);
  const currency = payslip.currency || "INR";

  const earnings = Array.isArray(payslip.earnings_json) ? payslip.earnings_json : [];
  const deductions = Array.isArray(payslip.deductions_json)
    ? payslip.deductions_json
    : [];

  const handlePrintPdf = () => {
    const win = window.open("", "_blank", "width=860,height=960");
    if (!win) return;

    const earningsRows = earnings
      .map(
        (e) =>
          `<tr><td>${escapeHtml(e.label)}</td><td class="num">${escapeHtml(
            formatMoney(e.amount, currency)
          )}</td></tr>`
      )
      .join("");
    const deductionRows = deductions
      .map(
        (d) =>
          `<tr><td>${escapeHtml(d.label)}</td><td class="num">${escapeHtml(
            formatMoney(d.amount, currency)
          )}</td></tr>`
      )
      .join("");

    win.document.write(`<!doctype html>
<html>
<head>
  <title>Payslip ${escapeHtml(payslip.payslip_number)} - ${escapeHtml(periodLabel)}</title>
  <style>
    * { box-sizing: border-box; font-family: "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
    body { margin: 0; padding: 32px; color: #0f172a; background: #fff; }
    .sheet { max-width: 780px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; padding: 28px; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #4f46e5; padding-bottom: 16px; margin-bottom: 20px; }
    .brand h1 { margin: 0; font-size: 20px; color: #312e81; }
    .brand p { margin: 4px 0 0; font-size: 12px; color: #64748b; }
    .meta { text-align: right; font-size: 12px; color: #475569; }
    .meta strong { display: block; font-size: 15px; color: #0f172a; margin-bottom: 4px; }
    .grid { display: grid; grid-template-columns: repeat(2, 1fr); gap: 12px; margin-bottom: 18px; font-size: 12px; background: #f8fafc; padding: 14px; border-radius: 8px; border: 1px solid #e2e8f0; }
    .grid div span { color: #64748b; display: block; font-size: 11px; }
    .grid div strong { color: #0f172a; }
    .att { display: grid; grid-template-columns: repeat(5, 1fr); gap: 8px; margin-bottom: 20px; text-align: center; }
    .att .box { border: 1px solid #e2e8f0; border-radius: 8px; padding: 8px; }
    .att .box span { display: block; font-size: 10px; color: #64748b; text-transform: uppercase; }
    .att .box strong { font-size: 14px; }
    .cols { display: grid; grid-template-columns: 1fr 1fr; gap: 18px; margin-bottom: 20px; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th { text-align: left; padding: 8px; background: #f1f5f9; border-bottom: 1px solid #cbd5e1; font-size: 11px; text-transform: uppercase; color: #475569; }
    td { padding: 8px; border-bottom: 1px solid #f1f5f9; }
    .num { text-align: right; font-variant-numeric: tabular-nums; font-weight: 600; }
    .net { display: flex; justify-content: space-between; align-items: center; background: #eef2ff; border: 1px solid #c7d2fe; border-radius: 10px; padding: 16px 20px; }
    .net .label { font-size: 13px; font-weight: 600; color: #312e81; }
    .net .val { font-size: 24px; font-weight: 800; color: #312e81; font-variant-numeric: tabular-nums; }
    .footer { margin-top: 24px; text-align: center; font-size: 11px; color: #94a3b8; }
    @media print { body { padding: 0; } .sheet { border: none; } }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header">
      <div class="brand">
        <h1>Atelier Technologies</h1>
        <p>Employee Salary Statement • Confidential</p>
      </div>
      <div class="meta">
        <strong>Payslip — ${escapeHtml(periodLabel)}</strong>
        <div>Ref: ${escapeHtml(payslip.payslip_number)}</div>
        <div>Status: ${escapeHtml(payslip.payment_status)}</div>
      </div>
    </div>
    <div class="grid">
      <div><span>Employee Name</span><strong>${escapeHtml(payslip.employee?.name || "—")}</strong></div>
      <div><span>Email</span><strong>${escapeHtml(payslip.employee?.email || "—")}</strong></div>
      <div><span>Department & Role</span><strong>${escapeHtml(payslip.employee?.department || "—")} • ${escapeHtml(payslip.employee?.position || "Employee")}</strong></div>
      <div><span>Bank Account</span><strong>${escapeHtml(payslip.salaryStructure?.bank_name || "—")} ${payslip.salaryStructure?.bank_account_last4 ? `•••• ${escapeHtml(payslip.salaryStructure.bank_account_last4)}` : ""}</strong></div>
      <div><span>PAN / Tax ID</span><strong>${escapeHtml(payslip.salaryStructure?.pan_number || "—")}</strong></div>
      <div><span>Payment Reference</span><strong>${escapeHtml(payslip.payment_reference || "—")}</strong></div>
    </div>
    <div class="att">
      <div class="box"><span>Working Days</span><strong>${payslip.working_days}</strong></div>
      <div class="box"><span>Present</span><strong>${payslip.present_days}</strong></div>
      <div class="box"><span>Paid Leave</span><strong>${payslip.paid_leave_days}</strong></div>
      <div class="box"><span>LOP Days</span><strong>${payslip.lop_days}</strong></div>
      <div class="box"><span>Overtime</span><strong>${payslip.overtime_hours}h</strong></div>
    </div>
    <div class="cols">
      <div>
        <table>
          <thead><tr><th>Earnings</th><th class="num">Amount</th></tr></thead>
          <tbody>
            ${earningsRows}
            <tr><td><strong>Gross Earnings</strong></td><td class="num"><strong>${escapeHtml(formatMoney(payslip.gross_pay, currency))}</strong></td></tr>
          </tbody>
        </table>
      </div>
      <div>
        <table>
          <thead><tr><th>Deductions</th><th class="num">Amount</th></tr></thead>
          <tbody>
            ${deductionRows || `<tr><td colspan="2" style="color:#94a3b8">No deductions</td></tr>`}
            <tr><td><strong>Total Deductions</strong></td><td class="num"><strong>${escapeHtml(formatMoney(payslip.total_deductions, currency))}</strong></td></tr>
          </tbody>
        </table>
      </div>
    </div>
    <div class="net">
      <div class="label">Net Payable Amount</div>
      <div class="val">${escapeHtml(formatMoney(payslip.net_pay, currency))}</div>
    </div>
    <div class="footer">
      This is a computer-generated payslip issued by Atelier Technologies and does not require a physical signature.
    </div>
  </div>
  <script>window.onload = () => { window.print(); };</script>
</body>
</html>`);
    win.document.close();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader className="border-b border-border pb-4 text-left">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 pr-7">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Building2 className="h-4 w-4 sm:h-5 sm:w-5" />
              </div>
              <div className="min-w-0">
                <DialogTitle className="text-base sm:text-lg font-bold truncate">
                  Payslip — {periodLabel}
                </DialogTitle>
                <DialogDescription className="text-xs font-mono truncate">
                  {payslip.payslip_number} • Atelier Technologies
                </DialogDescription>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Badge
                variant={payslip.payment_status === "Paid" ? "default" : "secondary"}
                className="gap-1"
              >
                {payslip.payment_status === "Paid" ? (
                  <CheckCircle2 className="h-3 w-3" />
                ) : (
                  <Clock className="h-3 w-3" />
                )}
                {payslip.payment_status}
              </Badge>
              <Button size="sm" onClick={handlePrintPdf}>
                <Printer className="mr-1.5 h-3.5 w-3.5" />
                Print / PDF
              </Button>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-5 pt-2">
          {/* Employee & Bank Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl border border-border bg-muted/35 p-4 text-xs">
            <div>
              <span className="text-muted-foreground block">Employee</span>
              <span className="font-semibold text-foreground text-sm">
                {payslip.employee?.name || "—"}
              </span>
              <span className="block text-muted-foreground">
                {payslip.employee?.email}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground block">Role & Department</span>
              <span className="font-semibold text-foreground">
                {payslip.employee?.position || "Employee"}
              </span>
              <span className="block text-muted-foreground">
                {payslip.employee?.department || "—"}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground block">Bank Account</span>
              <span className="font-semibold text-foreground">
                {payslip.salaryStructure?.bank_name || "Not set"}{" "}
                {payslip.salaryStructure?.bank_account_last4
                  ? `•••• ${payslip.salaryStructure.bank_account_last4}`
                  : ""}
              </span>
            </div>
            <div>
              <span className="text-muted-foreground block">
                PAN / Payment Ref
              </span>
              <span className="font-semibold text-foreground font-mono">
                {payslip.salaryStructure?.pan_number || "—"}
                {payslip.payment_reference ? ` • ${payslip.payment_reference}` : ""}
              </span>
            </div>
          </div>

          {/* Attendance Breakdown */}
          <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 text-center">
            {[
              { label: "Working", val: payslip.working_days },
              { label: "Present", val: payslip.present_days },
              { label: "Paid Leave", val: payslip.paid_leave_days },
              { label: "LOP Days", val: payslip.lop_days },
              { label: "Overtime", val: `${payslip.overtime_hours}h` },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-lg border border-border bg-card p-2.5"
              >
                <span className="block text-[10px] uppercase font-semibold text-muted-foreground">
                  {item.label}
                </span>
                <span className="text-sm font-bold tabular-nums text-foreground">
                  {item.val}
                </span>
              </div>
            ))}
          </div>

          {/* Earnings vs Deductions */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-border bg-card overflow-hidden">
              <div className="border-b border-border bg-emerald-500/10 px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
                Earnings
              </div>
              <div className="divide-y divide-border px-3.5 text-xs sm:text-sm">
                {earnings.map((e, i) => (
                  <div key={i} className="flex justify-between py-2.5 gap-2">
                    <span className="text-muted-foreground break-words">{e.label}</span>
                    <span className="font-semibold tabular-nums text-foreground shrink-0">
                      {formatMoney(e.amount, currency)}
                    </span>
                  </div>
                ))}
                <div className="flex justify-between py-2.5 font-bold text-foreground">
                  <span>Gross Earnings</span>
                  <span className="tabular-nums shrink-0">
                    {formatMoney(payslip.gross_pay, currency)}
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-card overflow-hidden">
              <div className="border-b border-border bg-rose-500/10 px-3.5 py-2 text-xs font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300">
                Deductions
              </div>
              <div className="divide-y divide-border px-3.5 text-xs sm:text-sm">
                {deductions.length === 0 ? (
                  <div className="py-4 text-xs text-muted-foreground text-center">
                    No deductions applied
                  </div>
                ) : (
                  deductions.map((d, i) => (
                    <div key={i} className="flex justify-between py-2.5 gap-2">
                      <span className="text-muted-foreground break-words">{d.label}</span>
                      <span className="font-semibold tabular-nums text-foreground shrink-0">
                        {formatMoney(d.amount, currency)}
                      </span>
                    </div>
                  ))
                )}
                <div className="flex justify-between py-2.5 font-bold text-foreground">
                  <span>Total Deductions</span>
                  <span className="tabular-nums shrink-0">
                    {formatMoney(payslip.total_deductions, currency)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Net Pay Highlight */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/25 bg-primary/10 px-4 py-3.5 sm:px-5 sm:py-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-primary">
                Net Take-Home Pay
              </p>
              {payslip.remarks && (
                <p className="text-xs text-muted-foreground mt-0.5">
                  Note: {payslip.remarks}
                </p>
              )}
            </div>
            <div className="text-xl sm:text-2xl font-extrabold tabular-nums text-primary">
              {formatMoney(payslip.net_pay, currency)}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
