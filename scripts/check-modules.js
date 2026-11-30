#!/usr/bin/env node
/**
 * Smoke-check configured modules: path resolution, main JS present, helpers loadable.
 * Usage: node scripts/check-modules.js
 */
/* eslint-disable no-console */
"use strict";

const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const defaultModules = require(path.join(root, "modules/default/defaultmodules.js"));

/**
 * Compare strings with localeCompare for deterministic sorting.
 * @param {string} a First value.
 * @param {string} b Second value.
 * @returns {number} Compare result.
 */
function compareStrings (a, b) {
	return a.localeCompare(b);
}

/**
 * Collect module names from config.js.
 * @param {Set<string>} names Destination set.
 * @returns {void}
 */
function addModulesFromConfig (names) {
	const configPath = path.join(root, "config/config.js");
	if (!fs.existsSync(configPath)) {
		return;
	}
	const config = require(configPath);
	for (const entry of config.modules || []) {
		if (entry?.module && !entry.disabled) {
			names.add(entry.module);
		}
	}
}

/**
 * Collect module names from the active layout via plugin catalog ids.
 * @param {Set<string>} names Destination set.
 * @returns {void}
 */
function addModulesFromLayout (names) {
	const layoutPath = path.join(root, "data/layouts/active.json");
	if (!fs.existsSync(layoutPath)) {
		return;
	}
	const layout = JSON.parse(fs.readFileSync(layoutPath, "utf8"));
	const catalog = JSON.parse(fs.readFileSync(path.join(root, "modules/plugin-catalog.json"), "utf8"));
	const byId = new Map((catalog.plugins || []).map((p) => [p.id, p.module]));
	for (const screen of layout.screens || []) {
		for (const block of screen.blocks || []) {
			const moduleName = byId.get(block.plugin) || block.plugin;
			if (moduleName) {
				names.add(moduleName);
			}
		}
	}
}

/**
 * Collect module names from config.js and the active layout catalog mapping.
 * @returns {string[]} Sorted unique module names.
 */
function loadConfigModules () {
	const names = new Set();
	addModulesFromConfig(names);
	addModulesFromLayout(names);
	return [...names].sort(compareStrings);
}

/**
 * Resolve on-disk folder for a module name (honors defaultmodules shadowing).
 * @param {string} moduleName Module name from config/layout.
 * @returns {string} Absolute module directory path.
 */
function resolveModuleFolder (moduleName) {
	const base = moduleName.split("/").pop();
	if (defaultModules.includes(base)) {
		return path.join(root, "modules/default", moduleName);
	}
	return path.join(root, "modules", moduleName);
}

/**
 * List directory names under a path.
 * @param {string} dir Absolute directory.
 * @returns {string[]} Sorted directory names.
 */
function listSubdirs (dir) {
	return fs.readdirSync(dir, { withFileTypes: true })
		.filter((d) => d.isDirectory())
		.map((d) => d.name)
		.sort(compareStrings);
}

/**
 * List top-level and default module directories; report name collisions.
 * @returns {{top: string[], def: string[], collisions: string[]}} Inventory summary.
 */
function inventoryDisk () {
	const top = listSubdirs(path.join(root, "modules")).filter((name) => name !== "default");
	const def = listSubdirs(path.join(root, "modules/default"));
	const defLower = new Set(def.map((x) => x.toLowerCase()));
	const collisions = top.filter((n) => defLower.has(n.toLowerCase()));
	return { top, def, collisions };
}

/**
 * Syntax-check a node_helper.js via `node --check` (no in-process eval).
 * @param {string} helperPath Absolute path to node_helper.js.
 * @returns {{ok: boolean, error?: string}} Result.
 */
function tryRequireHelper (helperPath) {
	const resolved = path.resolve(helperPath);
	if (!resolved.startsWith(root + path.sep) || path.basename(resolved) !== "node_helper.js") {
		return { ok: false, error: "helper path rejected" };
	}
	const result = spawnSync(process.execPath, ["--check", resolved], {
		encoding: "utf8",
		timeout: 15000
	});
	if (result.status === 0) {
		return { ok: true };
	}
	const error = (result.stderr || result.stdout || result.error?.message || "syntax check failed").trim();
	return { ok: false, error };
}

/**
 * Ensure package.json dependencies are installed locally or at repo root.
 * @param {string} moduleFolder Absolute module directory.
 * @returns {{ok: boolean, skipped?: boolean, missing?: string[]}} Result.
 */
function checkPackageDeps (moduleFolder) {
	const pkgPath = path.join(moduleFolder, "package.json");
	if (!fs.existsSync(pkgPath)) {
		return { ok: true, skipped: true };
	}
	const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
	const missing = [];
	for (const dep of Object.keys(pkg.dependencies || {})) {
		const local = path.join(moduleFolder, "node_modules", dep);
		const rootDep = path.join(root, "node_modules", dep);
		if (!fs.existsSync(local) && !fs.existsSync(rootDep)) {
			missing.push(dep);
		}
	}
	return { ok: missing.length === 0, missing };
}

/**
 * Check one configured module.
 * @param {string} name Module name.
 * @returns {{name: string, folder: string, viaDefault: boolean, ok: boolean, notes: string[]}} Row.
 */
function checkConfiguredModule (name) {
	const folder = resolveModuleFolder(name);
	const base = name.split("/").pop();
	const mainJs = path.join(folder, `${base}.js`);
	const helper = path.join(folder, "node_helper.js");
	const viaDefault = defaultModules.includes(base);
	const row = { name, folder, viaDefault, ok: true, notes: [] };

	if (!fs.existsSync(folder)) {
		row.ok = false;
		row.notes.push("folder missing");
	} else if (!fs.existsSync(mainJs)) {
		row.ok = false;
		row.notes.push(`missing ${base}.js`);
	}

	if (fs.existsSync(helper)) {
		const syn = tryRequireHelper(helper);
		if (!syn.ok) {
			row.ok = false;
			row.notes.push(`helper syntax: ${syn.error}`);
		} else {
			row.notes.push("helper ok");
		}
	} else {
		row.notes.push("no helper");
	}

	const deps = checkPackageDeps(folder);
	if (!deps.skipped && !deps.ok) {
		row.ok = false;
		row.notes.push(`missing deps: ${deps.missing.join(", ")}`);
	}

	return row;
}

const configured = loadConfigModules();
const disk = inventoryDisk();
const results = configured.map(checkConfiguredModule);

console.log("=== Disk inventory ===");
console.log(`modules/ (non-default): ${disk.top.join(", ") || "(none)"}`);
console.log(`modules/default/: ${disk.def.length} dirs`);
console.log(`Name collisions (top ↔ default): ${disk.collisions.join(", ") || "(none)"}`);
console.log("");
console.log("=== Configured modules ===");

for (const row of results) {
	const mark = row.ok ? "OK" : "FAIL";
	console.log(`[${mark}] ${row.name} → ${path.relative(root, row.folder)}${row.viaDefault ? " (defaultmodules)" : ""} — ${row.notes.join("; ")}`);
}

const failed = results.filter((r) => !r.ok);
console.log("");
console.log(`Summary: ${results.length - failed.length}/${results.length} ok`);
if (disk.collisions.length) {
	console.log(`WARNING: collisions: ${disk.collisions.join(", ")}`);
}
process.exit(failed.length ? 1 : 0);
