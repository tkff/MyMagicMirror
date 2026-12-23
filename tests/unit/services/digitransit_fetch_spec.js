const fs = require("node:fs");
const path = require("node:path");

const {
	DIGITRANSIT_URL,
	searchStopsByName,
	resolveStopId
} = require("../../../js/services/digitransit_hsl_stops");
const { fetchJson } = require("../../../js/services/fetch_json");
const { bumpStoptimesToNow, processStoptimes } = require("../../../modules/hsl-stops/departures");
const { processTimetableRows } = require("../../../modules/hsl-timetable/timetable");

const FIXTURE_DIR = path.join(__dirname, "../fixtures/digitransit");

/**
 * Load a recorded Digitransit GraphQL body.
 * @param {string} name Fixture file name.
 * @returns {object} Parsed JSON.
 */
function readFixture (name) {
	return JSON.parse(fs.readFileSync(path.join(FIXTURE_DIR, name), "utf8"));
}

/**
 * Build a fetch Response-like object for a JSON body.
 * @param {object} body GraphQL response body.
 * @param {number} [status] HTTP status.
 * @returns {object} Minimal fetch response.
 */
function jsonResponse (body, status = 200) {
	return {
		ok: status >= 200 && status < 300,
		status,
		headers: {
			get: () => "application/json"
		},
		json: async () => body,
		text: async () => JSON.stringify(body)
	};
}

describe("hermetic Digitransit fixtures", () => {
	const originalFetch = global.fetch;

	afterEach(() => {
		global.fetch = originalFetch;
	});

	it("searches stops from a recorded GraphQL body without a live key", async () => {
		const fixture = readFixture("stops_by_name.json");
		global.fetch = jest.fn(async () => jsonResponse(fixture));

		const result = await searchStopsByName({ query: "Central Station" });

		expect(result.ok).toBe(true);
		expect(result.stops.map((stop) => stop.gtfsId)).toEqual(["HSL:1001", "HSL:1002"]);
		expect(global.fetch).toHaveBeenCalledTimes(1);
		expect(global.fetch.mock.calls[0][0]).toBe(DIGITRANSIT_URL);
		expect(JSON.parse(global.fetch.mock.calls[0][1].body).query).toContain("stops(name: \"Central Station\")");
		expect(JSON.stringify(fixture)).not.toMatch(/apiKey|subscription-key|digitransit-subscription-key/);
	});

	it("does not call the network when the search text is empty", async () => {
		global.fetch = jest.fn();
		const result = await searchStopsByName({ query: "  " });
		expect(result.ok).toBe(false);
		expect(global.fetch).not.toHaveBeenCalled();
	});

	it("resolves a stop name through the recorded search fixture", async () => {
		global.fetch = jest.fn(async () => jsonResponse(readFixture("stops_by_name.json")));

		const resolved = await resolveStopId({ stopSearch: "Central Station" });

		expect(resolved).toEqual({
			ok: true,
			stopId: "HSL:1001",
			stopName: "Central Station"
		});
	});

	it("returns a recorded HTTP failure without contacting Digitransit", async () => {
		global.fetch = jest.fn(async () => jsonResponse({ error: "nope" }, 503));

		const result = await searchStopsByName({ query: "Central Station", apiKey: "fixture-not-a-real-key" });

		expect(result.ok).toBe(false);
		expect(result.error).toBe("HTTP 503");
	});

	it("parses recorded departures into hsl-stops and timetable rows", async () => {
		const fixture = readFixture("stop_departures.json");
		global.fetch = jest.fn(async () => jsonResponse(fixture));

		const fetched = await fetchJson(DIGITRANSIT_URL, {
			method: "POST",
			body: { query: "{ stop(id: \"HSL:1001\") { name } }" },
			forceJson: true
		});

		expect(fetched.ok).toBe(true);
		const stop = fetched.data.data.stop;
		expect(stop.name).toBe("Central Station");

		const aligned = bumpStoptimesToNow(stop.stoptimesWithoutPatterns || []);
		const stopTimes = processStoptimes(aligned, { routeIdFilter: ["10"] });
		expect(stopTimes.length).toBeGreaterThan(0);
		expect(stopTimes.every((row) => row.trip.route.shortName === "10")).toBe(true);

		const table = processTimetableRows(aligned, { busCount: 5, locale: "en" });
		expect(table.length).toBeGreaterThan(0);
		expect(table[0].line).toEqual(expect.any(String));
	});

	it("surfaces a recorded missing-stop error body", async () => {
		global.fetch = jest.fn(async () => jsonResponse(readFixture("stop_missing.json")));
		const fetched = await fetchJson(DIGITRANSIT_URL, {
			method: "POST",
			body: { query: "{ stop(id: \"HSL:missing\") { name } }" },
			forceJson: true
		});
		expect(fetched.ok).toBe(true);
		expect(fetched.data.data.stop).toBeNull();
		expect(fetched.data.errors[0].message).toBe("Stop not found");
	});
});
