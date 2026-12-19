import bcrypt from "bcrypt";
import env from "../src/config/env.js";
import { sequelize } from "../src/db/index.js";
import User from "../src/user/models/user.model.js";
import Employee from "../src/tms/employee/models/employee.model.js";
import Attendance from "../src/tms/employee/models/attendance.model.js";
import Project from "../src/tms/project/models/project.models.js";
import ProjectMember from "../src/tms/project/models/projectMember.model.js";
import Task from "../src/tms/task/models/task.models.js";
import TaskAssignee from "../src/tms/task/models/taskAssignee.model.js";
import TaskSubtask from "../src/tms/task/models/taskSubtask.model.js";
import TaskDependency from "../src/tms/task/models/taskDependency.model.js";
import Tasktiming from "../src/tms/task/models/tasktiming.models.js";
import TaskDiscussion from "../src/tms/task/models/taskdiscussion.models.js";
import Notification from "../src/tms/notification/models/notification.model.js";
import ActivityLog from "../src/tms/activity/activityLog.model.js";

const DEFAULT_PASSWORD = "Password@123";

function daysFromNow(offsetDays, hour = 17, minute = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  d.setHours(hour, minute, 0, 0);
  return d;
}

function dateOnlyOffset(offsetDays) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function hoursToTimeString(hours) {
  const totalSeconds = Math.max(0, Math.round(hours * 3600));
  const h = String(Math.floor(totalSeconds / 3600)).padStart(2, "0");
  const m = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, "0");
  const s = String(totalSeconds % 60).padStart(2, "0");
  return `${h}:${m}:${s}`;
}

const TEAM_MEMBERS = [
  // 3 Developer / Engineering Managers (Admin role)
  {
    key: "aarav",
    username: "Aarav Mehta",
    email: "aarav.mehta@aurelia-jewels.com",
    phone: "9845011001",
    role: "Admin",
    position: "Engineering Manager",
    department: "IT",
  },
  {
    key: "priya",
    username: "Priya Nair",
    email: "priya.nair@aurelia-jewels.com",
    phone: "9845011002",
    role: "Admin",
    position: "Product & Delivery Manager",
    department: "Operations",
  },
  {
    key: "rohan",
    username: "Rohan Kulkarni",
    email: "rohan.kulkarni@aurelia-jewels.com",
    phone: "9845011003",
    role: "Admin",
    position: "QA & Release Manager",
    department: "IT",
  },
  // 5 Core Developers (employee role)
  {
    key: "ananya",
    username: "Ananya Sharma",
    email: "ananya.sharma@aurelia-jewels.com",
    phone: "9845011004",
    role: "employee",
    position: "Senior Frontend Developer",
    department: "IT",
  },
  {
    key: "vikram",
    username: "Vikram Deshmukh",
    email: "vikram.deshmukh@aurelia-jewels.com",
    phone: "9845011005",
    role: "employee",
    position: "Senior Backend Developer",
    department: "IT",
  },
  {
    key: "sneha",
    username: "Sneha Iyer",
    email: "sneha.iyer@aurelia-jewels.com",
    phone: "9845011006",
    role: "employee",
    position: "Full-Stack & Search Engineer",
    department: "IT",
  },
  {
    key: "karthik",
    username: "Karthik Rajan",
    email: "karthik.rajan@aurelia-jewels.com",
    phone: "9845011007",
    role: "employee",
    position: "UI/UX & 3D Try-On Developer",
    department: "IT",
  },
  {
    key: "meera",
    username: "Meera Joshi",
    email: "meera.joshi@aurelia-jewels.com",
    phone: "9845011008",
    role: "employee",
    position: "QA Automation & Security Engineer",
    department: "IT",
  },
];

async function upsertUserAndEmployee(member, hashedPassword) {
  let user = await User.findOne({ where: { email: member.email } });
  if (!user) {
    user = await User.create({
      username: member.username,
      email: member.email,
      password: hashedPassword,
      phone: member.phone,
      role: member.role,
      is_active: true,
    });
  }

  let employee = await Employee.findOne({ where: { email: member.email } });
  if (!employee) {
    employee = await Employee.create({
      name: member.username,
      email: member.email,
      phone: member.phone,
      position: member.position,
      department: member.department,
      hire_date: daysFromNow(-180),
      is_active: true,
    });
  }

  return { user, employee };
}

async function seed() {
  console.log(`Connecting to SQL database (${env.NODE_ENV})...`);
  await sequelize.authenticate();

  const hashedPassword = await bcrypt.hash(DEFAULT_PASSWORD, 10);

  // 1. Seed Users & Employees
  const people = {};
  for (const member of TEAM_MEMBERS) {
    people[member.key] = await upsertUserAndEmployee(member, hashedPassword);
  }
  console.log(`Seeded/verified ${TEAM_MEMBERS.length} users & employees (3 managers + 5 developers).`);

  const allEmployeeIds = Object.values(people).map((p) => p.employee.id);

  // 2. Seed Projects
  const projectDefs = [
    {
      key: "flagship",
      name: "Aurelia Fine Jewellery — Omnichannel E-Commerce",
      description:
        "Flagship luxury jewellery e-commerce platform featuring live 22K/24K gold & diamond pricing, 360-degree ring customizer, AR virtual try-on, BIS hallmark verification, and omnichannel showroom inventory sync.",
      start_date: daysFromNow(-45),
      end_date: daysFromNow(45),
      given_enddate: daysFromNow(45),
      status: "In Progress",
      leadKey: "aarav",
      memberKeys: ["aarav", "priya", "rohan", "ananya", "vikram", "sneha", "karthik", "meera"],
      total_hours: 148.5,
    },
    {
      key: "payments",
      name: "Aurelia Payments, Gold Savings & Insured Shipping",
      description:
        "High-value multi-currency checkout (Razorpay + Stripe), 11-month Gold Savings Plan installment ledger, and insured courier tracking webhooks (Sequel & BlueDart).",
      start_date: daysFromNow(-30),
      end_date: daysFromNow(30),
      given_enddate: daysFromNow(30),
      status: "In Progress",
      leadKey: "priya",
      memberKeys: ["priya", "vikram", "sneha", "meera"],
      total_hours: 54.0,
    },
    {
      key: "security",
      name: "Aurelia Storefront Security & Flash-Sale Readiness",
      description:
        "OWASP vulnerability remediation, PCI-DSS checkout compliance, and 50k concurrent user Diwali flash-sale load testing suite.",
      start_date: daysFromNow(-10),
      end_date: daysFromNow(25),
      given_enddate: daysFromNow(25),
      status: "On Hold",
      leadKey: "rohan",
      memberKeys: ["rohan", "vikram", "meera", "ananya"],
      total_hours: 18.0,
    },
  ];

  const projects = {};
  for (const def of projectDefs) {
    const lead = people[def.leadKey];
    const teamIds = def.memberKeys.map((k) => people[k].employee.id);

    let project = await Project.findOne({ where: { name: def.name } });
    if (!project) {
      project = await Project.create({
        name: def.name,
        description: def.description,
        start_date: def.start_date,
        end_date: def.end_date,
        given_enddate: def.given_enddate,
        status: def.status,
        total_hours: def.total_hours,
        timetaken: hoursToTimeString(def.total_hours),
        project_lead: lead.employee.id,
        team_members: teamIds,
        is_active: true,
        created_by: lead.user.id,
        created_by_name: lead.user.username,
        created_by_email: lead.user.email,
      });
    }

    for (const empId of teamIds) {
      await ProjectMember.findOrCreate({
        where: { project_id: project.id, employee_id: empId },
        defaults: { project_id: project.id, employee_id: empId },
      });
    }

    projects[def.key] = project;
  }
  console.log(`Seeded/verified ${projectDefs.length} jewellery e-commerce projects.`);

  // 3. Seed Tasks, Subtasks, Assignees, Timings, Discussions & Activity Logs
  const taskDefs = [
    // Completed tasks (spread over past 6 days for realistic Completion Trend chart)
    {
      key: "catalog_schema",
      projectKey: "flagship",
      title: "Design Jewellery Catalog & Karat/Clarity Schema",
      description:
        "Normalized SQL schema for SKU variants by metal purity (18K/22K/24K/Platinum), stone clarity (VVS1-SI2), ring sizes, gross/net weight, and making charges.",
      status: "Completed",
      priority: "High",
      assignees: ["vikram", "sneha"],
      creator: "aarav",
      startOffset: -14,
      dueOffset: -6,
      completedOffset: -6,
      estimated_hours: 18,
      total_hours: 16.5,
      tags: ["database", "catalog", "gold"],
      subtasks: [
        { title: "Define metal purity & gemstone attribute tables", completed: true },
        { title: "Add SKU variant indexing for fast facet queries", completed: true },
        { title: "Write Sequelize migrations & seed sample SKUs", completed: true },
      ],
      discussions: [
        { by: "vikram", message: "Schema supports split pricing: metal weight x live rate + gemstone value + making charges + 3% GST." },
        { by: "aarav", message: "Approved! Merging into main so the pricing engine team can build on top." },
      ],
    },
    {
      key: "gold_rate_engine",
      projectKey: "flagship",
      title: "Build Live Gold & Diamond Rate Pricing Engine",
      description:
        "Scheduled bullion feed ingestion with Redis caching and automatic real-time recalculation across 4,500+ jewellery SKUs with admin margin overrides.",
      status: "Completed",
      priority: "High",
      assignees: ["vikram"],
      creator: "aarav",
      startOffset: -12,
      dueOffset: -4,
      completedOffset: -4,
      estimated_hours: 20,
      total_hours: 22.0,
      tags: ["pricing", "api", "live-rates"],
      subtasks: [
        { title: "Connect bullion API with fallback manual rate override", completed: true },
        { title: "Cache computed price breakdown per SKU in Redis", completed: true },
        { title: "Add price-lock token for active checkout sessions (15 min)", completed: true },
      ],
      discussions: [
        { by: "priya", message: "Make sure checkout locks the gold rate for 15 minutes so customers never see price jumps mid-payment." },
        { by: "vikram", message: "Done — signed rate-lock tokens are validated on order placement." },
      ],
    },
    {
      key: "storefront_pdp",
      projectKey: "flagship",
      title: "Implement Luxury Storefront Design System & PDP",
      description:
        "Build editorial luxury Product Detail Page with transparent price breakup accordion (gold weight, diamond carats, making charge, GST), size guide, and wishlist.",
      status: "Completed",
      priority: "Medium",
      assignees: ["ananya", "karthik"],
      creator: "aarav",
      startOffset: -10,
      dueOffset: -3,
      completedOffset: -3,
      estimated_hours: 24,
      total_hours: 23.5,
      tags: ["frontend", "ui", "pdp"],
      subtasks: [
        { title: "Build responsive gallery with video & macro zoom", completed: true },
        { title: "Create transparent Gold + Making + GST price breakdown drawer", completed: true },
        { title: "Implement interactive Ring & Bangle size guide modal", completed: true },
      ],
      discussions: [
        { by: "ananya", message: "PDP Lighthouse performance score is 94 on desktop after switching macro images to AVIF/WebP." },
      ],
    },
    {
      key: "checkout_payments",
      projectKey: "payments",
      title: "Integrate Razorpay & Multi-Currency Stripe Checkout",
      description:
        "Support UPI, NetBanking, Cards, No-Cost EMI for high-ticket orders (INR > 2L PAN verification), plus USD/AED/GBP international checkout via Stripe.",
      status: "Completed",
      priority: "High",
      assignees: ["vikram", "sneha"],
      creator: "priya",
      startOffset: -9,
      dueOffset: -2,
      completedOffset: -2,
      estimated_hours: 16,
      total_hours: 18.0,
      tags: ["payments", "checkout", "stripe"],
      subtasks: [
        { title: "Add mandatory PAN upload check for INR orders above ₹2,00,000", completed: true },
        { title: "Wire idempotent webhook handler for Razorpay & Stripe", completed: true },
        { title: "Verify partial refund & exchange credit flow", completed: true },
      ],
    },
    {
      key: "hallmark_viewer",
      projectKey: "flagship",
      title: "Set Up BIS HUID Hallmark & GIA Certificate Viewer",
      description:
        "Display downloadable GIA/IGI diamond grading certificates and 6-digit BIS HUID hallmark verification badges on product pages and digital order invoices.",
      status: "Completed",
      priority: "Medium",
      assignees: ["ananya", "meera"],
      creator: "rohan",
      startOffset: -6,
      dueOffset: -1,
      completedOffset: -1,
      estimated_hours: 14,
      total_hours: 12.0,
      tags: ["trust", "certificates", "pdp"],
      subtasks: [
        { title: "Render certificate modal with zoom & PDF download", completed: true },
        { title: "Validate HUID format on admin SKU import", completed: true },
      ],
    },

    // Overdue tasks (triggers Overdue KPI, red badges, and Overdue preset!)
    {
      key: "cart_lock",
      projectKey: "flagship",
      title: "Cart Reservation Lock for One-of-a-Kind Solitaires",
      description:
        "Prevent double-booking of unique high-value GIA solitaire diamonds during checkout using atomic Redis distributed locks with graceful timeout release.",
      status: "In Progress",
      priority: "High",
      assignees: ["vikram", "meera"],
      creator: "aarav",
      startOffset: -5,
      dueOffset: -2,
      estimated_hours: 12,
      total_hours: 10.5,
      tags: ["inventory", "redis", "urgent"],
      subtasks: [
        { title: "Implement Redis SET NX EX reservation lock per solitaire SKU", completed: true },
        { title: "Show live countdown timer in checkout drawer", completed: true },
        { title: "Write race-condition integration tests with 20 parallel buyers", completed: false },
      ],
      discussions: [
        { by: "rohan", message: "Flagging as high priority — we caught a race condition when two QA sessions checked out the same 2ct solitaire." },
        { by: "vikram", message: "Lock implementation is merged; Meera and I are finishing the parallel stress test today." },
      ],
    },
    {
      key: "ios_zoom_bug",
      projectKey: "flagship",
      title: "Fix High-Res Macro Zoom Lag on iOS Safari",
      description:
        "Investigate pinch-to-zoom frame drops on 4K diamond macro photos on iOS 18 Safari and switch to tiled progressive canvas loading.",
      status: "Not Started",
      priority: "High",
      assignees: ["karthik", "ananya"],
      creator: "rohan",
      startOffset: -3,
      dueOffset: -1,
      estimated_hours: 8,
      total_hours: 0,
      tags: ["performance", "ios", "bug"],
      subtasks: [
        { title: "Profile GPU memory usage on iPhone Safari", completed: false },
        { title: "Switch full-res zoom overlay to progressive tile loader", completed: false },
      ],
    },

    // In Progress tasks (due today and next few days)
    {
      key: "ar_try_on",
      projectKey: "flagship",
      title: "AR Virtual Try-On Camera for Earrings & Necklaces",
      description:
        "WebRTC + MediaPipe face landmark tracking allowing shoppers to preview earrings, chokers, and pendants live on camera with realistic metallic lighting.",
      status: "In Progress",
      priority: "High",
      assignees: ["karthik", "ananya"],
      creator: "aarav",
      startOffset: -4,
      dueOffset: 0, // Due today!
      estimated_hours: 32,
      total_hours: 19.0,
      tags: ["ar", "camera", "mobile"],
      subtasks: [
        { title: "Integrate MediaPipe face mesh landmark pipeline", completed: true },
        { title: "Map ear lobe & collarbone anchor points with smoothing", completed: true },
        { title: "Optimize PBR gold/diamond reflection shaders for mobile", completed: false },
        { title: "Add snapshot download & WhatsApp share CTA", completed: false },
      ],
      discussions: [
        { by: "karthik", message: "Earring tracking is super stable at 60fps on desktop and ~45fps on mid-range Android." },
        { by: "priya", message: "Love the demo! Let's add a quick 'Share Look on WhatsApp' button—bridal shoppers always ask family." },
      ],
    },
    {
      key: "ring_customizer",
      projectKey: "flagship",
      title: "Build 360-Degree Ring Customizer & Engraving Preview",
      description:
        "Interactive Three.js solitaire configurator letting shoppers mix band metal (Yellow/Rose/White Gold), diamond cut, carat weight, and live inner-band engraving.",
      status: "In Progress",
      priority: "High",
      assignees: ["karthik", "sneha"],
      creator: "aarav",
      startOffset: -6,
      dueOffset: 2,
      estimated_hours: 28,
      total_hours: 15.5,
      tags: ["3d", "customizer", "frontend"],
      subtasks: [
        { title: "Load compressed Draco GLTF ring & diamond models", completed: true },
        { title: "Dynamic metal finish switcher (18K Yellow, Rose, White)", completed: true },
        { title: "Connect live price recalculator to selected carat & clarity", completed: true },
        { title: "Add curved inner-band engraving typography preview", completed: false },
        { title: "Save custom ring spec to cart & order metadata", completed: false },
      ],
    },
    {
      key: "faceted_search",
      projectKey: "flagship",
      title: "Smart Faceted Search (Metal, Karat, Occasion, Budget)",
      description:
        "Sub-100ms multi-facet filtering with typo tolerance, synonym matching ('mangalsutra', 'jhumka', 'solitaire'), and dynamic price slider synced to live gold rates.",
      status: "In Progress",
      priority: "Medium",
      assignees: ["sneha"],
      creator: "priya",
      startOffset: -3,
      dueOffset: 4,
      estimated_hours: 16,
      total_hours: 9.0,
      tags: ["search", "filters", "ux"],
      subtasks: [
        { title: "Configure synonyms & Indian jewellery keyword dictionary", completed: true },
        { title: "Build URL-synced filter chips and sort controls", completed: true },
        { title: "Add 'Visual Similar Designs' recommendation rail", completed: false },
      ],
    },
    {
      key: "gold_savings_plan",
      projectKey: "payments",
      title: "11-Month Gold Savings Plan & Installment Ledger",
      description:
        "Recurring monthly gold accumulation scheme (pay 11 installments, Aurelia contributes the 12th) with automated Razorpay mandates, passbook UI, and redemption voucher.",
      status: "In Progress",
      priority: "High",
      assignees: ["vikram", "ananya"],
      creator: "priya",
      startOffset: -4,
      dueOffset: 5,
      estimated_hours: 24,
      total_hours: 11.5,
      tags: ["fintech", "subscription", "gold"],
      subtasks: [
        { title: "Design monthly installment ledger & bonus accrual rules", completed: true },
        { title: "Integrate Razorpay e-Mandate auto-debit reminders", completed: false },
        { title: "Build customer Gold Passbook & maturity calculator UI", completed: false },
        { title: "Enable one-click voucher redemption at checkout", completed: false },
      ],
    },
    {
      key: "insured_shipping",
      projectKey: "payments",
      title: "Insured Courier Tracking (Sequel & BlueDart High-Value)",
      description:
        "Automated tamper-evident AWB generation, OTP-verified doorstep delivery workflow, transit insurance certificate generation, and real-time order tracking timeline.",
      status: "In Progress",
      priority: "Medium",
      assignees: ["sneha", "meera"],
      creator: "priya",
      startOffset: -2,
      dueOffset: 6,
      estimated_hours: 14,
      total_hours: 6.0,
      tags: ["logistics", "webhooks", "shipping"],
      subtasks: [
        { title: "Integrate Sequel Logistics high-value shipment creation API", completed: true },
        { title: "Map tracking webhooks to customer timeline UI", completed: false },
      ],
    },

    // Not Started tasks
    {
      key: "bridal_booking",
      projectKey: "flagship",
      title: "Bridal Consultation Video Appointment Booking Flow",
      description:
        "Allow high-intent bridal buyers to schedule 1-on-1 live video calls with gemologists or book private showroom try-on slots with pre-selected wishlist items.",
      status: "Not Started",
      priority: "Medium",
      assignees: ["ananya", "sneha"],
      creator: "priya",
      startOffset: 1,
      dueOffset: 9,
      estimated_hours: 16,
      total_hours: 0,
      tags: ["appointments", "video", "bridal"],
      subtasks: [
        { title: "Build slot picker synced with showroom consultant calendar", completed: false },
        { title: "Attach customer wishlist items to appointment brief", completed: false },
      ],
    },
    {
      key: "gift_packaging",
      projectKey: "flagship",
      title: "Gift Packaging, Personalized Note & Tax Invoice PDF",
      description:
        "Add luxury velvet box selection, custom calligraphy gift message, hide-price gift receipt toggle, and GST-compliant HSN 7113 tax invoice PDF generator.",
      status: "Not Started",
      priority: "Low",
      assignees: ["ananya"],
      creator: "priya",
      startOffset: 2,
      dueOffset: 12,
      estimated_hours: 10,
      total_hours: 0,
      tags: ["orders", "pdf", "gifting"],
    },

    // On Hold tasks
    {
      key: "flash_sale_load_test",
      projectKey: "security",
      title: "Diwali Flash-Sale 50k Concurrent User Load Test Suite",
      description:
        "k6 load testing simulating Dhanteras & Diwali peak traffic across catalog browsing, live gold-rate updates, solitaire cart locking, and checkout spikes.",
      status: "On Hold",
      priority: "High",
      assignees: ["meera", "vikram"],
      creator: "rohan",
      startOffset: -1,
      dueOffset: 14,
      estimated_hours: 20,
      total_hours: 4.0,
      tags: ["k6", "performance", "launch"],
      subtasks: [
        { title: "Author k6 scripts for PDP, Search, and Checkout funnels", completed: true },
        { title: "Execute 50k VU stress run on staging cluster", completed: false },
      ],
      discussions: [
        { by: "rohan", message: "Holding full 50k run until the Solitaire Cart Reservation Lock tests pass." },
      ],
    },
    {
      key: "erp_sync",
      projectKey: "security",
      title: "ERP Bidirectional Sync for Retail Showroom Stock",
      description:
        "Sync physical jewellery showroom stock tags with online storefront availability every 2 minutes to prevent selling pieces purchased in-store.",
      status: "On Hold",
      priority: "Medium",
      assignees: ["vikram", "sneha"],
      creator: "aarav",
      startOffset: -2,
      dueOffset: 16,
      estimated_hours: 24,
      total_hours: 5.0,
      tags: ["erp", "sync", "inventory"],
    },
  ];

  const createdTasks = {};
  for (const def of taskDefs) {
    const project = projects[def.projectKey];
    const creator = people[def.creator];
    const assigneeEmpIds = def.assignees.map((k) => people[k].employee.id);

    let task = await Task.findOne({
      where: { title: def.title, project_id: project.id },
    });

    if (!task) {
      task = await Task.create({
        title: def.title,
        description: def.description,
        status: def.status,
        priority: def.priority,
        project_id: project.id,
        assigned_to: JSON.stringify(assigneeEmpIds),
        start_date: daysFromNow(def.startOffset, 9, 30),
        due_date_and_time: daysFromNow(def.dueOffset, 18, 0),
        end_date:
          def.status === "Completed" && def.completedOffset !== undefined
            ? daysFromNow(def.completedOffset, 16, 30)
            : null,
        estimated_hours: def.estimated_hours,
        total_hours: def.total_hours,
        timetaken: hoursToTimeString(def.total_hours),
        tags: def.tags || [],
        is_active: true,
        created_by: creator.user.id,
        created_by_name: creator.user.username,
        created_by_email: creator.user.email,
      });

      // Set realistic updatedAt for completed tasks so the 7-day completion trend chart looks great!
      if (def.status === "Completed" && def.completedOffset !== undefined) {
        const completedAt = daysFromNow(def.completedOffset, 16, 30);
        await sequelize.query(
          "UPDATE task SET updatedAt = :dt, end_date = :dt WHERE id = :id",
          { replacements: { dt: completedAt, id: task.id } }
        );
      }
    }

    // Normalized TaskAssignee join rows
    for (const empId of assigneeEmpIds) {
      await TaskAssignee.findOrCreate({
        where: { task_id: task.id, employee_id: empId },
        defaults: { task_id: task.id, employee_id: empId },
      });
    }

    // Subtasks
    if (Array.isArray(def.subtasks) && def.subtasks.length > 0) {
      const existingCount = await TaskSubtask.count({ where: { task_id: task.id } });
      if (existingCount === 0) {
        for (let i = 0; i < def.subtasks.length; i++) {
          const st = def.subtasks[i];
          await TaskSubtask.create({
            task_id: task.id,
            title: st.title,
            is_completed: st.completed,
            sort_order: i,
            completed_by: st.completed ? people[def.assignees[0]].user.id : null,
            completed_at: st.completed ? daysFromNow(-1, 15, 0) : null,
          });
        }
      }
    }

    // Task Timing entry
    if (def.total_hours > 0) {
      const existingTiming = await Tasktiming.count({ where: { task_id: task.id } });
      if (existingTiming === 0) {
        await Tasktiming.create({
          task_id: task.id,
          employee_id: assigneeEmpIds[0],
          source: "manual",
          notes: `Logged sprint engineering work on ${def.title}`,
          start_time: daysFromNow(def.startOffset, 10, 0),
          end_time: daysFromNow(Math.min(def.dueOffset, 0), 17, 0),
          duration_hours: def.total_hours,
          is_active: true,
        });
      }
    }

    // Discussions
    if (Array.isArray(def.discussions) && def.discussions.length > 0) {
      const existingDisc = await TaskDiscussion.count({ where: { task_id: task.id } });
      if (existingDisc === 0) {
        for (const d of def.discussions) {
          const author = people[d.by];
          await TaskDiscussion.create({
            task_id: task.id,
            user_id: author.user.id,
            user_name: author.user.username,
            user_email: author.user.email,
            user_role: author.user.role,
            message: d.message,
            is_active: true,
          });
        }
      }
    }

    // Activity Log
    const existingLog = await ActivityLog.count({
      where: { entity_type: "task", entity_id: task.id },
    });
    if (existingLog === 0) {
      await ActivityLog.create({
        entity_type: "task",
        entity_id: task.id,
        action: "TASK_CREATED",
        actor_id: creator.user.id,
        actor_name: creator.user.username,
        changes_json: { title: def.title, status: def.status, priority: def.priority },
      });
    }

    createdTasks[def.key] = task;
  }
  console.log(`Seeded/verified ${taskDefs.length} jewellery e-commerce tasks with subtasks, timings & discussions.`);

  // 4. Seed Task Dependencies
  const dependencyPairs = [
    ["flash_sale_load_test", "cart_lock"],
    ["flash_sale_load_test", "gold_rate_engine"],
    ["ring_customizer", "gold_rate_engine"],
    ["gold_savings_plan", "checkout_payments"],
  ];
  for (const [taskKey, depKey] of dependencyPairs) {
    const t = createdTasks[taskKey];
    const dep = createdTasks[depKey];
    if (t && dep) {
      await TaskDependency.findOrCreate({
        where: { task_id: t.id, depends_on_task_id: dep.id },
        defaults: { task_id: t.id, depends_on_task_id: dep.id },
      });
    }
  }

  // 5. Seed Attendance Records (Last 5 workdays + Today)
  let attendanceCreated = 0;
  for (const member of TEAM_MEMBERS) {
    const emp = people[member.key].employee;
    for (let offset = -5; offset <= 0; offset++) {
      const dateStr = dateOnlyOffset(offset);
      const exists = await Attendance.findOne({
        where: { employee_id: emp.id, date: dateStr },
      });
      if (exists) continue;

      if (offset === 0) {
        // Today: most team members actively checked in; 2 already completed early shift
        const finishedEarly = member.key === "rohan" || member.key === "meera";
        await Attendance.create({
          employee_id: emp.id,
          date: dateStr,
          sign_in: "09:15:00",
          sign_out: finishedEarly ? "17:45:00" : null,
          check_time: finishedEarly
            ? [{ check_in: "09:15:00", check_out: "17:45:00" }]
            : [{ check_in: "09:15:00" }],
          duration_hours: finishedEarly ? 8.5 : 5.5,
          is_active: true,
        });
      } else {
        const hrs = 7.5 + ((member.username.length + Math.abs(offset)) % 3) * 0.5;
        await Attendance.create({
          employee_id: emp.id,
          date: dateStr,
          sign_in: "09:30:00",
          sign_out: "18:00:00",
          check_time: [
            { check_in: "09:30:00", check_out: "13:00:00" },
            { check_in: "13:45:00", check_out: "18:00:00" },
          ],
          duration_hours: hrs,
          is_active: true,
        });
      }
      attendanceCreated++;
    }
  }
  console.log(`Seeded ${attendanceCreated} attendance records across the last 6 days.`);

  // 6. Seed Live Notifications for Managers & Developers
  const notificationDefs = [
    {
      recipient: "aarav",
      type: "TASK_OVERDUE",
      title: "Overdue: Cart Reservation Lock for Solitaires",
      message: "High-priority task 'Cart Reservation Lock for One-of-a-Kind Solitaires' needs review before Diwali load tests.",
      taskKey: "cart_lock",
      projectKey: "flagship",
      is_read: false,
    },
    {
      recipient: "aarav",
      type: "TASK_STATUS_UPDATED",
      title: "Live Gold & Diamond Rate Engine Completed",
      message: "Vikram Deshmukh marked 'Build Live Gold & Diamond Rate Pricing Engine' as Completed.",
      taskKey: "gold_rate_engine",
      projectKey: "flagship",
      is_read: false,
    },
    {
      recipient: "karthik",
      type: "TASK_ASSIGNED",
      title: "Due Today: AR Virtual Try-On Camera Module",
      message: "Aarav Mehta assigned you 'AR Virtual Try-On Camera for Earrings & Necklaces' — due today at 6:00 PM.",
      taskKey: "ar_try_on",
      projectKey: "flagship",
      is_read: false,
    },
    {
      recipient: "vikram",
      type: "TASK_COMMENT",
      title: "New Comment on Cart Reservation Lock",
      message: "Rohan Kulkarni commented on 'Cart Reservation Lock for One-of-a-Kind Solitaires'.",
      taskKey: "cart_lock",
      projectKey: "flagship",
      is_read: false,
    },
    {
      recipient: "ananya",
      type: "TASK_ASSIGNED",
      title: "Assigned: 11-Month Gold Savings Plan UI",
      message: "Priya Nair added you to '11-Month Gold Savings Plan & Installment Ledger'.",
      taskKey: "gold_savings_plan",
      projectKey: "payments",
      is_read: false,
    },
    {
      recipient: "meera",
      type: "TASK_DUE_REMINDER",
      title: "QA Verification Needed on Solitaire Locking",
      message: "Parallel checkout race-condition tests are pending on 'Cart Reservation Lock for One-of-a-Kind Solitaires'.",
      taskKey: "cart_lock",
      projectKey: "flagship",
      is_read: false,
    },
  ];

  let notifCreated = 0;
  for (const n of notificationDefs) {
    const recipient = people[n.recipient].user;
    const task = createdTasks[n.taskKey];
    const project = projects[n.projectKey];
    const exists = await Notification.findOne({
      where: { user_id: recipient.id, title: n.title },
    });
    if (!exists) {
      await Notification.create({
        user_id: recipient.id,
        user_email: recipient.email,
        type: n.type,
        title: n.title,
        message: n.message,
        task_id: task?.id || null,
        project_id: project?.id || null,
        is_read: n.is_read,
        is_sent: true,
        sent_at: new Date(),
        is_active: true,
      });
      notifCreated++;
    }
  }
  console.log(`Seeded ${notifCreated} live notifications.`);

  console.log("\n=== Jewellery E-Commerce Seed Complete ===");
  console.log("Login password for all seeded accounts:", DEFAULT_PASSWORD);
  console.log("Managers (Admin):");
  console.log("  - aarav.mehta@aurelia-jewels.com (Engineering Manager)");
  console.log("  - priya.nair@aurelia-jewels.com (Product & Delivery Manager)");
  console.log("  - rohan.kulkarni@aurelia-jewels.com (QA & Release Manager)");
  console.log("Developers (employee):");
  console.log("  - ananya.sharma@aurelia-jewels.com (Senior Frontend Developer)");
  console.log("  - vikram.deshmukh@aurelia-jewels.com (Senior Backend Developer)");
  console.log("  - sneha.iyer@aurelia-jewels.com (Full-Stack & Search Engineer)");
  console.log("  - karthik.rajan@aurelia-jewels.com (UI/UX & 3D Try-On Developer)");
  console.log("  - meera.joshi@aurelia-jewels.com (QA Automation & Security Engineer)");

  await sequelize.close();
  process.exit(0);
}

seed().catch((err) => {
  console.error("Failed to seed Jewellery E-Commerce dataset:", err);
  process.exit(1);
});
