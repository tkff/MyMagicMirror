const path = require("node:path");

const {
	blocksInSlotOrder,
	nextOrderInSlot,
	nudgeBlockOrder,
	placeBlockBefore,
	moveBlockToSlotEnd,
	slotOrderByBlockId,
	renumberBlockOrders
} = require("../../../js/layout/block-order");
const { blockToModule, compileLayout } = require("../../../js/layout/compiler");

describe("layout block order", () => {
	beforeAll(() => {
		global.root_path = path.resolve(__dirname, "../../..");
	});

	const sampleBlocks = () => [
		{ id: "a", plugin: "clock", slot: "top_left", order: 2 },
		{ id: "b", plugin: "calendar-monthly", slot: "top_left", order: 0 },
		{ id: "c", plugin: "calendar-agenda", slot: "top_left", order: 1 },
		{ id: "d", plugin: "weather-current", slot: "top_right" },
		{ id: "e", plugin: "alert", slot: null }
	];

	it("sorts blocks in a slot by order then index", () => {
		expect(blocksInSlotOrder(sampleBlocks(), "top_left").map((b) => b.id)).toEqual(["b", "c", "a"]);
	});

	it("nudges a block up and down within its slot", () => {
		const blocks = sampleBlocks();
		expect(nudgeBlockOrder(blocks, "c", -1)).toBe(true);
		expect(blocksInSlotOrder(blocks, "top_left").map((b) => b.id)).toEqual(["c", "b", "a"]);
		expect(blocks.find((b) => b.id === "c").order).toBe(0);
		expect(nudgeBlockOrder(blocks, "c", -1)).toBe(false);
		expect(nudgeBlockOrder(blocks, "a", 1)).toBe(false);
		expect(nudgeBlockOrder(blocks, "b", 1)).toBe(true);
		expect(blocksInSlotOrder(blocks, "top_left").map((b) => b.id)).toEqual(["c", "a", "b"]);
	});

	it("places a block before another, including across slots", () => {
		const blocks = sampleBlocks();
		expect(placeBlockBefore(blocks, "d", "c")).toBe(true);
		expect(blocks.find((b) => b.id === "d").slot).toBe("top_left");
		expect(blocksInSlotOrder(blocks, "top_left").map((b) => b.id)).toEqual(["b", "d", "c", "a"]);
		expect(blocksInSlotOrder(blocks, "top_right")).toEqual([]);
	});

	it("appends when moving to another slot", () => {
		const blocks = sampleBlocks();
		expect(moveBlockToSlotEnd(blocks, "a", "top_right")).toBe(true);
		expect(blocksInSlotOrder(blocks, "top_left").map((b) => b.id)).toEqual(["b", "c"]);
		expect(blocksInSlotOrder(blocks, "top_right").map((b) => b.id)).toEqual(["d", "a"]);
		expect(blocks.find((b) => b.id === "a").order).toBe(1);
	});

	it("computes next order and renumbers", () => {
		expect(nextOrderInSlot([], "top_left")).toBe(0);
		const blocks = [{ id: "x", plugin: "clock", slot: "top_left" }];
		expect(nextOrderInSlot(blocks, "top_left")).toBe(1);
		blocks[0].order = 0;
		expect(nextOrderInSlot(blocks, "top_left")).toBe(1);
		renumberBlockOrders(blocksInSlotOrder(blocks, "top_left"));
		expect(blocks[0].order).toBe(0);
	});

	it("maps slot-relative orders for compile", () => {
		const byId = slotOrderByBlockId(sampleBlocks());
		expect(byId.get("b")).toBe(0);
		expect(byId.get("c")).toBe(1);
		expect(byId.get("a")).toBe(2);
		expect(byId.get("d")).toBe(0);
		expect(byId.get("e")).toBe(0);
	});

	it("blockToModule forwards numeric order", () => {
		const entry = blockToModule(
			{ id: "x", plugin: "clock", order: 3, config: {} },
			{ id: "clock", module: "clock", status: "ready" },
			null
		);
		expect(entry.order).toBe(3);
	});

	it("compileLayout emits slot-relative order from block.order", () => {
		const layout = {
			version: 1,
			activeScreenId: "home",
			screens: [
				{
					id: "home",
					templateId: "classic-mirror",
					orientation: "portrait",
					background: { enabled: false },
					blocks: [
						{ id: "later", plugin: "clock", slot: "top_left", order: 10, config: {} },
						{ id: "earlier", plugin: "clock", slot: "top_left", order: 1, config: {} }
					]
				}
			],
			loops: []
		};

		const store = require("../../../js/layout/store");
		const original = store.loadCatalog;
		store.loadCatalog = () => ({
			plugins: [{ id: "clock", module: "clock", status: "ready" }]
		});
		try {
			const compiled = compileLayout(layout, { applySchedules: false });
			const clockModules = compiled.modules.filter((m) => m.module === "clock");
			// Sorted by block.order within the slot (earlier=1 before later=10), renumbered 0..n-1
			expect(clockModules.map((m) => m.order)).toEqual([0, 1]);
		} finally {
			store.loadCatalog = original;
		}
	});
});
