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
 * Collect config keys declared as password fields in a plugin admin schema.
 * @param {object[]} fields
 * @returns {Set<string>}
 */
function passwordKeysFromFields (fields) {
	const keys = new Set();
	for (const field of fields || []) {
		if (field?.key && field.type === "password") {
			keys.add(String(field.key));
		}
		if (field?.type === "object" && Array.isArray(field.fields)) {
			for (const k of passwordKeysFromFields(field.fields)) keys.add(k);
		}
		if (field?.type === "list" && field.item?.type === "object" && Array.isArray(field.item.fields)) {
			for (const k of passwordKeysFromFields(field.item.fields)) keys.add(k);
		}
	}
	return keys;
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

	const passwordKeys = passwordKeysFromFields(plugin?.configSchema || plugin?.adminSchema);
	if (!passwordKeys.size) return nextBlock;

	const prevConfig = prevBlock.config && typeof prevBlock.config === "object" ? prevBlock.config : {};
	const nextConfig = nextBlock.config && typeof nextBlock.config === "object" ? { ...nextBlock.config } : {};

	for (const key of passwordKeys) {
		const nextVal = nextConfig[key];
		const prevVal = prevConfig[key];
		if (isUnsetSecret(nextVal) && isStoredSecret(prevVal)) {
			// Admin blank password = unchanged; value lives only in gitignored active.json.
			Object.defineProperty(nextConfig, key, {
				value: prevVal,
				enumerable: true,
				configurable: true,
				writable: true
			});
		}
	}

	nextBlock.config = nextConfig;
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
	passwordKeysFromFields
};
