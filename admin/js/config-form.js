/**
 * Build / read admin config forms from adminSchema field descriptors.
 * No raw JSON editors — text, number, range/slider, checkbox, select, color, list, object.
 * @param global
 */
(function (global) {

	/**
	 * @param {string} type
	 * @returns {boolean}
	 */
	function isNumericType (type) {
		return type === "number" || type === "range" || type === "slider";
	}

	/**
	 * @param {unknown} value
	 * @param {unknown} step
	 * @returns {string}
	 */
	function formatRangeValue (value, step) {
		const num = Number(value);
		if (!Number.isFinite(num)) return "";
		const stepNum = Number(step);
		if (!Number.isFinite(stepNum) || stepNum <= 0) return String(num);
		const decimals = String(stepNum).includes(".")
			? String(stepNum).split(".")[1].length
			: 0;
		return num.toFixed(decimals);
	}

	/**
	 * @param {string} str
	 * @returns {string}
	 */
	function esc (str) {
		return String(str ?? "")
			.replaceAll("&", "&amp;")
			.replaceAll("<", "&lt;")
			.replaceAll(">", "&gt;")
			.replaceAll("\"", "&quot;");
	}

	/**
	 * @param {string} key
	 * @returns {string}
	 */
	function labelOf (key) {
		return String(key)
			.replaceAll(/([a-z])([A-Z])/g, "$1 $2")
			.replaceAll(/[_-]+/g, " ")
			.replace(/^\w/, (c) => c.toUpperCase());
	}

	/**
	 * @param {object|null|undefined} showIf
	 * @param {(key: string) => unknown} getValue
	 * @returns {boolean}
	 */
	function matchesShowIf (showIf, getValue) {
		if (!showIf || typeof showIf !== "object" || Array.isArray(showIf)) return true;
		return Object.entries(showIf).every(([key, allowed]) => {
			const list = Array.isArray(allowed) ? allowed : [allowed];
			const val = getValue(key);
			return list.map(String).includes(String(val ?? ""));
		});
	}

	/**
	 * @param {HTMLElement} fieldEl
	 * @returns {HTMLElement|null}
	 */
	function fieldScope (fieldEl) {
		return fieldEl.parentElement;
	}

	/**
	 * @param {HTMLElement} scope
	 * @param {string} key
	 * @returns {unknown}
	 */
	function readScopeValue (scope, key) {
		if (!scope) return undefined;
		const el = [...scope.children].find((child) => child.classList?.contains("cfg-field") && child.dataset.cfgKey === key);
		return el ? readField(el) : undefined;
	}

	/**
	 * Show/hide fields that declare showIf against sibling values in the same scope.
	 * @param {HTMLElement} container
	 */
	function applyShowIf (container) {
		const fields = container.querySelectorAll(".cfg-field[data-cfg-show-if]");
		for (const fieldEl of fields) {
			let showIf;
			try {
				showIf = JSON.parse(fieldEl.dataset.cfgShowIf || "null");
			} catch {
				showIf = null;
			}
			const scope = fieldScope(fieldEl);
			const visible = matchesShowIf(showIf, (key) => readScopeValue(scope, key));
			fieldEl.hidden = !visible;
			fieldEl.classList.toggle("is-hidden", !visible);
		}
	}

	/**
	 * @param {object} field
	 * @param {unknown} value
	 * @param {string} path
	 * @returns {HTMLElement}
	 */
	function renderField (field, value, path) {
		const wrap = document.createElement("div");
		wrap.className = "field cfg-field";
		wrap.dataset.cfgPath = path;
		wrap.dataset.cfgType = field.type || "string";
		if (field.key) wrap.dataset.cfgKey = field.key;
		if (field.showIf && typeof field.showIf === "object") {
			wrap.dataset.cfgShowIf = JSON.stringify(field.showIf);
		}

		const id = `cfg-${path.replaceAll(/[^a-zA-Z0-9_-]/g, "_")}`;
		const labelText = field.label || labelOf(field.key || path);
		const current = value === undefined || value === null ? field.default : value;

		if (field.type === "boolean") {
			wrap.innerHTML = `<label class="cfg-check"><input type="checkbox" id="${esc(id)}" ${current ? "checked" : ""} /> ${esc(labelText)}</label>`;
			return wrap;
		}

		if (field.type === "list") {
			const title = document.createElement("div");
			title.className = "cfg-list-head";
			title.innerHTML = `<span>${esc(labelText)}</span>`;
			const addBtn = document.createElement("button");
			addBtn.type = "button";
			addBtn.className = "cfg-add-row";
			addBtn.textContent = "Add";
			title.appendChild(addBtn);
			wrap.appendChild(title);

			const rows = document.createElement("div");
			rows.className = "cfg-list-rows";
			wrap.appendChild(rows);

			const items = Array.isArray(current) ? current : [];
			const itemField = field.item || { type: "string" };

			/**
			 * @param {unknown} itemValue
			 * @param {number} index
			 */
			function addRow (itemValue, index) {
				const row = document.createElement("div");
				row.className = "cfg-list-row";
				row.dataset.cfgIndex = String(index);
				const body = renderField(
					itemField.type === "object"
						? { ...itemField, label: `Item ${index + 1}` }
						: { ...itemField, key: "value", label: `Item ${index + 1}` },
					itemValue,
					`${path}.${index}`
				);
				const remove = document.createElement("button");
				remove.type = "button";
				remove.className = "cfg-remove-row danger";
				remove.textContent = "Remove";
				remove.addEventListener("click", () => {
					row.remove();
					[...rows.children].forEach((child, i) => {
						child.dataset.cfgIndex = String(i);
					});
				});
				row.appendChild(body);
				row.appendChild(remove);
				rows.appendChild(row);
			}

			items.forEach((item, i) => addRow(item, i));
			addBtn.addEventListener("click", () => {
				const blank = itemField.type === "object"
					? Object.fromEntries((itemField.fields || []).map((f) => [f.key, f.default ?? (f.type === "boolean" ? false : isNumericType(f.type) ? 0 : "")]))
					: itemField.default ?? (isNumericType(itemField.type) ? 0 : "");
				addRow(blank, rows.children.length);
			});
			return wrap;
		}

		if (field.type === "object") {
			const title = document.createElement("div");
			title.className = "cfg-object-head";
			title.textContent = labelText;
			wrap.appendChild(title);
			const nested = document.createElement("div");
			nested.className = "cfg-object-fields";
			const obj = current && typeof current === "object" && !Array.isArray(current) ? current : (field.default || {});
			for (const child of field.fields || []) {
				nested.appendChild(renderField(child, obj[child.key], `${path}.${child.key}`));
			}
			wrap.appendChild(nested);
			return wrap;
		}

		const label = document.createElement("label");
		label.setAttribute("for", id);
		label.textContent = labelText;
		wrap.appendChild(label);

		if (field.help) {
			const help = document.createElement("p");
			help.className = "hint";
			help.textContent = field.help;
			wrap.appendChild(help);
		}

		let input;
		if (field.type === "select") {
			input = document.createElement("select");
			input.id = id;
			const opts = field.options || [];
			for (const opt of opts) {
				const o = document.createElement("option");
				o.value = typeof opt === "object" ? opt.value : opt;
				o.textContent = typeof opt === "object" ? (opt.label ?? opt.value) : String(opt);
				if (String(o.value) === String(current ?? "")) o.selected = true;
				input.appendChild(o);
			}
		} else if (field.type === "number") {
			input = document.createElement("input");
			input.type = "number";
			input.id = id;
			if (field.min !== null && field.min !== undefined) input.min = field.min;
			if (field.max !== null && field.max !== undefined) input.max = field.max;
			if (field.step !== null && field.step !== undefined) input.step = field.step;
			else input.step = "any";
			input.value = current ?? "";
		} else if (field.type === "range" || field.type === "slider") {
			const row = document.createElement("div");
			row.className = "cfg-range";
			input = document.createElement("input");
			input.type = "range";
			input.id = id;
			input.className = "cfg-range-input";
			input.min = field.min !== null && field.min !== undefined ? field.min : 0;
			input.max = field.max !== null && field.max !== undefined ? field.max : 1;
			input.step = field.step !== null && field.step !== undefined ? field.step : 0.05;
			const initial = current ?? field.default ?? input.min;
			input.value = initial;
			const valueOut = document.createElement("output");
			valueOut.className = "cfg-range-value";
			valueOut.htmlFor = id;
			valueOut.textContent = formatRangeValue(input.value, input.step);
			input.addEventListener("input", () => {
				valueOut.textContent = formatRangeValue(input.value, input.step);
			});
			row.appendChild(input);
			row.appendChild(valueOut);
			wrap.appendChild(row);
			return wrap;
		} else if (field.type === "color") {
			input = document.createElement("input");
			input.type = "color";
			input.id = id;
			const hex = typeof current === "string" && (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i).test(current)
				? (current.length === 4
					? `#${current[1]}${current[1]}${current[2]}${current[2]}${current[3]}${current[3]}`
					: current)
				: "#ffffff";
			input.value = hex;
		} else if (field.type === "password") {
			input = document.createElement("input");
			input.type = "password";
			input.id = id;
			input.autocomplete = "off";
			input.value = current ?? "";
		} else if (field.type === "text") {
			input = document.createElement("textarea");
			input.id = id;
			input.rows = 4;
			input.value = current ?? "";
		} else {
			input = document.createElement("input");
			input.type = "text";
			input.id = id;
			input.value = current ?? "";
		}
		if (field.placeholder) input.placeholder = field.placeholder;
		wrap.appendChild(input);
		return wrap;
	}

	/**
	 * @param {HTMLElement} wrap
	 * @returns {unknown}
	 */
	function readField (wrap) {
		const type = wrap.dataset.cfgType;
		if (type === "boolean") {
			return !!wrap.querySelector("input[type=checkbox]")?.checked;
		}
		if (type === "list") {
			return [...wrap.querySelectorAll(":scope > .cfg-list-rows > .cfg-list-row")].map((row) => {
				const body = row.querySelector(":scope > .cfg-field");
				return body ? readField(body) : null;
			});
		}
		if (type === "object") {
			const out = {};
			for (const child of wrap.querySelectorAll(":scope > .cfg-object-fields > .cfg-field")) {
				const key = child.dataset.cfgKey;
				if (!key || child.hidden) continue;
				out[key] = readField(child);
			}
			return out;
		}
		if (isNumericType(type)) {
			const raw = wrap.querySelector("input")?.value;
			if (raw === "" || raw === null || raw === undefined) return null;
			const num = Number(raw);
			return Number.isFinite(num) ? num : null;
		}
		if (type === "color") return wrap.querySelector("input")?.value || "#ffffff";
		if (type === "select") return wrap.querySelector("select")?.value ?? "";
		if (type === "text") return wrap.querySelector("textarea")?.value ?? "";
		if (type === "password") return wrap.querySelector("input")?.value ?? "";
		return wrap.querySelector("input")?.value ?? "";
	}

	/**
	 * @param {HTMLElement} container
	 * @param {object[]} fields
	 * @param {object} values
	 */
	function buildConfigForm (container, fields, values) {
		container.replaceChildren();
		container.classList.add("config-form");
		const list = Array.isArray(fields) ? fields : [];
		const vals = values && typeof values === "object" ? values : {};

		if (!list.length) {
			const empty = document.createElement("p");
			empty.className = "hint";
			empty.textContent = "This module has no configurable options.";
			container.appendChild(empty);
			return;
		}

		for (const field of list) {
			container.appendChild(renderField(field, vals[field.key], field.key));
		}

		// Values present in config but not in schema (still editable as text)
		const known = new Set(list.map((f) => f.key));
		for (const [key, value] of Object.entries(vals)) {
			if (known.has(key)) continue;
			if (value && typeof value === "object") continue;
			container.appendChild(renderField(
				{ key, label: labelOf(key), type: typeof value === "number" ? "number" : typeof value === "boolean" ? "boolean" : "string", default: value },
				value,
				key
			));
		}

		applyShowIf(container);
		if (!container.dataset.cfgShowIfBound) {
			container.dataset.cfgShowIfBound = "1";
			container.addEventListener("change", () => applyShowIf(container));
			container.addEventListener("input", () => applyShowIf(container));
		}
	}

	/**
	 * @param {HTMLElement} container
	 * @returns {object}
	 */
	function readConfigForm (container) {
		const out = {};
		for (const child of container.querySelectorAll(":scope > .cfg-field")) {
			const key = child.dataset.cfgKey;
			if (!key || child.hidden) continue;
			out[key] = readField(child);
		}
		return out;
	}

	global.ConfigForm = { buildConfigForm, readConfigForm, renderField, readField, applyShowIf, matchesShowIf };
}(window));
