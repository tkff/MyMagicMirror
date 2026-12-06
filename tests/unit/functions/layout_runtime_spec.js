const path = require("node:path");
const { compileLayout } = require("../../../js/layout/compiler");
const { runtimeSignature, runtimeRevision } = require("../../../js/layout/runtime");

describe("layout runtime refresh", () => {
	beforeAll(() => {
		global.root_path = path.resolve(__dirname, "../../..");
	});

	const dayPartLayout = () => ({
		version: 1,
		activeScreenId: "home",
		loops: [],
		screens: [
			{
				id: "home",
				name: "Home",
				templateId: "classic-mirror",
				blocks: [
					{ id: "clock", plugin: "clock", slot: "top_left", config: {} },
					{
						id: "compliments",
						plugin: "compliments",
						slot: "middle_center",
						config: { updateInterval: 30000 },
						schedule: {
							enabled: true,
							timezone: "Europe/Helsinki",
							rules: [{ days: [0, 1, 2, 3, 4, 5, 6], start: "06:00", end: "23:00" }]
						}
					}
				]
			}
		]
	});

	/**
	 * Module names compiled at an instant.
	 * @param {string} at ISO timestamp.
	 * @returns {string[]} Module names.
	 */
	function moduleNames (at) {
		const compiled = compileLayout(dayPartLayout(), { now: new Date(at) });
		return compiled.modules.map((mod) => mod.module);
	}

	it("drops a block outside its window and brings it back inside", () => {
		// 23:30 and 14:00 Europe/Helsinki
		const night = "2026-12-05T21:30:00.000Z";
		const day = "2026-12-06T12:00:00.000Z";
		expect(moduleNames(night)).not.toContain("compliments");
		expect(moduleNames(day)).toContain("compliments");

		const nightCompiled = compileLayout(dayPartLayout(), { now: new Date(night) });
		const dayCompiled = compileLayout(dayPartLayout(), { now: new Date(day) });
		expect(runtimeSignature(nightCompiled)).not.toBe(runtimeSignature(dayCompiled));
	});

	it("keeps the signature steady while the same window is open", () => {
		const early = compileLayout(dayPartLayout(), { now: new Date("2026-12-06T08:00:00.000Z") });
		const later = compileLayout(dayPartLayout(), { now: new Date("2026-12-06T12:00:00.000Z") });
		expect(runtimeSignature(early)).toBe(runtimeSignature(later));
	});

	it("changes the viewer revision when the server apply time changes", () => {
		const compiled = compileLayout(dayPartLayout(), { now: new Date("2026-12-06T12:00:00.000Z") });
		const first = runtimeRevision(compiled, "2026-12-05T21:26:32.980Z");
		const restarted = runtimeRevision(compiled, "2026-12-06T12:20:00.000Z");
		expect(first).not.toBe(restarted);
		expect(first).toHaveLength(20);
	});
});
