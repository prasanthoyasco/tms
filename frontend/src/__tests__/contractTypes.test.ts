import { describe, expect, it } from "vitest";
import type { TaskPriority, TaskStatus, UserRole } from "../types";

describe("Frontend-backend contract types", () => {
  it("matches backend UserRole values", () => {
    const roles: UserRole[] = ["Super Admin", "Admin", "employee"];
    expect(roles).toHaveLength(3);
  });

  it("matches backend TaskStatus and TaskPriority values", () => {
    const statuses: TaskStatus[] = [
      "Not Started",
      "In Progress",
      "Completed",
      "On Hold",
      "Cancelled",
    ];
    const priorities: TaskPriority[] = ["Low", "Medium", "High"];
    expect(statuses).toContain("Not Started");
    expect(priorities).not.toContain("Urgent");
  });
});
