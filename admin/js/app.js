/* MyMagicMirror Admin — template layout + multi-screen + schedule foundations */

const THEME_KEY = "mym-admin-theme";
const REGION_ORDER = [
	"fullscreen_below",
	"top_bar",
	"top_left",
	"top_center",
	"top_right",
	"upper_third",
	"middle_center",
	"lower_third",
	"bottom_left",
	"bottom_center",
	"bottom_right",
	"bottom_bar",
	"fullscreen_above"
];

const DND_MODULE = "application/x-mym-module";
const DND_BLOCK = "application/x-mym-block";

const state = {
	layout: null,
	templates: [],
	modules: [],
	backgroundFields: [],
	backgroundDefaults: null,
	selectedScreenId: null,
	selectedModuleId: null,
	selectedBlockId: null
};

/**
 * Module forms kept in memory until Save. Not written on each field edit.
 * @type {Map<string, {header: string, config: object, schedule: object|null}>}
 */
const blockDrafts = new Map();

const el = {
	screenList: document.getElementById("screen-list"),
	templateSelect: document.getElementById("template-select"),
	templateGallery: document.getElementById("template-gallery"),
	orientationSelect: document.getElementById("orientation-select"),
	orientToggle: document.getElementById("orient-toggle"),
	themePicker: document.getElementById("theme-picker"),
	screenName: document.getElementById("screen-name"),
	slotGrid: document.getElementById("slot-grid"),
	moduleList: document.getElementById("module-list"),
	addSlot: document.getElementById("add-slot"),
	status: document.getElementById("status"),
	loopSelect: document.getElementById("loop-select"),
	loopEnabled: document.getElementById("loop-enabled"),
	loopItems: document.getElementById("loop-items"),
	blockEditor: document.getElementById("block-editor"),
	blockHeader: document.getElementById("block-header"),
	blockConfigForm: document.getElementById("block-config-form"),
	blockSchedEnabled: document.getElementById("block-sched-enabled"),
	blockSchedDays: document.getElementById("block-sched-days"),
	blockSchedStart: document.getElementById("block-sched-start"),
	blockSchedEnd: document.getElementById("block-sched-end"),
	screenSchedEnabled: document.getElementById("screen-sched-enabled"),
	screenSchedTz: document.getElementById("screen-sched-tz"),
	screenSchedDays: document.getElementById("screen-sched-days"),
	screenSchedStart: document.getElementById("screen-sched-start"),
	screenSchedEnd: document.getElementById("screen-sched-end"),
	screenBackgroundForm: document.getElementById("screen-background-form")
};

/**
 * @returns {object}
 */
function defaultBackground () {
	return { ...(state.backgroundDefaults || { enabled: false, source: "local:Wallpapers", opacity: 1, size: "cover" }) };
}

/**
 *
 * @param prefix
 */
function uid (prefix) {
	return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

/**
 *
 * @param msg
 * @param kind
 */
function setStatus (msg, kind = "") {
	el.status.textContent = msg || "";
	el.status.className = `status-bar ${kind}`.trim();
}

/**
 *
 * @param path
 * @param options
 */
async function api (path, options = {}) {
	const res = await fetch(path, {
		headers: { "Content-Type": "application/json", ...(options.headers || {}) },
		...options
	});
	const data = await res.json().catch(() => ({}));
	if (!res.ok) throw new Error(data.error || res.statusText);
	return data;
}

/**
 *
 */
function currentScreen () {
	return (state.layout.screens || []).find((s) => s.id === state.selectedScreenId) || null;
}

/**
 *
 */
function currentTemplate () {
	const screen = currentScreen();
	if (!screen) return null;
	return state.templates.find((t) => t.id === screen.templateId) || state.templates[0] || null;
}

/**
 *
 */
function currentOrientation () {
	const screen = currentScreen();
	return screen?.orientation === "landscape" ? "landscape" : "portrait";
}

/**
 * @returns {typeof window.CatalogHonesty}
 */
function catalogHonestyApi () {
	return window.CatalogHonesty;
}

/**
 *
 * @param id
 */
function moduleById (id) {
	return state.modules.find((p) => p.id === id) || null;
}

/**
 * Map MagicMirror position id to CSS grid-area token.
 * @param {string} mmPosition
 * @returns {string}
 */
function areaToken (mmPosition) {
	return String(mmPosition || "").replaceAll("_", "-");
}

/**
 * Sort template slots into mirror region order (top→bottom, left→right).
 * @param {object[]} slots
 * @returns {object[]}
 */
function slotsInLayoutOrder (slots) {
	return [...(slots || [])].sort((a, b) => {
		const pa = a.mmPosition || a.id;
		const pb = b.mmPosition || b.id;
		const ia = REGION_ORDER.indexOf(pa);
		const ib = REGION_ORDER.indexOf(pb);
		const sa = ia === -1 ? 999 : ia;
		const sb = ib === -1 ? 999 : ib;
		if (sa !== sb) return sa - sb;
		return String(a.label || a.id).localeCompare(String(b.label || b.id));
	});
}

/**
 * @returns {typeof window.BlockOrder}
 */
function blockOrderApi () {
	return window.BlockOrder;
}

/**
 * Create a block from a catalog module into a slot (or system).
 * @param {string} moduleId
 * @param {string|null} slotId
 */
function addModuleToSlot (moduleId, slotId) {
	const screen = currentScreen();
	const mod = moduleById(moduleId);
	const Order = blockOrderApi();
	const Honesty = catalogHonestyApi();
	if (!screen || !mod || !Order) return;
	if (Honesty && !Honesty.isPlaceable(mod)) {
		setStatus(`${mod.name} cannot be added from the catalog`, "err");
		return;
	}
	if (!Honesty && (mod.status === "planned" || mod.status === "unavailable")) return;

	const config = {};
	for (const field of mod.configSchema || []) {
		if (field.default !== undefined) config[field.key] = field.default;
	}
	if (mod.id === "wallpaper" || mod.module === "Wallpaper") {
		setStatus("Background is a screen setting — use Layout → Screen settings", "err");
		return;
	}

	screen.blocks = screen.blocks || [];
	const block = {
		id: uid(mod.id),
		plugin: mod.id,
		slot: slotId || null,
		header: "",
		config,
		schedule: null,
		order: Order.nextOrderInSlot(screen.blocks, slotId || null)
	};
	screen.blocks.push(block);
	Order.renumberBlockOrders(Order.blocksInSlotOrder(screen.blocks, slotId || null));
	state.selectedModuleId = mod.id;
	state.selectedBlockId = block.id;
	renderSlots();
	renderModules();
	renderBlockEditor();
	setStatus(`Added ${mod.name}${slotId ? ` → ${slotId}` : " (system)"}`, "ok");
	if (window.matchMedia("(max-width: 1100px)").matches) {
		showPanel("layout-panel");
	}
}

/**
 * Move an existing block to another slot (or system), appending at the end.
 * @param {string} blockId
 * @param {string|null} slotId
 */
function moveBlockToSlot (blockId, slotId) {
	const screen = currentScreen();
	const Order = blockOrderApi();
	if (!screen?.blocks || !Order) return;
	if (!Order.moveBlockToSlotEnd(screen.blocks, blockId, slotId || null)) return;
	state.selectedBlockId = blockId;
	renderSlots();
	renderBlockEditor();
	setStatus(`Moved block → ${slotId || "system"}`, "ok");
}

/**
 * Insert a dragged block before another block (may change slot).
 * @param {string} blockId
 * @param {string} beforeBlockId
 */
function placeBlockBeforeInUi (blockId, beforeBlockId) {
	const screen = currentScreen();
	const Order = blockOrderApi();
	if (!screen?.blocks || !Order) return;
	if (!Order.placeBlockBefore(screen.blocks, blockId, beforeBlockId)) return;
	state.selectedBlockId = blockId;
	renderSlots();
	renderBlockEditor();
	setStatus("Block order updated", "ok");
}

/**
 * Nudge selected/chip block up or down within its slot.
 * @param {string} blockId
 * @param {-1|1} direction
 */
function nudgeBlockInUi (blockId, direction) {
	const screen = currentScreen();
	const Order = blockOrderApi();
	if (!screen?.blocks || !Order) return;
	if (!Order.nudgeBlockOrder(screen.blocks, blockId, direction)) return;
	state.selectedBlockId = blockId;
	renderSlots();
	renderBlockEditor();
	setStatus(direction < 0 ? "Moved up" : "Moved down", "ok");
}

/**
 * Wire HTML5 drag/drop onto a slot drop target.
 * @param {HTMLElement} card
 * @param {string|null} slotId
 */
function bindSlotDropTarget (card, slotId) {
	card.addEventListener("dragover", (ev) => {
		const types = [...ev.dataTransfer.types];
		if (!types.some((t) => t === DND_MODULE || t === DND_BLOCK)) return;
		ev.preventDefault();
		ev.dataTransfer.dropEffect = types.includes(DND_BLOCK) ? "move" : "copy";
		card.classList.add("drop-target");
	});
	card.addEventListener("dragleave", (ev) => {
		if (ev.relatedTarget && card.contains(ev.relatedTarget)) return;
		card.classList.remove("drop-target");
	});
	card.addEventListener("drop", (ev) => {
		ev.preventDefault();
		card.classList.remove("drop-target");
		const blockId = ev.dataTransfer.getData(DND_BLOCK);
		if (blockId) {
			moveBlockToSlot(blockId, slotId);
			return;
		}
		const moduleId = ev.dataTransfer.getData(DND_MODULE);
		if (moduleId) addModuleToSlot(moduleId, slotId);
	});
}

/**
 *
 * @param theme
 */
function applyAdminTheme (theme) {
	const next = theme === "light" ? "light" : "dark";
	document.documentElement.setAttribute("data-theme", next);
	try {
		localStorage.setItem(THEME_KEY, next);
	} catch {

		/* ignore */
	}
	if (!el.themePicker) return;
	for (const btn of el.themePicker.querySelectorAll("[data-theme-choice]")) {
		btn.setAttribute("aria-pressed", btn.dataset.themeChoice === next ? "true" : "false");
	}
}

/**
 *
 */
function initThemePicker () {
	let saved = "dark";
	try {
		saved = localStorage.getItem(THEME_KEY) || "dark";
	} catch {
		saved = "dark";
	}
	applyAdminTheme(saved);
	el.themePicker?.addEventListener("click", (ev) => {
		const btn = ev.target.closest("[data-theme-choice]");
		if (!btn) return;
		applyAdminTheme(btn.dataset.themeChoice);
	});
}

/** Weekday indices in Mon→Sun display order (0=Sun … 6=Sat). */
const WEEKDAY_MON_TO_SUN = [1, 2, 3, 4, 5, 6, 0];

/**
 * Locale-friendly short weekday label for a 0–6 index.
 * @param {number} dayIndex
 * @returns {string}
 */
function shortWeekdayLabel (dayIndex) {
	// 2024-01-07 was a Sunday (UTC); offset by dayIndex stays on the same weekday.
	const date = new Date(Date.UTC(2024, 0, 7 + dayIndex));
	return new Intl.DateTimeFormat(undefined, { weekday: "short", timeZone: "UTC" }).format(date);
}

/**
 * Map a saved day token (number or English name) to 0–6.
 * @param {unknown} value
 * @returns {number|null}
 */
function weekdayToIndex (value) {
	if (typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 6) return value;
	if (typeof value === "string") {
		const trimmed = value.trim();
		if ((/^[0-6]$/).test(trimmed)) return Number(trimmed);
		const map = {
			sun: 0,
			sunday: 0,
			mon: 1,
			monday: 1,
			tue: 2,
			tues: 2,
			tuesday: 2,
			wed: 3,
			wednesday: 3,
			thu: 4,
			thur: 4,
			thurs: 4,
			thursday: 4,
			fri: 5,
			friday: 5,
			sat: 6,
			saturday: 6
		};
		const key = trimmed.toLowerCase();
		if (Object.hasOwn(map, key)) return map[key];
	}
	return null;
}

/**
 * Build Mon–Sun day checkboxes once per container.
 * @param {HTMLElement|null} container
 */
function mountDayPicker (container) {
	if (!container || container.dataset.ready === "1") return;
	container.replaceChildren();
	for (const day of WEEKDAY_MON_TO_SUN) {
		const inputId = `${container.id || "sched-days"}-${day}`;
		const label = document.createElement("label");
		label.className = "day-chip";
		label.htmlFor = inputId;

		const input = document.createElement("input");
		input.type = "checkbox";
		input.id = inputId;
		input.dataset.day = String(day);
		input.value = String(day);

		const text = document.createElement("span");
		text.textContent = shortWeekdayLabel(day);

		label.append(input, text);
		container.appendChild(label);
	}
	container.dataset.ready = "1";
}

/**
 * Read selected weekdays from a day-picker (or legacy text input).
 * Saved values remain numeric 0–6.
 * @param {HTMLElement} daysEl
 * @returns {number[]}
 */
function readScheduleDays (daysEl) {
	const boxes = daysEl?.querySelectorAll?.("input[data-day]");
	if (boxes && boxes.length) {
		return [...boxes]
			.filter((input) => input.checked)
			.map((input) => Number(input.dataset.day))
			.filter((n) => Number.isInteger(n) && n >= 0 && n <= 6)
			.sort((a, b) => a - b);
	}

	// Legacy comma-separated numbers / names (compat if markup not upgraded).
	return String(daysEl?.value || "")
		.split(",")
		.map((part) => weekdayToIndex(part))
		.filter((n) => n !== null)
		.filter((n, i, arr) => arr.indexOf(n) === i)
		.sort((a, b) => a - b);
}

/**
 * Apply saved days (numbers or names) onto a day-picker.
 * @param {HTMLElement} daysEl
 * @param {unknown} days
 */
function writeScheduleDays (daysEl, days) {
	mountDayPicker(daysEl);
	const boxes = daysEl?.querySelectorAll?.("input[data-day]");
	if (boxes && boxes.length) {
		const selected = new Set();
		if (Array.isArray(days)) {
			for (const raw of days) {
				const day = weekdayToIndex(raw);
				if (day !== null) selected.add(day);
			}
		}
		for (const input of boxes) {
			input.checked = selected.has(Number(input.dataset.day));
		}
		return;
	}
	if ("value" in daysEl) {
		daysEl.value = Array.isArray(days)
			? days
				.map((d) => weekdayToIndex(d))
				.filter((n) => n !== null)
				.join(",")
			: "";
	}
}

/**
 *
 * @param enabledEl
 * @param daysEl
 * @param startEl
 * @param endEl
 * @param tzEl
 */
function scheduleFromFields (enabledEl, daysEl, startEl, endEl, tzEl) {
	if (!enabledEl.checked) return null;
	const days = readScheduleDays(daysEl);
	return {
		enabled: true,
		timezone: tzEl ? tzEl.value || null : null,
		rules: [
			{
				days: days.length ? days : [0, 1, 2, 3, 4, 5, 6],
				start: startEl.value || "00:00",
				end: endEl.value || "23:59"
			}
		]
	};
}

/**
 *
 * @param schedule
 * @param enabledEl
 * @param daysEl
 * @param startEl
 * @param endEl
 * @param tzEl
 */
function fillScheduleFields (schedule, enabledEl, daysEl, startEl, endEl, tzEl) {
	const rule = schedule?.rules?.[0];
	enabledEl.checked = !!(schedule && schedule.enabled);
	writeScheduleDays(daysEl, rule?.days || []);
	startEl.value = rule?.start || "08:00";
	endEl.value = rule?.end || "18:00";
	if (tzEl) tzEl.value = schedule?.timezone || "";
}

/**
 *
 * @param orientation
 */
function setScreenOrientation (orientation) {
	const screen = currentScreen();
	if (!screen) return;
	const next = orientation === "landscape" ? "landscape" : "portrait";
	screen.orientation = next;
	if (el.orientationSelect) el.orientationSelect.value = next;
	syncOrientToggle();
	renderTemplateGallery();
	renderScreens();
}

/**
 * Render screen background form in Screen settings.
 */
function syncBackgroundFormFromState () {
	const screen = currentScreen();
	if (!el.screenBackgroundForm) return;
	if (!screen) {
		el.screenBackgroundForm.innerHTML = "";
		return;
	}
	if (!screen.background || typeof screen.background !== "object") {
		screen.background = defaultBackground();
	}
	window.ConfigForm.buildConfigForm(
		el.screenBackgroundForm,
		state.backgroundFields || [],
		screen.background
	);
}

/**
 * Read background form into the current screen.
 */
function commitBackgroundForm () {
	const screen = currentScreen();
	if (!screen || !el.screenBackgroundForm) return;
	// Hidden showIf fields are omitted from the form read — keep prior values.
	screen.background = {
		...defaultBackground(),
		...(screen.background && typeof screen.background === "object" ? screen.background : {}),
		...window.ConfigForm.readConfigForm(el.screenBackgroundForm)
	};
}

/**
 *
 */
function syncOrientToggle () {
	const orient = currentOrientation();
	if (el.orientationSelect) el.orientationSelect.value = orient;
	if (!el.orientToggle) return;
	for (const btn of el.orientToggle.querySelectorAll("[data-orient]")) {
		btn.setAttribute("aria-pressed", btn.dataset.orient === orient ? "true" : "false");
	}
}

/**
 *
 */
function syncScreenFieldsFromState () {
	const screen = currentScreen();
	if (!screen) return;
	if (!screen.orientation) screen.orientation = "portrait";
	el.screenName.value = screen.name || "";
	el.templateSelect.value = screen.templateId || "";
	syncOrientToggle();
	fillScheduleFields(
		screen.schedule,
		el.screenSchedEnabled,
		el.screenSchedDays,
		el.screenSchedStart,
		el.screenSchedEnd,
		el.screenSchedTz
	);
	syncBackgroundFormFromState();
}

/**
 *
 */
function commitScreenFields () {
	const screen = currentScreen();
	if (!screen) return;
	screen.name = el.screenName.value.trim() || screen.id;
	screen.templateId = el.templateSelect.value;
	screen.orientation = el.orientationSelect?.value === "landscape" ? "landscape" : "portrait";
	commitBackgroundForm();
	screen.schedule = scheduleFromFields(
		el.screenSchedEnabled,
		el.screenSchedDays,
		el.screenSchedStart,
		el.screenSchedEnd,
		el.screenSchedTz
	);
}

/**
 *
 */
function renderScreens () {
	el.screenList.innerHTML = "";
	for (const screen of state.layout.screens || []) {
		const item = document.createElement("div");
		item.className = `screen-item${screen.id === state.selectedScreenId ? " active" : ""}`;
		const orient = screen.orientation === "landscape" ? "landscape" : "portrait";
		item.innerHTML = `
			<div>
				<div>${escapeHtml(screen.name || screen.id)}</div>
				<div class="meta">${escapeHtml(screen.templateId || "")} · ${orient} · ${(screen.blocks || []).length} blocks</div>
			</div>
			<div>${screen.id === state.layout.activeScreenId ? "<span class=\"badge on\">active</span>" : "<span class=\"badge\">idle</span>"}</div>
		`;
		item.addEventListener("click", () => {
			commitScreenFields();
			state.selectedScreenId = screen.id;
			state.selectedBlockId = null;
			renderAll();
		});
		el.screenList.appendChild(item);
	}
}

/**
 *
 */
function renderTemplates () {
	el.templateSelect.innerHTML = state.templates
		.map((t) => `<option value="${escapeAttr(t.id)}">${escapeHtml(t.name)}</option>`)
		.join("");
}

/**
 *
 * @param template
 * @param orientation
 */
function buildTemplatePreviewHtml (template, orientation) {
	const used = new Set((template.slots || []).map((s) => s.mmPosition || s.id));
	const cells = REGION_ORDER.map((pos) => {
		const on = used.has(pos) ? " on" : "";
		return `<span class="tpl-cell${on}" data-pos="${escapeAttr(pos)}"></span>`;
	}).join("");
	const bgOn = used.has("fullscreen_below") ? " on" : "";
	const overlayOn = used.has("fullscreen_above") ? " on" : "";
	return `
		<div class="tpl-frame orient-${escapeAttr(orientation)}" aria-hidden="true">
			<span class="tpl-cell bg-slot${bgOn}"></span>
			<div class="tpl-grid">${cells}</div>
			<span class="tpl-cell overlay-slot${overlayOn}"></span>
		</div>
	`;
}

/**
 *
 * @param template
 * @param orientation
 */
function templateSupportsOrientation (template, orientation) {
	const list = template.orientations;
	if (!Array.isArray(list) || list.length === 0) return true;
	return list.includes(orientation);
}

/**
 *
 */
function renderTemplateGallery () {
	if (!el.templateGallery) return;
	const screen = currentScreen();
	const orientation = currentOrientation();
	const selectedId = screen?.templateId || "";
	el.templateGallery.innerHTML = "";

	const sorted = [...state.templates].sort((a, b) => String(a.name).localeCompare(String(b.name)));
	for (const template of sorted) {
		const card = document.createElement("button");
		card.type = "button";
		card.className = `template-card${template.id === selectedId ? " selected" : ""}`;
		const unsupported = !templateSupportsOrientation(template, orientation);
		if (unsupported) card.style.opacity = "0.55";
		card.innerHTML = `
			${buildTemplatePreviewHtml(template, orientation)}
			<div class="tpl-name">${escapeHtml(template.name)}</div>
			<div class="tpl-desc">${escapeHtml(template.description || "")}</div>
		`;
		card.addEventListener("click", () => {
			if (!screen) return;
			screen.templateId = template.id;
			el.templateSelect.value = template.id;
			renderTemplateGallery();
			renderSlots();
			renderScreens();
			setStatus(`Template → ${template.name}`, "ok");
		});
		el.templateGallery.appendChild(card);
	}
}

/**
 *
 */
function renderModules () {
	el.moduleList.innerHTML = "";
	const Honesty = catalogHonestyApi();
	const groups = {};
	for (const mod of state.modules) {
		// Wallpaper is a screen setting, not placeable
		if (mod.id === "wallpaper" || mod.module === "Wallpaper" || mod.placeable === false) continue;
		groups[mod.category] = groups[mod.category] || [];
		groups[mod.category].push(mod);
	}
	for (const [category, rawList] of Object.entries(groups)) {
		const list = Honesty ? Honesty.sortCatalogForAdmin(rawList) : rawList;
		const header = document.createElement("div");
		header.className = "hint";
		header.style.margin = "0.4rem 0 0.2rem";
		header.textContent = category;
		el.moduleList.appendChild(header);

		for (const mod of list) {
			const item = document.createElement("div");
			const placeable = Honesty ? Honesty.isPlaceable(mod) : mod.status !== "planned" && mod.status !== "unavailable";
			const badges = Honesty
				? Honesty.catalogBadges(mod)
				: (mod.status === "planned" ? [{ className: "planned", label: "planned" }] : []);
			const subtitle = Honesty ? Honesty.catalogSubtitle(mod) : (mod.description || mod.module);
			const badgeHtml = badges
				.map((badge) => `<span class="badge ${escapeHtml(badge.className)}">${escapeHtml(badge.label)}</span>`)
				.join(" ");
			item.className = `module-item${placeable ? "" : " disabled"}${state.selectedModuleId === mod.id ? " active" : ""}`;
			item.innerHTML = `
				<div class="name">${escapeHtml(mod.name)}${badgeHtml ? ` ${badgeHtml}` : ""}</div>
				<div class="cat">${escapeHtml(subtitle)}</div>
			`;
			if (!placeable && mod.status === "unavailable") {
				item.title = `Module folder modules/${mod.module} is not installed`;
			}
			if (placeable) {
				item.draggable = true;
				item.title = Honesty?.isRecipe(mod)
					? `Recipe of ${mod.recipeOf || mod.module} — drag onto a layout slot`
					: "Drag onto a layout slot";
				item.addEventListener("dragstart", (ev) => {
					ev.dataTransfer.setData(DND_MODULE, mod.id);
					ev.dataTransfer.effectAllowed = "copy";
					state.selectedModuleId = mod.id;
				});
				item.addEventListener("click", () => {
					state.selectedModuleId = mod.id;
					renderModules();
				});
			}
			el.moduleList.appendChild(item);
		}
	}
}

/**
 * Build one slot card for the spatial board.
 * @param {object} options
 * @param {string} options.area
 * @param {string} options.label
 * @param {string|null} options.slotId
 * @param {object[]} options.blocks
 * @param {boolean} [options.absent]
 * @returns {HTMLElement}
 */
function createSlotCard ({ area, label, slotId, blocks, absent = false }) {
	const card = document.createElement("div");
	card.className = `slot-card${absent ? " slot-absent" : ""}`;
	card.dataset.area = area;
	if (absent) return card;

	card.dataset.slotId = slotId === null ? "" : slotId;
	card.innerHTML = `<h3>${escapeHtml(label)}</h3>`;
	if (!blocks.length) {
		const empty = document.createElement("div");
		empty.className = "empty";
		empty.textContent = "Drop a module here";
		card.appendChild(empty);
	}
	for (const block of blocks) {
		card.appendChild(renderBlockChip(block));
	}
	bindSlotDropTarget(card, slotId);
	return card;
}

/**
 *
 */
function renderSlots () {
	const screen = currentScreen();
	const template = currentTemplate();
	el.slotGrid.innerHTML = "";
	el.addSlot.innerHTML = "";

	const orientation = currentOrientation();
	el.slotGrid.className = `slot-board orient-${orientation}`;

	if (!screen || !template) {
		el.slotGrid.innerHTML = "<p class=\"empty\">No screen / template</p>";
		return;
	}

	const unslotted = document.createElement("option");
	unslotted.value = "";
	unslotted.textContent = "(no slot / system)";
	el.addSlot.appendChild(unslotted);

	const orderedSlots = slotsInLayoutOrder(template.slots);
	const byPosition = new Map();
	for (const slot of orderedSlots) {
		const pos = slot.mmPosition || slot.id;
		byPosition.set(pos, slot);
		const opt = document.createElement("option");
		opt.value = slot.id;
		opt.textContent = slot.label;
		el.addSlot.appendChild(opt);
	}

	for (const pos of REGION_ORDER) {
		const slot = byPosition.get(pos);
		if (!slot) {
			el.slotGrid.appendChild(
				createSlotCard({
					area: areaToken(pos),
					label: pos,
					slotId: null,
					blocks: [],
					absent: true
				})
			);
			continue;
		}
		const Order = blockOrderApi();
		const blocks = Order
			? Order.blocksInSlotOrder(screen.blocks || [], slot.id)
			: (screen.blocks || []).filter((b) => b.slot === slot.id);
		el.slotGrid.appendChild(
			createSlotCard({
				area: areaToken(pos),
				label: slot.label,
				slotId: slot.id,
				blocks
			})
		);
	}

	const Order = blockOrderApi();
	const systemBlocks = Order
		? Order.blocksInSlotOrder(screen.blocks || [], null)
		: (screen.blocks || []).filter((b) => !b.slot);
	el.slotGrid.appendChild(
		createSlotCard({
			area: "system",
			label: "System / no slot",
			slotId: null,
			blocks: systemBlocks
		})
	);
}

/**
 * Show the selected block settings form directly under the layout slots.
 * @param {string} blockId
 */
function openBlockSettings (blockId) {
	state.selectedBlockId = blockId;
	renderBlockEditor();
	renderSlots();
	showPanel("layout-panel");
	requestAnimationFrame(() => {
		el.blockEditor?.scrollIntoView({ behavior: "smooth", block: "nearest" });
		const focus = el.blockHeader;
		if (focus && typeof focus.focus === "function") focus.focus();
	});
}

/**
 * Remove a layout block by id (no settings panel required).
 * @param {string} blockId
 */
function removeBlockById (blockId) {
	const screen = currentScreen();
	const Order = blockOrderApi();
	if (!screen || !blockId) return;
	const removed = (screen.blocks || []).find((b) => b.id === blockId);
	if (!removed) return;
	const slotId = removed.slot || null;
	screen.blocks = (screen.blocks || []).filter((b) => b.id !== blockId);
	if (Order) Order.renumberBlockOrders(Order.blocksInSlotOrder(screen.blocks, slotId));
	blockDrafts.delete(blockId);
	if (editingBlockId() === blockId && el.blockEditor) {
		delete el.blockEditor.dataset.editingBlockId;
	}
	if (state.selectedBlockId === blockId) state.selectedBlockId = null;
	renderSlots();
	renderBlockEditor();
	setStatus("Block removed", "ok");
}

/**
 *
 * @param block
 */
function renderBlockChip (block) {
	const mod = moduleById(block.plugin);
	const Order = blockOrderApi();
	const siblings = Order ? Order.blocksInSlotOrder(currentScreen()?.blocks || [], block.slot) : [block];
	const index = siblings.findIndex((b) => b.id === block.id);
	const chip = document.createElement("div");
	chip.className = `block-chip${state.selectedBlockId === block.id ? " selected" : ""}`;
	chip.draggable = true;
	chip.title = "Drag onto another block to reorder, or onto another slot";
	const sched = block.schedule?.enabled ? " · scheduled" : "";
	chip.innerHTML = `
		<div class="block-chip-main">
			<div class="title">${escapeHtml(mod?.name || block.plugin)}</div>
			<div class="sub">${escapeHtml(block.header || block.id)}${sched}</div>
		</div>
		<div class="block-chip-controls" role="group" aria-label="Block controls">
			<button type="button" class="chip-ctrl-btn" data-action="settings" title="Settings" aria-label="Settings">&#9881;</button>
			<button type="button" class="chip-ctrl-btn danger" data-action="remove" title="Remove block" aria-label="Remove block">&times;</button>
		</div>
		<div class="block-chip-order" role="group" aria-label="Reorder">
			<button type="button" class="chip-order-btn" data-dir="-1" title="Move up" aria-label="Move up" ${index <= 0 ? "disabled" : ""}>↑</button>
			<button type="button" class="chip-order-btn" data-dir="1" title="Move down" aria-label="Move down" ${index < 0 || index >= siblings.length - 1 ? "disabled" : ""}>↓</button>
		</div>
	`;
	chip.addEventListener("dragstart", (ev) => {
		ev.stopPropagation();
		ev.dataTransfer.setData(DND_BLOCK, block.id);
		ev.dataTransfer.effectAllowed = "move";
		state.selectedBlockId = block.id;
	});
	chip.addEventListener("dragover", (ev) => {
		const types = [...ev.dataTransfer.types];
		if (!types.includes(DND_BLOCK)) return;
		ev.preventDefault();
		ev.stopPropagation();
		ev.dataTransfer.dropEffect = "move";
		chip.classList.add("drop-before");
	});
	chip.addEventListener("dragleave", (ev) => {
		if (ev.relatedTarget && chip.contains(ev.relatedTarget)) return;
		chip.classList.remove("drop-before");
	});
	chip.addEventListener("drop", (ev) => {
		ev.preventDefault();
		ev.stopPropagation();
		chip.classList.remove("drop-before");
		const draggedId = ev.dataTransfer.getData(DND_BLOCK);
		if (draggedId) placeBlockBeforeInUi(draggedId, block.id);
	});
	chip.addEventListener("click", (e) => {
		const ctrl = e.target.closest("[data-action]");
		if (ctrl) {
			e.stopPropagation();
			if (ctrl.dataset.action === "settings") openBlockSettings(block.id);
			else if (ctrl.dataset.action === "remove") removeBlockById(block.id);
			return;
		}
		const btn = e.target.closest(".chip-order-btn");
		if (btn) {
			e.stopPropagation();
			if (btn.disabled) return;
			nudgeBlockInUi(block.id, Number(btn.dataset.dir));
			return;
		}
		e.stopPropagation();
		openBlockSettings(block.id);
	});
	return chip;
}

/**
 * Block id the open form currently belongs to, if any.
 * @returns {string|null}
 */
function editingBlockId () {
	return el.blockEditor?.dataset.editingBlockId || null;
}

/**
 * Remember the open module form before it is replaced.
 * This does not write the layout and does not run on each keystroke.
 */
function retainOpenBlockForm () {
	const blockId = editingBlockId();
	if (!blockId || !el.blockEditor || el.blockEditor.hidden || !window.ConfigForm) return;
	blockDrafts.set(blockId, {
		header: el.blockHeader.value,
		config: window.ConfigForm.readConfigForm(el.blockConfigForm),
		schedule: scheduleFromFields(
			el.blockSchedEnabled,
			el.blockSchedDays,
			el.blockSchedStart,
			el.blockSchedEnd,
			null
		)
	});
}

/**
 * Copy every retained module form, including the one on screen, into the layout.
 * Called only when the layout is written (Save, Save & Apply, Set active).
 */
function commitAllModuleSettings () {
	retainOpenBlockForm();
	if (window.BlockDrafts && state.layout) {
		window.BlockDrafts.applyBlockDrafts(state.layout, blockDrafts);
	}
	blockDrafts.clear();
}

/**
 * Drop the form marker so the next render reads the saved layout, not the pre-save form.
 */
function releaseOpenForm () {
	if (el.blockEditor) delete el.blockEditor.dataset.editingBlockId;
}

/**
 * Values to show for a block: the unsaved form when one is retained, otherwise the layout.
 * @param {object} block
 * @returns {{header: string, config: object, schedule: object|null}}
 */
function blockEditorValues (block) {
	const draft = blockDrafts.get(block.id);
	const base = block.config && typeof block.config === "object" ? block.config : {};
	if (!draft) {
		return {
			header: block.header || "",
			config: base,
			schedule: block.schedule
		};
	}
	const incoming = draft.config && typeof draft.config === "object" ? draft.config : {};
	return {
		header: Object.hasOwn(draft, "header") ? (draft.header ?? "") : (block.header || ""),
		config: { ...base, ...incoming },
		schedule: Object.hasOwn(draft, "schedule") ? draft.schedule : block.schedule
	};
}

/**
 *
 */
function renderBlockEditor () {
	retainOpenBlockForm();
	const screen = currentScreen();
	const block = (screen?.blocks || []).find((b) => b.id === state.selectedBlockId);
	if (!block) {
		el.blockEditor.hidden = true;
		delete el.blockEditor.dataset.editingBlockId;
		return;
	}
	const values = blockEditorValues(block);
	el.blockEditor.hidden = false;
	el.blockEditor.dataset.editingBlockId = block.id;
	el.blockHeader.value = values.header;
	const mod = moduleById(block.plugin);
	const fields = mod?.adminSchema || mod?.configSchema || [];
	window.ConfigForm.buildConfigForm(el.blockConfigForm, fields, values.config);
	fillScheduleFields(values.schedule, el.blockSchedEnabled, el.blockSchedDays, el.blockSchedStart, el.blockSchedEnd, null);
}

/**
 *
 */
function renderLoops () {
	const loops = state.layout.loops || [];
	el.loopSelect.innerHTML = loops.map((l) => `<option value="${escapeAttr(l.id)}">${escapeHtml(l.name || l.id)}</option>`).join("");
	if (!loops.length) {
		el.loopSelect.innerHTML = "<option value=\"\">No loops</option>";
		el.loopEnabled.checked = false;
		el.loopItems.textContent = "No screen loops yet. Add one in layout data when needed.";
		return;
	}
	const selected = loops.find((l) => l.id === el.loopSelect.value) || loops[0];
	el.loopSelect.value = selected.id;
	el.loopEnabled.checked = !!selected.enabled;
	el.loopItems.textContent = (selected.items || [])
		.map((i) => `${i.screenId} (${i.durationSec}s)`)
		.join(" → ");
}

/**
 *
 */
function renderAll () {
	renderScreens();
	renderTemplates();
	syncScreenFieldsFromState();
	renderTemplateGallery();
	renderSlots();
	renderModules();
	renderBlockEditor();
	renderLoops();
}

/**
 *
 * @param str
 */
function escapeHtml (str) {
	return String(str ?? "")
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll("\"", "&quot;");
}

/**
 *
 * @param str
 */
function escapeAttr (str) {
	return escapeHtml(str).replaceAll("'", "&#39;");
}

/**
 *
 */
async function loadAll () {
	setStatus("Loading…");
	const [layoutDoc, templates, catalog, backgroundSchema] = await Promise.all([
		api("/api/layout"),
		api("/api/templates"),
		api("/api/plugins"),
		api("/api/layout/background-schema")
	]);
	state.layout = layoutDoc;
	state.templates = templates;
	state.modules = catalog.plugins || [];
	state.backgroundFields = backgroundSchema.fields || [];
	state.backgroundDefaults = backgroundSchema.defaults || null;
	state.selectedScreenId = layoutDoc.activeScreenId || layoutDoc.screens?.[0]?.id || null;
	for (const screen of state.layout.screens || []) {
		if (screen.orientation !== "landscape" && screen.orientation !== "portrait") {
			screen.orientation = "portrait";
		}
	}
	renderAll();
	setStatus("Ready", "ok");
}

/**
 *
 * @param apply
 */
async function saveLayout (apply) {
	commitScreenFields();
	commitAllModuleSettings();
	setStatus(apply ? "Applying…" : "Saving…");
	try {
		if (apply) {
			const result = await api("/api/layout/apply", { method: "POST", body: JSON.stringify(state.layout) });
			state.layout = await api("/api/layout");
			releaseOpenForm();
			renderAll();
			setStatus(`Applied screen "${result.screenId}" (${result.moduleCount} modules). Mirror reloading…`, "ok");
		} else {
			state.layout = await api("/api/layout", { method: "PUT", body: JSON.stringify(state.layout) });
			releaseOpenForm();
			renderAll();
			setStatus("Saved", "ok");
		}
	} catch (err) {
		setStatus(err.message, "err");
	}
}

document.getElementById("btn-save").addEventListener("click", () => saveLayout(false));
document.getElementById("btn-apply").addEventListener("click", () => saveLayout(true));

document.getElementById("btn-add-screen").addEventListener("click", () => {
	commitScreenFields();
	const id = uid("screen");
	state.layout.screens.push({
		id,
		name: `Screen ${state.layout.screens.length + 1}`,
		templateId: state.templates[0]?.id || "classic-mirror",
		orientation: currentOrientation(),
		schedule: null,
		background: defaultBackground(),
		blocks: [{ id: uid("alert"), plugin: "alert", slot: null, config: {}, schedule: null }]
	});
	state.selectedScreenId = id;
	renderAll();
});

document.getElementById("btn-activate-screen").addEventListener("click", async () => {
	commitScreenFields();
	commitAllModuleSettings();
	try {
		await api("/api/layout", { method: "PUT", body: JSON.stringify(state.layout) });
		await api("/api/layout/active-screen", {
			method: "POST",
			body: JSON.stringify({ screenId: state.selectedScreenId })
		});
		state.layout = await api("/api/layout");
		releaseOpenForm();
		renderAll();
		setStatus(`Active screen → ${state.selectedScreenId}`, "ok");
	} catch (err) {
		setStatus(err.message, "err");
	}
});

el.templateSelect.addEventListener("change", () => {
	const screen = currentScreen();
	if (screen) screen.templateId = el.templateSelect.value;
	renderTemplateGallery();
	renderSlots();
});

el.orientToggle?.addEventListener("click", (ev) => {
	const btn = ev.target.closest("[data-orient]");
	if (!btn) return;
	setScreenOrientation(btn.dataset.orient);
});

el.orientationSelect?.addEventListener("change", () => {
	setScreenOrientation(el.orientationSelect.value);
});

document.getElementById("btn-add-module").addEventListener("click", () => {
	if (!state.selectedModuleId) {
		setStatus("Select a module first", "err");
		return;
	}
	addModuleToSlot(state.selectedModuleId, el.addSlot.value || null);
});

document.getElementById("btn-delete-block").addEventListener("click", () => {
	removeBlockById(state.selectedBlockId);
});

el.loopSelect.addEventListener("change", () => {
	renderLoops();
});

el.loopEnabled.addEventListener("change", () => {
	const loops = state.layout.loops || [];
	for (const loop of loops) loop.enabled = false;
	const selected = loops.find((l) => l.id === el.loopSelect.value);
	if (selected) selected.enabled = el.loopEnabled.checked;
	renderLoops();
});

/**
 *
 */
async function renderMedia () {
	const list = document.getElementById("media-list");
	if (!list) return;
	try {
		const data = await api("/api/media");
		list.innerHTML = "";
		for (const item of data.items || []) {
			const row = document.createElement("div");
			row.className = "module-item";
			row.innerHTML = `
				<div class="name">${escapeHtml(item.id)}</div>
				<div class="cat"><a href="${escapeAttr(item.url)}" target="_blank" rel="noopener">open</a> · ${item.size} bytes</div>
			`;
			row.title = "Click to copy mediaId";
			row.addEventListener("click", async () => {
				try {
					await navigator.clipboard.writeText(item.id);
					setStatus(`Copied mediaId: ${item.id}`, "ok");
				} catch {
					setStatus(`mediaId: ${item.id}`, "ok");
				}
			});
			list.appendChild(row);
		}
		if (!(data.items || []).length) {
			list.innerHTML = "<div class=\"empty\">No uploads yet</div>";
		}
	} catch (err) {
		list.innerHTML = `<div class="empty">${escapeHtml(err.message)}</div>`;
	}
}

document.getElementById("btn-media-upload")?.addEventListener("click", async () => {
	const input = document.getElementById("media-file");
	const file = input?.files?.[0];
	if (!file) {
		setStatus("Choose an image first", "err");
		return;
	}
	const reader = new FileReader();
	reader.onload = async () => {
		try {
			const saved = await api("/api/media", {
				method: "POST",
				body: JSON.stringify({
					filename: file.name,
					dataBase64: reader.result,
					mime: file.type
				})
			});
			setStatus(`Uploaded ${saved.id}`, "ok");
			input.value = "";
			await renderMedia();
		} catch (err) {
			setStatus(err.message, "err");
		}
	};
	reader.readAsDataURL(file);
});

/**
 * Narrow-width panel menu: show one section at a time.
 * @param {string} panelId
 */
function showPanel (panelId) {
	const panels = document.querySelectorAll("main > .panel");
	const tabs = document.querySelectorAll(".nav-tab");
	for (const panel of panels) {
		panel.classList.toggle("is-active", panel.id === panelId);
	}
	for (const tab of tabs) {
		tab.classList.toggle("active", tab.dataset.panel === panelId);
	}
	try {
		sessionStorage.setItem("mym-admin-panel", panelId);
	} catch {

		/* ignore */
	}
}

/**
 *
 */
function initPanelNav () {
	const nav = document.getElementById("app-nav");
	if (!nav) return;
	nav.addEventListener("click", (ev) => {
		const tab = ev.target.closest(".nav-tab");
		if (!tab) return;
		showPanel(tab.dataset.panel);
	});
	let initial = "screens-panel";
	try {
		initial = sessionStorage.getItem("mym-admin-panel") || initial;
	} catch {

		/* ignore */
	}
	if (!document.getElementById(initial)) initial = "screens-panel";
	showPanel(initial);
}

initThemePicker();
initPanelNav();
mountDayPicker(el.screenSchedDays);
mountDayPicker(el.blockSchedDays);
loadAll()
	.then(() => renderMedia())
	.catch((err) => setStatus(err.message, "err"));
