import express from "express";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { Op } from "sequelize";
import { s3Client } from "../../config/spaces.js";
import env from "../../config/env.js";
import { verifyToken } from "../../middleware/auth.js";
import Task from "../task/models/task.models.js";
import TaskAssignee from "../task/models/taskAssignee.model.js";
import TaskDiscussion from "../task/models/taskdiscussion.models.js";
import Project from "../project/models/project.models.js";
import ProjectMember from "../project/models/projectMember.model.js";
import Employee from "../employee/models/employee.model.js";

const router = express.Router();

const SAFE_KEY_REGEX = /^(documents|products)\/[a-zA-Z0-9._-]+$/;

function isAdminRole(role) {
  return role === "Admin" || role === "Super Admin";
}

function listContainsKey(attachments, key) {
  if (!attachments) return false;
  let arr = attachments;
  if (typeof arr === "string") {
    try {
      arr = JSON.parse(arr);
    } catch {
      return false;
    }
  }
  if (!Array.isArray(arr)) return false;
  return arr.some((a) => a && (a.key === key || String(a.url || "").includes(key)));
}

async function authorizeFileAccess(key, user) {
  if (isAdminRole(user?.role)) return true;

  let employeeId = user?.employee_id || null;
  if (!employeeId && user?.email) {
    const emp = await Employee.findOne({
      where: { email: user.email },
      attributes: ["id"],
    });
    employeeId = emp?.id || null;
  }
  if (!employeeId) return false;

  // Check if file belongs to a task assigned to the employee or in a project they lead
  const [assignedRows, ledProjects, memberProjects] = await Promise.all([
    TaskAssignee.findAll({
      where: { employee_id: employeeId },
      attributes: ["task_id"],
      raw: true,
    }),
    Project.findAll({
      where: { project_lead: employeeId },
      attributes: ["id", "attachments"],
    }),
    ProjectMember.findAll({
      where: { employee_id: employeeId },
      attributes: ["project_id"],
      raw: true,
    }),
  ]);

  const ledProjectIds = ledProjects.map((p) => p.id);
  const memberProjectIds = [
    ...new Set([...ledProjectIds, ...memberProjects.map((m) => m.project_id)]),
  ];

  // 1) Check project attachments for projects the employee leads or belongs to
  for (const p of ledProjects) {
    if (listContainsKey(p.attachments, key)) return true;
  }
  if (memberProjectIds.length > 0) {
    const projects = await Project.findAll({
      where: { id: { [Op.in]: memberProjectIds } },
      attributes: ["id", "attachments"],
    });
    if (projects.some((p) => listContainsKey(p.attachments, key))) return true;
  }

  // 2) Check tasks accessible to the employee
  const taskIds = assignedRows.map((r) => r.task_id);
  const taskOr = [{ assigned_to: employeeId }];
  if (taskIds.length > 0) taskOr.push({ id: { [Op.in]: taskIds } });
  if (ledProjectIds.length > 0) taskOr.push({ project_id: { [Op.in]: ledProjectIds } });

  const accessibleTasks = await Task.findAll({
    where: { [Op.or]: taskOr },
    attributes: ["id", "attachments"],
  });
  if (accessibleTasks.some((t) => listContainsKey(t.attachments, key))) return true;

  const accessibleTaskIds = accessibleTasks.map((t) => t.id);
  if (accessibleTaskIds.length > 0) {
    const discussions = await TaskDiscussion.findAll({
      where: { task_id: { [Op.in]: accessibleTaskIds } },
      attributes: ["id", "attachments"],
    });
    if (discussions.some((d) => listContainsKey(d.attachments, key))) return true;
  }

  return false;
}

/**
 * 7.2 Short-lived Pre-Signed Spaces URL (60s)
 * GET /api/v1/tms/files/signed-url?key=documents/...
 */
router.get("/signed-url", verifyToken(), async (req, res) => {
  try {
    const key = String(req.query.key || "");
    if (!SAFE_KEY_REGEX.test(key)) {
      return res.sendError("Invalid file key", 400);
    }

    const allowed = await authorizeFileAccess(key, req.user);
    if (!allowed) {
      return res.sendError("Forbidden: You do not have access to this file", 403);
    }

    if (!env.DO_SPACES_BUCKET) {
      return res.sendError("Object storage is not configured", 503);
    }

    const command = new GetObjectCommand({
      Bucket: env.DO_SPACES_BUCKET,
      Key: key,
    });

    const expiresIn = 60;
    const signedUrl = await getSignedUrl(s3Client, command, { expiresIn });

    return res.sendSuccess(
      { url: signedUrl, expiresIn },
      "Signed URL generated successfully"
    );
  } catch (err) {
    return res.sendError(err?.message || "Failed to generate signed URL", 500);
  }
});

router.get("/download", verifyToken(), async (req, res) => {
  try {
    const key = String(req.query.key || "");
    if (!SAFE_KEY_REGEX.test(key)) {
      return res.sendError("Invalid file key", 400);
    }

    const allowed = await authorizeFileAccess(key, req.user);
    if (!allowed) {
      return res.sendError("Forbidden: You do not have access to this file", 403);
    }

    const command = new GetObjectCommand({
      Bucket: env.DO_SPACES_BUCKET,
      Key: key,
    });

    const data = await s3Client.send(command);

    if (data.ContentType) {
      res.setHeader("Content-Type", data.ContentType);
    }
    res.setHeader("Content-Disposition", "inline");
    res.setHeader("X-Content-Type-Options", "nosniff");

    if (data.Body && typeof data.Body.pipe === "function") {
      return data.Body.pipe(res);
    }

    const bytes = await data.Body.transformToByteArray();
    return res.send(Buffer.from(bytes));
  } catch (err) {
    const status = err?.$metadata?.httpStatusCode === 404 ? 404 : 500;
    return res.sendError(
      status === 404 ? "File not found" : "Failed to retrieve file",
      status
    );
  }
});

export default router;
