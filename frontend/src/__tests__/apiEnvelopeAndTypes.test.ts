import { describe, expect, it } from "vitest";
import { unwrapResponse } from "../lib/apiClient";
import type { Task, Subtask, TaskDependency, TaskTiming, User } from "../types";

describe("Unified API envelope & Phase 4-8 frontend contracts", () => {
  it("unwrapResponse extracts data from AxiosResponse with unified envelope", () => {
    const axiosLike = {
      status: 200,
      headers: {},
      data: {
        status: "success",
        message: "OK",
        data: { id: "u-1", username: "Alice" },
      },
    } as any;

    const result = unwrapResponse<{ id: string; username: string }>(axiosLike);
    expect(result).toEqual({ id: "u-1", username: "Alice" });
  });

  it("unwrapResponse handles raw payloads gracefully", () => {
    const raw = { id: "t-1", title: "Direct payload" };
    expect(unwrapResponse(raw)).toEqual(raw);
  });

  it("supports Phase 4-8 types for Task, Subtask, Dependency, Timing, and User", () => {
    const subtask: Subtask = { id: "s-1", title: "Step 1", completed: true, is_completed: true };
    const dep: TaskDependency = {
      id: "d-1",
      task_id: "t-2",
      depends_on_task_id: "t-1",
      prerequisite: { id: "t-1", title: "Prereq", status: "Completed" },
    };
    const timing: TaskTiming = {
      id: "tm-1",
      task_id: "t-2",
      employee_id: "e-1",
      source: "manual",
      duration_hours: 2.5,
    };
    const task: Task = {
      id: "t-2",
      title: "Main Task",
      description: "Details",
      status: "In Progress",
      priority: "High",
      assignedTo: ["e-1"],
      createdAt: new Date().toISOString(),
      project: "Core",
      tags: ["backend"],
      estimated_hours: 5,
      estimatedTime: 5,
      subtasks: [subtask],
      dependencies: [dep],
      recurrence_rule: { frequency: "weekly", interval: 1 },
    };
    const admin: User = {
      id: "u-1",
      username: "Admin",
      email: "admin@example.com",
      role: "Admin",
      totp_enabled: true,
    };

    expect(task.subtasks?.[0].completed).toBe(true);
    expect(task.dependencies?.[0].prerequisite?.status).toBe("Completed");
    expect(timing.source).toBe("manual");
    expect(admin.totp_enabled).toBe(true);
  });
});
