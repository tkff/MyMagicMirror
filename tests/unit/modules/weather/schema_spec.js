const fs = require("node:fs");
const path = require("node:path");

const schema = JSON.parse(fs.readFileSync(path.join(__dirname, "../../../../modules/weather/schema.json"), "utf8"));
const providersDir = path.join(__dirname, "../../../../modules/weather/providers");

const WEATHER_TYPES = ["current", "forecast", "daily", "hourly"];

describe("weather admin schema.json", () => {
	const fields = new Map(schema.fields.map((f) => [f.key, f]));
	const optionValues = (key) => fields.get(key).options.map((o) => (typeof o === "string" ? o : o.value));

	it("lists every on-disk weather provider (except override wrapper)", () => {
		const onDisk = fs
			.readdirSync(providersDir)
			.filter((name) => name.endsWith(".js") && name !== "overrideWrapper.js")
			.map((name) => name.replace(/\.js$/, ""))
			.sort();
		expect(optionValues("weatherProvider").sort()).toEqual(onDisk);
	});

	it("offers current/forecast/daily/hourly type choices", () => {
		expect(optionValues("type")).toEqual(WEATHER_TYPES);
	});

	it("exposes showHumidity as a checkbox", () => {
		expect(fields.get("showHumidity")).toEqual(
			expect.objectContaining({
				type: "boolean",
				default: false,
				label: "Show humidity"
			})
		);
	});

	it("only describes keys the weather module or providers understand", () => {
		const moduleSource = fs.readFileSync(path.join(__dirname, "../../../../modules/weather/weather.js"), "utf8");
		// lat/lon/apiKey live on provider defaults, not Module.defaults
		const providerKeys = new Set(["lat", "lon", "apiKey"]);
		for (const key of fields.keys()) {
			if (providerKeys.has(key)) continue;
			expect(moduleSource).toContain(`${key}:`);
		}
	});
});

