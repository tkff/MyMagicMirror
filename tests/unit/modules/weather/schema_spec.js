const fs = require("node:fs");
const path = require("node:path");

const schema = JSON.parse(fs.readFileSync(path.join(__dirname, "../../../../modules/weather/schema.json"), "utf8"));
const catalog = JSON.parse(fs.readFileSync(path.join(__dirname, "../../../../modules/plugin-catalog.json"), "utf8"));
const providersDir = path.join(__dirname, "../../../../modules/weather/providers");

const WEATHER_TYPES = ["current", "forecast", "daily", "hourly"];
const PROVIDER_KEYS = new Set([
	"lat",
	"lon",
	"apiKey",
	"location",
	"locationID",
	"weatherEndpoint",
	"apiVersion",
	"pastDays",
	"token",
	"stationid",
	"siteCode",
	"provCode",
	"altitude",
	"currentForecastHours",
	"precipitationValue"
]);

describe("weather admin schema.json", () => {
	const fields = new Map(schema.fields.map((f) => [f.key, f]));
	const optionValues = (key) => {
		const field = fields.get(key);
		if (!field?.options) return [];
		return field.options.map((o) => (typeof o === "string" ? o : o.value));
	};

	it("opts out of dumping every Module.defaults into the admin form", () => {
		expect(schema.includeDefaults).toBe(false);
	});

	it("lists every on-disk weather provider (except override wrapper)", () => {
		const onDisk = fs
			.readdirSync(providersDir)
			.filter((name) => name.endsWith(".js") && name !== "overrideWrapper.js")
			.map((name) => name.replace(/\.js$/, ""))
			.sort();
		expect(optionValues("weatherProvider").sort()).toEqual(onDisk);
	});

	it("keeps type as a select with full options (catalog entries may narrow)", () => {
		expect(fields.get("type")).toEqual(expect.objectContaining({ type: "select" }));
		expect(optionValues("type")).toEqual(["current", "forecast", "daily", "hourly"]);
	});

	it("exposes showHumidity as a placement select with the weather.js default", () => {
		expect(fields.get("showHumidity")).toEqual(
			expect.objectContaining({
				type: "select",
				default: "none",
				label: "Show humidity"
			})
		);
		expect(optionValues("showHumidity")).toEqual(["none", "wind", "temp", "feelslike", "below"]);
		expect(fields.get("showHumidity").showIf).toEqual({ type: ["current", "hourly"] });
	});

	it("uses showIf for provider-specific keys", () => {
		const providerScoped = [
			"lat",
			"lon",
			"apiKey",
			"location",
			"locationID",
			"weatherEndpoint",
			"apiVersion",
			"pastDays",
			"token",
			"stationid",
			"siteCode",
			"provCode",
			"altitude",
			"currentForecastHours",
			"precipitationValue"
		];
		for (const key of providerScoped) {
			expect(fields.get(key)?.showIf?.weatherProvider?.length).toBeGreaterThan(0);
		}
		expect(fields.get("apiKey").showIf.weatherProvider).toEqual(
			expect.arrayContaining(["openweathermap", "weatherbit", "pirateweather", "ukmetoffice", "ukmetofficedatahub"])
		);
		expect(fields.get("apiKey").showIf.weatherProvider).not.toEqual(expect.arrayContaining(["openmeteo", "weathergov", "envcanada", "yr", "smhi"]));
		expect(fields.get("siteCode").showIf.weatherProvider).toEqual(["envcanada"]);
		expect(fields.get("token").showIf.weatherProvider).toEqual(["weatherflow"]);
		expect(fields.get("precipitationValue").showIf.weatherProvider).toEqual(["smhi"]);
	});

	it("only references known fields and values in showIf", () => {
		const knownTypeValues = new Set(WEATHER_TYPES);
		const knownProviderValues = new Set(optionValues("weatherProvider"));
		const unknown = [];
		for (const field of schema.fields) {
			for (const [key, values] of Object.entries(field.showIf || {})) {
				for (const value of values) {
					if (key === "type") {
						if (!knownTypeValues.has(value)) unknown.push(`${field.key}.showIf.type=${value}`);
						continue;
					}
					if (key === "weatherProvider") {
						if (!knownProviderValues.has(value)) unknown.push(`${field.key}.showIf.weatherProvider=${value}`);
						continue;
					}
					if (!fields.has(key)) unknown.push(`${field.key}.showIf missing key ${key}`);
					else if (!optionValues(key).includes(value)) unknown.push(`${field.key}.showIf.${key}=${value}`);
				}
			}
		}
		expect(unknown).toEqual([]);
	});

	it("keeps real defaults aligned with weather.js / providers", () => {
		expect(fields.get("showHumidity").default).toBe("none");
		expect(fields.get("showFeelsLike").default).toBe(true);
		expect(fields.get("showSun").default).toBe(true);
		expect(fields.get("showWindDirection").default).toBe(true);
		expect(fields.get("maxNumberOfDays").default).toBe(5);
		expect(fields.get("maxEntries").default).toBe(5);
		expect(fields.get("fade").default).toBe(true);
		expect(fields.get("fadePoint").default).toBe(0.25);
		expect(fields.get("updateInterval").default).toBe(600000);
		expect(fields.get("units").default).toBe("metric");
		expect(fields.get("tempUnits").default).toBe("metric");
		expect(fields.get("windUnits").default).toBe("metric");
		expect(fields.get("lat").default).toBe(0);
		expect(fields.get("lon").default).toBe(0);
		expect(fields.get("precipitationValue").default).toBe("pmedian");
		expect(fields.get("currentForecastHours").default).toBe(1);
		expect(fields.get("weatherEndpoint").default).toBe("/onecall");
		expect(fields.get("siteCode").default).toBe("s1234567");
		expect(fields.get("provCode").default).toBe("ON");
	});

	it("only describes keys the weather module or providers understand", () => {
		const moduleSource = fs.readFileSync(path.join(__dirname, "../../../../modules/weather/weather.js"), "utf8");
		const providerSources = fs
			.readdirSync(providersDir)
			.filter((name) => name.endsWith(".js"))
			.map((name) => fs.readFileSync(path.join(providersDir, name), "utf8"))
			.join("\n");
		const missing = [...fields.keys()].filter((key) => {
			const source = PROVIDER_KEYS.has(key) ? providerSources : moduleSource;
			return !source.includes(`${key}:`);
		});
		expect(missing).toEqual([]);
	});

	it("leaves no empty selects in the schema", () => {
		const empty = schema.fields
			.filter((field) => field.type === "select")
			.filter((field) => !(Array.isArray(field.options) && field.options.length > 0))
			.map((field) => field.key);
		expect(empty).toEqual([]);
	});
});

describe("weather catalog plugins", () => {
	const byId = Object.fromEntries(catalog.plugins.map((p) => [p.id, p]));

	it("gives weather-current and weather-forecast non-empty type/provider selects", () => {
		for (const id of ["weather-current", "weather-forecast"]) {
			const plugin = byId[id];
			expect(plugin).toBeTruthy();
			const fields = new Map(plugin.configSchema.map((f) => [f.key, f]));
			expect(fields.get("weatherProvider").options.length).toBeGreaterThan(0);
			expect(fields.get("type").options.length).toBeGreaterThan(0);
			expect(fields.get("type").options).not.toContain(undefined);
			expect(fields.get("type").options).not.toContain("");
		}
		expect(byId["weather-current"].configSchema.find((f) => f.key === "type").default).toBe("current");
		expect(byId["weather-forecast"].configSchema.find((f) => f.key === "type").default).toBe("forecast");
		const catalogTypeOptions = (id) => (byId[id].configSchema.find((f) => f.key === "type").options || []).map((o) => (typeof o === "object" ? o.value : o));
		expect(catalogTypeOptions("weather-current")).toEqual(["current", "hourly"]);
		expect(catalogTypeOptions("weather-forecast")).toEqual(["forecast", "daily", "hourly"]);
	});
});

describe("weather admin schema enrichment", () => {
	const { enrichPlugin } = require("../../../../js/layout/admin-schema");

	beforeAll(() => {
		global.root_path = path.join(__dirname, "../../../..");
	});

	it("enriches both plugins with provider showIf and non-empty selects", () => {
		for (const id of ["weather-current", "weather-forecast"]) {
			const plugin = catalog.plugins.find((p) => p.id === id);
			const enriched = enrichPlugin(plugin);
			const fields = new Map(enriched.adminSchema.map((f) => [f.key, f]));

			expect(fields.get("weatherProvider").options).toHaveLength(11);
			expect(fields.get("type").options.length).toBeGreaterThan(0);
			expect(fields.get("showHumidity").type).toBe("select");
			expect(fields.get("showHumidity").default).toBe("none");
			expect(fields.get("apiKey").showIf.weatherProvider).toEqual(
				expect.arrayContaining(["openweathermap", "ukmetofficedatahub"])
			);
			expect(fields.get("units").options.map((o) => o.value)).toEqual(["metric", "imperial"]);
			// includeDefaults:false should not dump every Module.defaults key
			expect(fields.has("allowOverrideNotification")).toBe(false);
			expect(fields.has("calendarClass")).toBe(false);
		}

		const current = enrichPlugin(catalog.plugins.find((p) => p.id === "weather-current"));
		const forecast = enrichPlugin(catalog.plugins.find((p) => p.id === "weather-forecast"));
		expect(current.adminSchema.find((f) => f.key === "type").default).toBe("current");
		expect(forecast.adminSchema.find((f) => f.key === "type").default).toBe("forecast");
		expect(current.adminSchema.find((f) => f.key === "type").options.map((o) => o.value)).toEqual(["current", "hourly"]);
		expect(forecast.adminSchema.find((f) => f.key === "type").options.map((o) => o.value)).toEqual(["forecast", "daily", "hourly"]);
	});
});
