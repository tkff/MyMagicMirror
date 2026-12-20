const path = require("node:path");
const express = require("express");
const Log = require("logger");
const layout = require("./layout");
const media = require("./media_library");
const { redactLayoutSecrets, redactCompiledSecrets } = require("./layout/redact-secrets");
const { isUnsetSecret } = require("./layout/merge-secrets");

/** @type {(() => Promise<void>)|null} */
let syncModuleHelpers = null;

/**
 * Register a callback to load node_helpers when layout apply adds new modules.
 * @param {() => Promise<void>} fn
 */
function setModuleHelperSync (fn) {
	syncModuleHelpers = typeof fn === "function" ? fn : null;
}

/**
 * Attach admin static UI + layout REST API.
 * @param {import("express").Express} app
 * @param {object} options
 * @param {object} options.config - live MagicMirror config (mutated on apply)
 * @param {import("socket.io").Server} [options.io]
 * @returns {{ stopLoopTimer: Function }}
 */
function registerAdminApi (app, options = {}) {
	const { config, io } = options;
	let loopTimer = null;
	let loopIndex = 0;
	let scheduleTimer = null;
	let appliedSignature = null;
	let runtimeState = {
		revision: null,
		appliedAt: null,
		screenId: null,
		moduleCount: 0
	};

	layout.ensureLayoutFiles();
	media.ensureMediaDir();

	app.use(express.json({ limit: "10mb" }));

	const adminDir = path.join(global.root_path, "admin");
	app.use("/admin", express.static(adminDir));
	app.get("/admin", (_req, res) => {
		res.sendFile(path.join(adminDir, "index.html"));
	});

	app.use("/media", express.static(media.mediaDir()));

	/**
	 * Apply compiled modules into the running config and notify clients.
	 * @param {object} [doc]
	 * @returns {{ modules: object[], screen: object|null }}
	 */
	function applyToRuntime (doc) {
		const compiled = layout.compileLayout(doc);
		if (config && Array.isArray(compiled.modules)) {
			config.modules = compiled.modules;
			config._layout = {
				activeScreenId: compiled.screen?.id || null,
				screenName: compiled.screen?.name || null,
				appliedAt: new Date().toISOString()
			};
		}
		rememberRuntime(compiled);

		if (io) {
			io.emit("admin", { action: "reload", screenId: compiled.screen?.id || null });
		}

		if (syncModuleHelpers) {
			syncModuleHelpers().catch((err) => {
				Log.error("Layout apply: module helper sync failed", err);
			});
		}

		Log.log(`Layout applied: screen="${compiled.screen?.id || "none"}" modules=${compiled.modules.length}`);
		return compiled;
	}

	/**
	 *
	 */
	function clearLoopTimer () {
		if (loopTimer) {
			clearTimeout(loopTimer);
			loopTimer = null;
		}
	}

	/**
	 * Remember the compiled mirror the viewer should be showing.
	 * @param {{ screen?: { id?: string }|null, modules?: object[] }} compiled Layout compile result.
	 */
	function rememberRuntime (compiled) {
		const appliedAt = config?._layout?.appliedAt || null;
		appliedSignature = layout.runtimeSignature(compiled);
		runtimeState = {
			revision: layout.runtimeRevision(compiled, appliedAt),
			appliedAt,
			screenId: compiled?.screen?.id || null,
			moduleCount: Array.isArray(compiled?.modules) ? compiled.modules.length : 0
		};
	}

	/**
	 * Snapshot whatever the process is already serving so the first schedule
	 * check does not reload a mirror that was just compiled.
	 */
	function captureRunning () {
		rememberRuntime({
			screen: { id: config?._layout?.activeScreenId || null },
			modules: Array.isArray(config?.modules) ? config.modules : []
		});
	}

	/**
	 * Stop the schedule recompile timer.
	 */
	function clearScheduleTimer () {
		if (scheduleTimer) {
			clearTimeout(scheduleTimer);
			scheduleTimer = null;
		}
	}

	/**
	 * Recompile the layout. When a block or screen schedule window has opened
	 * or closed, push the new module list and tell clients to reload.
	 */
	function refreshScheduledLayout () {
		if (!config || config.useLayoutManager === false) return;

		let compiled;
		try {
			compiled = layout.compileLayout();
		} catch (err) {
			Log.warn(`Layout schedule check failed: ${err.message}`);
			return;
		}

		if (!layout.compiledLayoutIsActive(compiled)) return;
		if (layout.runtimeSignature(compiled) === appliedSignature) return;

		Log.log("Layout schedule changed; reloading mirror");
		applyToRuntime();
	}

	/**
	 * Check the layout on a fixed cadence. One check at a time.
	 */
	function armScheduleCheck () {
		clearScheduleTimer();
		scheduleTimer = setTimeout(() => {
			refreshScheduledLayout();
			armScheduleCheck();
		}, 30 * 1000);
	}

	/**
	 * Advance screen-loop if an enabled loop exists.
	 */
	function scheduleLoopTick () {
		clearLoopTimer();
		const doc = layout.loadLayout();
		const loop = layout.getEnabledLoop(doc);
		if (!loop || !Array.isArray(loop.items) || loop.items.length === 0) {
			return;
		}

		const item = loop.items[loopIndex % loop.items.length];
		const durationMs = Math.max(5, Number(item.durationSec) || 60) * 1000;

		if (item.screenId && item.screenId !== doc.activeScreenId) {
			doc.activeScreenId = item.screenId;
			layout.saveLayout(doc);
			applyToRuntime(doc);
		}

		loopIndex = (loopIndex + 1) % loop.items.length;
		loopTimer = setTimeout(scheduleLoopTick, durationMs);
		Log.log(`Layout loop: next switch in ${durationMs / 1000}s → index ${loopIndex}`);
	}

	/**
	 *
	 */
	function restartLoopFromLayout () {
		loopIndex = 0;
		const doc = layout.loadLayout();
		const loop = layout.getEnabledLoop(doc);
		if (loop) {
			Log.log(`Layout loop enabled: "${loop.id}"`);
			scheduleLoopTick();
		} else {
			clearLoopTimer();
		}
	}

	app.get("/api/layout", (_req, res) => {
		try {
			res.json(redactLayoutSecrets(layout.loadLayout()));
		} catch (err) {
			Log.error("GET /api/layout", err);
			res.status(500).json({ error: err.message });
		}
	});

	app.put("/api/layout", (req, res) => {
		try {
			const saved = layout.saveLayout(req.body);
			res.json(redactLayoutSecrets(saved));
		} catch (err) {
			Log.error("PUT /api/layout", err);
			res.status(400).json({ error: err.message });
		}
	});

	app.post("/api/layout/apply", (req, res) => {
		try {
			let doc = layout.loadLayout();
			if (req.body && Object.keys(req.body).length > 0) {
				doc = layout.saveLayout(req.body);
			}
			const compiled = applyToRuntime(doc);
			restartLoopFromLayout();
			res.json({
				ok: true,
				screenId: compiled.screen?.id || null,
				moduleCount: compiled.modules.length,
				reloadRequired: true
			});
		} catch (err) {
			Log.error("POST /api/layout/apply", err);
			res.status(500).json({ error: err.message });
		}
	});

	app.post("/api/layout/active-screen", (req, res) => {
		try {
			const { screenId } = req.body || {};
			const doc = layout.loadLayout();
			const screen = (doc.screens || []).find((s) => s.id === screenId);
			if (!screen) {
				return res.status(404).json({ error: `Unknown screen: ${screenId}` });
			}
			doc.activeScreenId = screenId;
			layout.saveLayout(doc);
			const compiled = applyToRuntime(doc);
			res.json({ ok: true, screenId: compiled.screen?.id, moduleCount: compiled.modules.length });
		} catch (err) {
			Log.error("POST /api/layout/active-screen", err);
			res.status(500).json({ error: err.message });
		}
	});

	app.get("/api/templates", (_req, res) => {
		try {
			res.json(layout.listTemplates());
		} catch (err) {
			res.status(500).json({ error: err.message });
		}
	});

	app.get("/api/plugins", (_req, res) => {
		try {
			res.json(layout.loadCatalog());
		} catch (err) {
			res.status(500).json({ error: err.message });
		}
	});

	app.get("/api/layout/background-schema", (_req, res) => {
		try {
			res.json({
				fields: layout.BACKGROUND_ADMIN_FIELDS,
				defaults: layout.defaultBackground()
			});
		} catch (err) {
			res.status(500).json({ error: err.message });
		}
	});

	app.get("/api/layout/background-images", (_req, res) => {
		try {
			res.json(layout.listBackgroundImages());
		} catch (err) {
			res.status(500).json({ error: err.message });
		}
	});

	app.get("/api/layout/runtime", (_req, res) => {
		res.json(runtimeState);
	});

	app.get("/api/layout/compiled", (_req, res) => {
		try {
			res.json(redactCompiledSecrets(layout.compileLayout()));
		} catch (err) {
			res.status(500).json({ error: err.message });
		}
	});

	/**
	 * Digitransit key from gitignored layout when the admin form field is blank (redacted).
	 * @returns {string}
	 */
	function storedDigitransitApiKey () {
		try {
			const doc = layout.loadLayout();
			for (const screen of doc.screens || []) {
				for (const block of screen.blocks || []) {
					if (block?.plugin !== "hsl-stops" && block?.plugin !== "hsl-timetable") continue;
					const key = block?.config?.apiKey;
					if (!isUnsetSecret(key)) return String(key);
				}
			}
		} catch (err) {
			Log.debug?.(`Digitransit stored key lookup skipped: ${err.message}`);
		}
		return "";
	}

	app.post("/api/digitransit/stops/search", async (req, res) => {
		try {
			const { searchStopsByName } = require("./services/digitransit_hsl_stops");
			const { query } = req.body || {};
			let { apiKey } = req.body || {};
			if (isUnsetSecret(apiKey)) {
				apiKey = storedDigitransitApiKey();
			}
			const result = await searchStopsByName({ query, apiKey, limit: 25 });
			if (!result.ok) {
				return res.status(400).json({ error: result.error || "Search failed", stops: result.stops || [] });
			}
			res.json({ stops: result.stops });
		} catch (err) {
			Log.error("POST /api/digitransit/stops/search", err);
			res.status(500).json({ error: err.message });
		}
	});

	app.get("/api/media", (_req, res) => {
		try {
			res.json({ items: media.listMedia() });
		} catch (err) {
			res.status(500).json({ error: err.message });
		}
	});

	app.post("/api/media", (req, res) => {
		try {
			const saved = media.saveMedia(req.body || {});
			res.status(201).json(saved);
		} catch (err) {
			res.status(400).json({ error: err.message });
		}
	});

	app.delete("/api/media/:id", (req, res) => {
		try {
			res.json(media.deleteMedia(req.params.id));
		} catch (err) {
			const code = err.message === "Not found" ? 404 : 400;
			res.status(code).json({ error: err.message });
		}
	});

	// Start loop runner if layout already has an enabled loop
	try {
		restartLoopFromLayout();
	} catch (err) {
		Log.warn("Layout loop init skipped:", err.message);
	}

	captureRunning();
	armScheduleCheck();

	return {
		applyToRuntime,
		stopLoopTimer: clearLoopTimer,
		stopScheduleTimer: clearScheduleTimer,
		restartLoopFromLayout
	};
}

module.exports = { registerAdminApi, setModuleHelperSync };
