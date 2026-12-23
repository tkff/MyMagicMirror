const moment = require("moment");
const {
	processTimetableRows,
	buildStopQuery,
	arrivalEpochSeconds,
	resolveTimetableLocale
} = require("../../../../modules/hsl-timetable/timetable");

const serviceDay = moment().startOf("day").unix();

const row = (offsetSec, line = "24", headsign = "Kamppi") => ({
	scheduledArrival: offsetSec,
	realtimeArrival: offsetSec,
	realtime: false,
	serviceDay,
	headsign,
	trip: {
		tripHeadsign: headsign,
		route: { shortName: line, mode: "TRAM" }
	}
});

describe("hsl-timetable timetable", () => {
	it("builds Digitransit v2 stop query", () => {
		expect(buildStopQuery("HSL:1173434", 5)).toContain("HSL:1173434");
		expect(buildStopQuery("HSL:1173434", 5)).toContain("stoptimesWithoutPatterns");
	});

	it("sorts departures and limits bus count", () => {
		const nowOffset = moment().unix() - serviceDay;
		const rows = processTimetableRows([
			row(nowOffset + 900),
			row(nowOffset + 300),
			row(nowOffset + 600)
		], { busCount: 2, locale: "en" });
		expect(rows).toHaveLength(2);
		expect(rows[0].ts).toBeLessThan(rows[1].ts);
		expect(rows[0]).toEqual(expect.objectContaining({ line: "24", time: expect.any(String), until: expect.any(String) }));
	});

	it("skips departures inside minutesFrom window", () => {
		const nowOffset = moment().unix() - serviceDay;
		const rows = processTimetableRows([row(nowOffset + 120)], { busCount: 5, minutesFrom: 5 });
		expect(rows).toHaveLength(0);
	});

	it("follows the wall language when timetable locale is empty", () => {
		expect(resolveTimetableLocale("", "fi")).toBe("fi");
		expect(resolveTimetableLocale("", "sv")).toBe("sv");
		expect(resolveTimetableLocale("", "de")).toBe("en");
		expect(resolveTimetableLocale("fi", "en")).toBe("fi");
		expect(resolveTimetableLocale("", "")).toBe("en");
	});

	it("uses realtime arrival when flagged", () => {
		const r = {
			scheduledArrival: 100,
			realtimeArrival: 200,
			realtime: true,
			serviceDay
		};
		expect(arrivalEpochSeconds(r)).toBe(serviceDay + 200);
	});
});
