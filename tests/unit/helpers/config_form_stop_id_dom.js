/**
 * DOM check for hidden stop ids. Run with Node (not Jest): this repo's Jest
 * cannot load jsdom's ESM dependency, while Node can.
 */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { JSDOM } = require("jsdom");
const { enrichPlugin } = require("../../../js/layout/admin-schema");

const ROOT = path.join(__dirname, "../../..");
const catalog = JSON.parse(fs.readFileSync(path.join(ROOT, "modules/plugin-catalog.json"), "utf8"));

/**
 * Load the admin config form script in a DOM.
 * @returns {Promise<import("jsdom").JSDOM>} DOM with ConfigForm installed
 */
function loadConfigForm () {
	return new Promise((resolve, reject) => {
		const src = path.join(ROOT, "admin/js/config-form.js");
		const dom = new JSDOM(
			`<!doctype html><html><body><script src="file://${src}"></script></body></html>`,
			{ runScripts: "dangerously", resources: "usable", url: "http://localhost/" }
		);
		dom.window.addEventListener("load", () => resolve(dom));
		dom.window.addEventListener("error", (err) => reject(err.error || err));
	});
}

/**
 * Text a person can read in the form. Hidden input values are not included.
 * @param {HTMLElement} container Form root
 * @returns {string} Visible text
 */
function visibleText (container) {
	return container.textContent || "";
}

/**
 * Build one module's admin form from the enriched schema.
 * @param {import("jsdom").JSDOM} dom DOM with ConfigForm
 * @param {string} pluginId Catalog plugin id
 * @param {object} values Current block config
 * @returns {HTMLElement} Form root
 */
function build (dom, pluginId, values) {
	const plugin = enrichPlugin(catalog.plugins.find((entry) => entry.id === pluginId));
	const container = dom.window.document.createElement("div");
	dom.window.document.body.appendChild(container);
	dom.window.ConfigForm.buildConfigForm(container, plugin.adminSchema, values);
	return container;
}

/**
 * Click Search and wait until result buttons are in the form.
 * @param {import("jsdom").JSDOM} dom DOM whose fetch is stubbed
 * @param {HTMLElement} container Form root
 * @param {object[]} stops Search results
 * @returns {Promise<HTMLButtonElement>} First result button
 */
async function search (dom, container, stops) {
	dom.window.fetch = async () => ({
		ok: true,
		json: async () => ({ stops })
	});
	container.querySelector(".cfg-stop-search-input").value = stops[0].name;
	container.querySelector(".cfg-stop-search-btn").click();
	await new Promise((resolve) => {
		setImmediate(resolve);
	});
	const pick = container.querySelector(".cfg-stop-search-pick");
	assert.ok(pick, "expected a stop result button");
	return pick;
}

/**
 * @returns {Promise<void>}
 */
async function main () {
	global.root_path = ROOT;
	const dom = await loadConfigForm();
	assert.equal(typeof dom.window.ConfigForm.readConfigForm, "function");

	const stopsForm = build(dom, "hsl-stops", {
		apiKey: "",
		stopSearch: "Kamppi",
		stopId: "HSL:1040144",
		testMode: false
	});
	assert.equal(visibleText(stopsForm).includes("Stop GTFS ID"), false);
	assert.equal(visibleText(stopsForm).includes("HSL:1040144"), false);
	assert.equal(visibleText(stopsForm).includes("GTFS"), false);

	const hidden = stopsForm.querySelector(".cfg-field[data-cfg-key=\"stopId\"]");
	assert.equal(hidden.classList.contains("cfg-hidden-value"), true);
	assert.equal(hidden.hidden, false);
	assert.equal(hidden.querySelector("input").type, "hidden");
	assert.equal(hidden.querySelector("input").value, "HSL:1040144");
	assert.equal(dom.window.ConfigForm.readConfigForm(stopsForm).stopId, "HSL:1040144");

	const pickedId = "HSL:9990001";
	const pick = await search(dom, stopsForm, [{ name: "Kamppi", code: "H001", gtfsId: pickedId }]);
	assert.equal(pick.textContent, "Kamppi (H001)");
	assert.equal(pick.textContent.includes(pickedId), false);
	pick.click();

	const savedStops = dom.window.ConfigForm.readConfigForm(stopsForm);
	assert.equal(visibleText(stopsForm).includes(pickedId), false);
	assert.equal(visibleText(stopsForm).includes("Selected Kamppi (H001)"), true);
	assert.equal(savedStops.stopId, pickedId);
	assert.equal(savedStops.stopSearch, "Kamppi");
	stopsForm.remove();

	const timetable = build(dom, "hsl-timetable", {
		stops: [{ stopSearch: "Asema", stopId: "HSL:1173434", displayName: "", minutesFrom: 0 }]
	});
	assert.equal(visibleText(timetable).includes("Stop GTFS ID"), false);
	assert.equal(visibleText(timetable).includes("HSL:1173434"), false);
	assert.equal(visibleText(timetable).includes("GTFS"), false);
	const rowInput = timetable.querySelector(".cfg-field[data-cfg-key=\"stopId\"] input");
	assert.equal(rowInput.type, "hidden");
	assert.equal(rowInput.value, "HSL:1173434");
	assert.equal(dom.window.ConfigForm.readConfigForm(timetable).stops[0].stopId, "HSL:1173434");

	const rowId = "HSL:2222225";
	const rowPick = await search(dom, timetable, [{ name: "Rautatientori", code: "12", gtfsId: rowId }]);
	assert.equal(rowPick.textContent, "Rautatientori (12)");
	rowPick.click();
	const savedRows = dom.window.ConfigForm.readConfigForm(timetable);
	assert.equal(savedRows.stops[0].stopId, rowId);
	assert.equal(savedRows.stops[0].stopSearch, "Rautatientori");
	assert.equal(visibleText(timetable).includes(rowId), false);
}

main().catch((err) => {
	console.error(err);
	process.exitCode = 1;
});
