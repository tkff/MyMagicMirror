const { spawnSync } = require("node:child_process");
const path = require("node:path");

describe("admin stop search hides the GTFS id", () => {
	it("keeps stopId in both HSL forms without showing the raw id", () => {
		const script = path.join(__dirname, "../helpers/config_form_stop_id_dom.js");
		const result = spawnSync(process.execPath, [script], { encoding: "utf8" });
		expect(result.stderr || "").toBe("");
		expect(result.status).toBe(0);
	});
});
