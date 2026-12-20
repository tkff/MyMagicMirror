const path = require("node:path");
const { mergeBlockSecrets, mergeLayoutSecrets, passwordKeysFromFields } = require("../../../js/layout/merge-secrets");

const FIXTURE_MASKED_KEY = "unit-test-layout-field-placeholder";
const FIXTURE_CAL_PASS = "unit-test-calendar-http-pass";

describe("layout merge-secrets", () => {
	beforeAll(() => {
		global.root_path = path.resolve(__dirname, "../../..");
	});

	it("collects password keys from schema fields", () => {
		const keys = passwordKeysFromFields([
			{ key: "apiKey", type: "password" },
			{ key: "stopId", type: "string" }
		]);
		expect([...keys]).toEqual(["apiKey"]);
	});

	it("collects nested password paths from list/object schema fields", () => {
		const keys = passwordKeysFromFields([
			{
				key: "calendars",
				type: "list",
				item: {
					type: "object",
					fields: [
						{ key: "url", type: "string" },
						{
							key: "auth",
							type: "object",
							fields: [
								{ key: "user", type: "string" },
								{ key: "pass", type: "password" }
							]
						}
					]
				}
			}
		]);
		expect([...keys]).toEqual(["calendars[].auth.pass"]);
	});

	it("keeps previous apiKey when admin submits an empty password", () => {
		const prev = {
			id: "home-hsl",
			plugin: "hsl-timetable",
			config: { apiKey: FIXTURE_MASKED_KEY, stops: [] }
		};
		const next = {
			id: "home-hsl",
			plugin: "hsl-timetable",
			config: { apiKey: "", stops: [{ stopId: "HSL:1173434" }] }
		};
		const merged = mergeBlockSecrets(prev, next);
		expect(merged.config.apiKey).toBe(FIXTURE_MASKED_KEY);
		expect(merged.config.stops[0].stopId).toBe("HSL:1173434");
	});

	it("keeps nested calendar auth.pass when admin submits a blank password", () => {
		const prev = {
			id: "home-cal",
			plugin: "calendar-agenda",
			config: {
				calendars: [
					{
						url: "https://example.test/work.ics",
						auth: { user: "alice", pass: FIXTURE_CAL_PASS }
					}
				]
			}
		};
		const next = {
			id: "home-cal",
			plugin: "calendar-agenda",
			config: {
				calendars: [
					{
						url: "https://example.test/work.ics",
						auth: { user: "alice", pass: "" }
					}
				]
			}
		};
		const merged = mergeBlockSecrets(prev, next);
		expect(merged.config.calendars[0].auth.pass).toBe(FIXTURE_CAL_PASS);
		expect(merged.config.calendars[0].auth.user).toBe("alice");
		expect(merged.config.calendars[0].url).toBe("https://example.test/work.ics");
	});

	it("does not invent nested secrets for new list items", () => {
		const prev = {
			id: "home-cal",
			plugin: "calendar-agenda",
			config: {
				calendars: [{ url: "https://example.test/a.ics", auth: { user: "a", pass: FIXTURE_CAL_PASS } }]
			}
		};
		const next = {
			id: "home-cal",
			plugin: "calendar-agenda",
			config: {
				calendars: [
					{ url: "https://example.test/a.ics", auth: { user: "a", pass: "" } },
					{ url: "https://example.test/b.ics", auth: { user: "b", pass: "" } }
				]
			}
		};
		const merged = mergeBlockSecrets(prev, next);
		expect(merged.config.calendars[0].auth.pass).toBe(FIXTURE_CAL_PASS);
		expect(merged.config.calendars[1].auth.pass).toBe("");
	});

	it("merges across screens by block id", () => {
		const prev = {
			screens: [
				{
					id: "home",
					blocks: [{ id: "b1", plugin: "hsl-stops", config: { apiKey: FIXTURE_MASKED_KEY } }]
				}
			]
		};
		const next = {
			screens: [
				{
					id: "home",
					blocks: [{ id: "b1", plugin: "hsl-stops", config: { apiKey: "", stopId: "HSL:1" } }]
				}
			]
		};
		const merged = mergeLayoutSecrets(prev, next);
		expect(merged.screens[0].blocks[0].config.apiKey).toBe(FIXTURE_MASKED_KEY);
		expect(merged.screens[0].blocks[0].config.stopId).toBe("HSL:1");
	});

	it("merges nested calendar passwords across screens by block id", () => {
		const prev = {
			screens: [
				{
					id: "home",
					blocks: [
						{
							id: "cal1",
							plugin: "calendar-agenda",
							config: {
								calendars: [{ url: "webcal://x", auth: { user: "u", pass: FIXTURE_CAL_PASS } }]
							}
						}
					]
				}
			]
		};
		const next = {
			screens: [
				{
					id: "home",
					blocks: [
						{
							id: "cal1",
							plugin: "calendar-agenda",
							config: {
								calendars: [{ url: "webcal://x", auth: { user: "u", pass: "   " } }]
							}
						}
					]
				}
			]
		};
		const merged = mergeLayoutSecrets(prev, next);
		expect(merged.screens[0].blocks[0].config.calendars[0].auth.pass).toBe(FIXTURE_CAL_PASS);
	});
});
