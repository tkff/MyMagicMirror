const path = require("node:path");
const { mergeBlockSecrets, mergeLayoutSecrets, passwordKeysFromFields } = require("../../../js/layout/merge-secrets");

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

	it("keeps previous apiKey when admin submits an empty password", () => {
		const prev = {
			id: "home-hsl",
			plugin: "hsl-timetable",
			config: { apiKey: "secret-key-value", stops: [] }
		};
		const next = {
			id: "home-hsl",
			plugin: "hsl-timetable",
			config: { apiKey: "", stops: [{ stopId: "HSL:1173434" }] }
		};
		const merged = mergeBlockSecrets(prev, next);
		expect(merged.config.apiKey).toBe("secret-key-value");
		expect(merged.config.stops[0].stopId).toBe("HSL:1173434");
	});

	it("merges across screens by block id", () => {
		const prev = {
			screens: [
				{
					id: "home",
					blocks: [{ id: "b1", plugin: "hsl-stops", config: { apiKey: "keep-me" } }]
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
		expect(merged.screens[0].blocks[0].config.apiKey).toBe("keep-me");
		expect(merged.screens[0].blocks[0].config.stopId).toBe("HSL:1");
	});
});
