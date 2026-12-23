const fs = require("node:fs");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "../../..");

const PRODUCT_UI_FILES = [
	"admin/index.html",
	"modules/clock/schema.json",
	"modules/countdown/schema.json",
	"modules/rain-map/schema.json",
	"modules/scheduledtext/schema.json",
	"config/config.js.sample",
	"js/defaults.js"
];

describe("location-neutral language and timezone defaults", () => {
	it("does not suggest one country's timezone in product defaults or admin placeholders", () => {
		for (const relative of PRODUCT_UI_FILES) {
			const text = fs.readFileSync(path.join(ROOT, relative), "utf8");
			expect(text).not.toContain("Europe/Helsinki");
		}
	});

	it("keeps sample language and locale choosable English defaults", () => {
		const sample = fs.readFileSync(path.join(ROOT, "config/config.js.sample"), "utf8");
		expect(sample).toMatch(/language:\s*"en"/);
		expect(sample).toMatch(/locale:\s*"en-US"/);
		expect(sample).toMatch(/machine's timezone/);
	});

	it("defaults HSL timetable locale to follow the wall language", () => {
		const schema = JSON.parse(fs.readFileSync(path.join(ROOT, "modules/hsl-timetable/schema.json"), "utf8"));
		const locale = schema.fields.find((field) => field.key === "locale");
		expect(locale.default).toBe("");
		expect(locale.options.map((option) => option.value)).toEqual(["", "en", "fi", "sv"]);
	});
});
