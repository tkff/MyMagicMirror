const fs = require("node:fs");
const path = require("node:path");

const schema = JSON.parse(
	fs.readFileSync(path.join(__dirname, "../../../../modules/hsl-stops/schema.json"), "utf8")
);
const catalog = JSON.parse(
	fs.readFileSync(path.join(__dirname, "../../../../modules/plugin-catalog.json"), "utf8")
);

describe("hsl-stops admin schema", () => {
	const fields = new Map(schema.fields.map((f) => [f.key, f]));
	const catalogEntry = catalog.plugins.find((p) => p.id === "hsl-stops");

	it("opts out of dumping Module.defaults into the admin form", () => {
		expect(schema.includeDefaults).toBe(false);
	});

	it("is wired in the plugin catalog", () => {
		expect(catalogEntry).toEqual(
			expect.objectContaining({
				module: "hsl-stops",
				kind: "module",
				scope: "regional",
				status: "ready"
			})
		);
	});

	it("hides live API fields when testMode is enabled", () => {
		expect(fields.get("apiKey").showIf).toEqual({ testMode: ["false"] });
		expect(fields.get("stopId")).toEqual(expect.objectContaining({
			type: "hidden",
			showIf: { testMode: ["false"] }
		}));
		expect(fields.get("stopId").label).toBeUndefined();
		expect(JSON.stringify(schema)).not.toContain("Stop GTFS ID");
		expect(fields.get("stopSearch").type).toBe("digitransitStopSearch");
		expect(fields.get("stopSearch").showIf).toEqual({ testMode: ["false"] });
	});

	it("exposes a boolean testMode toggle", () => {
		expect(fields.get("testMode")).toEqual(
			expect.objectContaining({
				type: "boolean",
				default: false,
				label: "Use built-in test data"
			})
		);
	});

	it("uses the Digitransit Routing API v2 HSL endpoint", () => {
		const helper = require("node:fs").readFileSync(
			require("node:path").join(__dirname, "../../../../modules/hsl-stops/node_helper.js"),
			"utf8"
		);
		expect(helper).toContain("digitransit_hsl_stops");
		expect(helper).toContain("digitransit-subscription-key");
	});
});
