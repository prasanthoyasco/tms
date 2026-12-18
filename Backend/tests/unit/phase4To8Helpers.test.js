import { describe, expect, test } from "@jest/globals";
import * as OTPAuth from "otpauth";
import { computeNextRunAt } from "../../src/tms/task/service/recurringTask.service.js";
import { parseMentions } from "../../src/tms/task/service/taskdiscussion.service.js";
import {
  encryptSecret,
  decryptSecret,
  generateTotpEnrollment,
  verifyTotpCode,
} from "../../src/utils/totp.js";
import reportService from "../../src/tms/reports/report.service.js";
import {
  createTaskSchema,
  createSubtaskSchema,
  createManualTimingSchema,
  createDependencySchema,
} from "../../src/tms/task/dto/task.dto.js";

describe("Phase 4-8 Unit Tests", () => {
  test("computeNextRunAt advances daily, weekly, and monthly intervals", () => {
    const base = new Date("2026-01-10T09:00:00.000Z");

    const nextDaily = computeNextRunAt(base, { frequency: "daily", interval: 2 });
    expect(nextDaily.toISOString()).toBe("2026-01-12T09:00:00.000Z");

    const nextWeekly = computeNextRunAt(base, { frequency: "weekly", interval: 1 });
    expect(nextWeekly.toISOString()).toBe("2026-01-17T09:00:00.000Z");

    const nextMonthly = computeNextRunAt(base, { frequency: "monthly", interval: 1 });
    expect(nextMonthly.toISOString()).toBe("2026-02-10T09:00:00.000Z");
  });

  test("parseMentions extracts unique lowercase @username and @email handles", () => {
    const mentions = parseMentions(
      "Hey @Alice and @bob.smith@example.com, please review with @alice!"
    );
    expect(mentions).toEqual(["alice", "bob.smith@example.com"]);
  });

  test("TOTP secret encryption round-trips and verifies valid 6-digit codes", () => {
    const { secret, otpauthUrl } = generateTotpEnrollment("admin@example.com");
    expect(secret).toBeTruthy();
    expect(otpauthUrl).toContain("otpauth://totp/");

    const encrypted = encryptSecret(secret);
    expect(encrypted).not.toContain(secret);
    expect(decryptSecret(encrypted)).toBe(secret);

    const totp = new OTPAuth.TOTP({
      algorithm: "SHA1",
      digits: 6,
      period: 30,
      secret: OTPAuth.Secret.fromBase32(secret),
    });
    const currentCode = totp.generate();
    expect(verifyTotpCode(secret, currentCode)).toBe(true);
    expect(verifyTotpCode(secret, "000000")).toBe(false);
  });

  test("reportService.buildExportBuffer generates valid CSV and XLSX buffers", () => {
    const sample = [
      {
        ID: "1",
        Title: "Build Reports",
        Project: "Core",
        Status: "Completed",
        Priority: "High",
        Assignees: "Alice",
        Departments: "IT",
        DueDate: "2026-12-20T00:00:00.000Z",
        EstimatedHours: 4,
        LoggedHours: 3.5,
        CreatedAt: "2026-12-17T00:00:00.000Z",
      },
    ];

    const csvOut = reportService.buildExportBuffer(sample, "csv");
    expect(csvOut.extension).toBe("csv");
    expect(csvOut.buffer.toString("utf-8")).toContain("Build Reports");

    const xlsxOut = reportService.buildExportBuffer(sample, "xlsx");
    expect(xlsxOut.extension).toBe("xlsx");
    expect(Buffer.isBuffer(xlsxOut.buffer)).toBe(true);
    // ZIP/XLSX magic header "PK"
    expect(xlsxOut.buffer[0]).toBe(0x50);
    expect(xlsxOut.buffer[1]).toBe(0x4b);
  });

  test("Phase 4 task DTO schemas validate subtasks, tags, estimates, timings, and dependencies", () => {
    const parsedTask = createTaskSchema.parse({
      title: "Ship Phase 4",
      project_id: "11111111-1111-4111-8111-111111111111",
      assigned_to: ["22222222-2222-4222-8222-222222222222"],
      estimated_hours: "5.5",
      tags: "backend, urgent",
      subtasks: JSON.stringify([{ title: "Add migration" }]),
    });
    expect(parsedTask.estimated_hours).toBe(5.5);
    expect(parsedTask.tags).toEqual(["backend", "urgent"]);
    expect(parsedTask.subtasks).toHaveLength(1);

    expect(createSubtaskSchema.parse({ title: "Write tests" }).title).toBe(
      "Write tests"
    );
    expect(
      createManualTimingSchema.parse({ duration_hours: 1.5, notes: "Pairing" })
        .duration_hours
    ).toBe(1.5);
    expect(
      createDependencySchema.parse({
        depends_on_task_id: "33333333-3333-4333-8333-333333333333",
      }).depends_on_task_id
    ).toBe("33333333-3333-4333-8333-333333333333");
  });
});
