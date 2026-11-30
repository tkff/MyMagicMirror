const fs = require("node:fs");
const path = require("node:path");

const root_path = path.join(__dirname, "../../..");

describe("Built-in modules set in modules/defaultmodules.js", () => {
	const expectedDefaultModules = require(`${root_path}/modules/defaultmodules`);

	for (const defaultModule of expectedDefaultModules) {
		it(`contains a folder for modules/${defaultModule}`, () => {
			expect(fs.existsSync(path.join(root_path, "modules", defaultModule))).toBe(true);
		});
	}
});
