const path = require("node:path");

const { applyBlockDrafts } = require("../../../js/layout/apply-block-drafts");
const { mergeLayoutSecrets } = require("../../../js/layout/merge-secrets");

const FIXTURE_MASKED_KEY = "unit-test-layout-field-placeholder";

describe("layout apply block drafts", () => {
	beforeAll(() => {
		global.root_path = path.resolve(__dirname, "../../..");
	});

	/**
	 * @returns {object}
	 */
	function sampleLayout () {
		return {
			screens: [
				{
					id: "home",
					blocks: [
						{
							id: "clock",
							plugin: "clock",
							header: "Old clock",
							config: { displaySeconds: false, timeFormat: 24 },
							schedule: null
						},
						{
							id: "bus",
							plugin: "hsl-stops",
							header: "Old bus",
							config: { apiKey: FIXTURE_MASKED_KEY, stopId: "HSL:OLD", testMode: false },
							schedule: null
						}
					]
				},
				{
					id: "away",
					blocks: [
						{
							id: "weather",
							plugin: "weather",
							header: "Weather",
							config: { location: "Helsinki" },
							schedule: null
						}
					]
				}
			]
		};
	}

	it("writes every drafted module in one pass and leaves the rest", () => {
		const layout = sampleLayout();
		applyBlockDrafts(layout, {
			clock: {
				header: "Hall clock",
				config: { displaySeconds: true },
				schedule: null
			},
			weather: {
				header: "Porch",
				config: { location: "Espoo" },
				schedule: { enabled: true, timezone: "Europe/Helsinki", rules: [] }
			}
		});

		expect(layout.screens[0].blocks[0].header).toBe("Hall clock");
		expect(layout.screens[0].blocks[0].config).toEqual({ displaySeconds: true, timeFormat: 24 });
		expect(layout.screens[1].blocks[0].header).toBe("Porch");
		expect(layout.screens[1].blocks[0].config.location).toBe("Espoo");
		expect(layout.screens[1].blocks[0].schedule.enabled).toBe(true);
		expect(layout.screens[0].blocks[1].header).toBe("Old bus");
		expect(layout.screens[0].blocks[1].config.stopId).toBe("HSL:OLD");
	});

	it("keeps a stored secret when the saved password is blank", () => {
		const previous = sampleLayout();
		const next = sampleLayout();
		applyBlockDrafts(next, new Map([
			[
				"bus", {
					header: "Kamppi",
					config: { apiKey: "", stopId: "HSL:1" },
					schedule: null
				}
			]
		]));

		expect(next.screens[0].blocks[1].config.apiKey).toBe("");
		expect(next.screens[0].blocks[1].config.testMode).toBe(false);
		expect(next.screens[0].blocks[1].config.stopId).toBe("HSL:1");

		const merged = mergeLayoutSecrets(previous, next);
		expect(merged.screens[0].blocks[1].config.apiKey).toBe(FIXTURE_MASKED_KEY);
		expect(merged.screens[0].blocks[1].config.stopId).toBe("HSL:1");
		expect(merged.screens[0].blocks[1].header).toBe("Kamppi");
	});

	it("ignores drafts for blocks that are no longer on the layout", () => {
		const layout = sampleLayout();
		applyBlockDrafts(layout, {
			removed: { header: "Gone", config: { apiKey: "" }, schedule: null }
		});
		expect(layout.screens[0].blocks.map((block) => block.id)).toEqual(["clock", "bus"]);
		expect(layout.screens[0].blocks[1].config.apiKey).toBe(FIXTURE_MASKED_KEY);
	});
});
