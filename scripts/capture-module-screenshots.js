/* eslint-disable no-console */
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("playwright");

const ROOT = "/home/ucmedia/MyMagicMirror";
const OUT = "/tmp/mm-shots";
const MEDIA = "/home/ucmedia/.local/state/cursor/agent-stores/cursor_agent_stores/bc-f648c03f-ed3a-47dd-8455-ec628f13712e/files/media/module-screenshots";
const CHROME = "/tmp/chrome-hts/chrome-headless-shell-linux-arm64/chrome-headless-shell";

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
	return String(id).replace(/([ !"#$%&'()*+,./:;<=>?@[\\\]^`{|}~])/g, "\\$1");
}

(async () => {
	fs.mkdirSync(OUT, { recursive: true });
	fs.mkdirSync(MEDIA, { recursive: true });

	const browser = await chromium.launch({
		executablePath: CHROME,
		headless: true,
		args: ["--no-sandbox", "--disable-gpu", "--font-render-hinting=none"]
	});
	const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
	await page.goto("http://localhost:8080/", { waitUntil: "domcontentloaded", timeout: 90000 });
	// Wait for wallpaper image + a couple modules
	try {
		await page.waitForSelector(".module.clock .module-content, .module.clock", { timeout: 20000 });
	} catch (err) {
		console.warn("clock selector wait skipped:", err.message);
	}
	await page.waitForTimeout(12000);

	const fullPath = path.join(OUT, "classic-mirror-full.png");
	await page.screenshot({ path: fullPath });
	console.log("FULL", fullPath, fs.statSync(fullPath).size);

	const mods = await page.evaluate(() => {
		return [...document.querySelectorAll(".module")].map((el, index) => {
			const r = el.getBoundingClientRect();
			const classes = [...el.classList];
			const name = classes.find((c) => c !== "module" && c !== "hidden" && !c.startsWith("module_")) || el.id;
			const header = (el.querySelector(".module-header")?.innerText || "").trim();
			const cs = getComputedStyle(el);
			const img = el.querySelector("img.wallpaper, .MMM-Wallpaper img, .module-content img");
			const imgBox = img ? img.getBoundingClientRect() : null;
			return {
				index,
				id: el.id,
				name,
				header,
				x: Math.max(0, Math.floor(r.x)),
				y: Math.max(0, Math.floor(r.y)),
				width: Math.max(0, Math.ceil(r.width)),
				height: Math.max(0, Math.ceil(r.height)),
				visibleBox: r.width > 2 && r.height > 2,
				display: cs.display,
				visibility: cs.visibility,
				hasWallpaperImg: Boolean(img),
				img: imgBox
					? {
						x: Math.max(0, Math.floor(imgBox.x)),
						y: Math.max(0, Math.floor(imgBox.y)),
						width: Math.max(0, Math.ceil(imgBox.width)),
						height: Math.max(0, Math.ceil(imgBox.height))
					}
					: null,
				text: (el.innerText || "").replace(/\s+/g, " ").slice(0, 100)
			};
		});
	});
	fs.writeFileSync(path.join(OUT, "modules.json"), JSON.stringify(mods, null, 2));
	console.log("FOUND", mods.length);

	const weatherSeen = { current: 0, forecast: 0 };
	const results = [];

	for (const m of mods) {
		let label = m.name;
		if (m.name === "weather") {
			const isForecast = (/forecast|ennuste|helsinki/i).test(`${m.header} ${m.text}`) || m.header.length > 0;
			if (isForecast) {
				weatherSeen.forecast += 1;
				label = weatherSeen.forecast > 1 ? `weather-forecast-${weatherSeen.forecast}` : "weather-forecast";
			} else {
				weatherSeen.current += 1;
				label = weatherSeen.current > 1 ? `weather-current-${weatherSeen.current}` : "weather-current";
			}
		}

		const fileName = `${label}.png`;
		const tmpFile = path.join(OUT, fileName);
		let ok = false;
		let note = "";

		try {
			if (m.name === "Wallpaper") {
				// Prefer wallpaper image; wrapper often collapses to height 0 with absolute fill.
				const imgLoc = page.locator(`#${escId(m.id)} img.wallpaper, #${escId(m.id)} img`).first();
				if (await imgLoc.count()) {
					const box = await imgLoc.boundingBox();
					if (box && box.width > 2 && box.height > 2) {
						await imgLoc.screenshot({ path: tmpFile });
						ok = true;
						note = "wallpaper-img";
					}
				}
				if (!ok) {
					const region = page.locator(".region.fullscreen.below").first();
					if (await region.count()) {
						await region.screenshot({ path: tmpFile });
						ok = true;
						note = "fullscreen-region";
					} else {
						fs.copyFileSync(fullPath, tmpFile);
						ok = true;
						note = "full-as-wallpaper";
					}
				}
			} else if (m.visibleBox) {
				const loc = page.locator(`#${escId(m.id)}`);
				await loc.screenshot({ path: tmpFile });
				ok = true;
				note = "module-box";
			} else {
				note = "not-visible";
			}
		} catch (err) {
			note = `error: ${err.message}`;
		}

		const moduleKey = m.name;
		const relDir = MODULE_DIRS[moduleKey];
		let repoPath = null;
		if (ok && relDir) {
			const previewDir = path.join(ROOT, relDir, ".previews");
			fs.mkdirSync(previewDir, { recursive: true });
			repoPath = path.join(previewDir, fileName);
			fs.copyFileSync(tmpFile, repoPath);
		}

		let mediaPath = null;
		if (ok) {
			mediaPath = path.join(MEDIA, fileName);
			fs.copyFileSync(tmpFile, mediaPath);
		}

		results.push({ label, module: m.name, id: m.id, ok, note, repoPath, mediaPath, bytes: ok ? fs.statSync(tmpFile).size : 0 });
		console.log(ok ? "OK" : "FAIL", label, note, ok ? fs.statSync(tmpFile).size : "");
	}

	// Always put full layout into media + a template folder note
	const mediaFull = path.join(MEDIA, "classic-mirror-full.png");
	fs.copyFileSync(fullPath, mediaFull);
	results.push({ label: "classic-mirror-full", module: "template", id: null, ok: true, note: "full-layout", repoPath: null, mediaPath: mediaFull, bytes: fs.statSync(fullPath).size });

	fs.writeFileSync(path.join(OUT, "results.json"), JSON.stringify(results, null, 2));
	fs.writeFileSync(path.join(MEDIA, "README.md"), `# Module screenshots (MYM-3)\n\nTemplate: **classic-mirror** (portrait 1080×1920)\nCaptured: ${new Date().toISOString()}\nSource: live MagicMirror at http://localhost:8080/\n\nSee results.json in capture temp; files in this folder are the Tomi collection.\n`);
	fs.copyFileSync(path.join(OUT, "results.json"), path.join(MEDIA, "results.json"));

	await browser.close();
	console.log("DONE", results.filter((r) => r.ok).length, "/", results.length);
})().catch((e) => { console.error(e); process.exit(1); });
