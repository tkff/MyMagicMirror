const crypto = require("node:crypto");

/**
 * One module row in the runtime fingerprint. Values stay out of logs;
 * callers hash this before sending it to the viewer.
 * @param {object} mod Compiled module entry.
 * @returns {object} Comparable module fields.
 */
function moduleRow (mod) {
	return {
		module: mod?.module || "",
		position: mod?.position || "",
		header: mod?.header || "",
		disabled: mod?.disabled === true,
		classes: mod?.classes || "",
		order: typeof mod?.order === "number" ? mod.order : null,
		config: mod?.config && typeof mod.config === "object" ? mod.config : {}
	};
}

/**
 * Stable fingerprint of the compiled mirror (active screen + module list).
 * @param {{ screen?: { id?: string }|null, modules?: object[] }} compiled Layout compile result.
 * @returns {string} JSON fingerprint. Do not log this; it includes module config.
 */
function runtimeSignature (compiled) {
	const modules = Array.isArray(compiled?.modules) ? compiled.modules.map(moduleRow) : [];
	return JSON.stringify({
		screenId: compiled?.screen?.id || null,
		modules
	});
}

/**
 * Short revision token for the viewer poll. Includes appliedAt so a server
 * restart is visible even when the module list is unchanged.
 * @param {{ screen?: { id?: string }|null, modules?: object[] }} compiled Layout compile result.
 * @param {string|null} appliedAt When this compile was applied.
 * @returns {string} Hex prefix safe to expose to the viewer.
 */
function runtimeRevision (compiled, appliedAt) {
	const payload = `${appliedAt || ""}|${runtimeSignature(compiled)}`;
	return crypto.createHash("sha256").update(payload).digest("hex").slice(0, 20);
}

/**
 * True when a layout document is driving the mirror (including a screen whose
 * blocks are all currently outside their schedule).
 * @param {{ screen?: { blocks?: object[] }|null, modules?: object[] }} compiled Layout compile result.
 * @returns {boolean} False when classic config.js modules should be left alone.
 */
function compiledLayoutIsActive (compiled) {
	if (!compiled) return false;
	if (Array.isArray(compiled.modules) && compiled.modules.length > 0) return true;
	const blocks = compiled.screen?.blocks;
	return Array.isArray(blocks) && blocks.length > 0;
}

module.exports = {
	runtimeSignature,
	runtimeRevision,
	compiledLayoutIsActive
};
