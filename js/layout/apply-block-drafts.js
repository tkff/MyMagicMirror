/**
 * Apply unsaved layout-editor module forms onto a layout document.
 * The admin calls this once, from Save / Save & Apply — not as each field changes.
 * A blank password is copied through so mergeLayoutSecrets can keep the stored secret.
 * Works in Node (tests) and the browser admin via UMD.
 * @param root
 * @param factory
 */
(function (root, factory) {
	if (typeof module === "object" && module.exports) {
		module.exports = factory();
	} else {
		root.BlockDrafts = factory();
	}
}(typeof globalThis !== "undefined" ? globalThis : this, function () {

	/**
	 * @param {Map<string, object>|Record<string, object>|null|undefined} drafts
	 * @returns {Map<string, object>}
	 */
	function asDraftMap (drafts) {
		if (drafts instanceof Map) return drafts;
		if (!drafts || typeof drafts !== "object") return new Map();
		return new Map(Object.entries(drafts));
	}

	/**
	 * @param {unknown} value
	 * @returns {boolean}
	 */
	function isPlainObject (value) {
		return !!value && typeof value === "object" && !Array.isArray(value);
	}

	/**
	 * Copy one module form onto its block.
	 * Config is merged so fields hidden by showIf stay. Incoming keys win, including a blank password.
	 * @param {object} block
	 * @param {object} draft
	 */
	function applyOneDraft (block, draft) {
		if (!draft || typeof draft !== "object") return;
		if (Object.hasOwn(draft, "header")) block.header = draft.header;
		const previous = isPlainObject(block.config) ? block.config : {};
		const incoming = isPlainObject(draft.config) ? draft.config : {};
		block.config = { ...previous, ...incoming };
		if (Object.hasOwn(draft, "schedule")) block.schedule = draft.schedule;
	}

	/**
	 * Write every retained module form into the layout in one pass.
	 * Blocks with no draft are left as they are. Unknown draft ids are ignored.
	 * @param {object|null|undefined} layout
	 * @param {Map<string, object>|Record<string, object>|null|undefined} drafts
	 * @returns {object|null|undefined}
	 */
	function applyBlockDrafts (layout, drafts) {
		const byId = asDraftMap(drafts);
		const screens = Array.isArray(layout?.screens) ? layout.screens : [];
		for (const screen of screens) {
			const blocks = Array.isArray(screen?.blocks) ? screen.blocks : [];
			for (const block of blocks) {
				if (!block?.id || !byId.has(block.id)) continue;
				applyOneDraft(block, byId.get(block.id));
			}
		}
		return layout;
	}

	return { applyBlockDrafts };
}));
