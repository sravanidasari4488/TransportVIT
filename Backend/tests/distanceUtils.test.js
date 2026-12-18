const { calculateDistance, isWithinRadius, findNearestStop } = require("../utils/distanceUtils");

describe("calculateDistance (Haversine)", () => {
  test("is zero for identical points", () => {
    expect(calculateDistance(16.5, 80.6, 16.5, 80.6)).toBeCloseTo(0, 5);
  });

  test("one degree of latitude is about 111.2 km", () => {
    expect(calculateDistance(0, 0, 1, 0)).toBeCloseTo(111195, -2);
  });

  test("is symmetric", () => {
    const ab = calculateDistance(16.5, 80.6, 16.51, 80.62);
    const ba = calculateDistance(16.51, 80.62, 16.5, 80.6);
    expect(ab).toBeCloseTo(ba, 6);
  });
});

describe("isWithinRadius", () => {
  test("respects the default 50 m radius", () => {
    // ~22 m north
    expect(isWithinRadius(16.5002, 80.6, 16.5, 80.6)).toBe(true);
    // ~111 m north
    expect(isWithinRadius(16.501, 80.6, 16.5, 80.6)).toBe(false);
  });
});

describe("findNearestStop", () => {
  const stops = [
    { name: "Far", lat: 16.6, lon: 80.7 },
    { name: "Near", location: { lat: 16.5001, lng: 80.6 } },
    { name: "Nearest", lat: 16.50005, lon: 80.6 },
  ];

  test("returns the closest stop inside the radius and supports both stop shapes", () => {
    const stop = findNearestStop(16.5, 80.6, stops);
    expect(stop.name).toBe("Nearest");
    expect(stop.distance).toBeLessThan(50);
  });

  test("returns null when nothing is in range", () => {
    expect(findNearestStop(10, 70, stops)).toBeNull();
  });

  test("ignores stops without usable coordinates", () => {
    expect(findNearestStop(16.5, 80.6, [{ name: "Broken" }])).toBeNull();
  });

  test("handles a stop at latitude/longitude 0", () => {
    const stop = findNearestStop(0, 0, [{ name: "Null Island", lat: 0, lon: 0 }]);
    expect(stop.name).toBe("Null Island");
  });
});
