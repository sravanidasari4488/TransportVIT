process.env.MONGO_URI = "mongodb://localhost/test";
process.env.JWT_SECRET = "test-secret";
process.env.GPS_DEVICE_KEY = "device-secret";

const jwt = require("jsonwebtoken");
const { authenticate, requireRole, requireSelfOrAdmin, requireDeviceKey } = require("../middleware/auth");

const run = (middleware, req) => {
  const res = { statusCode: 200, body: null, status(c) { this.statusCode = c; return this; }, json(b) { this.body = b; return this; } };
  const next = jest.fn();
  middleware({ headers: {}, query: {}, params: {}, get: (h) => (req.headers || {})[h.toLowerCase()], ...req }, res, next);
  return { res, next };
};
const token = (payload) => jwt.sign(payload, "test-secret");

describe("authenticate", () => {
  test("rejects missing and invalid tokens", () => {
    expect(run(authenticate, {}).res.statusCode).toBe(401);
    expect(run(authenticate, { headers: { authorization: "Bearer nope" } }).res.statusCode).toBe(401);
  });

  test("accepts a valid token and exposes the payload", () => {
    const req = { headers: { authorization: `Bearer ${token({ id: "1", role: "admin" })}` } };
    const { next } = run(authenticate, req);
    expect(next).toHaveBeenCalled();
  });
});

describe("requireRole / requireSelfOrAdmin", () => {
  test("requireRole blocks other roles", () => {
    expect(run(requireRole("admin"), { auth: { role: "student" } }).res.statusCode).toBe(403);
    expect(run(requireRole("admin"), { auth: { role: "admin" } }).next).toHaveBeenCalled();
  });

  test("a student can access only their own regNo", () => {
    const auth = { role: "student", regNo: "23bce20083" };
    expect(run(requireSelfOrAdmin(), { auth, params: { regNo: "23BCE20083" } }).next).toHaveBeenCalled();
    expect(run(requireSelfOrAdmin(), { auth, params: { regNo: "23BCE99999" } }).res.statusCode).toBe(403);
  });
});

describe("requireDeviceKey", () => {
  test("accepts the header key and rejects wrong or missing keys", () => {
    expect(run(requireDeviceKey, { headers: { "x-device-key": "device-secret" } }).next).toHaveBeenCalled();
    expect(run(requireDeviceKey, { headers: { "x-device-key": "wrong" } }).res.statusCode).toBe(401);
    expect(run(requireDeviceKey, {}).res.statusCode).toBe(401);
  });

  test("accepts the legacy query key", () => {
    expect(run(requireDeviceKey, { query: { key: "device-secret" } }).next).toHaveBeenCalled();
  });
});
