#!/usr/bin/env node
/**
 * Smoke-check configured modules: path resolution, main JS present, helpers loadable.
 * Usage: node scripts/check-modules.js
 */
/* eslint-disable no-console */
"use strict";

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const root = path.resolve(__dirname, "..");
const defaultModules = require(path.join(root, "modules/default/defaultmodules.js"));

/**
 * Collect module names from config.js and the active layout catalog mapping.
 * @returns {string[]} Sorted unique module names.
 */
function loadConfigModules () {
	const configPath = path.join(root, "config/config.js");
	const layoutPath = path.join(root, "data/layouts/active.json");
	const names = new Set();

	if (fs.existsSync(configPath)) {
		const config = require(configPath);
		for (const entry of config.modules || []) {
			if (entry && entry.module && !entry.disabled) {
				names.add(entry.module);
			}
		}
	}

	if (fs.existsSync(layoutPath)) {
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

	return [...names].sort();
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
 * List top-level and default module directories; report name collisions.
 * @returns {{top: string[], def: string[], collisions: string[]}} Inventory summary.
 */
function inventoryDisk () {
	const top = fs.readdirSync(path.join(root, "modules"), { withFileTypes: true })
		.filter((d) => d.isDirectory() && d.name !== "default")
		.map((d) => d.name)
		.sort();
	const def = fs.readdirSync(path.join(root, "modules/default"), { withFileTypes: true })
		.filter((d) => d.isDirectory())
		.map((d) => d.name)
		.sort();
	const defLower = new Set(def.map((x) => x.toLowerCase()));
	const collisions = top.filter((n) => defLower.has(n.toLowerCase()));
	return { top, def, collisions };
}

/**
 * Syntax-check a node_helper.js without executing MagicMirror globals.
 * @param {string} helperPath Absolute path to node_helper.js.
 * @returns {{ok: boolean, error?: string}} Result.
 */
function tryRequireHelper (helperPath) {
	try {
		const code = fs.readFileSync(helperPath, "utf8");
		new vm.Script(code, { filename: helperPath });
		return { ok: true };
	} catch (err) {
		return { ok: false, error: err.message };
	}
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

const configured = loadConfigModules();
const disk = inventoryDisk();
const results = [];

console.log("=== Disk inventory ===");
console.log(`modules/ (non-default): ${disk.top.join(", ") || "(none)"}`);
console.log(`modules/default/: ${disk.def.length} dirs`);
console.log(`Name collisions (top ↔ default): ${disk.collisions.join(", ") || "(none)"}`);
console.log("");
console.log("=== Configured modules ===");

for (const name of configured) {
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

	results.push(row);
	const mark = row.ok ? "OK" : "FAIL";
	console.log(`[${mark}] ${name} → ${path.relative(root, folder)}${viaDefault ? " (defaultmodules)" : ""} — ${row.notes.join("; ")}`);
}

const failed = results.filter((r) => !r.ok);
console.log("");
console.log(`Summary: ${results.length - failed.length}/${results.length} ok`);
if (disk.collisions.length) {
	console.log(`WARNING: collisions: ${disk.collisions.join(", ")}`);
}
process.exit(failed.length ? 1 : 0);
