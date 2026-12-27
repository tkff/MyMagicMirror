const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const store = require("../../../js/layout/store");

const ROOT = path.resolve(__dirname, "../../..");
const LIVE_LAYOUT_PATH = path.join(ROOT, "data", "layouts", "active.json");

/**
 * Snapshot the checkout live layout file without treating it as a layout document.
 * @returns {{exists: boolean, contents: Buffer|null}} Existence and raw bytes.
 */
function snapshotLiveLayout () {
	const exists = fs.existsSync(LIVE_LAYOUT_PATH);
	return {
		exists,
		contents: exists ? fs.readFileSync(LIVE_LAYOUT_PATH) : null
	};
}

describe("layout store path", () => {
	const originalOverride = process.env.MM_LAYOUT_FILE;
	let liveLayoutBefore = { exists: false, contents: null };
	let tempLayoutDir = "";

	beforeAll(() => {
		global.root_path = ROOT;
		liveLayoutBefore = snapshotLiveLayout();
	});

	afterEach(() => {
		if (originalOverride === undefined) {
			delete process.env.MM_LAYOUT_FILE;
		} else {
			process.env.MM_LAYOUT_FILE = originalOverride;
		}
		if (tempLayoutDir && fs.existsSync(tempLayoutDir)) {
			fs.rmSync(tempLayoutDir, { recursive: true, force: true });
			tempLayoutDir = "";
		}
	});

	it("defaults to the operator layout file data/layouts/active.json", () => {
		delete process.env.MM_LAYOUT_FILE;
		expect(store.LAYOUT_PATH()).toBe(LIVE_LAYOUT_PATH);
	});

	it("uses MM_LAYOUT_FILE when a temporary layout path is set", () => {
		tempLayoutDir = fs.mkdtempSync(path.join(os.tmpdir(), "mm-layout-unit-"));
		const tempLayoutPath = path.join(tempLayoutDir, "active.json");
		process.env.MM_LAYOUT_FILE = tempLayoutPath;

		expect(store.LAYOUT_PATH()).toBe(path.resolve(tempLayoutPath));
		expect(store.LAYOUT_PATH()).not.toBe(LIVE_LAYOUT_PATH);
	});

	it("saves to the temporary layout path without writing the live checkout file", () => {
		tempLayoutDir = fs.mkdtempSync(path.join(os.tmpdir(), "mm-layout-unit-"));
		const tempLayoutPath = path.join(tempLayoutDir, "active.json");
		process.env.MM_LAYOUT_FILE = tempLayoutPath;

		const layout = {
			version: 1,
			activeScreenId: "home",
			screens: [
				{
					id: "home",
					name: "Home",
					templateId: "classic-mirror",
					schedule: null,
					blocks: []
				}
			],
			loops: []
		};

		store.saveLayout(layout);

		expect(fs.existsSync(tempLayoutPath)).toBe(true);
		const stored = JSON.parse(fs.readFileSync(tempLayoutPath, "utf8"));
		expect(stored.activeScreenId).toBe("home");

		const liveLayoutAfter = snapshotLiveLayout();
		expect(liveLayoutAfter.exists).toBe(liveLayoutBefore.exists);
		expect(liveLayoutAfter.contents).toEqual(liveLayoutBefore.contents);
	});

	it("reads templates from a temporary layout path without writing the live checkout file", () => {
		tempLayoutDir = fs.mkdtempSync(path.join(os.tmpdir(), "mm-layout-unit-"));
		const tempLayoutPath = path.join(tempLayoutDir, "active.json");
		process.env.MM_LAYOUT_FILE = tempLayoutPath;

		expect(store.getTemplate("classic-mirror")).toEqual(expect.objectContaining({
			id: "classic-mirror"
		}));
		expect(fs.existsSync(tempLayoutPath)).toBe(true);
		expect(path.resolve(tempLayoutPath)).not.toBe(LIVE_LAYOUT_PATH);

		const liveLayoutAfter = snapshotLiveLayout();
		expect(liveLayoutAfter.exists).toBe(liveLayoutBefore.exists);
		expect(liveLayoutAfter.contents).toEqual(liveLayoutBefore.contents);
	});
});
