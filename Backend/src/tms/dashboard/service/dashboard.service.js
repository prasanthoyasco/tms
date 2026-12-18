import Task from "../../task/models/task.models.js";
import TaskAssignee from "../../task/models/taskAssignee.model.js";
import "../../task/models/index.js";
import Project from "../../project/models/project.models.js";
import Employee from "../../employee/models/employee.model.js";
import Attendance from "../../employee/models/attendance.model.js";
import { Op } from "sequelize";
import { sequelize } from "../../../db/index.js";

const dashboardService = {
  /**
   * Get Admin Dashboard Statistics
   */
  async getAdminDashboard() {
    try {
      // Get date ranges
      const today = new Date();
      const startOfToday = new Date(today.setHours(0, 0, 0, 0));
      const endOfToday = new Date(today.setHours(23, 59, 59, 999));
      
      const startOfWeek = new Date(today);
      startOfWeek.setDate(today.getDate() - today.getDay());
      startOfWeek.setHours(0, 0, 0, 0);
      
      const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);

      // Task Statistics
      const [
        totalTasks,
        completedTasks,
        inProgressTasks,
        notStartedTasks,
        onHoldTasks,
        tasksCreatedToday,
        tasksCreatedThisWeek,
        tasksCreatedThisMonth,
        overdueTasks,
      ] = await Promise.all([
        Task.count({ where: { is_active: true } }),
        Task.count({ where: { status: "Completed", is_active: true } }),
        Task.count({ where: { status: "In Progress", is_active: true } }),
        Task.count({ where: { status: "Not Started", is_active: true } }),
        Task.count({ where: { status: "On Hold", is_active: true } }),
        Task.count({
          where: {
            createdAt: { [Op.between]: [startOfToday, endOfToday] },
            is_active: true,
          },
        }),
        Task.count({
          where: {
            createdAt: { [Op.gte]: startOfWeek },
            is_active: true,
          },
        }),
        Task.count({
          where: {
            createdAt: { [Op.gte]: startOfMonth },
            is_active: true,
          },
        }),
        Task.count({
          where: {
            due_date_and_time: { [Op.lt]: new Date() },
            status: { [Op.notIn]: ["Completed", "Cancelled"] },
            is_active: true,
          },
        }),
      ]);

      // Project Statistics
      const [totalProjects, activeProjects, completedProjects] =
        await Promise.all([
          Project.count({ where: { is_active: true } }),
          Project.count({
            where: { status: { [Op.ne]: "Completed" }, is_active: true },
          }),
          Project.count({ where: { status: "Completed", is_active: true } }),
        ]);

      // Employee Statistics
      const [totalEmployees, activeEmployees, todayAttendance] =
        await Promise.all([
          Employee.count({ where: { is_active: true } }),
          Employee.count({ where: { is_active: true } }),
          Attendance.count({
            where: {
              date: {
                [Op.between]: [
                  startOfToday.toISOString().split("T")[0],
                  endOfToday.toISOString().split("T")[0],
                ],
              },
            },
          }),
        ]);

      // Task Priority Distribution
      const tasksByPriority = await Task.findAll({
        attributes: [
          "priority",
          [sequelize.fn("COUNT", sequelize.col("id")), "count"],
        ],
        where: { is_active: true },
        group: ["priority"],
        raw: true,
      });

      // Tasks by Status (for charts)
      const tasksByStatus = [
        { name: "Not Started", value: notStartedTasks },
        { name: "In Progress", value: inProgressTasks },
        { name: "On Hold", value: onHoldTasks },
        { name: "Completed", value: completedTasks },
      ];

      // Recent Tasks
      const recentTasks = await Task.findAll({
        limit: 10,
        order: [["createdAt", "DESC"]],
        where: { is_active: true },
        include: [
          {
            model: Project,
            as: "project",
            attributes: ["id", "name"],
          },
          {
            model: Employee,
            as: "assignees",
            attributes: ["id", "name", "email"],
            through: { attributes: [] },
          },
        ],
      });

      // Task completion trend (last 7 days)
      const last7Days = [];
      for (let i = 6; i >= 0; i--) {
        const date = new Date();
        date.setDate(date.getDate() - i);
        date.setHours(0, 0, 0, 0);
        const nextDate = new Date(date);
        nextDate.setDate(nextDate.getDate() + 1);

        const completed = await Task.count({
          where: {
            status: "Completed",
            updatedAt: { [Op.between]: [date, nextDate] },
            is_active: true,
          },
        });

        last7Days.push({
          date: date.toISOString().split("T")[0],
          completed,
        });
      }

      return {
        tasks: {
          total: totalTasks,
          completed: completedTasks,
          inProgress: inProgressTasks,
          notStarted: notStartedTasks,
          onHold: onHoldTasks,
          overdue: overdueTasks,
          createdToday: tasksCreatedToday,
          createdThisWeek: tasksCreatedThisWeek,
          createdThisMonth: tasksCreatedThisMonth,
          byStatus: tasksByStatus,
          byPriority: tasksByPriority,
          completionTrend: last7Days,
        },
        projects: {
          total: totalProjects,
          active: activeProjects,
          completed: completedProjects,
        },
        employees: {
          total: totalEmployees,
          active: activeEmployees,
          presentToday: todayAttendance,
        },
        recentTasks,
      };
    } catch (error) {
      console.error("Error fetching admin dashboard:", error);
      throw error;
    }
  },

  /**
   * Get Employee Dashboard Statistics
   */
  async getEmployeeDashboard(employeeId) {
    try {
      const today = new Date();
      const startOfToday = new Date(today.setHours(0, 0, 0, 0));
      const endOfToday = new Date(today.setHours(23, 59, 59, 999));

      const assignedRows = await TaskAssignee.findAll({
        where: { employee_id: employeeId },
        attributes: ["task_id"],
        raw: true,
      });
      const assignedTaskIds = assignedRows.map((r) => r.task_id);
      const employeeTaskScope =
        assignedTaskIds.length > 0
          ? { [Op.or]: [{ id: { [Op.in]: assignedTaskIds } }, { assigned_to: employeeId }] }
          : { assigned_to: employeeId };

      // Employee's Task Statistics
      const [
        myTasks,
        myCompletedTasks,
        myInProgressTasks,
        myPendingTasks,
        myOverdueTasks,
      ] = await Promise.all([
        Task.count({
          where: { ...employeeTaskScope, is_active: true },
        }),
        Task.count({
          where: {
            ...employeeTaskScope,
            status: "Completed",
            is_active: true,
          },
        }),
        Task.count({
          where: {
            ...employeeTaskScope,
            status: "In Progress",
            is_active: true,
          },
        }),
        Task.count({
          where: {
            ...employeeTaskScope,
            status: "Not Started",
            is_active: true,
          },
        }),
        Task.count({
          where: {
            ...employeeTaskScope,
            due_date_and_time: { [Op.lt]: new Date() },
            status: { [Op.notIn]: ["Completed", "Cancelled"] },
            is_active: true,
          },
        }),
      ]);

      // Today's Attendance
      const todayAttendance = await Attendance.findOne({
        where: {
          employee_id: employeeId,
          date: {
            [Op.between]: [
              startOfToday.toISOString().split("T")[0],
              endOfToday.toISOString().split("T")[0],
            ],
          },
        },
      });

      // My Tasks by Status
      const myTasksByStatus = [
        { name: "Pending", value: myPendingTasks },
        { name: "In Progress", value: myInProgressTasks },
        { name: "Completed", value: myCompletedTasks },
      ];

      // My Recent Tasks
      const myRecentTasks = await Task.findAll({
        where: { ...employeeTaskScope, is_active: true },
        limit: 10,
        order: [["createdAt", "DESC"]],
        include: [
          {
            model: Project,
            as: "project",
            attributes: ["id", "name"],
          },
          {
            model: Employee,
            as: "assignees",
            attributes: ["id", "name", "email"],
            through: { attributes: [] },
          },
        ],
      });

      // My Task Priority Distribution
      const myTasksByPriority = await Task.findAll({
        attributes: [
          "priority",
          [sequelize.fn("COUNT", sequelize.col("id")), "count"],
        ],
        where: { ...employeeTaskScope, is_active: true },
        group: ["priority"],
        raw: true,
      });

      // My completion trend (last 7 days)
      const last7Days = [];
      for (let i = 6; i >= 0; i--) {
        const date = new Date();
        date.setDate(date.getDate() - i);
        date.setHours(0, 0, 0, 0);
        const nextDate = new Date(date);
        nextDate.setDate(nextDate.getDate() + 1);

        const completed = await Task.count({
          where: {
            ...employeeTaskScope,
            status: "Completed",
            updatedAt: { [Op.between]: [date, nextDate] },
            is_active: true,
          },
        });

        last7Days.push({
          date: date.toISOString().split("T")[0],
          completed,
        });
      }

      return {
        tasks: {
          total: myTasks,
          completed: myCompletedTasks,
          inProgress: myInProgressTasks,
          pending: myPendingTasks,
          overdue: myOverdueTasks,
          byStatus: myTasksByStatus,
          byPriority: myTasksByPriority,
          completionTrend: last7Days,
        },
        attendance: todayAttendance,
        recentTasks: myRecentTasks,
      };
    } catch (error) {
      console.error("Error fetching employee dashboard:", error);
      throw error;
    }
  },
};

export default dashboardService;
