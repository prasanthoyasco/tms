import { jest, describe, expect, test, beforeEach } from "@jest/globals";
import request from "supertest";
import { generateToken } from "../../src/utils/token.js";

const mockAuthenticate = jest.fn();
const mockUserFindByPk = jest.fn();
const mockSessionFindOne = jest.fn();
const mockEmployeeFindOne = jest.fn();
const mockTaskGetById = jest.fn();
const mockProjectFindAll = jest.fn();
const mockProjectFindByPk = jest.fn();

const noopModel = () => ({
  belongsTo: jest.fn(),
  hasMany: jest.fn(),
  belongsToMany: jest.fn(),
  findByPk: mockProjectFindByPk,
  findOne: jest.fn(),
  findAll: mockProjectFindAll,
  findAndCountAll: jest.fn(),
  findOrCreate: jest.fn(),
  count: jest.fn(),
  create: jest.fn(),
  update: jest.fn(),
  destroy: jest.fn(),
  bulkCreate: jest.fn(),
});

jest.unstable_mockModule("../../src/db/index.js", () => ({
  sequelize: {
    authenticate: mockAuthenticate,
    define: noopModel,
    transaction: jest.fn(),
    query: jest.fn(),
    fn: jest.fn(),
    col: jest.fn(),
    where: jest.fn(),
  },
}));

jest.unstable_mockModule("../../src/user/models/user.model.js", () => ({
  default: {
    findByPk: mockUserFindByPk,
    findOne: jest.fn(),
    findAll: jest.fn(),
    hasMany: jest.fn(),
    belongsTo: jest.fn(),
  },
}));

jest.unstable_mockModule("../../src/user/models/userSession.model.js", () => ({
  default: {
    findOne: mockSessionFindOne,
    findAll: jest.fn(),
    update: jest.fn(),
  },
}));

jest.unstable_mockModule("../../src/tms/employee/models/employee.model.js", () => ({
  default: {
    findOne: mockEmployeeFindOne,
    findByPk: jest.fn(),
    findAll: jest.fn(),
    hasMany: jest.fn(),
    belongsTo: jest.fn(),
    belongsToMany: jest.fn(),
  },
}));

jest.unstable_mockModule("../../src/tms/task/service/task.service.js", () => ({
  default: { getById: mockTaskGetById },
}));

const { default: app } = await import("../../src/index.js");

describe("Health, auth, metrics & RBAC boundaries (Phases 1-8)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuthenticate.mockResolvedValue(true);
    mockProjectFindAll.mockResolvedValue([]);
    mockProjectFindByPk.mockResolvedValue(null);
  });

  test("GET /health returns 200 ok", async () => {
    const res = await request(app).get("/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
  });

  test("GET /ready returns 503 when DB is unavailable", async () => {
    mockAuthenticate.mockRejectedValueOnce(new Error("DB down"));
    const res = await request(app).get("/ready");
    expect(res.status).toBe(503);
    expect(res.body.status).toBe("not_ready");
  });

  test("GET /metrics returns Prometheus metrics payload", async () => {
    const res = await request(app).get("/metrics");
    expect(res.status).toBe(200);
    expect(res.text).toContain("tms_sse_active_connections");
  });

  test("POST /api/v1/user/logout rejects unauthenticated requests with 401", async () => {
    const res = await request(app).post("/api/v1/user/logout");
    expect(res.status).toBe(401);
  });

  test("GET /api/v1/tms/events rejects unauthenticated SSE requests with 401", async () => {
    const res = await request(app).get("/api/v1/tms/events");
    expect(res.status).toBe(401);
  });

  test("GET /api/v1/user/sessions rejects unauthenticated requests with 401", async () => {
    const res = await request(app).get("/api/v1/user/sessions");
    expect(res.status).toBe(401);
  });

  test("GET /api/v1/tms/dashboard/admin denies employee role with 403", async () => {
    const token = generateToken({
      id: "user-emp-1",
      email: "emp@example.com",
      username: "emp",
      role: "employee",
      sid: "sess-1",
    });

    mockUserFindByPk.mockResolvedValueOnce({
      id: "user-emp-1",
      username: "emp",
      email: "emp@example.com",
      role: "employee",
      is_active: true,
      deleted_by: null,
    });
    mockSessionFindOne.mockResolvedValueOnce({ id: "sess-1" });

    const res = await request(app)
      .get("/api/v1/tms/dashboard/admin")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(403);
  });

  test("GET /api/v1/tms/reports/summary denies non-lead employee with 403", async () => {
    const token = generateToken({
      id: "user-emp-1",
      email: "emp@example.com",
      username: "emp",
      role: "employee",
      employee_id: "emp-1",
      sid: "sess-1",
    });

    mockUserFindByPk.mockResolvedValueOnce({
      id: "user-emp-1",
      username: "emp",
      email: "emp@example.com",
      role: "employee",
      is_active: true,
      deleted_by: null,
    });
    mockSessionFindOne.mockResolvedValueOnce({ id: "sess-1" });
    mockProjectFindAll.mockResolvedValueOnce([]);

    const res = await request(app)
      .get("/api/v1/tms/reports/summary")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(403);
  });

  test("GET /api/v1/tms/activity denies global audit log listing to employee role", async () => {
    const token = generateToken({
      id: "user-emp-1",
      email: "emp@example.com",
      username: "emp",
      role: "employee",
      employee_id: "emp-1",
      sid: "sess-1",
    });

    mockUserFindByPk.mockResolvedValueOnce({
      id: "user-emp-1",
      username: "emp",
      email: "emp@example.com",
      role: "employee",
      is_active: true,
      deleted_by: null,
    });
    mockSessionFindOne.mockResolvedValueOnce({ id: "sess-1" });

    const res = await request(app)
      .get("/api/v1/tms/activity")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(403);
  });

  test("PUT /api/v1/tms/task/task/:id forbids non-lead employee from changing project_id", async () => {
    const token = generateToken({
      id: "user-emp-1",
      email: "emp@example.com",
      username: "emp",
      role: "employee",
      employee_id: "emp-1",
      sid: "sess-1",
    });

    mockUserFindByPk.mockResolvedValueOnce({
      id: "user-emp-1",
      username: "emp",
      email: "emp@example.com",
      role: "employee",
      is_active: true,
      deleted_by: null,
    });
    mockSessionFindOne.mockResolvedValueOnce({ id: "sess-1" });
    mockTaskGetById.mockResolvedValueOnce({
      id: "task-1",
      project_id: "proj-1",
      project: { id: "proj-1", project_lead: "other-lead" },
      assigned_to: ["emp-1"],
      assignees: [{ id: "emp-1" }],
    });

    const res = await request(app)
      .put("/api/v1/tms/task/task/task-1")
      .set("Authorization", `Bearer ${token}`)
      .send({ project_id: "11111111-1111-4111-8111-111111111111" });

    expect(res.status).toBe(403);
  });
});
