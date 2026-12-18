import XLSX from "xlsx";
import { sequelize } from "../../db/index.js";

function buildTaskFilters({ from, to, department, scopedProjectIds }) {
  const conditions = ["t.is_active = true", "t.deletedAt IS NULL"];
  const replacements = {};

  if (from) {
    conditions.push("t.createdAt >= :fromDate");
    replacements.fromDate = new Date(from).toISOString();
  }
  if (to) {
    const end = new Date(to);
    end.setUTCHours(23, 59, 59, 999);
    conditions.push("t.createdAt <= :toDate");
    replacements.toDate = end.toISOString();
  }
  if (department && department !== "All") {
    conditions.push(
      `EXISTS (
        SELECT 1 FROM employees e_dept
        LEFT JOIN task_assignees ta_dept ON ta_dept.employee_id = e_dept.id AND ta_dept.task_id = t.id
        WHERE e_dept.department = :department
          AND (ta_dept.task_id = t.id OR t.assigned_to = e_dept.id)
      )`
    );
    replacements.department = department;
  }
  if (Array.isArray(scopedProjectIds) && scopedProjectIds.length > 0) {
    conditions.push("t.project_id IN (:scopedProjectIds)");
    replacements.scopedProjectIds = scopedProjectIds;
  }

  return { whereSql: conditions.join(" AND "), replacements };
}

const reportService = {
  async getSummary({
    from,
    to,
    department,
    period = "weekly",
    scopedProjectIds = null,
  } = {}) {
    const { whereSql, replacements } = buildTaskFilters({
      from,
      to,
      department,
      scopedProjectIds,
    });

    // 1) Task status & overdue totals
    const [totalsRow] = await sequelize.query(
      `SELECT
        COUNT(*) AS totalTasks,
        SUM(CASE WHEN t.status = 'Completed' THEN 1 ELSE 0 END) AS completedTasks,
        SUM(CASE WHEN t.status = 'In Progress' THEN 1 ELSE 0 END) AS inProgressTasks,
        SUM(CASE WHEN t.status = 'Not Started' THEN 1 ELSE 0 END) AS notStartedTasks,
        SUM(CASE WHEN t.status = 'On Hold' THEN 1 ELSE 0 END) AS onHoldTasks,
        SUM(CASE WHEN t.status = 'Cancelled' THEN 1 ELSE 0 END) AS cancelledTasks,
        SUM(CASE WHEN t.due_date_and_time IS NOT NULL AND t.due_date_and_time < NOW() AND t.status NOT IN ('Completed', 'Cancelled') THEN 1 ELSE 0 END) AS overdueTasks,
        COALESCE(SUM(t.total_hours), 0) AS totalLoggedHours
      FROM task t
      WHERE ${whereSql}`,
      { type: sequelize.QueryTypes.SELECT, replacements }
    );

    const totalTasks = Number(totalsRow?.totalTasks || 0);
    const completedTasks = Number(totalsRow?.completedTasks || 0);
    const inProgressTasks = Number(totalsRow?.inProgressTasks || 0);
    const overdueTasks = Number(totalsRow?.overdueTasks || 0);
    const completionRate =
      totalTasks > 0 ? Number(((completedTasks / totalTasks) * 100).toFixed(1)) : 0;

    const statusBreakdown = [
      { name: "Completed", value: completedTasks },
      { name: "In Progress", value: inProgressTasks },
      { name: "Not Started", value: Number(totalsRow?.notStartedTasks || 0) },
      { name: "On Hold", value: Number(totalsRow?.onHoldTasks || 0) },
      { name: "Cancelled", value: Number(totalsRow?.cancelledTasks || 0) },
    ];

    // 2) Priority breakdown
    const priorityRows = await sequelize.query(
      `SELECT COALESCE(t.priority, 'Medium') AS priority, COUNT(*) AS cnt
       FROM task t
       WHERE ${whereSql}
       GROUP BY COALESCE(t.priority, 'Medium')`,
      { type: sequelize.QueryTypes.SELECT, replacements }
    );
    const priorityMap = new Map(priorityRows.map((r) => [r.priority, Number(r.cnt)]));
    const priorityBreakdown = ["High", "Medium", "Low"].map((name) => ({
      name,
      value: priorityMap.get(name) || 0,
    }));

    // 3) Weekly or Monthly Trend
    let trend = [];
    if (period === "monthly") {
      const monthRows = await sequelize.query(
        `SELECT
          DATE_FORMAT(t.createdAt, '%Y-%m') AS bucket,
          COUNT(*) AS created,
          SUM(CASE WHEN t.status = 'Completed' THEN 1 ELSE 0 END) AS completed
         FROM task t
         WHERE ${whereSql}
           AND t.createdAt >= DATE_SUB(NOW(), INTERVAL 5 MONTH)
         GROUP BY DATE_FORMAT(t.createdAt, '%Y-%m')
         ORDER BY bucket ASC`,
        { type: sequelize.QueryTypes.SELECT, replacements }
      );
      trend = monthRows.map((r) => ({
        label: r.bucket,
        created: Number(r.created || 0),
        completed: Number(r.completed || 0),
      }));
    } else {
      const weekRows = await sequelize.query(
        `SELECT
          YEARWEEK(t.createdAt, 1) AS bucket,
          MIN(DATE(t.createdAt)) AS weekStart,
          COUNT(*) AS created,
          SUM(CASE WHEN t.status = 'Completed' THEN 1 ELSE 0 END) AS completed
         FROM task t
         WHERE ${whereSql}
           AND t.createdAt >= DATE_SUB(NOW(), INTERVAL 28 DAY)
         GROUP BY YEARWEEK(t.createdAt, 1)
         ORDER BY bucket ASC`,
        { type: sequelize.QueryTypes.SELECT, replacements }
      );
      trend = weekRows.map((r, idx) => ({
        label: r.weekStart ? `Wk ${String(r.weekStart).slice(5)}` : `Week ${idx + 1}`,
        created: Number(r.created || 0),
        completed: Number(r.completed || 0),
      }));
    }

    // 4) Department metrics
    const deptFilter = buildTaskFilters({ from, to, scopedProjectIds });
    const departmentRows = await sequelize.query(
      `SELECT
        COALESCE(NULLIF(e.department, ''), 'Unassigned') AS name,
        COUNT(DISTINCT t.id) AS total,
        COUNT(DISTINCT CASE WHEN t.status = 'Completed' THEN t.id END) AS completed,
        COUNT(DISTINCT CASE WHEN t.status = 'In Progress' THEN t.id END) AS inProgress,
        COUNT(DISTINCT CASE WHEN t.status = 'Not Started' THEN t.id END) AS pending
       FROM task t
       LEFT JOIN task_assignees ta ON ta.task_id = t.id
       LEFT JOIN employees e ON e.id = COALESCE(ta.employee_id, t.assigned_to)
       WHERE ${deptFilter.whereSql}
       GROUP BY COALESCE(NULLIF(e.department, ''), 'Unassigned')
       ORDER BY total DESC`,
      { type: sequelize.QueryTypes.SELECT, replacements: deptFilter.replacements }
    );

    const departmentMetrics = departmentRows.map((r) => ({
      name: r.name,
      total: Number(r.total || 0),
      completed: Number(r.completed || 0),
      inProgress: Number(r.inProgress || 0),
      pending: Number(r.pending || 0),
    }));

    // 5) Top performers
    const performerRows = await sequelize.query(
      `SELECT
        e.id AS employee_id,
        COALESCE(e.name, e.email) AS name,
        COALESCE(NULLIF(e.department, ''), 'Unassigned') AS department,
        COUNT(DISTINCT t.id) AS tasksTotal,
        COUNT(DISTINCT CASE WHEN t.status = 'Completed' THEN t.id END) AS tasksCompleted,
        COALESCE((
          SELECT SUM(a.duration_hours)
          FROM attendances a
          WHERE a.employee_id = e.id AND a.deletedAt IS NULL
            ${from ? "AND a.date >= DATE(:fromDate)" : ""}
            ${to ? "AND a.date <= DATE(:toDate)" : ""}
        ), 0) AS hoursWorked
       FROM employees e
       LEFT JOIN task_assignees ta ON ta.employee_id = e.id
       LEFT JOIN task t ON (t.id = ta.task_id OR t.assigned_to = e.id) AND ${whereSql}
       WHERE e.is_active = true AND e.deleted_by IS NULL
         ${department && department !== "All" ? "AND e.department = :department" : ""}
       GROUP BY e.id, e.name, e.email, e.department
       HAVING tasksTotal > 0 OR hoursWorked > 0
       ORDER BY tasksCompleted DESC, tasksTotal DESC
       LIMIT 10`,
      { type: sequelize.QueryTypes.SELECT, replacements }
    );

    const topPerformers = performerRows.map((r) => ({
      employee_id: r.employee_id,
      name: r.name,
      department: r.department,
      tasksTotal: Number(r.tasksTotal || 0),
      tasksCompleted: Number(r.tasksCompleted || 0),
      hoursWorked: Number(Number(r.hoursWorked || 0).toFixed(2)),
    }));

    // 6) Attendance summary
    const attWhere = ["a.deletedAt IS NULL"];
    const attReplacements = {};
    if (from) {
      attWhere.push("a.date >= DATE(:fromDate)");
      attReplacements.fromDate = new Date(from).toISOString();
    }
    if (to) {
      attWhere.push("a.date <= DATE(:toDate)");
      attReplacements.toDate = new Date(to).toISOString();
    }
    if (department && department !== "All") {
      attWhere.push("e.department = :department");
      attReplacements.department = department;
    }

    const [attRow] = await sequelize.query(
      `SELECT
        COUNT(*) AS totalRecords,
        COALESCE(SUM(a.duration_hours), 0) AS totalWorkingHours,
        COALESCE(AVG(a.duration_hours), 0) AS averageWorkingHours
       FROM attendances a
       LEFT JOIN employees e ON e.id = a.employee_id
       WHERE ${attWhere.join(" AND ")}`,
      { type: sequelize.QueryTypes.SELECT, replacements: attReplacements }
    );

    return {
      totals: {
        totalTasks,
        completedTasks,
        inProgressTasks,
        overdueTasks,
        completionRate,
        totalLoggedHours: Number(Number(totalsRow?.totalLoggedHours || 0).toFixed(2)),
      },
      statusBreakdown,
      priorityBreakdown,
      trend,
      departmentMetrics,
      topPerformers,
      attendanceSummary: {
        totalRecords: Number(attRow?.totalRecords || 0),
        totalWorkingHours: Number(Number(attRow?.totalWorkingHours || 0).toFixed(2)),
        averageWorkingHours: Number(
          Number(attRow?.averageWorkingHours || 0).toFixed(2)
        ),
      },
    };
  },

  async getExportRows({ from, to, department, scopedProjectIds = null } = {}) {
    const { whereSql, replacements } = buildTaskFilters({
      from,
      to,
      department,
      scopedProjectIds,
    });

    const rows = await sequelize.query(
      `SELECT
        t.id,
        t.title,
        t.status,
        t.priority,
        p.name AS project_name,
        GROUP_CONCAT(DISTINCT COALESCE(e.name, e.email) SEPARATOR ', ') AS assignees,
        GROUP_CONCAT(DISTINCT e.department SEPARATOR ', ') AS departments,
        t.due_date_and_time AS due_date,
        COALESCE(t.estimated_hours, 0) AS estimated_hours,
        COALESCE(t.total_hours, 0) AS total_hours,
        t.createdAt
       FROM task t
       LEFT JOIN project p ON p.id = t.project_id
       LEFT JOIN task_assignees ta ON ta.task_id = t.id
       LEFT JOIN employees e ON e.id = COALESCE(ta.employee_id, t.assigned_to)
       WHERE ${whereSql}
       GROUP BY t.id, t.title, t.status, t.priority, p.name, t.due_date_and_time, t.estimated_hours, t.total_hours, t.createdAt
       ORDER BY t.createdAt DESC`,
      { type: sequelize.QueryTypes.SELECT, replacements }
    );

    return rows.map((r) => ({
      ID: r.id,
      Title: r.title || "",
      Project: r.project_name || "",
      Status: r.status || "",
      Priority: r.priority || "",
      Assignees: r.assignees || "",
      Departments: r.departments || "",
      DueDate: r.due_date ? new Date(r.due_date).toISOString() : "",
      EstimatedHours: Number(r.estimated_hours || 0),
      LoggedHours: Number(r.total_hours || 0),
      CreatedAt: r.createdAt ? new Date(r.createdAt).toISOString() : "",
    }));
  },

  buildExportBuffer(rows, format = "csv") {
    const safeRows = rows.length
      ? rows
      : [
          {
            ID: "",
            Title: "",
            Project: "",
            Status: "",
            Priority: "",
            Assignees: "",
            Departments: "",
            DueDate: "",
            EstimatedHours: 0,
            LoggedHours: 0,
            CreatedAt: "",
          },
        ];

    const worksheet = XLSX.utils.json_to_sheet(safeRows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Tasks Report");

    if (String(format).toLowerCase() === "xlsx") {
      return {
        buffer: XLSX.write(workbook, { type: "buffer", bookType: "xlsx" }),
        contentType:
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        extension: "xlsx",
      };
    }

    const csv = XLSX.utils.sheet_to_csv(worksheet);
    return {
      buffer: Buffer.from(csv, "utf-8"),
      contentType: "text/csv; charset=utf-8",
      extension: "csv",
    };
  },
};

export default reportService;
