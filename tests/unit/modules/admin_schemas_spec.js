const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.join(__dirname, "../../..");
const { enrichPlugin, resolveModuleFile, resolveSchemaFile } = require("../../../js/layout/admin-schema");

const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, "modules/plugin-catalog.json"), "utf8"));

const FIELD_TYPES = new Set(["string", "text", "number", "range", "slider", "boolean", "select", "color", "password", "list", "object", "imageSource", "digitransitStopSearch", "hidden"]);

/** Modules with schema.json on disk (audit coverage). */
const AUDITED = fs
	.readdirSync(path.join(ROOT, "modules"), { withFileTypes: true })
	.filter((d) => d.isDirectory() && fs.existsSync(path.join(ROOT, "modules", d.name, "schema.json")))
	.map((d) => d.name);

/*
 * Schema defaults that intentionally differ from Module.defaults.
 * Admin writes every default into new blocks, so anything listed here changes runtime behaviour.
 */
const DEFAULT_OVERRIDES = {
	"internet-monitor": {
		updateInterval: "Tomi's setup runs one test on start instead of every 30 minutes",
		maxTime: "legacy alias of testTimeout; module default lives under testTimeout"
	},
	qrcode: {
		type: "admin creates an explicit URL code; module \"\" is the legacy auto mode",
		text: "content lives in url for the default URL type",
		url: "content lives in url for the default URL type"
	},
	"rain-map": {
		mapPositions: "one position instead of the five upstream demo positions",
		markers: "no demo markers in Heidelberg/Paris"
	},
	weather: {
		lat: "provider-specific; module has no lat default",
		lon: "provider-specific; module has no lon default"
	},
	jsondata: {
		body: "admin uses empty string; module default is null"
	},
	gauge: {
		url: "module default null; admin empty string is equivalent"
	},
	stocks: {
		symbols: "curated default list may differ from upstream triplet"
	},
	Wallpaper: {
		source: "Tomi portrait mirror uses local:Wallpapers default in module"
	},
	calendar: {
		calendars: "demo holiday calendar vs admin sample URL"
	}
};

/* Keys read through aliases or provider files rather than `config.<key>` in the main module file. */
const SOURCE_EXEMPT = {
	"internet-monitor": ["displaySpeed", "displayStrength", "maxGaugeScale", "maxTime"]
};

/**
 * @param {string} dir
 * @returns {string}
 */
function moduleSources (dir) {
	let out = "";
	for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
		if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
		const full = path.join(dir, entry.name);
		if (entry.isDirectory()) out += moduleSources(full);
		else if (entry.name.endsWith(".js")) out += `\n${fs.readFileSync(full, "utf8")}`;
	}
	return out;
}

/**
 * @param {object} field
 * @returns {unknown[]}
 */
function optionValues (field) {
	return (field.options || []).map((opt) => (opt && typeof opt === "object" ? opt.value : opt));
}

/**
 * @param {object[]} fields
 * @param {string} where
 * @returns {string[]}
 */
function fieldProblems (fields, where) {
	const problems = [];
	const byKey = new Map(fields.map((f) => [f.key, f]));
	for (const field of fields) {
		const at = `${where}.${field.key}`;
		if (!field.key) problems.push(`${where}: field without key`);
		if (!FIELD_TYPES.has(field.type)) problems.push(`${at}: unknown type ${field.type}`);
		if (field.type !== "hidden" && (!field.label || !String(field.label).trim())) problems.push(`${at}: missing label`);
		if (field.type === "select") {
			const values = optionValues(field);
			if (new Set(values.map(String)).size !== values.length) problems.push(`${at}: duplicate option values`);
			if (field.default !== undefined && values.length && !values.map(String).includes(String(field.default))) {
				problems.push(`${at}: default ${JSON.stringify(field.default)} not in options`);
			}
		}
		if (field.type === "range" || field.type === "slider") {
			if (typeof field.min !== "number" || typeof field.max !== "number") problems.push(`${at}: range needs min and max`);
		}
		if (["number", "range", "slider"].includes(field.type) && typeof field.default === "number") {
			if (typeof field.min === "number" && field.default < field.min) problems.push(`${at}: default below min`);
			if (typeof field.max === "number" && field.default > field.max) problems.push(`${at}: default above max`);
		}
		if (field.type === "boolean" && field.default !== undefined && typeof field.default !== "boolean") {
			problems.push(`${at}: boolean default must be boolean`);
		}
		for (const [depKey, allowed] of Object.entries(field.showIf || {})) {
			const dep = byKey.get(depKey);
			if (!dep) {
				problems.push(`${at}: showIf references missing field ${depKey}`);
				continue;
			}
			const valid = dep.type === "boolean" ? ["true", "false"] : dep.type === "select" ? optionValues(dep).map(String) : null;
			if (dep.type === "select" && !(dep.options || []).length) continue;
			for (const value of [allowed].flat()) {
				if (valid && !valid.includes(String(value))) problems.push(`${at}: showIf ${depKey}=${value} is not a possible value`);
			}
		}
		if (field.type === "object") problems.push(...fieldProblems(field.fields || [], at));
		if (field.type === "list" && field.item?.type === "object") problems.push(...fieldProblems(field.item.fields || [], `${at}[]`));
	}
	return problems;
}

/**
 * @param {object[]} fields
 * @param {string} where
 * @returns {string[]}
 */
function emptySelects (fields, where) {
	const out = [];
	for (const field of fields || []) {
		if (field.type === "select" && !(field.options || []).length) out.push(`${where}.${field.key}`);
		if (field.type === "object") out.push(...emptySelects(field.fields, `${where}.${field.key}`));
		if (field.type === "list" && field.item?.type === "object") out.push(...emptySelects(field.item.fields, `${where}.${field.key}[]`));
	}
	return out;
}

describe("module admin schemas", () => {
	beforeAll(() => {
		global.root_path = ROOT;
	});

	const schemaModules = fs
		.readdirSync(path.join(ROOT, "modules"), { withFileTypes: true })
		.filter((d) => d.isDirectory() && fs.existsSync(path.join(ROOT, "modules", d.name, "schema.json")))
		.map((d) => d.name);

	it("ships a schema.json with includeDefaults:false for every audited module", () => {
		global.root_path = ROOT;
		const missing = AUDITED.filter((name) => {
			const file = resolveSchemaFile(name);
			if (!file) return true;
			return JSON.parse(fs.readFileSync(file, "utf8")).includeDefaults !== false;
		});
		expect(missing).toEqual([]);
	});

	describe.each(schemaModules)("%s/schema.json", (name) => {
		const schema = JSON.parse(fs.readFileSync(path.join(ROOT, "modules", name, "schema.json"), "utf8"));
		const fields = schema.fields || [];

		it("uses valid field types, options, bounds and showIf references", () => {
			expect(fieldProblems(fields, name)).toEqual([]);
		});

		it("has no empty dropdowns (except selects whose options come from the catalog)", () => {
			const catalogSupplied = new Set(
				catalog.plugins
					.filter((p) => (p.module || p.id) === name)
					.flatMap((p) => (p.configSchema || []).filter((f) => f.type === "select" && (f.options || []).length).map((f) => f.key))
			);
			expect(emptySelects(fields, name).filter((where) => !catalogSupplied.has(where.split(".").pop()))).toEqual([]);
		});

		if (!AUDITED.includes(name)) return;

		it("only lists options the module reads", () => {
			const source = moduleSources(path.join(ROOT, "modules", name));
			const exempt = SOURCE_EXEMPT[name] || [];
			const unread = fields
				.map((f) => f.key)
				.filter((key) => !exempt.includes(key))
				.filter((key) => !new RegExp(`(config\\??\\.${key}\\b|[{,]\\s*${key}\\s*[,}=]|\\b${key}\\s*:)`).test(source));
			expect(unread).toEqual([]);
		});

		it("keeps defaults aligned with Module.defaults", () => {
			global.root_path = ROOT;
			if (!resolveModuleFile(name)) return;
			const { defaults } = enrichPlugin({ id: name, module: name, configSchema: [] });
			const overrides = DEFAULT_OVERRIDES[name] || {};
			const mismatched = [];
			for (const field of fields) {
				if (field.default === undefined || overrides[field.key] || !(field.key in defaults)) continue;
				const moduleDefault = defaults[field.key];
				if (moduleDefault === null || moduleDefault === undefined) {
					const empty = field.default === "" || field.default === false || field.default === 0
					  || (Array.isArray(field.default) && !field.default.length);
					if (!empty) mismatched.push(`${field.key}: module null, schema ${JSON.stringify(field.default)}`);
					continue;
				}
				if (JSON.stringify(field.default) !== JSON.stringify(moduleDefault)) {
					mismatched.push(`${field.key}: module ${JSON.stringify(moduleDefault)}, schema ${JSON.stringify(field.default)}`);
				}
			}
			expect(mismatched).toEqual([]);
		});
	});
});

describe("enriched plugin catalog", () => {
	beforeAll(() => {
		global.root_path = ROOT;
	});

	it("gives every ready plugin a form without empty dropdowns", () => {
		const empty = catalog.plugins
			.filter((p) => p.status !== "planned")
			.flatMap((p) => emptySelects(enrichPlugin(p).adminSchema, p.id));
		expect(empty).toEqual([]);
	});

	it("keeps per-plugin select defaults inside their options", () => {
		const problems = catalog.plugins
			.filter((p) => p.status !== "planned")
			.flatMap((p) => enrichPlugin(p).adminSchema
				.filter((f) => f.type === "select" && f.default !== undefined && f.default !== null)
				.filter((f) => !optionValues(f).map(String).includes(String(f.default)))
				.map((f) => `${p.id}.${f.key}=${JSON.stringify(f.default)}`));
		expect(problems).toEqual([]);
	});

	it("does not dump raw Module.defaults for audited modules", () => {
		const extras = catalog.plugins
			.filter((p) => AUDITED.includes(p.module || p.id))
			.flatMap((p) => {
				const schema = JSON.parse(fs.readFileSync(resolveSchemaFile(p.module || p.id), "utf8"));
				const allowed = new Set([...(schema.fields || []), ...(p.configSchema || [])].map((f) => f.key));
				return enrichPlugin(p).adminSchema.filter((f) => !allowed.has(f.key)).map((f) => `${p.id}.${f.key}`);
			});
		expect(extras).toEqual([]);
	});

	it("keeps boolean and number select option values typed", () => {
		const clock = enrichPlugin(catalog.plugins.find((p) => p.id === "clock"));
		const showWeek = clock.adminSchema.find((f) => f.key === "showWeek");
		expect(optionValues(showWeek)).toEqual([false, true, "short"]);
		const timeFormat = clock.adminSchema.find((f) => f.key === "timeFormat");
		expect(optionValues(timeFormat)).toEqual([24, 12]);
	});
});
