require("dotenv").config();
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL; // point to the test database!
const prisma = require("../db/prisma");
const httpMocks = require("node-mocks-http");
const EventEmitter = require("events").EventEmitter;
const waitForRouteHandlerCompletion = require("./waitForRouteHandlerCompletion");
const requireRole = require("../middleware/requireRole");
const { bulkUpdate, bulkDelete } = require("../controllers/taskController");

const makeRes = () => httpMocks.createResponse({ eventEmitter: EventEmitter });

describe("requireRole middleware (role-based access control)", () => {
  const managerOnly = requireRole("manager");

  it("lets a manager through", () => {
    const req = httpMocks.createRequest();
    req.user = { id: 1, roles: ["manager"] };
    const res = makeRes();
    const next = jest.fn();
    managerOnly(req, res, next);
    expect(next).toHaveBeenCalled();
  });

  it("returns 401 for a user without the manager role", () => {
    const req = httpMocks.createRequest();
    req.user = { id: 1, roles: ["editor"] };
    const res = makeRes();
    const next = jest.fn();
    managerOnly(req, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(401);
  });

  it("returns 401 for a user with no roles at all", () => {
    const req = httpMocks.createRequest();
    req.user = { id: 1 };
    const res = makeRes();
    const next = jest.fn();
    managerOnly(req, res, next);
    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(401);
  });
});

describe("bulk update and bulk delete", () => {
  let owner = null;
  let other = null;
  let ids = [];

  beforeAll(async () => {
    await prisma.Task.deleteMany();
    await prisma.User.deleteMany();
    owner = await prisma.User.create({
      data: { name: "Owner", email: "owner@sample.com", hashedPassword: "x" },
    });
    other = await prisma.User.create({
      data: { name: "Other", email: "other@sample.com", hashedPassword: "x" },
    });
    for (const title of ["bulk one", "bulk two", "bulk three"]) {
      const task = await prisma.Task.create({
        data: { title, userId: owner.id },
      });
      ids.push(task.id);
    }
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  const call = async (handler, user, body) => {
    const req = httpMocks.createRequest({ method: "PATCH", body });
    req.user = { id: user.id };
    const res = makeRes();
    await waitForRouteHandlerCompletion(handler, req, res);
    return res;
  };

  it("rejects an empty id list with 400", async () => {
    const res = await call(bulkUpdate, owner, { ids: [], isCompleted: true });
    expect(res.statusCode).toBe(400);
  });

  it("rejects an update with nothing to change with 400", async () => {
    const res = await call(bulkUpdate, owner, { ids });
    expect(res.statusCode).toBe(400);
  });

  it("another user cannot update the owner's tasks (404)", async () => {
    const res = await call(bulkUpdate, other, { ids, isCompleted: true });
    expect(res.statusCode).toBe(404);
    const count = await prisma.Task.count({ where: { isCompleted: true } });
    expect(count).toBe(0);
  });

  it("the owner can mark several tasks complete at once", async () => {
    const res = await call(bulkUpdate, owner, {
      ids: [ids[0], ids[1]],
      isCompleted: true,
      priority: "high",
    });
    expect(res.statusCode).toBe(200);
    expect(res._getJSONData().tasksUpdated).toBe(2);
    const done = await prisma.Task.findMany({
      where: { isCompleted: true, priority: "high" },
    });
    expect(done.map((t) => t.id).sort()).toEqual([ids[0], ids[1]].sort());
  });

  it("another user cannot delete the owner's tasks (404)", async () => {
    const res = await call(bulkDelete, other, { ids });
    expect(res.statusCode).toBe(404);
    expect(await prisma.Task.count({ where: { userId: owner.id } })).toBe(3);
  });

  it("the owner can delete several tasks at once", async () => {
    const res = await call(bulkDelete, owner, { ids: [ids[0], ids[2]] });
    expect(res.statusCode).toBe(200);
    expect(res._getJSONData().tasksDeleted).toBe(2);
    const left = await prisma.Task.findMany({ where: { userId: owner.id } });
    expect(left.map((t) => t.id)).toEqual([ids[1]]);
  });
});
