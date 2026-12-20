const path = require("node:path");
const {
	redactLayoutSecrets,
	redactCompiledSecrets,
	redactLiveConfigSecrets
} = require("../../../js/layout/redact-secrets");

const FIXTURE_MASKED_KEY = "unit-test-layout-field-placeholder";
const FIXTURE_CAL_PASS = "unit-test-calendar-http-pass";

describe("layout redact-secrets", () => {
	beforeAll(() => {
		global.root_path = path.resolve(__dirname, "../../..");
	});

	it("blanks top-level Digitransit apiKey without mutating the source layout", () => {
		const layout = {
			screens: [
				{
					id: "home",
					blocks: [
						{
							id: "bus",
							plugin: "hsl-stops",
							config: { apiKey: FIXTURE_MASKED_KEY, stopId: "HSL:1" }
						}
					]
				}
			]
		};
		const redacted = redactLayoutSecrets(layout);
		expect(redacted.screens[0].blocks[0].config.apiKey).toBe("");
		expect(redacted.screens[0].blocks[0].config.stopId).toBe("HSL:1");
		expect(layout.screens[0].blocks[0].config.apiKey).toBe(FIXTURE_MASKED_KEY);
	});

	it("blanks nested calendar auth.pass fields", () => {
		const layout = {
			screens: [
				{
					id: "home",
					blocks: [
						{
							id: "cal",
							plugin: "calendar-agenda",
							config: {
								maximumEntries: 10,
								calendars: [
									{
										url: "https://example.test/a.ics",
										auth: { user: "alice", pass: FIXTURE_CAL_PASS }
									}
								]
							}
						}
					]
				}
			]
		};
		const redacted = redactLayoutSecrets(layout);
		expect(redacted.screens[0].blocks[0].config.calendars[0].auth.pass).toBe("");
		expect(redacted.screens[0].blocks[0].config.calendars[0].auth.user).toBe("alice");
		expect(redacted.screens[0].blocks[0].config.maximumEntries).toBe(10);
		expect(layout.screens[0].blocks[0].config.calendars[0].auth.pass).toBe(FIXTURE_CAL_PASS);
	});

	it("redacts compiled modules and nested layout documents", () => {
		const compiled = {
			modules: [
				{
					module: "hsl-stops",
					config: { apiKey: FIXTURE_MASKED_KEY, stopId: "HSL:1" }
				},
				{
					module: "calendar",
					config: {
						calendars: [{ url: "https://example.test/a.ics", auth: { user: "a", pass: FIXTURE_CAL_PASS } }]
					}
				}
			],
			screen: {
				id: "home",
				blocks: [{ id: "bus", plugin: "hsl-stops", config: { apiKey: FIXTURE_MASKED_KEY } }]
			},
			layout: {
				screens: [
					{
						id: "home",
						blocks: [{ id: "bus", plugin: "hsl-stops", config: { apiKey: FIXTURE_MASKED_KEY } }]
					}
				]
			}
		};
		const redacted = redactCompiledSecrets(compiled);
		expect(redacted.modules[0].config.apiKey).toBe("");
		expect(redacted.modules[0].config.stopId).toBe("HSL:1");
		expect(redacted.modules[1].config.calendars[0].auth.pass).toBe("");
		expect(redacted.screen.blocks[0].config.apiKey).toBe("");
		expect(redacted.layout.screens[0].blocks[0].config.apiKey).toBe("");
		expect(compiled.modules[0].config.apiKey).toBe(FIXTURE_MASKED_KEY);
	});

	it("redacts live runtime config modules for off-box clients", () => {
		const cfg = {
			address: "0.0.0.0",
			modules: [{ module: "hsl-timetable", config: { apiKey: FIXTURE_MASKED_KEY, stops: [] } }]
		};
		const redacted = redactLiveConfigSecrets(cfg);
		expect(redacted.modules[0].config.apiKey).toBe("");
		expect(cfg.modules[0].config.apiKey).toBe(FIXTURE_MASKED_KEY);
	});
});
