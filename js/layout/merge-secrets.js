const Log = require("logger");
const { getPlugin } = require("./store");

/**
 * @param {unknown} value
 * @returns {boolean}
 */
function isUnsetSecret (value) {
	return value === undefined || value === null || String(value).trim() === "";
}

/**
 * @param {unknown} value
 * @returns {boolean}
 */
function isStoredSecret (value) {
	return !isUnsetSecret(value);
}

/**
 * Format a schema path for tests and diagnostics (e.g. calendars[].auth.pass).
 * @param {string[]} segments
 * @returns {string}
 */
function formatPasswordPath (segments) {
	let out = "";
	for (const seg of segments) {
		if (seg === "*") {
			out += "[]";
			continue;
		}
		out = out ? `${out}.${seg}` : seg;
	}
	return out;
}

/**
 * Collect password field paths declared in a plugin admin schema.
 * Nested list/object fields become paths such as `calendars[].auth.pass`.
 * @param {object[]} fields
 * @param {string[]} [prefix]
 * @returns {Set<string>}
 */
function passwordKeysFromFields (fields, prefix = []) {
	const keys = new Set();
	for (const field of fields || []) {
		if (!field?.key) continue;
		const path = prefix.concat(String(field.key));
		if (field.type === "password") {
			keys.add(formatPasswordPath(path));
		}
		if (field.type === "object" && Array.isArray(field.fields)) {
			for (const k of passwordKeysFromFields(field.fields, path)) keys.add(k);
		}
		if (field.type === "list" && field.item?.type === "object" && Array.isArray(field.item.fields)) {
			for (const k of passwordKeysFromFields(field.item.fields, path.concat("*"))) keys.add(k);
		}
	}
	return keys;
}

/**
 * Walk schema fields and restore blank password values from the previous config.
 * Handles nested objects and list items (matched by index).
 * @param {object} prevConfig
 * @param {object} nextConfig
 * @param {object[]} fields
 * @returns {object}
 */
function mergeConfigSecrets (prevConfig, nextConfig, fields) {
	const prev = prevConfig && typeof prevConfig === "object" && !Array.isArray(prevConfig) ? prevConfig : {};
	const next = nextConfig && typeof nextConfig === "object" && !Array.isArray(nextConfig) ? { ...nextConfig } : {};

	for (const field of fields || []) {
		if (!field?.key) continue;
		const key = String(field.key);

		if (field.type === "password") {
			if (isUnsetSecret(next[key]) && isStoredSecret(prev[key])) {
				Object.defineProperty(next, key, {
					value: prev[key],
					enumerable: true,
					configurable: true,
					writable: true
				});
			}
			continue;
		}

		if (field.type === "object" && Array.isArray(field.fields)) {
			const nextObj = next[key];
			if (nextObj && typeof nextObj === "object" && !Array.isArray(nextObj)) {
				const prevObj = prev[key] && typeof prev[key] === "object" && !Array.isArray(prev[key]) ? prev[key] : {};
				next[key] = mergeConfigSecrets(prevObj, nextObj, field.fields);
			}
			continue;
		}

		if (field.type === "list" && field.item?.type === "object" && Array.isArray(field.item.fields)) {
			if (!Array.isArray(next[key])) continue;
			const prevList = Array.isArray(prev[key]) ? prev[key] : [];
			next[key] = next[key].map((item, index) => {
				if (!item || typeof item !== "object" || Array.isArray(item)) return item;
				const prevItem = prevList[index] && typeof prevList[index] === "object" && !Array.isArray(prevList[index])
					? prevList[index]
					: {};
				return mergeConfigSecrets(prevItem, item, field.item.fields);
			});
		}
	}

	return next;
}

/**
 * Preserve secret config values when the admin sends an empty password (unchanged field).
 * @param {object|null} prevBlock
 * @param {object} nextBlock
 */
function mergeBlockSecrets (prevBlock, nextBlock) {
	if (!prevBlock || !nextBlock) return nextBlock;
	const pluginId = nextBlock.plugin || prevBlock.plugin;
	if (!pluginId) return nextBlock;

	let plugin;
	try {
		plugin = getPlugin(pluginId);
	} catch (err) {
		Log.debug?.(`Layout secret merge skipped for ${pluginId}: ${err.message}`);
		return nextBlock;
	}

	const schemaFields = plugin?.configSchema || plugin?.adminSchema;
	if (!Array.isArray(schemaFields) || !schemaFields.length) return nextBlock;

	const prevConfig = prevBlock.config && typeof prevBlock.config === "object" ? prevBlock.config : {};
	const nextConfig = nextBlock.config && typeof nextBlock.config === "object" ? nextBlock.config : {};
	nextBlock.config = mergeConfigSecrets(prevConfig, nextConfig, schemaFields);
	return nextBlock;
}

/**
 * @param {object} previousLayout
 * @param {object} nextLayout
 * @returns {object}
 */
function mergeLayoutSecrets (previousLayout, nextLayout) {
	if (!previousLayout?.screens || !nextLayout?.screens) return nextLayout;

	const prevBlockById = new Map();
	for (const screen of previousLayout.screens) {
		for (const block of screen.blocks || []) {
			if (block?.id) prevBlockById.set(block.id, block);
		}
	}

	for (const screen of nextLayout.screens) {
		screen.blocks = (screen.blocks || []).map((block) => {
			if (!block?.id) return block;
			return mergeBlockSecrets(prevBlockById.get(block.id), block);
		});
	}

	return nextLayout;
}

module.exports = {
	mergeLayoutSecrets,
	mergeBlockSecrets,
	mergeConfigSecrets,
	passwordKeysFromFields,
	formatPasswordPath,
	isUnsetSecret,
	isStoredSecret
};
