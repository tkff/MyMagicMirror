const fs = require("node:fs");
const path = require("node:path");

const schema = JSON.parse(
	fs.readFileSync(path.join(__dirname, "../../../../modules/hsl-timetable/schema.json"), "utf8")
);

describe("hsl-timetable admin schema", () => {
	it("opts out of dumping Module.defaults", () => {
		expect(schema.includeDefaults).toBe(false);
	});

	it("lists stops as a structured list", () => {
		const stops = schema.fields.find((f) => f.key === "stops");
		expect(stops?.type).toBe("list");
		expect(stops?.item?.fields?.map((f) => f.key)).toEqual(["stopSearch", "stopId", "displayName", "minutesFrom"]);
		const search = stops?.item?.fields?.find((f) => f.key === "stopSearch");
		expect(search?.type).toBe("digitransitStopSearch");
		const stopId = stops?.item?.fields?.find((f) => f.key === "stopId");
		expect(stopId?.type).toBe("hidden");
		expect(stopId?.label).toBeUndefined();
		expect(JSON.stringify(schema)).not.toContain("Stop GTFS ID");
	});

	it("lets relative time language follow the wall by default", () => {
		const locale = schema.fields.find((f) => f.key === "locale");
		expect(locale?.default).toBe("");
		expect(locale?.options?.[0]).toEqual({ value: "", label: "Follow wall language" });
	});
});

