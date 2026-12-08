import { describe, expect, it } from "vitest";
import { routeSkeletonVariant } from "../src/components/PageSkeleton";

describe("routeSkeletonVariant", () => {
  it("maps each workspace route to its matching layout skeleton", () => {
    expect(routeSkeletonVariant("/app/overview")).toBe("dashboard");
    expect(routeSkeletonVariant("/app/reports")).toBe("dashboard");
    expect(routeSkeletonVariant("/app/settings")).toBe("form");
    expect(routeSkeletonVariant("/app/bolivia")).toBe("form");
    expect(routeSkeletonVariant("/app/timetables")).toBe("timetable");
    expect(routeSkeletonVariant("/app/gradebook")).toBe("matrix");
    expect(routeSkeletonVariant("/app/studentAttendance")).toBe("matrix");
    expect(routeSkeletonVariant("/app/subjects")).toBe("cards");
    expect(routeSkeletonVariant("/app/assignments")).toBe("cards");
    expect(routeSkeletonVariant("/app/calendar")).toBe("feed");
    expect(routeSkeletonVariant("/app/announcements")).toBe("feed");
    expect(routeSkeletonVariant("/app/family")).toBe("detail");
    expect(routeSkeletonVariant("/app/students")).toBe("table");
    expect(routeSkeletonVariant("/app/cash")).toBe("table");
  });
});
