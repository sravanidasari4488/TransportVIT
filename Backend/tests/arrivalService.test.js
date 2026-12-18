const { createArrivalService, formatTime12Hour } = require("../services/arrivalService");

const stop = { name: "Kankipadu", scheduledTime: "08:30 AM" };

function setup({ route, existing = null, nearest = stop } = {}) {
  const saved = [];
  class FakeArrival {
    constructor(doc) {
      Object.assign(this, doc, { arrivalTimestamp: new Date(), delay: 0, status: "on_time" });
    }
    async save() {
      saved.push(this);
    }
    static findOne = jest.fn().mockResolvedValue(existing);
  }
  const BusRoute = {
    findOne: jest.fn().mockResolvedValue(
      route === undefined ? { stops: [stop], vehicle: { number: "AP16X1" } } : route
    ),
  };
  const findNearestStop = jest.fn().mockReturnValue(nearest);
  const service = createArrivalService({ BusRoute, Arrival: FakeArrival, findNearestStop });
  return { service, saved, FakeArrival, findNearestStop };
}

const input = { routeId: "VV1", lat: 16.5, lon: 80.6, now: new Date(2026, 0, 5, 14, 5, 9) };

describe("recordArrivalIfAtStop", () => {
  test("records an auto-detected arrival when the bus is at a new stop", async () => {
    const { service, saved } = setup();
    const result = await service.recordArrivalIfAtStop(input);

    expect(result).toMatchObject({ routeId: "VV1", stopName: "Kankipadu", actualTime: "02:05:09 PM" });
    expect(saved).toHaveLength(1);
    expect(saved[0]).toMatchObject({ busNumber: "AP16X1", source: "gps-auto", location: { lat: 16.5, lng: 80.6 } });
  });

  test("prefers the busNumber reported by the device", async () => {
    const { service, saved } = setup();
    await service.recordArrivalIfAtStop({ ...input, busNumber: "AP39ZZ9" });
    expect(saved[0].busNumber).toBe("AP39ZZ9");
  });

  test("does not record twice for the same stop on the same day", async () => {
    const { service, saved } = setup({ existing: { _id: "already" } });
    expect(await service.recordArrivalIfAtStop(input)).toBeNull();
    expect(saved).toHaveLength(0);
  });

  test("returns null when the bus is not near any stop", async () => {
    const { service, saved } = setup({ nearest: null });
    expect(await service.recordArrivalIfAtStop(input)).toBeNull();
    expect(saved).toHaveLength(0);
  });

  test("returns null for unknown routes or routes without stops", async () => {
    expect(await setup({ route: null }).service.recordArrivalIfAtStop(input)).toBeNull();
    expect(await setup({ route: { stops: [] } }).service.recordArrivalIfAtStop(input)).toBeNull();
  });

  test("searches within the configured day window", async () => {
    const { service, FakeArrival } = setup();
    await service.recordArrivalIfAtStop(input);
    const query = FakeArrival.findOne.mock.calls[0][0];
    expect(query.arrivalTimestamp.$gte.getHours()).toBe(0);
    expect(query.arrivalTimestamp.$lt - query.arrivalTimestamp.$gte).toBe(24 * 60 * 60 * 1000);
  });
});

describe("formatTime12Hour", () => {
  test.each([
    [new Date(2026, 0, 1, 0, 0, 0), "12:00:00 AM"],
    [new Date(2026, 0, 1, 12, 30, 5), "12:30:05 PM"],
    [new Date(2026, 0, 1, 23, 59, 59), "11:59:59 PM"],
  ])("%s -> %s", (date, expected) => {
    expect(formatTime12Hour(date)).toBe(expected);
  });
});
