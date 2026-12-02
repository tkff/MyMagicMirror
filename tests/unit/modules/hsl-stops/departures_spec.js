const moment = require("moment");
const {
	addNextArrivals,
	filterRoutes,
	filterByWalkTime,
	processStoptimes,
	bumpStoptimesToNow
} = require("../../../../modules/hsl-stops/departures");

const sampleRow = (shortName, arrivalOffset, realtime = false) => ({
	scheduledArrival: arrivalOffset,
	realtimeArrival: arrivalOffset,
	realtime,
	serviceDay: moment().startOf("day").unix(),
	trip: {
		tripHeadsign: "Test",
		route: { shortName, mode: "BUS" },
		alerts: []
	}
});

describe("hsl-stops departures", () => {
	it("chains the next departure for the same route", () => {
		const rows = [
			sampleRow("24", 600),
			sampleRow("24", 900),
			sampleRow("62", 700)
		];
		const result = addNextArrivals(rows);
		expect(result[0].trip.next).toBe(900);
		expect(result[0].trip.nextrealtime).toBe(false);
		expect(result[1].trip.next).toBeNull();
	});

	it("filters to selected route short names", () => {
		const rows = [sampleRow("24", 600), sampleRow("62", 700)];
		expect(filterRoutes(rows, ["24"]).map((r) => r.trip.route.shortName)).toEqual(["24"]);
		expect(filterRoutes(rows, [])).toHaveLength(2);
	});

	it("drops departures that are too soon to reach on foot", () => {
		const now = moment();
		const serviceDay = now.clone().startOf("day").unix();
		const offset = now.unix() - serviceDay + 60;
		const rows = [
			{
				...sampleRow("24", offset),
				serviceDay
			}
		];
		expect(filterByWalkTime(rows, 5)).toHaveLength(0);
		const later = now.unix() - serviceDay + 600;
		rows[0].scheduledArrival = later;
		rows[0].realtimeArrival = later;
		expect(filterByWalkTime(rows, 5)).toHaveLength(1);
	});

	it("processes fixture rows bumped into the near future", () => {
		const fixture = JSON.parse(
			require("node:fs").readFileSync(
				require("node:path").join(__dirname, "../../../../modules/hsl-stops/fixtures/departures.json"),
				"utf8"
			)
		);
		const bumped = bumpStoptimesToNow(fixture.data.stop.stoptimesWithoutPatterns);
		const processed = processStoptimes(bumped, { routeIdFilter: ["24"], timeToStop: 5 });
		expect(processed.length).toBeGreaterThan(0);
		expect(processed.every((r) => r.trip.route.shortName === "24")).toBe(true);
	});
});
