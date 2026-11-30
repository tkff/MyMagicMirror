/* eslint-disable no-console */
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { chromium } = require("playwright");

const ROOT = path.resolve(__dirname, "..");
const HOME = os.homedir();
const CACHE_ROOT = path.join(HOME, ".cache", "mymagicmirror");
const OUT = path.join(CACHE_ROOT, "mm-shots");
const CHROME = process.env.MM_CHROME_PATH
  || path.join(CACHE_ROOT, "chrome-headless-shell-linux-arm64", "chrome-headless-shell");
const MEDIA = path.join(
	HOME,
	".local/state/cursor/agent-stores/cursor_agent_stores/bc-f648c03f-ed3a-47dd-8455-ec628f13712e/files/media/module-screenshots"
);

const MODULE_DIRS = {
	Wallpaper: "modules/Wallpaper",
	alert: "modules/default/alert",
	updatenotification: "modules/default/updatenotification",
	clock: "modules/default/clock",
	calendar_monthly: "modules/calendar_monthly",
	calendar: "modules/default/calendar",
	compliments: "modules/default/compliments",
	weather: "modules/default/weather",
	"rain-map": "modules/default/rain-map",
	newsfeed: "modules/default/newsfeed",
	mmbutton: "modules/default/mmbutton"
};

/**
 * Escape a CSS id selector fragment.
 * @param {string} id Element id.
 * @returns {string} Escaped id.
 */
function escId (id) {
	return String(id).replace(/([ !"#$%&'()*+,./:;<=>?@[\\\]^`{|}~])/g, String.raw`\$1`);
}

/**
 * Require paths to stay under the user home directory (avoids world-writable dirs).
 * @param {string} candidate Absolute path.
 * @returns {string} Same path if under home.
 */
function assertPrivatePath (candidate) {
	const resolved = path.resolve(candidate);
	const home = path.resolve(HOME);
	const relative = path.relative(home, resolved);
	if (relative.startsWith("..") || path.isAbsolute(relative)) {
		throw new Error(`Path must stay under home directory: ${resolved}`);
	}
	return resolved;
}

/**
 * Label a module instance, disambiguating weather current vs forecast.
 * @param {object} moduleInfo Module metadata from the page.
 * @param {{current: number, forecast: number}} weatherSeen Counters.
 * @returns {string} File label.
 */
function labelForModule (moduleInfo, weatherSeen) {
	if (moduleInfo.name !== "weather") {
		return moduleInfo.name;
	}
	const isForecast = (/forecast|ennuste|helsinki/i).test(`${moduleInfo.header} ${moduleInfo.text}`)
	  || moduleInfo.header.length > 0;
	if (isForecast) {
		weatherSeen.forecast += 1;
		return weatherSeen.forecast > 1 ? `weather-forecast-${weatherSeen.forecast}` : "weather-forecast";
	}
	weatherSeen.current += 1;
	return weatherSeen.current > 1 ? `weather-current-${weatherSeen.current}` : "weather-current";
}

/**
 * Capture the Wallpaper module (wrapper often has height 0).
 * @param {import('playwright').Page} page Page.
 * @param {object} moduleInfo Module metadata.
 * @param {string} tmpFile Output path.
 * @param {string} fullPath Full-layout fallback path.
 * @returns {Promise<{ok: boolean, note: string}>} Result.
 */
async function captureWallpaper (page, moduleInfo, tmpFile, fullPath) {
	const imgLoc = page.locator(`#${escId(moduleInfo.id)} img.wallpaper, #${escId(moduleInfo.id)} img`).first();
	if (await imgLoc.count()) {
		const box = await imgLoc.boundingBox();
		if (box && box.width > 2 && box.height > 2) {
			await imgLoc.screenshot({ path: tmpFile });
			return { ok: true, note: "wallpaper-img" };
		}
	}
	const region = page.locator(".region.fullscreen.below").first();
	if (await region.count()) {
		await region.screenshot({ path: tmpFile });
		return { ok: true, note: "fullscreen-region" };
	}
	fs.copyFileSync(fullPath, tmpFile);
	return { ok: true, note: "full-as-wallpaper" };
}

/**
 * Capture one module to a PNG.
 * @param {import('playwright').Page} page Page.
 * @param {object} moduleInfo Module metadata.
 * @param {string} tmpFile Output path.
 * @param {string} fullPath Full-layout fallback path.
 * @returns {Promise<{ok: boolean, note: string}>} Result.
 */
async function captureOneModule (page, moduleInfo, tmpFile, fullPath) {
	try {
		if (moduleInfo.name === "Wallpaper") {
			return await captureWallpaper(page, moduleInfo, tmpFile, fullPath);
		}
		if (moduleInfo.visibleBox) {
			await page.locator(`#${escId(moduleInfo.id)}`).screenshot({ path: tmpFile });
			return { ok: true, note: "module-box" };
		}
		return { ok: false, note: "not-visible" };
	} catch (err) {
		return { ok: false, note: `error: ${err.message}` };
	}
}

/**
 * Copy a successful shot into repo .previews and Project media.
 * @param {object} moduleInfo Module metadata.
 * @param {string} fileName Output filename.
 * @param {string} tmpFile Captured file.
 * @returns {{repoPath: string|null, mediaPath: string|null}} Destinations.
 */
function publishShot (moduleInfo, fileName, tmpFile) {
	const relDir = MODULE_DIRS[moduleInfo.name];
	let repoPath = null;
	if (relDir) {
		const previewDir = path.join(ROOT, relDir, ".previews");
		fs.mkdirSync(previewDir, { recursive: true });
		repoPath = path.join(previewDir, fileName);
		fs.copyFileSync(tmpFile, repoPath);
	}
	const mediaPath = path.join(MEDIA, fileName);
	fs.copyFileSync(tmpFile, mediaPath);
	return { repoPath, mediaPath };
}

/**
 * Collect module metadata from the live DOM.
 * @param {import('playwright').Page} page Page.
 * @returns {Promise<object[]>} Modules.
 */
async function collectModules (page) {
	return page.evaluate(() => [...document.querySelectorAll(".module")].map((el, index) => {
		const r = el.getBoundingClientRect();
		const classes = [...el.classList];
		const name = classes.find((c) => c !== "module" && c !== "hidden" && !c.startsWith("module_")) || el.id;
		const header = (el.querySelector(".module-header")?.innerText || "").trim();
		const cs = getComputedStyle(el);
		const img = el.querySelector("img.wallpaper, .MMM-Wallpaper img, .module-content img");
		return {
			index,
			id: el.id,
			name,
			header,
			visibleBox: r.width > 2 && r.height > 2,
			display: cs.display,
			visibility: cs.visibility,
			hasWallpaperImg: Boolean(img),
			text: (el.innerText || "").replace(/\s+/g, " ").slice(0, 100)
		};
	}));
}

/**
 * Open MagicMirror and wait for modules to settle.
 * @returns {Promise<{browser: import('playwright').Browser, page: import('playwright').Page}>} Session.
 */
async function openMirror () {
	const browser = await chromium.launch({
		executablePath: assertPrivatePath(CHROME),
		headless: true,
		args: ["--no-sandbox", "--disable-gpu", "--font-render-hinting=none"]
	});
	const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
	await page.goto("http://localhost:8080/", { waitUntil: "domcontentloaded", timeout: 90000 });
	try {
		await page.waitForSelector(".module.clock .module-content, .module.clock", { timeout: 20000 });
	} catch (err) {
		console.warn("clock selector wait skipped:", err.message);
	}
	await page.waitForTimeout(12000);
	return { browser, page };
}

/**
 * Capture modules one-by-one without an await-in-for loop (Sonar S9382).
 * @param {import('playwright').Page} page Page.
 * @param {object[]} mods Module list.
 * @param {{current: number, forecast: number}} weatherSeen Counters.
 * @param {string} fullPath Full layout path.
 * @param {object[]} [results] Accumulator.
 * @param {number} [index] Current index.
 * @returns {Promise<object[]>} Results.
 */
async function captureModuleList (page, mods, weatherSeen, fullPath, results = [], index = 0) {
	if (index >= mods.length) {
		return results;
	}
	const moduleInfo = mods[index];
	const label = labelForModule(moduleInfo, weatherSeen);
	const fileName = `${label}.png`;
	const tmpFile = path.join(OUT, fileName);
	const shot = await captureOneModule(page, moduleInfo, tmpFile, fullPath);
	let repoPath = null;
	let mediaPath = null;
	if (shot.ok) {
		({ repoPath, mediaPath } = publishShot(moduleInfo, fileName, tmpFile));
	}
	results.push({
		label,
		module: moduleInfo.name,
		id: moduleInfo.id,
		ok: shot.ok,
		note: shot.note,
		repoPath,
		mediaPath,
		bytes: shot.ok ? fs.statSync(tmpFile).size : 0
	});
	console.log(shot.ok ? "OK" : "FAIL", label, shot.note, shot.ok ? fs.statSync(tmpFile).size : "");
	return captureModuleList(page, mods, weatherSeen, fullPath, results, index + 1);
}

/**
 * Capture every visible module and publish shots.
 * @returns {Promise<void>}
 */
async function main () {
	assertPrivatePath(OUT);
	assertPrivatePath(MEDIA);
	fs.mkdirSync(OUT, { recursive: true });
	fs.mkdirSync(MEDIA, { recursive: true });

	const { browser, page } = await openMirror();
	const fullPath = path.join(OUT, "classic-mirror-full.png");
	await page.screenshot({ path: fullPath });
	console.log("FULL", fullPath, fs.statSync(fullPath).size);

	const mods = await collectModules(page);
	fs.writeFileSync(path.join(OUT, "modules.json"), JSON.stringify(mods, null, 2));
	console.log("FOUND", mods.length);

	const weatherSeen = { current: 0, forecast: 0 };
	const results = await captureModuleList(page, mods, weatherSeen, fullPath);

	const mediaFull = path.join(MEDIA, "classic-mirror-full.png");
	fs.copyFileSync(fullPath, mediaFull);
	results.push({
		label: "classic-mirror-full",
		module: "template",
		id: null,
		ok: true,
		note: "full-layout",
		repoPath: null,
		mediaPath: mediaFull,
		bytes: fs.statSync(fullPath).size
	});

	fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify(results, null, 2));
	fs.writeFileSync(
		path.join(MEDIA, "README.md"),
		`# Module screenshots (MYM-3)\n\nTemplate: **classic-mirror** (portrait 1080×1920)\nCaptured: ${new Date().toISOString()}\nSource: live MagicMirror at http://localhost:8080/\n\nSee results.json; files in this folder are the Tomi collection.\n`
	);
	fs.copyFileSync(path.join(OUT, "results.json"), path.join(MEDIA, "results.json"));

	await browser.close();
	console.log("DONE", results.filter((r) => r.ok).length, "/", results.length);
}

main().catch((e) => {
	console.error(e);
	process.exit(1);
});
