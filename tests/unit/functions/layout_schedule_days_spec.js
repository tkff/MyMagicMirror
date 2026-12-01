const {
	weekdayToIndex,
	normalizeScheduleDays,
	isScheduleActive,
	WEEKDAY_MON_TO_SUN
} = require("../../../js/layout/schedule");

describe("layout schedule weekdays", () => {
	it("maps numeric days and English names to 0–6", () => {
		expect(weekdayToIndex(0)).toBe(0);
		expect(weekdayToIndex("6")).toBe(6);
		expect(weekdayToIndex("Mon")).toBe(1);
		expect(weekdayToIndex("friday")).toBe(5);
		expect(weekdayToIndex("nope")).toBeNull();
	});

	it("normalizes mixed saved days while keeping numeric output", () => {
		expect(normalizeScheduleDays([1, "2", "Wed", 1])).toEqual([1, 2, 3]);
		expect(normalizeScheduleDays([])).toEqual([0, 1, 2, 3, 4, 5, 6]);
		expect(normalizeScheduleDays(null)).toEqual([0, 1, 2, 3, 4, 5, 6]);
	});

	it("exposes Mon→Sun display order", () => {
		expect(WEEKDAY_MON_TO_SUN).toEqual([1, 2, 3, 4, 5, 6, 0]);
	});

	it("evaluates rules that still store numeric days", () => {
		const schedule = {
			enabled: true,
			timezone: "UTC",
			rules: [{ days: [1, 2, 3, 4, 5], start: "00:00", end: "23:59" }]
		};
		// 2024-01-01 was a Monday (UTC)
		expect(isScheduleActive(schedule, new Date("2024-01-01T12:00:00Z"))).toBe(true);
		// 2024-01-06 was a Saturday (UTC)
		expect(isScheduleActive(schedule, new Date("2024-01-06T12:00:00Z"))).toBe(false);
	});

	it("evaluates rules if days were saved as names", () => {
		const schedule = {
			enabled: true,
			timezone: "UTC",
			rules: [{ days: ["Mon", "Tue"], start: "00:00", end: "23:59" }]
		};
		expect(isScheduleActive(schedule, new Date("2024-01-01T12:00:00Z"))).toBe(true);
		expect(isScheduleActive(schedule, new Date("2024-01-03T12:00:00Z"))).toBe(false);
	});
});
