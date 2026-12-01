/**
 * Helpers for ordering layout blocks within a slot.
 * MagicMirror regions are flex columns, so lower `order` renders higher.
 * Works in Node (compiler/tests) and the browser admin via UMD.
 * @param root
 * @param factory
 */
(function (root, factory) {
	if (typeof module === "object" && module.exports) {
		module.exports = factory();
	} else {
		root.BlockOrder = factory();
	}
}(typeof globalThis !== "undefined" ? globalThis : this, function () {

	/**
	 * Normalize slot id for grouping (null/undefined/"" → "").
	 * @param {string|null|undefined} slotId
	 * @returns {string}
	 */
	function slotGroupKey (slotId) {
		return slotId || "";
	}

	/**
	 * Compare two blocks by explicit order, then original index.
	 * @param {{block: object, index: number}} a
	 * @param {{block: object, index: number}} b
	 * @returns {number}
	 */
	function compareIndexedBlocks (a, b) {
		const ao = typeof a.block.order === "number" && Number.isFinite(a.block.order) ? a.block.order : a.index;
		const bo = typeof b.block.order === "number" && Number.isFinite(b.block.order) ? b.block.order : b.index;
		if (ao !== bo) return ao - bo;
		return a.index - b.index;
	}

	/**
	 * Blocks in one slot (or system), sorted for display / compile.
	 * @param {object[]} blocks
	 * @param {string|null|undefined} slotId
	 * @returns {object[]}
	 */
	function blocksInSlotOrder (blocks, slotId) {
		const key = slotGroupKey(slotId);
		const indexed = [];
		(blocks || []).forEach((block, index) => {
			if (slotGroupKey(block?.slot) === key) indexed.push({ block, index });
		});
		indexed.sort(compareIndexedBlocks);
		return indexed.map((item) => item.block);
	}

	/**
	 * Assign sequential 0..n-1 order values to an already-sorted slot list.
	 * @param {object[]} orderedBlocks
	 * @returns {object[]}
	 */
	function renumberBlockOrders (orderedBlocks) {
		(orderedBlocks || []).forEach((block, index) => {
			if (block && typeof block === "object") block.order = index;
		});
		return orderedBlocks;
	}

	/**
	 * Highest order in a slot, or -1 when empty.
	 * @param {object[]} blocks
	 * @param {string|null|undefined} slotId
	 * @returns {number}
	 */
	function maxOrderInSlot (blocks, slotId) {
		const ordered = blocksInSlotOrder(blocks, slotId);
		if (!ordered.length) return -1;
		let max = -1;
		for (const block of ordered) {
			const value = typeof block.order === "number" && Number.isFinite(block.order) ? block.order : max + 1;
			if (value > max) max = value;
		}
		return max;
	}

	/**
	 * Next order value when appending to a slot.
	 * @param {object[]} blocks
	 * @param {string|null|undefined} slotId
	 * @returns {number}
	 */
	function nextOrderInSlot (blocks, slotId) {
		return maxOrderInSlot(blocks, slotId) + 1;
	}

	/**
	 * Map of block id → slot-relative order (0..n-1) for every block.
	 * @param {object[]} blocks
	 * @returns {Map<string, number>}
	 */
	function slotOrderByBlockId (blocks) {
		const groups = new Map();
		(blocks || []).forEach((block, index) => {
			if (!block || typeof block !== "object") return;
			const key = slotGroupKey(block.slot);
			if (!groups.has(key)) groups.set(key, []);
			groups.get(key).push({ block, index });
		});

		const byId = new Map();
		for (const list of groups.values()) {
			list.sort(compareIndexedBlocks);
			list.forEach((item, order) => {
				if (item.block.id !== undefined && item.block.id !== null) byId.set(item.block.id, order);
			});
		}
		return byId;
	}

	/**
	 * Move `blockId` before `beforeBlockId` within the destination slot list.
	 * Updates slot + order fields. Returns false when ids are missing/identical.
	 * @param {object[]} blocks
	 * @param {string} blockId
	 * @param {string} beforeBlockId
	 * @returns {boolean}
	 */
	function placeBlockBefore (blocks, blockId, beforeBlockId) {
		if (!Array.isArray(blocks) || !blockId || !beforeBlockId || blockId === beforeBlockId) return false;
		const moving = blocks.find((b) => b.id === blockId);
		const target = blocks.find((b) => b.id === beforeBlockId);
		if (!moving || !target) return false;

		const fromSlot = moving.slot || null;
		const toSlot = target.slot || null;

		const destOrdered = blocksInSlotOrder(blocks, toSlot).filter((b) => b.id !== blockId);
		const insertAt = destOrdered.findIndex((b) => b.id === beforeBlockId);
		if (insertAt < 0) return false;

		destOrdered.splice(insertAt, 0, moving);
		moving.slot = toSlot;
		renumberBlockOrders(destOrdered);

		if (slotGroupKey(fromSlot) !== slotGroupKey(toSlot)) {
			renumberBlockOrders(blocksInSlotOrder(blocks, fromSlot));
		}
		return true;
	}

	/**
	 * Move block to a slot (append) or keep order when already there.
	 * @param {object[]} blocks
	 * @param {string} blockId
	 * @param {string|null|undefined} slotId
	 * @returns {boolean}
	 */
	function moveBlockToSlotEnd (blocks, blockId, slotId) {
		if (!Array.isArray(blocks) || !blockId) return false;
		const moving = blocks.find((b) => b.id === blockId);
		if (!moving) return false;

		const fromSlot = moving.slot || null;
		const toSlot = slotId || null;
		if (slotGroupKey(fromSlot) === slotGroupKey(toSlot)) {
			renumberBlockOrders(blocksInSlotOrder(blocks, toSlot));
			return true;
		}

		moving.slot = toSlot;
		const destOrdered = blocksInSlotOrder(blocks, toSlot).filter((b) => b.id !== blockId);
		destOrdered.push(moving);
		renumberBlockOrders(destOrdered);
		renumberBlockOrders(blocksInSlotOrder(blocks, fromSlot));
		return true;
	}

	/**
	 * Swap / nudge a block up (-1) or down (+1) within its slot.
	 * @param {object[]} blocks
	 * @param {string} blockId
	 * @param {-1|1} direction
	 * @returns {boolean}
	 */
	function nudgeBlockOrder (blocks, blockId, direction) {
		if (!Array.isArray(blocks) || !blockId || (direction !== -1 && direction !== 1)) return false;
		const moving = blocks.find((b) => b.id === blockId);
		if (!moving) return false;

		const ordered = blocksInSlotOrder(blocks, moving.slot);
		const index = ordered.findIndex((b) => b.id === blockId);
		const swapWith = index + direction;
		if (index < 0 || swapWith < 0 || swapWith >= ordered.length) return false;

		const next = ordered.slice();
		const tmp = next[index];
		next[index] = next[swapWith];
		next[swapWith] = tmp;
		renumberBlockOrders(next);
		return true;
	}

	return {
		slotGroupKey,
		blocksInSlotOrder,
		renumberBlockOrders,
		maxOrderInSlot,
		nextOrderInSlot,
		slotOrderByBlockId,
		placeBlockBefore,
		moveBlockToSlotEnd,
		nudgeBlockOrder
	};
}));
