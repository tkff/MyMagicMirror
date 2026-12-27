const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

/**
 * Point unit tests at a temporary layout file unless the caller already set one.
 * Operators still use data/layouts/active.json when MM_LAYOUT_FILE is unset.
 */
if (typeof process.env.MM_LAYOUT_FILE !== "string" || process.env.MM_LAYOUT_FILE.trim() === "") {
	const tempLayoutDir = fs.mkdtempSync(path.join(os.tmpdir(), "mm-unit-layout-"));
	process.env.MM_LAYOUT_FILE = path.join(tempLayoutDir, "active.json");
}
