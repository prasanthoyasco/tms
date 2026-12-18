import { describe, expect, test } from "@jest/globals";
import { parsePaginationAndSort } from "../../src/utils/pagination.js";
import {
  generateToken,
  generateRefreshToken,
  decodeToken,
  decodeRefreshToken,
  hashToken,
  safeTokenCompare,
} from "../../src/utils/token.js";
import { createTaskSchema, updateTaskSchema } from "../../src/tms/task/dto/task.dto.js";

describe("Pagination & sort allowlist", () => {
  test("clamps limit and filters disallowed sort fields", () => {
    const res = parsePaginationAndSort(
      { page: "-2", limit: "9999", sort_by: "password", sort_order: "INVALID" },
      {
        allowedSortFields: ["createdAt", "title"],
        defaultSortBy: "createdAt",
        maxLimit: 100,
      }
    );
    expect(res).toEqual({
      page: 1,
      limit: 100,
      offset: 0,
      sort_by: "createdAt",
      sort_order: "DESC",
    });
  });

  test("accepts valid sort field and ASC order", () => {
    const res = parsePaginationAndSort(
      { page: "3", limit: "25", sort_by: "title", sort_order: "asc" },
      { allowedSortFields: ["createdAt", "title"], maxLimit: 100 }
    );
    expect(res).toEqual({
      page: 3,
      limit: 25,
      offset: 50,
      sort_by: "title",
      sort_order: "ASC",
    });
  });
});

describe("JWT & refresh token helpers", () => {
  test("signs and verifies access and refresh tokens separately", () => {
    const access = generateToken({ id: "u1", sid: "s1", role: "Admin" });
    const refresh = generateRefreshToken({ id: "u1", sid: "s1", type: "refresh" });

    expect(decodeToken(access).id).toBe("u1");
    expect(decodeRefreshToken(refresh).sid).toBe("s1");
    expect(() => decodeToken(refresh)).toThrow();
    expect(() => decodeRefreshToken(access)).toThrow();
  });

  test("hashes tokens deterministically and compares safely", () => {
    const h1 = hashToken("secret-refresh");
    const h2 = hashToken("secret-refresh");
    const h3 = hashToken("other-refresh");
    expect(safeTokenCompare(h1, h2)).toBe(true);
    expect(safeTokenCompare(h1, h3)).toBe(false);
  });
});

describe("Task DTO validation", () => {
  const validProject = "11111111-1111-4111-8111-111111111111";
  const validEmp1 = "22222222-2222-4222-8222-222222222222";
  const validEmp2 = "33333333-3333-4333-8333-333333333333";

  test("coerces single UUID string and JSON array string for assigned_to", () => {
    const single = createTaskSchema.parse({
      title: "Fix auth",
      project_id: validProject,
      assigned_to: validEmp1,
    });
    expect(single.assigned_to).toEqual([validEmp1]);

    const multi = createTaskSchema.parse({
      title: "Fix auth",
      project_id: validProject,
      assigned_to: JSON.stringify([validEmp1, validEmp2]),
    });
    expect(multi.assigned_to).toEqual([validEmp1, validEmp2]);
  });

  test("rejects unsupported status values", () => {
    expect(() =>
      updateTaskSchema.parse({ status: "To Do" })
    ).toThrow();
  });
});
