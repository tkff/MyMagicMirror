const {
	normalizeStopId,
	escapeGraphQlString,
	buildStopsByNameQuery,
	normalizeStopList,
	pickBestStopMatch
} = require("../../../js/services/digitransit_hsl_stops");

describe("digitransit_hsl_stops", () => {
	it("normalizes stop ids with HSL prefix", () => {
		expect(normalizeStopId("1173434")).toBe("HSL:1173434");
		expect(normalizeStopId("HSL:1173434")).toBe("HSL:1173434");
	});

	it("escapes GraphQL string literals", () => {
		expect(escapeGraphQlString("Ka\"mppi")).toBe("Ka\\\"mppi");
	});

	it("builds stops(name) query", () => {
		expect(buildStopsByNameQuery("Kamppi")).toContain("stops(name: \"Kamppi\")");
	});

	it("picks exact name match when possible", () => {
		const stops = [
			{ gtfsId: "HSL:1", name: "Kamppi", code: "1" },
			{ gtfsId: "HSL:2", name: "Kampin metro", code: "2" }
		];
		const match = pickBestStopMatch("Kamppi", stops);
		expect(match.gtfsId).toBe("HSL:1");
	});

	it("normalizes stop list from API shape", () => {
		const list = normalizeStopList([{ gtfsId: "1173434", name: "Asema", code: 12 }]);
		expect(list[0].gtfsId).toBe("HSL:1173434");
		expect(list[0].code).toBe("12");
	});
});
