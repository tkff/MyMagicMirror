const crypto = require("node:crypto");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const ROOT = path.resolve(__dirname, "../../..");
const LIVE_LAYOUT_PATH = path.join(ROOT, "data", "layouts", "active.json");

/**
 * Snapshot file for one unit-test run. Stores existence and hash only.
 * @returns {string} Absolute snapshot path.
 */
function snapshotPath () {
	const key = crypto.createHash("sha256").update(ROOT).digest("hex").slice(0, 16);
	return path.join(os.tmpdir(), `mm-unit-live-layout-${key}.json`);
}

/**
 * Record whether the checkout live layout exists and its hash.
 * Contents are not stored.
 * @returns {{exists: boolean, hash: string|null}} Live-path snapshot.
 */
function snapshotLiveLayout () {
	const exists = fs.existsSync(LIVE_LAYOUT_PATH);
	const hash = exists
		? crypto.createHash("sha256").update(fs.readFileSync(LIVE_LAYOUT_PATH)).digest("hex")
		: null;
	return { exists, hash };
}

/**
 * Write the pre-run live-path snapshot.
 */
function writeLiveLayoutSnapshot () {
	fs.writeFileSync(snapshotPath(), `${JSON.stringify(snapshotLiveLayout())}\n`, "utf8");
}

/**
 * Fail the unit run if it created or changed the checkout live layout file.
 */
function assertLiveLayoutUntouched () {
	const before = JSON.parse(fs.readFileSync(snapshotPath(), "utf8"));
	const after = snapshotLiveLayout();
	if (after.exists !== before.exists || after.hash !== before.hash) {
		throw new Error("Unit tests changed the checkout live layout path data/layouts/active.json");
	}
}

module.exports = {
	LIVE_LAYOUT_PATH,
	snapshotLiveLayout,
	writeLiveLayoutSnapshot,
	assertLiveLayoutUntouched
};
