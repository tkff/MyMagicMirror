/* eslint-disable no-console */
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawn } = require("node:child_process");
const { chromium } = require("playwright");

const ROOT = path.resolve(__dirname, "..");
const HOME = os.homedir();
const CACHE_ROOT = path.join(HOME, ".cache", "mymagicmirror");
const OUT = path.join(CACHE_ROOT, "mm-shots");
// Must live under the repo so MM's ESLint config check accepts it (gitignored via /config/*).
const CONFIG_PATH = path.join(ROOT, "config", "capture-config.js");
const CHROME = process.env.MM_CHROME_PATH
  || path.join(CACHE_ROOT, "chrome-headless-shell-linux-arm64", "chrome-headless-shell");
const MEDIA = path.join(
	HOME,
	".local/state/cursor/agent-stores/cursor_agent_stores/bc-f648c03f-ed3a-47dd-8455-ec628f13712e/files/media/module-screenshots"
);
const CAPTURE_PORT = Number(process.env.MM_CAPTURE_PORT || 18080);
const CAPTURE_URL = `http://127.0.0.1:${CAPTURE_PORT}/`;
const SETTLE_MS = Number(process.env.MM_CAPTURE_SETTLE_MS || 8000);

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
 * Escape a CSS id selector fragment.
 * @param {string} id Element id.
 * @returns {string} Escaped id.
 */
function escId (id) {
	return String(id).replace(/([ !"#$%&'()*+,./:;<=>?@[\\\]^`{|}~])/g, String.raw`\$1`);
}

/**
 * Inventory unique loadable modules on disk (default suite + top-level).
 * Skips folders without a matching main .js (non-modules / stubs).
 * @returns {{name: string, relDir: string, kind: string}[]} Modules.
 */
function inventoryModules () {
	const found = [];
	const defaultRoot = path.join(ROOT, "modules/default");
	for (const entry of fs.readdirSync(defaultRoot, { withFileTypes: true })) {
		if (!entry.isDirectory()) {
			continue;
		}
		const main = path.join(defaultRoot, entry.name, `${entry.name}.js`);
		if (!fs.existsSync(main)) {
			continue;
		}
		found.push({ name: entry.name, relDir: `modules/default/${entry.name}`, kind: "default" });
	}
	for (const entry of fs.readdirSync(path.join(ROOT, "modules"), { withFileTypes: true })) {
		if (!entry.isDirectory() || entry.name === "default") {
			continue;
		}
		const main = path.join(ROOT, "modules", entry.name, `${entry.name}.js`);
		if (!fs.existsSync(main)) {
			continue;
		}
		found.push({ name: entry.name, relDir: `modules/${entry.name}`, kind: "custom" });
	}
	found.sort((a, b) => a.name.localeCompare(b.name));
	return found;
}

/**
 * Demo config so each module can render without production secrets.
 * @param {string} name Module name.
 * @param {string} [variant] Optional variant (weather current/forecast).
 * @returns {object} Module config object for MagicMirror.
 */
function demoModuleConfig (name, variant) {
	const base = {
		module: name,
		position: name === "Wallpaper" ? "fullscreen_below" : "middle_center",
		config: {}
	};
	const configs = {
		Wallpaper: { source: "local:Wallpapers", orientation: "vertical", size: "cover", slideInterval: 600000 },
		airports: { icao: "EFHK" },
		airquality: { lat: 60.17, lon: 24.94 },
		bingphoto: { market: "en-US", height: "320px" },
		calendar: {
			calendars: [
				{
					symbol: "calendar-check",
					url: "https://ics.calendarlabs.com/76/mm3137/US_Holidays.ics",
					fetchInterval: 7 * 24 * 60 * 60 * 1000
				}
			]
		},
		clock: { displaySeconds: true, showDate: true },
		compliments: {},
		countdown: { datetime: "2027-01-01T00:00:00", label: "New Year" },
		crypto: { ids: ["bitcoin", "ethereum"], vsCurrency: "eur" },
		forex: { base: "EUR", symbols: ["USD", "GBP"] },
		gauge: { value: 72, min: 0, max: 100, label: "Demo", unit: "%" },
		googlemap: { lat: 60.17, lon: 24.94, zoom: 11, height: "320px" },
		helloworld: { text: "Hello MagicMirror" },
		icons: { icon: "fa-solid fa-house", label: "Home", size: "3em" },
		iframe: { url: "https://magicmirror.builders", height: "360px" },
		jsondata: {
			url: "https://httpbin.org/json",
			path: "slideshow.author",
			updateInterval: 600000
		},
		mmbutton: { label: "Demo button", action: "notification", notification: "DEMO_BUTTON" },
		newsfeed: {
			feeds: [{ title: "YLE", url: "https://feeds.yle.fi/uutiset/v1/majorHeadlines/YLE_UUTISET.rss" }],
			showSourceTitle: true,
			showPublishDate: true
		},
		photourl: {
			url: "/modules/Wallpaper/Wallpapers/magicmirror_background_dark.png",
			width: "420px",
			height: "280px",
			objectFit: "cover"
		},
		qrcode: { text: "https://magicmirror.builders", label: "MagicMirror", width: 200 },
		"rain-map": {
			markers: [{ lat: 60.22, lng: 24.85, color: "red" }],
			mapPositions: [{ lat: 60.16, lng: 24.93, zoom: 9, loops: 1 }],
			mapHeight: "320px",
			mapWidth: "320px"
		},
		redditphotos: { subreddit: "EarthPorn", height: "280px" },
		scheduledtext: {
			items: [{ text: "Scheduled demo text", days: [0, 1, 2, 3, 4, 5, 6], start: "00:00", end: "23:59" }]
		},
		shape: { type: "rectangle", width: "240px", height: "120px", color: "#8ecae6", opacity: 0.85 },
		stocks: { symbols: ["AAPL", "MSFT"], currency: "USD" },
		textblock: { text: "**Module screenshot**\nDemo textblock", markdown: true, align: "center", size: "large" },
		tides: { stationId: "9414290", maxEntries: 4 },
		videoembed: {
			url: "https://www.youtube.com/watch?v=aqz-KE-bpKQ",
			provider: "youtube",
			width: "420px",
			height: "236px",
			autoplay: false
		},
		weather: {
			weatherProvider: "openmeteo",
			type: variant === "forecast" ? "forecast" : "current",
			lat: 60.17,
			lon: 24.94,
			units: "metric",
			roundTemp: true,
			degreeLabel: true
		},
		weatheralerts: { lat: 60.17, lon: 24.94, maxAlerts: 3 },
		widget: {
			html: "<div style='padding:1.5rem;font-size:1.4rem'>Custom widget preview</div>",
			height: "180px"
		},
		calendar_monthly: {},
		"internet-monitor": { updateInterval: 3600000 },
		"internet-speed": { updateInterval: 3600000 },
		"MMM-Hsl-stops": { stopId: "HSL:1040144", updateInterval: 60000 }
	};
	if (configs[name]) {
		base.config = configs[name];
	}
	if (name === "weather" && variant === "forecast") {
		base.header = "Weather Forecast";
	}
	if (name === "alert") {
		// Alert normally has no region; give it one so the module node exists for capture.
		base.position = "middle_center";
	}
	if (name === "updatenotification") {
		base.position = "top_bar";
	}
	return base;
}

/**
 * Build capture jobs (weather gets current + forecast).
 * @param {{name: string, relDir: string, kind: string}[]} modules Inventory.
 * @returns {{name: string, relDir: string, kind: string, label: string, variant?: string}[]} Jobs.
 */
function buildJobs (modules) {
	const jobs = [];
	for (const mod of modules) {
		if (mod.name === "weather") {
			jobs.push({ ...mod, label: "weather-current", variant: "current" });
			jobs.push({ ...mod, label: "weather-forecast", variant: "forecast" });
			continue;
		}
		jobs.push({ ...mod, label: mod.name });
	}
	return jobs;
}

/**
 * Write a classic-config capture file for one module.
 * @param {object} job Capture job.
 * @returns {string} Config path.
 */
function writeCaptureConfig (job) {
	const moduleEntry = demoModuleConfig(job.name, job.variant);
	const modules = [];
	// Companion clock keeps the page alive and proves MM booted (except when capturing clock).
	if (job.name !== "clock") {
		modules.push({ module: "clock", position: "top_right", config: { displaySeconds: true } });
	}
	modules.push(moduleEntry);
	const config = {
		address: "127.0.0.1",
		port: CAPTURE_PORT,
		basePath: "/",
		ipWhitelist: ["127.0.0.1", "::ffff:127.0.0.1", "::1"],
		useHttps: false,
		language: "en",
		locale: "en-US",
		logLevel: ["ERROR", "WARN"],
		timeFormat: 24,
		units: "metric",
		useLayoutManager: false,
		modules
	};
	const body = "/* Auto-generated capture config — do not commit */\n"
	  + `let config = ${JSON.stringify(config, null, "\t")};\n`
	  + "if (typeof module !== \"undefined\") { module.exports = config; }\n";
	fs.writeFileSync(CONFIG_PATH, body);
	return CONFIG_PATH;
}

/**
 * Wait until a predicate resolves true or timeout.
 * @param {() => Promise<boolean>|boolean} predicate Check.
 * @param {number} timeoutMs Timeout.
 * @param {number} intervalMs Poll interval.
 * @returns {Promise<boolean>} Whether predicate became true.
 */
async function waitFor (predicate, timeoutMs, intervalMs = 400) {
	const start = Date.now();
	const poll = async () => {
		if (await predicate()) {
			return true;
		}
		if (Date.now() - start >= timeoutMs) {
			return false;
		}
		await new Promise((resolve) => {
			setTimeout(resolve, intervalMs);
		});
		return poll();
	};
	return poll();
}

/**
 * Start a dedicated MagicMirror capture server.
 * @returns {Promise<import('node:child_process').ChildProcess>} Process.
 */
async function startServer () {
	const child = spawn(process.execPath, [path.join(ROOT, "serveronly")], {
		cwd: ROOT,
		env: {
			...process.env,
			NODE_ENV: "production",
			MM_CONFIG_FILE: CONFIG_PATH
		},
		stdio: ["ignore", "pipe", "pipe"]
	});
	let ready = false;
	const logChunks = [];
	const onData = (buf) => {
		const text = buf.toString();
		logChunks.push(text);
		if ((/Ready to go|Please point your browser/i).test(text) || text.includes(String(CAPTURE_PORT))) {
			ready = true;
		}
	};
	child.stdout.on("data", onData);
	child.stderr.on("data", onData);
	const ok = await waitFor(async () => {
		if (child.exitCode !== null) {
			return true;
		}
		try {
			const res = await fetch(CAPTURE_URL, { signal: AbortSignal.timeout(1500) });
			return res.ok || res.status === 200;
		} catch {
			return ready;
		}
	}, 45000, 500);
	if (child.exitCode !== null) {
		throw new Error(`Capture server exited early with code ${child.exitCode}: ${logChunks.join("").slice(-800)}`);
	}
	if (!ok) {
		child.kill("SIGTERM");
		throw new Error(`Capture server did not become ready in time: ${logChunks.join("").slice(-800)}`);
	}
	return child;
}

/**
 * Stop capture server.
 * @param {import('node:child_process').ChildProcess|null} child Process.
 * @returns {Promise<void>}
 */
async function stopServer (child) {
	if (child && child.exitCode === null) {
		child.kill("SIGTERM");
		await waitFor(() => child.exitCode !== null, 10000, 200);
		if (child.exitCode === null) {
			child.kill("SIGKILL");
		}
	}
	await waitFor(async () => {
		try {
			await fetch(CAPTURE_URL, { signal: AbortSignal.timeout(500) });
			return false;
		} catch {
			return true;
		}
	}, 15000, 250);
}

/**
 * Capture DOM metadata for modules on the page.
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
		return {
			index,
			id: el.id,
			name,
			header,
			visibleBox: r.width > 2 && r.height > 2,
			display: cs.display,
			visibility: cs.visibility,
			opacity: cs.opacity,
			text: (el.innerText || "").replace(/\s+/g, " ").slice(0, 120)
		};
	}));
}

/**
 * Trigger alert module UI so it is visible for capture.
 * @param {import('playwright').Page} page Page.
 * @returns {Promise<void>}
 */
async function triggerAlert (page) {
	await page.waitForFunction(() => typeof MM !== "undefined" && MM.getModules && MM.getModules().length > 0, null, { timeout: 20000 }).catch(() => undefined);
	await page.evaluate(() => {
		const mods = typeof MM !== "undefined" ? MM.getModules() : [];
		const any = mods[0];
		if (any && typeof any.sendNotification === "function") {
			any.sendNotification("SHOW_ALERT", {
				type: "notification",
				title: "Alert preview",
				message: "Module screenshot capture",
				timer: 30000
			});
		}
	});
	await page.waitForSelector(".ns-box, .alert, .module.alert", { timeout: 5000 }).catch(() => undefined);
	await page.waitForTimeout(500);
}

/**
 * Screenshot one rendered module (or full page fallback).
 * @param {import('playwright').Page} page Page.
 * @param {object} job Job.
 * @param {object[]} mods DOM modules.
 * @param {string} outFile Output path.
 * @returns {Promise<{ok: boolean, note: string}>} Result.
 */
async function captureRendered (page, job, mods, outFile) {
	const match = mods.find((m) => m.name === job.name) || mods[0];
	if (job.name === "alert") {
		await triggerAlert(page);
	}
	if (job.name === "Wallpaper") {
		const img = page.locator(".module.Wallpaper img, img.wallpaper").first();
		if (await img.count()) {
			const box = await img.boundingBox();
			if (box && box.width > 2 && box.height > 2) {
				await img.screenshot({ path: outFile });
				return { ok: true, note: "wallpaper-img" };
			}
		}
		await page.screenshot({ path: outFile });
		return { ok: true, note: "wallpaper-full" };
	}
	if (match?.id) {
		const loc = page.locator(`#${escId(match.id)}`);
		try {
			const box = await loc.boundingBox();
			if (box && box.width > 2 && box.height > 2) {
				await loc.screenshot({ path: outFile });
				return { ok: true, note: "module-box" };
			}
		} catch (err) {
			return { ok: false, note: `box-error: ${err.message}` };
		}
	}
	// Alert overlays / zero-size wrappers: capture full viewport while module is active.
	await page.screenshot({ path: outFile });
	return { ok: true, note: match ? "full-fallback" : "full-no-module-node" };
}

/**
 * Publish PNG into module .previews and Project media.
 * @param {object} job Job.
 * @param {string} fileName Filename.
 * @param {string} srcFile Source PNG.
 * @returns {{repoPath: string, mediaPath: string}} Destinations.
 */
function publishShot (job, fileName, srcFile) {
	const previewDir = path.join(ROOT, job.relDir, ".previews");
	fs.mkdirSync(previewDir, { recursive: true });
	const repoPath = path.join(previewDir, fileName);
	fs.copyFileSync(srcFile, repoPath);
	const mediaPath = path.join(MEDIA, fileName);
	fs.copyFileSync(srcFile, mediaPath);
	return { repoPath, mediaPath };
}

/**
 * Capture a single job: write config, boot MM, shoot, stop.
 * @param {import('playwright').Browser} browser Browser.
 * @param {object} job Job.
 * @returns {Promise<object>} Result row.
 */
async function captureJob (browser, job) {
	writeCaptureConfig(job);
	const child = await startServer();
	const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
	let result;
	try {
		await page.goto(CAPTURE_URL, { waitUntil: "domcontentloaded", timeout: 90000 });
		await page.waitForFunction(
			() => document.querySelectorAll(".module").length > 0 || document.body?.innerText?.length > 0,
			null,
			{ timeout: Math.max(SETTLE_MS, 15000) }
		).catch(() => undefined);
		await page.waitForTimeout(SETTLE_MS);
		const mods = await collectModules(page);
		const fileName = `${job.label}.png`;
		const outFile = path.join(OUT, fileName);
		const shot = await captureRendered(page, job, mods, outFile);
		let repoPath = null;
		let mediaPath = null;
		if (shot.ok) {
			({ repoPath, mediaPath } = publishShot(job, fileName, outFile));
		}
		result = {
			label: job.label,
			module: job.name,
			kind: job.kind,
			relDir: job.relDir,
			ok: shot.ok,
			note: shot.note,
			repoPath,
			mediaPath,
			bytes: shot.ok ? fs.statSync(outFile).size : 0,
			domModules: mods.length
		};
		console.log(shot.ok ? "OK" : "FAIL", job.label, shot.note, result.bytes || "");
	} finally {
		await page.close().catch(() => undefined);
		await stopServer(child);
	}
	return result;
}

/**
 * Recursively capture jobs (avoids await-in-for / S9382).
 * @param {import('playwright').Browser} browser Browser.
 * @param {object[]} jobs Jobs.
 * @param {object[]} [results] Accumulator.
 * @param {number} [index] Index.
 * @returns {Promise<object[]>} Results.
 */
async function captureJobList (browser, jobs, results = [], index = 0) {
	if (index >= jobs.length) {
		return results;
	}
	try {
		results.push(await captureJob(browser, jobs[index]));
	} catch (err) {
		console.error("FAIL", jobs[index].label, err.message);
		results.push({
			label: jobs[index].label,
			module: jobs[index].name,
			kind: jobs[index].kind,
			relDir: jobs[index].relDir,
			ok: false,
			note: `error: ${err.message}`,
			repoPath: null,
			mediaPath: null,
			bytes: 0
		});
	}
	return captureJobList(browser, jobs, results, index + 1);
}

/**
 * Write README + results for the Project media collection.
 * @param {object[]} inventory Inventory.
 * @param {object[]} results Capture results.
 */
function writeCollectionDocs (inventory, results) {
	const ok = results.filter((r) => r.ok);
	const fail = results.filter((r) => !r.ok);
	const lines = [
		"# Module screenshots (MYM-3)",
		"",
		"One-by-one capture: each loadable module enabled alone, rendered, then photographed.",
		"",
		`- Captured: ${new Date().toISOString()}`,
		"- Viewport: 1080×1920",
		`- Inventory: ${inventory.length} loadable modules on disk`,
		`- Jobs: ${results.length} (weather current + forecast counted separately)`,
		`- OK: ${ok.length}`,
		`- FAIL: ${fail.length}`,
		"",
		"## Absolute media paths",
		"",
		...ok.map((r) => `- \`${r.mediaPath}\``),
		""
	];
	if (fail.length) {
		lines.push("## Failures", "", ...fail.map((r) => `- ${r.label}: ${r.note}`), "");
	}
	fs.writeFileSync(path.join(MEDIA, "README.md"), `${lines.join("\n")}\n`);
	fs.writeFileSync(path.join(MEDIA, "results.json"), JSON.stringify({ inventory, results }, null, 2));
	fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify({ inventory, results }, null, 2));
}

/**
 * Main entry.
 * @returns {Promise<void>}
 */
async function main () {
	assertPrivatePath(OUT);
	assertPrivatePath(MEDIA);
	assertPrivatePath(CONFIG_PATH);
	assertPrivatePath(CHROME);
	fs.mkdirSync(OUT, { recursive: true });
	fs.mkdirSync(MEDIA, { recursive: true });

	const only = new Set(
		String(process.env.MM_CAPTURE_ONLY || "")
			.split(",")
			.map((s) => s.trim())
			.filter(Boolean)
	);
	const inventory = inventoryModules().filter((m) => only.size === 0 || only.has(m.name));
	const jobs = buildJobs(inventory);
	fs.writeFileSync(path.join(OUT, "inventory.json"), JSON.stringify(inventory, null, 2));
	console.log("INVENTORY", inventory.length, "JOBS", jobs.length);

	const browser = await chromium.launch({
		executablePath: assertPrivatePath(CHROME),
		headless: true,
		args: ["--no-sandbox", "--disable-gpu", "--font-render-hinting=none"]
	});

	const results = await captureJobList(browser, jobs);
	await browser.close();
	writeCollectionDocs(inventory, results);
	console.log("DONE", results.filter((r) => r.ok).length, "/", results.length);
}

main().catch((err) => {
	console.error(err);
	process.exit(1);
});
