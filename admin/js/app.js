/* MyMagicMirror Admin — template layout + multi-screen + schedule foundations */

const state = {
	layout: null,
	templates: [],
	plugins: [],
	selectedScreenId: null,
	selectedPluginId: null,
	selectedBlockId: null
};

const el = {
	screenList: document.getElementById("screen-list"),
	templateSelect: document.getElementById("template-select"),
	screenName: document.getElementById("screen-name"),
	slotGrid: document.getElementById("slot-grid"),
	pluginList: document.getElementById("plugin-list"),
	addSlot: document.getElementById("add-slot"),
	status: document.getElementById("status"),
	loopSelect: document.getElementById("loop-select"),
	loopEnabled: document.getElementById("loop-enabled"),
	loopItems: document.getElementById("loop-items"),
	blockEditor: document.getElementById("block-editor"),
	blockHeader: document.getElementById("block-header"),
	blockConfig: document.getElementById("block-config"),
	blockSchedEnabled: document.getElementById("block-sched-enabled"),
	blockSchedDays: document.getElementById("block-sched-days"),
	blockSchedStart: document.getElementById("block-sched-start"),
	blockSchedEnd: document.getElementById("block-sched-end"),
	screenSchedEnabled: document.getElementById("screen-sched-enabled"),
	screenSchedTz: document.getElementById("screen-sched-tz"),
	screenSchedDays: document.getElementById("screen-sched-days"),
	screenSchedStart: document.getElementById("screen-sched-start"),
	screenSchedEnd: document.getElementById("screen-sched-end")
};

function uid (prefix) {
	return `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
}

function setStatus (msg, kind = "") {
	el.status.textContent = msg || "";
	el.status.className = `status-bar ${kind}`.trim();
}

async function api (path, options = {}) {
	const res = await fetch(path, {
		headers: { "Content-Type": "application/json", ...(options.headers || {}) },
		...options
	});
	const data = await res.json().catch(() => ({}));
	if (!res.ok) throw new Error(data.error || res.statusText);
	return data;
}

function currentScreen () {
	return (state.layout.screens || []).find((s) => s.id === state.selectedScreenId) || null;
}

function currentTemplate () {
	const screen = currentScreen();
	if (!screen) return null;
	return state.templates.find((t) => t.id === screen.templateId) || state.templates[0] || null;
}

function pluginById (id) {
	return state.plugins.find((p) => p.id === id) || null;
}

function scheduleFromFields (enabledEl, daysEl, startEl, endEl, tzEl) {
	if (!enabledEl.checked) return null;
	const days = String(daysEl.value || "")
		.split(",")
		.map((d) => Number(d.trim()))
		.filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);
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

function fillScheduleFields (schedule, enabledEl, daysEl, startEl, endEl, tzEl) {
	const rule = schedule?.rules?.[0];
	enabledEl.checked = !!(schedule && schedule.enabled);
	daysEl.value = rule?.days ? rule.days.join(",") : "";
	startEl.value = rule?.start || "08:00";
	endEl.value = rule?.end || "18:00";
	if (tzEl) tzEl.value = schedule?.timezone || "";
}

function syncScreenFieldsFromState () {
	const screen = currentScreen();
	if (!screen) return;
	el.screenName.value = screen.name || "";
	el.templateSelect.value = screen.templateId || "";
	fillScheduleFields(
		screen.schedule,
		el.screenSchedEnabled,
		el.screenSchedDays,
		el.screenSchedStart,
		el.screenSchedEnd,
		el.screenSchedTz
	);
}

function commitScreenFields () {
	const screen = currentScreen();
	if (!screen) return;
	screen.name = el.screenName.value.trim() || screen.id;
	screen.templateId = el.templateSelect.value;
	screen.schedule = scheduleFromFields(
		el.screenSchedEnabled,
		el.screenSchedDays,
		el.screenSchedStart,
		el.screenSchedEnd,
		el.screenSchedTz
	);
}

function renderScreens () {
	el.screenList.innerHTML = "";
	for (const screen of state.layout.screens || []) {
		const item = document.createElement("div");
		item.className = `screen-item${screen.id === state.selectedScreenId ? " active" : ""}`;
		item.innerHTML = `
			<div>
				<div>${escapeHtml(screen.name || screen.id)}</div>
				<div class="meta">${escapeHtml(screen.templateId || "")} · ${(screen.blocks || []).length} blocks</div>
			</div>
			<div>${screen.id === state.layout.activeScreenId ? '<span class="badge on">active</span>' : '<span class="badge">idle</span>'}</div>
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

function renderTemplates () {
	el.templateSelect.innerHTML = state.templates
		.map((t) => `<option value="${escapeAttr(t.id)}">${escapeHtml(t.name)}</option>`)
		.join("");
}

function renderPlugins () {
	el.pluginList.innerHTML = "";
	const groups = {};
	for (const plugin of state.plugins) {
		groups[plugin.category] = groups[plugin.category] || [];
		groups[plugin.category].push(plugin);
	}
	for (const [category, list] of Object.entries(groups)) {
		const header = document.createElement("div");
		header.className = "hint";
		header.style.margin = "0.4rem 0 0.2rem";
		header.textContent = category;
		el.pluginList.appendChild(header);

		for (const plugin of list) {
			const item = document.createElement("div");
			const planned = plugin.status === "planned";
			item.className = `plugin-item${planned ? " disabled" : ""}${state.selectedPluginId === plugin.id ? " active" : ""}`;
			item.innerHTML = `
				<div class="name">${escapeHtml(plugin.name)} ${planned ? '<span class="badge planned">planned</span>' : ""}</div>
				<div class="cat">${escapeHtml(plugin.description || plugin.module)}</div>
			`;
			if (!planned) {
				item.addEventListener("click", () => {
					state.selectedPluginId = plugin.id;
					renderPlugins();
				});
			}
			el.pluginList.appendChild(item);
		}
	}
}

function renderSlots () {
	const screen = currentScreen();
	const template = currentTemplate();
	el.slotGrid.innerHTML = "";
	el.addSlot.innerHTML = "";

	if (!screen || !template) {
		el.slotGrid.innerHTML = '<p class="empty">No screen / template</p>';
		return;
	}

	const unslotted = document.createElement("option");
	unslotted.value = "";
	unslotted.textContent = "(no slot / system)";
	el.addSlot.appendChild(unslotted);

	for (const slot of template.slots || []) {
		const opt = document.createElement("option");
		opt.value = slot.id;
		opt.textContent = slot.label;
		el.addSlot.appendChild(opt);

		const card = document.createElement("div");
		card.className = "slot-card";
		card.innerHTML = `<h3>${escapeHtml(slot.label)}</h3>`;

		const blocks = (screen.blocks || []).filter((b) => b.slot === slot.id);
		if (blocks.length === 0) {
			const empty = document.createElement("div");
			empty.className = "empty";
			empty.textContent = "Empty — pick a plugin and Add to slot";
			card.appendChild(empty);
		}

		for (const block of blocks) {
			card.appendChild(renderBlockChip(block));
		}
		el.slotGrid.appendChild(card);
	}

	const systemBlocks = (screen.blocks || []).filter((b) => !b.slot);
	if (systemBlocks.length) {
		const card = document.createElement("div");
		card.className = "slot-card";
		card.innerHTML = "<h3>System / no slot</h3>";
		for (const block of systemBlocks) card.appendChild(renderBlockChip(block));
		el.slotGrid.appendChild(card);
	}
}

function renderBlockChip (block) {
	const plugin = pluginById(block.plugin);
	const chip = document.createElement("div");
	chip.className = `block-chip${state.selectedBlockId === block.id ? " selected" : ""}`;
	const sched = block.schedule?.enabled ? " · scheduled" : "";
	chip.innerHTML = `
		<div class="title">${escapeHtml(plugin?.name || block.plugin)}</div>
		<div class="sub">${escapeHtml(block.header || block.id)}${sched}</div>
	`;
	chip.addEventListener("click", (e) => {
		e.stopPropagation();
		state.selectedBlockId = block.id;
		renderBlockEditor();
		renderSlots();
	});
	return chip;
}

function renderBlockEditor () {
	const screen = currentScreen();
	const block = (screen?.blocks || []).find((b) => b.id === state.selectedBlockId);
	if (!block) {
		el.blockEditor.hidden = true;
		return;
	}
	el.blockEditor.hidden = false;
	el.blockHeader.value = block.header || "";
	el.blockConfig.value = JSON.stringify(block.config || {}, null, 2);
	fillScheduleFields(block.schedule, el.blockSchedEnabled, el.blockSchedDays, el.blockSchedStart, el.blockSchedEnd, null);
}

function renderLoops () {
	const loops = state.layout.loops || [];
	el.loopSelect.innerHTML = loops.map((l) => `<option value="${escapeAttr(l.id)}">${escapeHtml(l.name || l.id)}</option>`).join("");
	if (!loops.length) {
		el.loopSelect.innerHTML = '<option value="">No loops</option>';
		el.loopEnabled.checked = false;
		el.loopItems.textContent = "Add loops in layout JSON later, or use sample.";
		return;
	}
	const selected = loops.find((l) => l.id === el.loopSelect.value) || loops[0];
	el.loopSelect.value = selected.id;
	el.loopEnabled.checked = !!selected.enabled;
	el.loopItems.textContent = (selected.items || [])
		.map((i) => `${i.screenId} (${i.durationSec}s)`)
		.join(" → ");
}

function renderAll () {
	renderScreens();
	renderTemplates();
	syncScreenFieldsFromState();
	renderSlots();
	renderPlugins();
	renderBlockEditor();
	renderLoops();
}

function escapeHtml (str) {
	return String(str ?? "")
		.replaceAll("&", "&amp;")
		.replaceAll("<", "&lt;")
		.replaceAll(">", "&gt;")
		.replaceAll('"', "&quot;");
}

function escapeAttr (str) {
	return escapeHtml(str).replaceAll("'", "&#39;");
}

async function loadAll () {
	setStatus("Loading…");
	const [layoutDoc, templates, catalog] = await Promise.all([
		api("/api/layout"),
		api("/api/templates"),
		api("/api/plugins")
	]);
	state.layout = layoutDoc;
	state.templates = templates;
	state.plugins = catalog.plugins || [];
	state.selectedScreenId = layoutDoc.activeScreenId || layoutDoc.screens?.[0]?.id || null;
	renderAll();
	setStatus("Ready", "ok");
}

async function saveLayout (apply) {
	commitScreenFields();
	setStatus(apply ? "Applying…" : "Saving…");
	try {
		if (apply) {
			const result = await api("/api/layout/apply", { method: "POST", body: JSON.stringify(state.layout) });
			state.layout = await api("/api/layout");
			renderAll();
			setStatus(`Applied screen "${result.screenId}" (${result.moduleCount} modules). Mirror reloading…`, "ok");
		} else {
			state.layout = await api("/api/layout", { method: "PUT", body: JSON.stringify(state.layout) });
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
		schedule: null,
		blocks: [{ id: uid("alert"), plugin: "alert", slot: null, config: {}, schedule: null }]
	});
	state.selectedScreenId = id;
	renderAll();
});

document.getElementById("btn-activate-screen").addEventListener("click", async () => {
	commitScreenFields();
	try {
		await api("/api/layout", { method: "PUT", body: JSON.stringify(state.layout) });
		await api("/api/layout/active-screen", {
			method: "POST",
			body: JSON.stringify({ screenId: state.selectedScreenId })
		});
		state.layout = await api("/api/layout");
		renderAll();
		setStatus(`Active screen → ${state.selectedScreenId}`, "ok");
	} catch (err) {
		setStatus(err.message, "err");
	}
});

el.templateSelect.addEventListener("change", () => {
	const screen = currentScreen();
	if (screen) screen.templateId = el.templateSelect.value;
	renderSlots();
});

document.getElementById("btn-add-plugin").addEventListener("click", () => {
	const screen = currentScreen();
	if (!screen || !state.selectedPluginId) {
		setStatus("Select a plugin first", "err");
		return;
	}
	const plugin = pluginById(state.selectedPluginId);
	if (!plugin || plugin.status === "planned") return;

	const config = {};
	for (const field of plugin.configSchema || []) {
		if (field.default !== undefined) config[field.key] = field.default;
	}

	const block = {
		id: uid(plugin.id),
		plugin: plugin.id,
		slot: el.addSlot.value || null,
		header: "",
		config,
		schedule: null
	};
	screen.blocks = screen.blocks || [];
	screen.blocks.push(block);
	state.selectedBlockId = block.id;
	renderSlots();
	renderBlockEditor();
	setStatus(`Added ${plugin.name}`, "ok");
});

document.getElementById("btn-save-block").addEventListener("click", () => {
	const screen = currentScreen();
	const block = (screen?.blocks || []).find((b) => b.id === state.selectedBlockId);
	if (!block) return;
	try {
		block.header = el.blockHeader.value;
		block.config = JSON.parse(el.blockConfig.value || "{}");
		block.schedule = scheduleFromFields(
			el.blockSchedEnabled,
			el.blockSchedDays,
			el.blockSchedStart,
			el.blockSchedEnd,
			null
		);
		renderSlots();
		setStatus("Block updated", "ok");
	} catch (err) {
		setStatus(`Config JSON: ${err.message}`, "err");
	}
});

document.getElementById("btn-delete-block").addEventListener("click", () => {
	const screen = currentScreen();
	if (!screen) return;
	screen.blocks = (screen.blocks || []).filter((b) => b.id !== state.selectedBlockId);
	state.selectedBlockId = null;
	renderSlots();
	renderBlockEditor();
	setStatus("Block removed", "ok");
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

async function renderMedia () {
	const list = document.getElementById("media-list");
	if (!list) return;
	try {
		const data = await api("/api/media");
		list.innerHTML = "";
		for (const item of data.items || []) {
			const row = document.createElement("div");
			row.className = "plugin-item";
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
			list.innerHTML = '<div class="empty">No uploads yet</div>';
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

loadAll()
	.then(() => renderMedia())
	.catch((err) => setStatus(err.message, "err"));
