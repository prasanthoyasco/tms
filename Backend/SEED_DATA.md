# Jewellery E-Commerce Seed Data Reference

Reference guide for the seeded **Aurelia Fine Jewellery — Omnichannel E-Commerce** SQL dataset in the Atelier Task Management System.

---

## How to Run / Re-seed

From the `Backend/` directory:

```bash
# Seed Super Admin (if not already present)
npm run seed:admin

# Seed Jewellery E-Commerce dataset (idempotent — safe to re-run anytime)
npm run seed:jewellery
```

Script location: [`Backend/scripts/seedJewelleryEcommerce.js`](./scripts/seedJewelleryEcommerce.js)

---

## Login Credentials

> **Default password for all seeded accounts:** `Password@123`

### Managers (`Admin` Role)

| Name | Email | Role | Position | Department | Primary Project Lead |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Aarav Mehta** | `aarav.mehta@aurelia-jewels.com` | `Admin` | Engineering Manager | IT | Aurelia Fine Jewellery — Omnichannel E-Commerce |
| **Priya Nair** | `priya.nair@aurelia-jewels.com` | `Admin` | Product & Delivery Manager | Operations | Aurelia Payments, Gold Savings & Insured Shipping |
| **Rohan Kulkarni** | `rohan.kulkarni@aurelia-jewels.com` | `Admin` | QA & Release Manager | IT | Aurelia Storefront Security & Flash-Sale Readiness |

### Developers (`employee` Role)

| Name | Email | Role | Position | Department |
| :--- | :--- | :--- | :--- | :--- |
| **Ananya Sharma** | `ananya.sharma@aurelia-jewels.com` | `employee` | Senior Frontend Developer | IT |
| **Vikram Deshmukh** | `vikram.deshmukh@aurelia-jewels.com` | `employee` | Senior Backend Developer | IT |
| **Sneha Iyer** | `sneha.iyer@aurelia-jewels.com` | `employee` | Full-Stack & Search Engineer | IT |
| **Karthik Rajan** | `karthik.rajan@aurelia-jewels.com` | `employee` | UI/UX & 3D Try-On Developer | IT |
| **Meera Joshi** | `meera.joshi@aurelia-jewels.com` | `employee` | QA Automation & Security Engineer | IT |

---

## Seeded Projects (3)

1. **Aurelia Fine Jewellery — Omnichannel E-Commerce** (`In Progress`, Lead: Aarav Mehta, 8 members)
   - Live 22K/24K gold & diamond rate engine, 360° ring customizer, AR virtual try-on, BIS HUID hallmark & GIA certificate viewer, luxury PDP, and bridal consultation booking.
2. **Aurelia Payments, Gold Savings & Insured Shipping** (`In Progress`, Lead: Priya Nair, 4 members)
   - Razorpay + multi-currency Stripe checkout, 11-month Gold Savings Plan installment ledger, and Sequel/BlueDart high-value insured logistics tracking.
3. **Aurelia Storefront Security & Flash-Sale Readiness** (`On Hold`, Lead: Rohan Kulkarni, 4 members)
   - Diwali 50k concurrent user k6 load test suite and bidirectional retail showroom ERP stock sync.

---

## Seeded Tasks Overview (16 Tasks, 41 Subtasks, 4 Dependencies)

### Completed (5 — spread across past 6 days for the 7-day trend chart)
- **Design Jewellery Catalog & Karat/Clarity Schema** — Vikram, Sneha (`High`)
- **Build Live Gold & Diamond Rate Pricing Engine** — Vikram (`High`)
- **Implement Luxury Storefront Design System & PDP** — Ananya, Karthik (`Medium`)
- **Integrate Razorpay & Multi-Currency Stripe Checkout** — Vikram, Sneha (`High`)
- **Set Up BIS HUID Hallmark & GIA Certificate Viewer** — Ananya, Meera (`Medium`)

### Overdue (2 — triggers Overdue KPI & red Kanban badges)
- **Cart Reservation Lock for One-of-a-Kind Solitaires** — Vikram, Meera (`In Progress`, `High`)
- **Fix High-Res Macro Zoom Lag on iOS Safari** — Karthik, Ananya (`Not Started`, `High`)

### In Progress (5 — includes Due Today)
- **AR Virtual Try-On Camera for Earrings & Necklaces** — Karthik, Ananya (`High`, **Due Today**)
- **Build 360-Degree Ring Customizer & Engraving Preview** — Karthik, Sneha (`High`)
- **Smart Faceted Search (Metal, Karat, Occasion, Budget)** — Sneha (`Medium`)
- **11-Month Gold Savings Plan & Installment Ledger** — Vikram, Ananya (`High`)
- **Insured Courier Tracking (Sequel & BlueDart High-Value)** — Sneha, Meera (`Medium`)

### Not Started (2)
- **Bridal Consultation Video Appointment Booking Flow** — Ananya, Sneha (`Medium`)
- **Gift Packaging, Personalized Note & Tax Invoice PDF** — Ananya (`Low`)

### On Hold (2)
- **Diwali Flash-Sale 50k Concurrent User Load Test Suite** — Meera, Vikram (`High`)
- **ERP Bidirectional Sync for Retail Showroom Stock** — Vikram, Sneha (`Medium`)

---

## Additional Seeded Records

- **Attendance (`attendances`)**: 48 records across the last 5 days + today (all 8 team members, mix of active checked-in shifts and completed shifts).
- **Task Timings (`tasktimings`)**: 13 sprint hour log entries powering Time Tracking progress bars and timesheet summaries.
- **Task Discussions (`task_discussion`)**: 10 realistic manager/developer review threads.
- **Live Notifications (`notifications`)**: 6 unread notifications across managers and developers.
- **Activity Logs (`activity_logs`)**: 16 audit timeline entries.

---

## Employee Payroll Seed Data

Re-run safely anytime (idempotent):

```powershell
cd Backend
npm run seed:payroll
```

### Seeded Salary Structures (`employee_salary_structures` — 8 rows, INR)

| Employee | Role | Monthly Gross (₹) | Basic (₹) | HRA (₹) | Special + Other (₹) | PF / PT / TDS | Bank (Last 4) |
|---|---|---:|---:|---:|---:|---|---|
| **Aarav Mehta** | Engineering Manager | ₹1,45,000 | ₹75,000 | ₹30,000 | ₹40,000 | 12% / ₹200 / 10% | HDFC `4821` |
| **Priya Nair** | Product & Delivery Manager | ₹1,30,000 | ₹68,000 | ₹27,200 | ₹34,800 | 12% / ₹200 / 10% | ICICI `9104` |
| **Rohan Kulkarni** | QA & Release Manager | ₹1,15,000 | ₹60,000 | ₹24,000 | ₹31,000 | 12% / ₹200 / 8% | Axis `3372` |
| **Vikram Deshmukh** | Senior Backend Developer | ₹1,05,000 | ₹55,000 | ₹22,000 | ₹28,000 | 12% / ₹200 / 7.5% | Kotak `6618` |
| **Ananya Sharma** | Senior Frontend Developer | ₹1,00,000 | ₹52,000 | ₹20,800 | ₹27,200 | 12% / ₹200 / 7% | HDFC `7745` |
| **Sneha Iyer** | Full-Stack & Search Engineer | ₹85,000 | ₹45,000 | ₹18,000 | ₹22,000 | 12% / ₹200 / 5% | ICICI `2059` |
| **Karthik Rajan** | UI/UX & 3D Try-On Developer | ₹80,000 | ₹42,000 | ₹16,800 | ₹21,200 | 12% / ₹200 / 5% | SBI `5583` |
| **Meera Joshi** | QA Automation & Security Engineer | ₹72,000 | ₹38,000 | ₹15,200 | ₹18,800 | 12% / ₹200 / 3% | Axis `8910` |

### Seeded Payroll Runs (`payroll_runs` — 2 rows, `payslips` — 16 rows)

1. **Previous Month (`Paid`)** — Disbursed via `NEFT-AURELIA-YYYY-MM` with milestone bonuses for Ananya Sharma (₹5,000) and Vikram Deshmukh (₹4,500) plus reimbursement for Priya Nair (₹2,500). Employees immediately see this Paid payslip with YTD totals and A4 PDF printing under **My Payslips** (`/my-payslips`).
2. **Current Month (`Draft`)** — Linked to live `attendances` records so Admins can test **Recalculate**, **Adjust** (bonus/reimbursement/paid leave/custom deduction), **Approve**, **Mark Paid**, and **Excel / Bank CSV Export** under **Payroll** (`/payroll`).
