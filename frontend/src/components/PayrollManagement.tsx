import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Wallet,
  Plus,
  Users,
  CheckCircle2,
  Clock,
  RefreshCw,
  FileSpreadsheet,
  Download,
  SlidersHorizontal,
  Receipt,
  ArrowLeft,
  Trash2,
  Banknote,
  Search,
  Edit,
} from "lucide-react";
import { toast } from "sonner";
import { Card, CardContent, CardHeader, CardTitle } from "./ui/card";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Label } from "./ui/label";
import { Switch } from "./ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./ui/tabs";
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
} from "./ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "./ui/table";
import { PageHeader } from "./common/PageHeader";
import { EmptyState } from "./common/EmptyState";
import { DashboardSkeleton } from "./common/PageSkeleton";
import { ConfirmDialog } from "./common/ConfirmDialog";
import { PayslipPreviewModal } from "./payroll/PayslipPreviewModal";
import {
  listSalaryStructuresApi,
  upsertSalaryStructureApi,
  listPayrollRunsApi,
  generatePayrollRunApi,
  getPayrollRunByIdApi,
  recalculatePayrollRunApi,
  approvePayrollRunApi,
  markPayrollRunPaidApi,
  deleteDraftPayrollRunApi,
  updatePayslipAdjustmentsApi,
  downloadPayrollExportApi,
  formatMoney,
  formatMonthYear,
  type EmployeeStructureRow,
  type PayrollRunRecord,
  type PayslipRecord,
} from "./service/payrollService";

const MONTHS = [
  { value: 1, label: "January" },
  { value: 2, label: "February" },
  { value: 3, label: "March" },
  { value: 4, label: "April" },
  { value: 5, label: "May" },
  { value: 6, label: "June" },
  { value: 7, label: "July" },
  { value: 8, label: "August" },
  { value: 9, label: "September" },
  { value: 10, label: "October" },
  { value: 11, label: "November" },
  { value: 12, label: "December" },
];

function getRunStatusBadge(status: PayrollRunRecord["status"]) {
  switch (status) {
    case "Paid":
      return <Badge className="bg-emerald-600 hover:bg-emerald-600 text-white">Paid</Badge>;
    case "Approved":
      return <Badge className="bg-indigo-600 hover:bg-indigo-600 text-white">Approved</Badge>;
    case "Draft":
      return <Badge variant="secondary">Draft</Badge>;
    default:
      return <Badge variant="outline">{status}</Badge>;
  }
}

export function PayrollManagement() {
  const queryClient = useQueryClient();

  const [selectedRunId, setSelectedRunId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");

  // Modals state
  const [generateOpen, setGenerateOpen] = useState(false);
  const now = new Date();
  const [genForm, setGenForm] = useState({
    month: now.getMonth() + 1,
    year: now.getFullYear(),
    expected_working_days: 22,
    apply_lop: true,
    notes: "",
  });
  const [generating, setGenerating] = useState(false);

  // Salary structure edit modal
  const [editingRow, setEditingRow] = useState<EmployeeStructureRow | null>(null);
  const [structForm, setStructForm] = useState({
    pay_type: "monthly" as "monthly" | "hourly",
    currency: "INR",
    basic_salary: "",
    hra: "",
    special_allowance: "",
    pf_percent: "12",
    esi_percent: "0",
    professional_tax: "200",
    tds_percent: "5",
    overtime_hourly_rate: "",
    bank_name: "",
    bank_account_last4: "",
    ifsc_code: "",
    pan_number: "",
  });
  const [savingStruct, setSavingStruct] = useState(false);

  // Payslip adjustment modal
  const [adjustingSlip, setAdjustingSlip] = useState<PayslipRecord | null>(null);
  const [adjustForm, setAdjustForm] = useState({
    paid_leave_days: "0",
    bonus_amount: "0",
    reimbursement_amount: "0",
    custom_deduction_amount: "0",
    custom_deduction_note: "",
    remarks: "",
  });
  const [savingAdjust, setSavingAdjust] = useState(false);

  // Mark paid modal
  const [markPaidOpen, setMarkPaidOpen] = useState(false);
  const [paymentRef, setPaymentRef] = useState("");
  const [actionBusy, setActionBusy] = useState(false);

  // Delete draft confirm
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  // Payslip preview modal
  const [previewSlip, setPreviewSlip] = useState<PayslipRecord | null>(null);

  const { data: structures = [], isLoading: loadingStructures } = useQuery({
    queryKey: ["payroll-structures"],
    queryFn: listSalaryStructuresApi,
    staleTime: 30_000,
  });

  const { data: runs = [], isLoading: loadingRuns } = useQuery({
    queryKey: ["payroll-runs"],
    queryFn: listPayrollRunsApi,
    staleTime: 30_000,
  });

  const { data: activeRun, isLoading: loadingActiveRun } = useQuery({
    queryKey: ["payroll-run", selectedRunId],
    queryFn: () => getPayrollRunByIdApi(selectedRunId!),
    enabled: Boolean(selectedRunId),
  });

  const refreshAll = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["payroll-structures"] }),
      queryClient.invalidateQueries({ queryKey: ["payroll-runs"] }),
      selectedRunId
        ? queryClient.invalidateQueries({ queryKey: ["payroll-run", selectedRunId] })
        : Promise.resolve(),
    ]);
  };

  // Live preview calculator inside Salary Structure modal
  const liveStructPreview = useMemo(() => {
    const basic = Math.max(0, Number(structForm.basic_salary) || 0);
    const hra = Math.max(0, Number(structForm.hra) || 0);
    const special = Math.max(0, Number(structForm.special_allowance) || 0);
    const gross =
      structForm.pay_type === "hourly" ? basic * 176 : basic + hra + special;
    const pf =
      ((structForm.pay_type === "hourly" ? gross : basic) *
        (Number(structForm.pf_percent) || 0)) /
      100;
    const esi = (gross * (Number(structForm.esi_percent) || 0)) / 100;
    const pt = Number(structForm.professional_tax) || 0;
    const tds = (gross * (Number(structForm.tds_percent) || 0)) / 100;
    const totalDeductions = pf + esi + pt + tds;
    const net = Math.max(0, gross - totalDeductions);
    return { gross, totalDeductions, net };
  }, [structForm]);

  const openStructureModal = (row: EmployeeStructureRow) => {
    setEditingRow(row);
    const s = row.structure;
    setStructForm({
      pay_type: s?.pay_type || "monthly",
      currency: s?.currency || "INR",
      basic_salary: s ? String(s.basic_salary) : "",
      hra: s ? String(s.hra) : "",
      special_allowance: s ? String(s.special_allowance) : "",
      pf_percent: s ? String(s.pf_percent) : "12",
      esi_percent: s ? String(s.esi_percent) : "0",
      professional_tax: s ? String(s.professional_tax) : "200",
      tds_percent: s ? String(s.tds_percent) : "5",
      overtime_hourly_rate:
        s?.overtime_hourly_rate != null ? String(s.overtime_hourly_rate) : "",
      bank_name: s?.bank_name || "",
      bank_account_last4: s?.bank_account_last4 || "",
      ifsc_code: s?.ifsc_code || "",
      pan_number: s?.pan_number || "",
    });
  };

  const handleSaveStructure = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRow) return;
    setSavingStruct(true);
    try {
      await upsertSalaryStructureApi(editingRow.employee.id, {
        pay_type: structForm.pay_type,
        currency: structForm.currency,
        basic_salary: Number(structForm.basic_salary) || 0,
        hra: Number(structForm.hra) || 0,
        special_allowance: Number(structForm.special_allowance) || 0,
        pf_percent: Number(structForm.pf_percent) || 0,
        esi_percent: Number(structForm.esi_percent) || 0,
        professional_tax: Number(structForm.professional_tax) || 0,
        tds_percent: Number(structForm.tds_percent) || 0,
        overtime_hourly_rate: structForm.overtime_hourly_rate
          ? Number(structForm.overtime_hourly_rate)
          : null,
        bank_name: structForm.bank_name.trim() || null,
        bank_account_last4: structForm.bank_account_last4.trim() || null,
        ifsc_code: structForm.ifsc_code.trim() || null,
        pan_number: structForm.pan_number.trim() || null,
      });
      toast.success(`Salary structure saved for ${editingRow.employee.name}`);
      setEditingRow(null);
      await refreshAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to save salary structure");
    } finally {
      setSavingStruct(false);
    }
  };

  const handleGenerateRun = async (e: React.FormEvent) => {
    e.preventDefault();
    setGenerating(true);
    try {
      const created = await generatePayrollRunApi({
        month: Number(genForm.month),
        year: Number(genForm.year),
        expected_working_days: Number(genForm.expected_working_days) || 22,
        apply_lop: genForm.apply_lop,
        notes: genForm.notes.trim() || undefined,
      });
      toast.success(
        `Draft payroll generated for ${formatMonthYear(created.month, created.year)}`
      );
      setGenerateOpen(false);
      await refreshAll();
      setSelectedRunId(created.id);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to generate payroll run");
    } finally {
      setGenerating(false);
    }
  };

  const openAdjustModal = (slip: PayslipRecord) => {
    setAdjustingSlip(slip);
    setAdjustForm({
      paid_leave_days: String(slip.paid_leave_days ?? 0),
      bonus_amount: String(slip.bonus_amount ?? 0),
      reimbursement_amount: String(slip.reimbursement_amount ?? 0),
      custom_deduction_amount: String(slip.custom_deduction_amount ?? 0),
      custom_deduction_note: slip.custom_deduction_note || "",
      remarks: slip.remarks || "",
    });
  };

  const handleSaveAdjustments = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustingSlip) return;
    setSavingAdjust(true);
    try {
      await updatePayslipAdjustmentsApi(adjustingSlip.id, {
        paid_leave_days: Number(adjustForm.paid_leave_days) || 0,
        bonus_amount: Number(adjustForm.bonus_amount) || 0,
        reimbursement_amount: Number(adjustForm.reimbursement_amount) || 0,
        custom_deduction_amount: Number(adjustForm.custom_deduction_amount) || 0,
        custom_deduction_note: adjustForm.custom_deduction_note.trim() || undefined,
        remarks: adjustForm.remarks.trim() || undefined,
      });
      toast.success("Payslip adjusted and recalculated");
      setAdjustingSlip(null);
      await refreshAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to update payslip");
    } finally {
      setSavingAdjust(false);
    }
  };

  const handleRecalculateRun = async () => {
    if (!activeRun) return;
    setActionBusy(true);
    try {
      await recalculatePayrollRunApi(activeRun.id);
      toast.success("Payroll recalculated from latest attendance & salaries");
      await refreshAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to recalculate");
    } finally {
      setActionBusy(false);
    }
  };

  const handleApproveRun = async () => {
    if (!activeRun) return;
    setActionBusy(true);
    try {
      await approvePayrollRunApi(activeRun.id);
      toast.success("Payroll run approved and locked");
      await refreshAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to approve run");
    } finally {
      setActionBusy(false);
    }
  };

  const handleMarkPaid = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeRun) return;
    setActionBusy(true);
    try {
      await markPayrollRunPaidApi(activeRun.id, paymentRef.trim());
      toast.success("Payroll marked as Paid — employees notified!");
      setMarkPaidOpen(false);
      setPaymentRef("");
      await refreshAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to mark payroll paid");
    } finally {
      setActionBusy(false);
    }
  };

  const handleDeleteDraft = async () => {
    if (!activeRun) return;
    setActionBusy(true);
    try {
      await deleteDraftPayrollRunApi(activeRun.id);
      toast.success("Draft payroll run deleted");
      setDeleteConfirmOpen(false);
      setSelectedRunId(null);
      await refreshAll();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to delete draft");
    } finally {
      setActionBusy(false);
    }
  };

  const handleExport = async (format: "csv" | "xlsx") => {
    if (!activeRun) return;
    try {
      const label = `payroll-${activeRun.year}-${String(activeRun.month).padStart(2, "0")}`;
      await downloadPayrollExportApi(activeRun.id, format, label);
      toast.success(`Exported ${format.toUpperCase()} register`);
    } catch (err: any) {
      toast.error(err?.response?.data?.message || "Failed to export payroll");
    }
  };

  const filteredStructures = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    if (!q) return structures;
    return structures.filter(
      (r) =>
        r.employee.name.toLowerCase().includes(q) ||
        r.employee.email.toLowerCase().includes(q) ||
        (r.employee.department || "").toLowerCase().includes(q)
    );
  }, [structures, searchTerm]);

  const configuredCount = structures.filter((r) => Boolean(r.structure)).length;
  const latestRun = runs[0];
  const pendingRunsCount = runs.filter(
    (r) => r.status === "Draft" || r.status === "Approved"
  ).length;
  const paidRunsCount = runs.filter((r) => r.status === "Paid").length;

  if ((loadingStructures || loadingRuns) && structures.length === 0 && runs.length === 0) {
    return <DashboardSkeleton />;
  }

  // Run Detail Workspace View
  if (selectedRunId) {
    const isDraft = activeRun?.status === "Draft" || activeRun?.status === "Reviewed";
    const isApproved = activeRun?.status === "Approved";
    const slips = activeRun?.payslips || [];

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setSelectedRunId(null)}
              aria-label="Back to Payroll Hub"
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div>
              <div className="flex items-center gap-2.5">
                <h1 className="text-xl font-bold text-foreground">
                  {activeRun
                    ? `Payroll — ${formatMonthYear(activeRun.month, activeRun.year)}`
                    : "Loading Payroll Run..."}
                </h1>
                {activeRun && getRunStatusBadge(activeRun.status)}
              </div>
              {activeRun && (
                <p className="text-xs text-muted-foreground mt-0.5">
                  Period: {activeRun.period_start} to {activeRun.period_end} •{" "}
                  {activeRun.expected_working_days} working days • LOP{" "}
                  {activeRun.apply_lop ? "Enabled" : "Waived"}
                </p>
              )}
            </div>
          </div>

          {activeRun && (
            <div className="flex flex-wrap items-center gap-2">
              {isDraft && (
                <>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={actionBusy}
                    onClick={handleRecalculateRun}
                  >
                    <RefreshCw className="mr-1.5 h-3.5 w-3.5" />
                    Recalculate
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-destructive hover:text-destructive"
                    disabled={actionBusy}
                    onClick={() => setDeleteConfirmOpen(true)}
                  >
                    <Trash2 className="mr-1.5 h-3.5 w-3.5" />
                    Delete Draft
                  </Button>
                  <Button size="sm" disabled={actionBusy} onClick={handleApproveRun}>
                    <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                    Approve Run
                  </Button>
                </>
              )}
              {isApproved && (
                <Button
                  size="sm"
                  className="bg-emerald-600 hover:bg-emerald-700 text-white"
                  disabled={actionBusy}
                  onClick={() => setMarkPaidOpen(true)}
                >
                  <Banknote className="mr-1.5 h-3.5 w-3.5" />
                  Mark as Paid
                </Button>
              )}
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleExport("xlsx")}
              >
                <FileSpreadsheet className="mr-1.5 h-3.5 w-3.5" />
                Excel
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleExport("csv")}
              >
                <Download className="mr-1.5 h-3.5 w-3.5" />
                Bank CSV
              </Button>
            </div>
          )}
        </div>

        {loadingActiveRun && !activeRun ? (
          <DashboardSkeleton />
        ) : activeRun ? (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
              <Card className="border-border bg-card">
                <CardHeader className="p-3.5 sm:p-6 pb-1.5 sm:pb-2">
                  <CardTitle className="text-[11px] sm:text-xs font-medium text-muted-foreground uppercase">
                    Employees
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-3.5 sm:p-6 pt-0">
                  <div className="text-lg sm:text-2xl font-bold tabular-nums">
                    {activeRun.employee_count}
                  </div>
                </CardContent>
              </Card>
              <Card className="border-border bg-card">
                <CardHeader className="p-3.5 sm:p-6 pb-1.5 sm:pb-2">
                  <CardTitle className="text-[11px] sm:text-xs font-medium text-muted-foreground uppercase">
                    Total Gross
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-3.5 sm:p-6 pt-0">
                  <div className="text-lg sm:text-2xl font-bold tabular-nums break-words">
                    {formatMoney(activeRun.total_gross, activeRun.currency)}
                  </div>
                </CardContent>
              </Card>
              <Card className="border-border bg-card">
                <CardHeader className="p-3.5 sm:p-6 pb-1.5 sm:pb-2">
                  <CardTitle className="text-[11px] sm:text-xs font-medium text-muted-foreground uppercase">
                    Total Deductions
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-3.5 sm:p-6 pt-0">
                  <div className="text-lg sm:text-2xl font-bold tabular-nums text-rose-600 dark:text-rose-400 break-words">
                    {formatMoney(activeRun.total_deductions, activeRun.currency)}
                  </div>
                </CardContent>
              </Card>
              <Card className="border-primary/30 bg-primary/5">
                <CardHeader className="p-3.5 sm:p-6 pb-1.5 sm:pb-2">
                  <CardTitle className="text-[11px] sm:text-xs font-semibold text-primary uppercase">
                    Net Payable
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-3.5 sm:p-6 pt-0">
                  <div className="text-lg sm:text-2xl font-extrabold tabular-nums text-primary break-words">
                    {formatMoney(activeRun.total_net, activeRun.currency)}
                  </div>
                </CardContent>
              </Card>
            </div>

            <Card className="border-border bg-card">
              <CardHeader>
                <CardTitle className="text-base font-semibold">
                  Employee Payslips ({slips.length})
                </CardTitle>
              </CardHeader>
              <CardContent>
                {/* Mobile Cards */}
                <div className="space-y-3 md:hidden">
                  {slips.map((slip) => (
                    <div
                      key={slip.id}
                      className="rounded-xl border border-border bg-muted/25 p-3.5 space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-sm font-semibold text-foreground">
                            {slip.employee?.name}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {slip.employee?.position || slip.employee?.department}
                          </p>
                        </div>
                        <Badge
                          variant={slip.payment_status === "Paid" ? "default" : "secondary"}
                        >
                          {slip.payment_status}
                        </Badge>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-xs tabular-nums">
                        <div>
                          <span className="text-muted-foreground block">Present/LOP</span>
                          <span className="font-medium">
                            {slip.present_days}d / {slip.lop_days}d
                          </span>
                        </div>
                        <div>
                          <span className="text-muted-foreground block">Gross</span>
                          <span className="font-medium">
                            {formatMoney(slip.gross_pay, slip.currency)}
                          </span>
                        </div>
                        <div>
                          <span className="text-muted-foreground block">Net Pay</span>
                          <span className="font-bold text-primary">
                            {formatMoney(slip.net_pay, slip.currency)}
                          </span>
                        </div>
                      </div>
                      <div className="flex justify-end gap-2 border-t border-border/60 pt-2">
                        {isDraft && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => openAdjustModal(slip)}
                          >
                            <SlidersHorizontal className="mr-1.5 h-3.5 w-3.5" />
                            Adjust
                          </Button>
                        )}
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setPreviewSlip(slip)}
                        >
                          <Receipt className="mr-1.5 h-3.5 w-3.5" />
                          Payslip
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Desktop Table */}
                <div className="hidden md:block overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Employee</TableHead>
                        <TableHead>Attendance</TableHead>
                        <TableHead>LOP / OT</TableHead>
                        <TableHead className="text-right">Gross</TableHead>
                        <TableHead className="text-right">Deductions</TableHead>
                        <TableHead className="text-right">Net Pay</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="text-right">Actions</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {slips.map((slip) => (
                        <TableRow key={slip.id}>
                          <TableCell>
                            <div className="font-medium text-foreground">
                              {slip.employee?.name}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {slip.employee?.position || slip.employee?.department}
                            </div>
                          </TableCell>
                          <TableCell className="tabular-nums text-xs">
                            <div>
                              <strong>{slip.present_days}</strong> / {slip.working_days} days
                            </div>
                            <div className="text-muted-foreground">
                              {slip.worked_hours}h worked
                            </div>
                          </TableCell>
                          <TableCell className="tabular-nums text-xs">
                            <div
                              className={
                                slip.lop_days > 0
                                  ? "text-rose-600 dark:text-rose-400 font-medium"
                                  : "text-muted-foreground"
                              }
                            >
                              LOP: {slip.lop_days}d
                            </div>
                            <div className="text-muted-foreground">
                              OT: {slip.overtime_hours}h
                            </div>
                          </TableCell>
                          <TableCell className="text-right tabular-nums">
                            {formatMoney(slip.gross_pay, slip.currency)}
                          </TableCell>
                          <TableCell className="text-right tabular-nums text-rose-600 dark:text-rose-400">
                            -{formatMoney(slip.total_deductions, slip.currency)}
                          </TableCell>
                          <TableCell className="text-right font-bold tabular-nums text-foreground">
                            {formatMoney(slip.net_pay, slip.currency)}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                slip.payment_status === "Paid" ? "default" : "secondary"
                              }
                            >
                              {slip.payment_status}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="inline-flex items-center gap-1">
                              {isDraft && (
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => openAdjustModal(slip)}
                                >
                                  <SlidersHorizontal className="mr-1 h-3.5 w-3.5" />
                                  Adjust
                                </Button>
                              )}
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => setPreviewSlip(slip)}
                              >
                                <Receipt className="mr-1 h-3.5 w-3.5" />
                                Payslip
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </CardContent>
            </Card>
          </>
        ) : null}

        {/* Payslip Adjustments Dialog */}
        <Dialog
          open={Boolean(adjustingSlip)}
          onOpenChange={(open) => !open && setAdjustingSlip(null)}
        >
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>
                Adjust Payslip — {adjustingSlip?.employee?.name}
              </DialogTitle>
              <DialogDescription>
                Add paid leave credit, bonuses, reimbursements, or one-off deductions. Net pay recalculates automatically.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSaveAdjustments} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="adj-leave">Paid Leave Days</Label>
                  <Input
                    id="adj-leave"
                    type="number"
                    step="0.5"
                    min="0"
                    value={adjustForm.paid_leave_days}
                    onChange={(e) =>
                      setAdjustForm({ ...adjustForm, paid_leave_days: e.target.value })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="adj-bonus">Performance Bonus</Label>
                  <Input
                    id="adj-bonus"
                    type="number"
                    min="0"
                    value={adjustForm.bonus_amount}
                    onChange={(e) =>
                      setAdjustForm({ ...adjustForm, bonus_amount: e.target.value })
                    }
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="adj-reimb">Reimbursements</Label>
                  <Input
                    id="adj-reimb"
                    type="number"
                    min="0"
                    value={adjustForm.reimbursement_amount}
                    onChange={(e) =>
                      setAdjustForm({
                        ...adjustForm,
                        reimbursement_amount: e.target.value,
                      })
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="adj-ded">Custom Deduction</Label>
                  <Input
                    id="adj-ded"
                    type="number"
                    min="0"
                    value={adjustForm.custom_deduction_amount}
                    onChange={(e) =>
                      setAdjustForm({
                        ...adjustForm,
                        custom_deduction_amount: e.target.value,
                      })
                    }
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="adj-ded-note">Deduction Label (optional)</Label>
                <Input
                  id="adj-ded-note"
                  placeholder="e.g. Salary Advance Recovery"
                  value={adjustForm.custom_deduction_note}
                  onChange={(e) =>
                    setAdjustForm({
                      ...adjustForm,
                      custom_deduction_note: e.target.value,
                    })
                  }
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="adj-remarks">Payslip Note (visible to employee)</Label>
                <Input
                  id="adj-remarks"
                  placeholder="e.g. Includes Diwali milestone bonus"
                  value={adjustForm.remarks}
                  onChange={(e) =>
                    setAdjustForm({ ...adjustForm, remarks: e.target.value })
                  }
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setAdjustingSlip(null)}
                >
                  Cancel
                </Button>
                <Button type="submit" disabled={savingAdjust}>
                  {savingAdjust ? "Saving..." : "Apply & Recalculate"}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>

        {/* Mark Paid Dialog */}
        <Dialog open={markPaidOpen} onOpenChange={setMarkPaidOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle>Mark Payroll as Paid</DialogTitle>
              <DialogDescription>
                All pending payslips in this run will be marked Paid and employees will receive a live notification.
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleMarkPaid} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="pay-ref">Bank Transfer / Batch Reference (optional)</Label>
                <Input
                  id="pay-ref"
                  placeholder="e.g. NEFT-BATCH-2026-12"
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setMarkPaidOpen(false)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  className="bg-emerald-600 hover:bg-emerald-700 text-white"
                  disabled={actionBusy}
                >
                  {actionBusy ? "Processing..." : "Confirm Payout"}
                </Button>
              </div>
            </form>
          </DialogContent>
        </Dialog>

        <ConfirmDialog
          open={deleteConfirmOpen}
          onOpenChange={setDeleteConfirmOpen}
          title="Delete Draft Payroll Run?"
          description="This removes the draft payroll run and its draft payslips. You can regenerate it anytime."
          confirmLabel="Delete Draft"
          loading={actionBusy}
          onConfirm={handleDeleteDraft}
        />

        <PayslipPreviewModal
          payslip={previewSlip}
          runMonth={activeRun?.month}
          runYear={activeRun?.year}
          open={Boolean(previewSlip)}
          onOpenChange={(open) => !open && setPreviewSlip(null)}
        />
      </div>
    );
  }

  // Main Payroll Hub View
  return (
    <div className="space-y-6">
      <PageHeader
        title="Employee Payroll"
        description="Configure salary structures, run attendance-synced monthly payroll, and issue printable payslips"
        actions={
          <Button onClick={() => setGenerateOpen(true)}>
            <Plus className="mr-2 h-4 w-4" />
            Run Monthly Payroll
          </Button>
        }
      />

      {/* KPI Strip */}
      <div data-tour="payroll-kpis" className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <Card className="border-border bg-card shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 p-3.5 sm:p-6 pb-1.5 sm:pb-2">
            <CardTitle className="text-xs sm:text-sm font-medium text-muted-foreground">
              Latest Net Payout
            </CardTitle>
            <div className="flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
              <Wallet className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </div>
          </CardHeader>
          <CardContent className="p-3.5 sm:p-6 pt-0">
            <div className="text-lg sm:text-2xl font-bold tabular-nums text-foreground break-words">
              {latestRun
                ? formatMoney(latestRun.total_net, latestRun.currency)
                : formatMoney(0, "INR")}
            </div>
            <p className="text-[11px] sm:text-xs text-muted-foreground mt-1 truncate">
              {latestRun
                ? `${formatMonthYear(latestRun.month, latestRun.year)} (${latestRun.status})`
                : "No payroll runs yet"}
            </p>
          </CardContent>
        </Card>

        <Card className="border-border bg-card shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 p-3.5 sm:p-6 pb-1.5 sm:pb-2">
            <CardTitle className="text-xs sm:text-sm font-medium text-muted-foreground">
              Configured Salaries
            </CardTitle>
            <div className="flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
              <Users className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </div>
          </CardHeader>
          <CardContent className="p-3.5 sm:p-6 pt-0">
            <div className="text-lg sm:text-2xl font-bold tabular-nums text-foreground">
              {configuredCount} / {structures.length}
            </div>
            <p className="text-[11px] sm:text-xs text-muted-foreground mt-1">
              Active employee structures
            </p>
          </CardContent>
        </Card>

        <Card className="border-border bg-card shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 p-3.5 sm:p-6 pb-1.5 sm:pb-2">
            <CardTitle className="text-xs sm:text-sm font-medium text-muted-foreground">
              Pending Action
            </CardTitle>
            <div className="flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
              <Clock className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </div>
          </CardHeader>
          <CardContent className="p-3.5 sm:p-6 pt-0">
            <div className="text-lg sm:text-2xl font-bold tabular-nums text-foreground">
              {pendingRunsCount}
            </div>
            <p className="text-[11px] sm:text-xs text-muted-foreground mt-1">
              Draft or awaiting payout
            </p>
          </CardContent>
        </Card>

        <Card className="border-border bg-card shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between space-y-0 p-3.5 sm:p-6 pb-1.5 sm:pb-2">
            <CardTitle className="text-xs sm:text-sm font-medium text-muted-foreground">
              Completed Runs
            </CardTitle>
            <div className="flex h-7 w-7 sm:h-8 sm:w-8 shrink-0 items-center justify-center rounded-lg bg-violet-500/10 text-violet-600 dark:text-violet-400">
              <CheckCircle2 className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
            </div>
          </CardHeader>
          <CardContent className="p-3.5 sm:p-6 pt-0">
            <div className="text-lg sm:text-2xl font-bold tabular-nums text-foreground">
              {paidRunsCount}
            </div>
            <p className="text-[11px] sm:text-xs text-muted-foreground mt-1">
              Paid payroll cycles
            </p>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="runs" className="space-y-5">
        <TabsList className="grid grid-cols-2 w-full sm:w-auto sm:inline-flex">
          <TabsTrigger value="runs" className="text-xs sm:text-sm">
            <Receipt className="mr-1.5 sm:mr-2 h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
            <span className="truncate">Runs ({runs.length})</span>
          </TabsTrigger>
          <TabsTrigger value="structures" className="text-xs sm:text-sm">
            <Users className="mr-1.5 sm:mr-2 h-3.5 w-3.5 sm:h-4 sm:w-4 shrink-0" />
            <span className="truncate">Salaries ({configuredCount}/{structures.length})</span>
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: Payroll Runs */}
        <TabsContent value="runs" data-tour="payroll-runs">
          {runs.length === 0 ? (
            <EmptyState
              icon={Wallet}
              title="No payroll runs generated yet"
              description="Configure employee salary structures and generate your first monthly payroll cycle synced with attendance."
              action={
                <Button onClick={() => setGenerateOpen(true)}>
                  <Plus className="mr-2 h-4 w-4" />
                  Run Monthly Payroll
                </Button>
              }
            />
          ) : (
            <div className="grid gap-4 md:grid-cols-2">
              {runs.map((run) => (
                <Card
                  key={run.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setSelectedRunId(run.id)}
                  onKeyDown={(e) => e.key === "Enter" && setSelectedRunId(run.id)}
                  className="cursor-pointer border-border bg-card transition-all hover:shadow-md hover:border-primary/40"
                >
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <CardTitle className="text-base font-bold text-foreground">
                          {formatMonthYear(run.month, run.year)}
                        </CardTitle>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {run.period_start} → {run.period_end} • {run.employee_count}{" "}
                          employees
                        </p>
                      </div>
                      {getRunStatusBadge(run.status)}
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 rounded-lg border border-border bg-muted/35 p-2.5 sm:p-3 text-xs tabular-nums">
                      <div className="min-w-0">
                        <span className="text-muted-foreground block text-[11px]">Gross</span>
                        <span className="font-semibold text-foreground break-words">
                          {formatMoney(run.total_gross, run.currency)}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <span className="text-muted-foreground block text-[11px]">Deductions</span>
                        <span className="font-semibold text-rose-600 dark:text-rose-400 break-words">
                          {formatMoney(run.total_deductions, run.currency)}
                        </span>
                      </div>
                      <div className="col-span-2 sm:col-span-1 border-t sm:border-t-0 border-border/60 pt-2 sm:pt-0 min-w-0">
                        <span className="text-muted-foreground block text-[11px]">Net Pay</span>
                        <span className="font-bold text-primary break-words">
                          {formatMoney(run.total_net, run.currency)}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span>
                        LOP: {run.apply_lop ? "Attendance-linked" : "Waived"} •{" "}
                        {run.expected_working_days}d
                      </span>
                      <span className="font-medium text-primary">Open Workspace →</span>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </TabsContent>

        {/* TAB 2: Salary Structures */}
        <TabsContent value="structures" data-tour="payroll-structures" className="space-y-4">
          <Card className="border-border bg-card">
            <CardContent className="p-4">
              <div className="relative max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search employees by name, email, or department..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-9"
                />
              </div>
            </CardContent>
          </Card>

          <Card className="border-border bg-card">
            <CardHeader>
              <CardTitle className="text-base font-semibold">
                Employee Compensation Directory
              </CardTitle>
            </CardHeader>
            <CardContent>
              {/* Mobile Cards for Salary Structures */}
              <div className="space-y-3 md:hidden">
                {filteredStructures.map((row) => (
                  <div
                    key={row.employee.id}
                    className="rounded-xl border border-border bg-muted/25 p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-foreground truncate">
                          {row.employee.name}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">
                          {row.employee.position || row.employee.email}
                        </p>
                      </div>
                      {row.structure ? (
                        <Badge variant="secondary" className="capitalize shrink-0 text-[10px]">
                          {row.structure.pay_type} ({row.structure.currency})
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="text-amber-600 border-amber-500/30 shrink-0 text-[10px]"
                        >
                          Not Set
                        </Badge>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2 text-xs tabular-nums">
                      <div className="rounded-lg bg-card border border-border/70 p-2">
                        <span className="text-[11px] text-muted-foreground block">
                          Monthly Gross
                        </span>
                        <span className="font-semibold text-foreground">
                          {row.structure
                            ? formatMoney(row.monthly_gross_preview, row.structure.currency)
                            : "—"}
                        </span>
                      </div>
                      <div className="rounded-lg bg-card border border-border/70 p-2">
                        <span className="text-[11px] text-muted-foreground block">
                          Est. Net Pay
                        </span>
                        <span className="font-bold text-primary">
                          {row.structure
                            ? formatMoney(row.monthly_net_preview, row.structure.currency)
                            : "—"}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-2">
                      <span className="text-[11px] text-muted-foreground truncate">
                        {row.structure?.bank_name
                          ? `${row.structure.bank_name}${
                              row.structure.bank_account_last4
                                ? ` ••${row.structure.bank_account_last4}`
                                : ""
                            }`
                          : row.employee.department || "No bank on file"}
                      </span>
                      <Button
                        variant={row.structure ? "outline" : "default"}
                        size="sm"
                        className="h-7 px-2.5 text-xs shrink-0"
                        onClick={() => openStructureModal(row)}
                      >
                        <Edit className="mr-1.5 h-3 w-3" />
                        {row.structure ? "Edit" : "Configure"}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>

              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Employee</TableHead>
                      <TableHead>Department</TableHead>
                      <TableHead>Pay Type</TableHead>
                      <TableHead className="text-right">Monthly Gross</TableHead>
                      <TableHead className="text-right">Est. Net Pay</TableHead>
                      <TableHead>Bank</TableHead>
                      <TableHead className="text-right">Action</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredStructures.map((row) => (
                      <TableRow key={row.employee.id}>
                        <TableCell>
                          <div className="font-medium text-foreground">
                            {row.employee.name}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {row.employee.position || row.employee.email}
                          </div>
                        </TableCell>
                        <TableCell>{row.employee.department || "—"}</TableCell>
                        <TableCell>
                          {row.structure ? (
                            <Badge variant="secondary" className="capitalize">
                              {row.structure.pay_type} ({row.structure.currency})
                            </Badge>
                          ) : (
                            <Badge variant="outline" className="text-amber-600 border-amber-500/30">
                              Not Configured
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right tabular-nums">
                          {row.structure
                            ? formatMoney(
                                row.monthly_gross_preview,
                                row.structure.currency
                              )
                            : "—"}
                        </TableCell>
                        <TableCell className="text-right font-semibold tabular-nums text-foreground">
                          {row.structure
                            ? formatMoney(
                                row.monthly_net_preview,
                                row.structure.currency
                              )
                            : "—"}
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {row.structure?.bank_name
                            ? `${row.structure.bank_name} ${
                                row.structure.bank_account_last4
                                  ? `••${row.structure.bank_account_last4}`
                                  : ""
                              }`
                            : "—"}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            variant={row.structure ? "outline" : "default"}
                            size="sm"
                            onClick={() => openStructureModal(row)}
                          >
                            <Edit className="mr-1.5 h-3.5 w-3.5" />
                            {row.structure ? "Edit" : "Configure"}
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Generate Monthly Payroll Dialog */}
      <Dialog open={generateOpen} onOpenChange={setGenerateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Run Monthly Payroll</DialogTitle>
            <DialogDescription>
              Auto-pull Present days, Half days, and Overtime hours from Attendance for all configured employees.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleGenerateRun} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="run-month">Month</Label>
                <Select
                  value={String(genForm.month)}
                  onValueChange={(v) =>
                    setGenForm({ ...genForm, month: Number(v) })
                  }
                >
                  <SelectTrigger id="run-month">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {MONTHS.map((m) => (
                      <SelectItem key={m.value} value={String(m.value)}>
                        {m.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="run-year">Year</Label>
                <Input
                  id="run-year"
                  type="number"
                  min="2020"
                  max="2100"
                  value={genForm.year}
                  onChange={(e) =>
                    setGenForm({ ...genForm, year: Number(e.target.value) })
                  }
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="run-days">Expected Working Days</Label>
              <Input
                id="run-days"
                type="number"
                min="1"
                max="31"
                value={genForm.expected_working_days}
                onChange={(e) =>
                  setGenForm({
                    ...genForm,
                    expected_working_days: Number(e.target.value),
                  })
                }
              />
            </div>

            <div className="flex items-center justify-between rounded-lg border border-border bg-muted/35 p-3">
              <div className="space-y-0.5 pr-3">
                <Label className="text-sm">Apply Attendance LOP Deduction</Label>
                <p className="text-xs text-muted-foreground">
                  Deduct prorated salary for unexcused absences below working days.
                </p>
              </div>
              <Switch
                checked={genForm.apply_lop}
                onCheckedChange={(v) => setGenForm({ ...genForm, apply_lop: v })}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="run-notes">Notes (optional)</Label>
              <Input
                id="run-notes"
                placeholder="e.g. December Q4 cycle"
                value={genForm.notes}
                onChange={(e) => setGenForm({ ...genForm, notes: e.target.value })}
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setGenerateOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={generating}>
                {generating ? "Generating..." : "Generate Draft Payroll"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Configure Salary Structure Dialog */}
      <Dialog
        open={Boolean(editingRow)}
        onOpenChange={(open) => !open && setEditingRow(null)}
      >
        <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              Salary Structure — {editingRow?.employee.name}
            </DialogTitle>
            <DialogDescription>
              Indian statutory defaults (INR ₹, PF, ESI, PT, TDS) with customizable currency and live net pay preview.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={handleSaveStructure} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Pay Type</Label>
                <Select
                  value={structForm.pay_type}
                  onValueChange={(v: "monthly" | "hourly") =>
                    setStructForm({ ...structForm, pay_type: v })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="monthly">Monthly Fixed</SelectItem>
                    <SelectItem value="hourly">Hourly Rate</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Currency</Label>
                <Select
                  value={structForm.currency}
                  onValueChange={(v) =>
                    setStructForm({ ...structForm, currency: v })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="INR">INR (₹)</SelectItem>
                    <SelectItem value="USD">USD ($)</SelectItem>
                    <SelectItem value="EUR">EUR (€)</SelectItem>
                    <SelectItem value="AED">AED</SelectItem>
                    <SelectItem value="GBP">GBP (£)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="s-basic">
                  {structForm.pay_type === "hourly" ? "Hourly Rate *" : "Basic Salary *"}
                </Label>
                <Input
                  id="s-basic"
                  type="number"
                  min="0"
                  required
                  value={structForm.basic_salary}
                  onChange={(e) =>
                    setStructForm({ ...structForm, basic_salary: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="s-hra">HRA</Label>
                <Input
                  id="s-hra"
                  type="number"
                  min="0"
                  value={structForm.hra}
                  onChange={(e) =>
                    setStructForm({ ...structForm, hra: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="s-special">Special Allowance</Label>
                <Input
                  id="s-special"
                  type="number"
                  min="0"
                  value={structForm.special_allowance}
                  onChange={(e) =>
                    setStructForm({
                      ...structForm,
                      special_allowance: e.target.value,
                    })
                  }
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="s-pf">PF (%)</Label>
                <Input
                  id="s-pf"
                  type="number"
                  step="0.1"
                  min="0"
                  max="50"
                  value={structForm.pf_percent}
                  onChange={(e) =>
                    setStructForm({ ...structForm, pf_percent: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="s-esi">ESI (%)</Label>
                <Input
                  id="s-esi"
                  type="number"
                  step="0.05"
                  min="0"
                  max="20"
                  value={structForm.esi_percent}
                  onChange={(e) =>
                    setStructForm({ ...structForm, esi_percent: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="s-pt">Prof. Tax</Label>
                <Input
                  id="s-pt"
                  type="number"
                  min="0"
                  value={structForm.professional_tax}
                  onChange={(e) =>
                    setStructForm({
                      ...structForm,
                      professional_tax: e.target.value,
                    })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="s-tds">TDS (%)</Label>
                <Input
                  id="s-tds"
                  type="number"
                  step="0.5"
                  min="0"
                  max="50"
                  value={structForm.tds_percent}
                  onChange={(e) =>
                    setStructForm({ ...structForm, tds_percent: e.target.value })
                  }
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label htmlFor="s-bank">Bank Name</Label>
                <Input
                  id="s-bank"
                  placeholder="e.g. HDFC Bank"
                  value={structForm.bank_name}
                  onChange={(e) =>
                    setStructForm({ ...structForm, bank_name: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="s-last4">Account Last 4 Digits</Label>
                <Input
                  id="s-last4"
                  maxLength={4}
                  placeholder="4821"
                  value={structForm.bank_account_last4}
                  onChange={(e) =>
                    setStructForm({
                      ...structForm,
                      bank_account_last4: e.target.value,
                    })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="s-ifsc">IFSC / Routing Code</Label>
                <Input
                  id="s-ifsc"
                  placeholder="HDFC0001234"
                  value={structForm.ifsc_code}
                  onChange={(e) =>
                    setStructForm({ ...structForm, ifsc_code: e.target.value })
                  }
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="s-pan">PAN / Tax ID</Label>
                <Input
                  id="s-pan"
                  placeholder="ABCDE1234F"
                  value={structForm.pan_number}
                  onChange={(e) =>
                    setStructForm({ ...structForm, pan_number: e.target.value })
                  }
                />
              </div>
            </div>

            {/* Live Net Pay Preview */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 rounded-xl border border-primary/25 bg-primary/5 p-3.5 text-center text-xs tabular-nums">
              <div>
                <span className="text-muted-foreground block">Est. Monthly Gross</span>
                <span className="text-sm font-bold text-foreground">
                  {formatMoney(liveStructPreview.gross, structForm.currency)}
                </span>
              </div>
              <div>
                <span className="text-muted-foreground block">Est. Deductions</span>
                <span className="text-sm font-bold text-rose-600 dark:text-rose-400">
                  -{formatMoney(liveStructPreview.totalDeductions, structForm.currency)}
                </span>
              </div>
              <div>
                <span className="text-primary font-semibold block">Est. Net Pay</span>
                <span className="text-base font-extrabold text-primary">
                  {formatMoney(liveStructPreview.net, structForm.currency)}
                </span>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingRow(null)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={savingStruct}>
                {savingStruct ? "Saving..." : "Save Salary Structure"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default PayrollManagement;
