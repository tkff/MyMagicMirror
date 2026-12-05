/**
 * Build / read admin config forms from adminSchema field descriptors.
 * No raw JSON editors — text, number, range/slider, checkbox, select, color, list, object, hidden values.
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
	 * Absolute URL for a same-origin or absolute image path.
	 * @param {string} url
	 * @returns {string}
	 */
	function absoluteMediaUrl (url) {
		const value = String(url || "");
		if (!value) return "";
		if ((/^https?:\/\//i).test(value)) return value;
		if (value.startsWith("/")) return `${window.location.origin}${value}`;
		return value;
	}

	/**
	 * Filename for downloading a picker item.
	 * @param {object} item
	 * @returns {string}
	 */
	function downloadNameForItem (item) {
		const label = String(item?.label || item?.source || "background").trim();
		const base = label.split(/[\\/]/).pop() || "background";
		if ((/\.(?:a?png|avif|gif|jpe?g|jfif|webp|bmp|svg)$/i).test(base)) return base;
		return `${base.replaceAll(/[^\w.-]+/g, "_") || "background"}.jpg`;
	}

	/**
	 * Build an image-source picker (thumbnails + drag/drop upload/download + optional custom path).
	 * @param {object} field
	 * @param {unknown} current
	 * @param {string} id
	 * @param {string} labelText
	 * @param {HTMLElement} wrap
	 * @returns {HTMLElement}
	 */
	function renderImageSourceField (field, current, id, labelText, wrap) {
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

		const picker = document.createElement("div");
		picker.className = "cfg-image-source";

		const grid = document.createElement("div");
		grid.className = "cfg-image-grid";
		grid.setAttribute("role", "group");
		grid.setAttribute("aria-label", labelText);
		picker.appendChild(grid);

		const status = document.createElement("p");
		status.className = "hint cfg-image-status";
		status.textContent = "Loading pictures…";
		picker.appendChild(status);

		const customRow = document.createElement("div");
		customRow.className = "cfg-image-custom";
		customRow.hidden = true;
		const customLabel = document.createElement("label");
		customLabel.setAttribute("for", id);
		customLabel.textContent = "Custom path / URL";
		const input = document.createElement("input");
		input.type = "text";
		input.id = id;
		input.className = "cfg-image-source-input";
		input.value = current ?? field.default ?? "";
		if (field.placeholder) input.placeholder = field.placeholder;
		customRow.appendChild(customLabel);
		customRow.appendChild(input);
		picker.appendChild(customRow);

		const dropzone = document.createElement("div");
		dropzone.className = "cfg-image-dropzone";
		dropzone.tabIndex = 0;
		dropzone.setAttribute("role", "button");
		dropzone.setAttribute(
			"aria-label",
			"Drop an image to upload, or press Enter to choose a file"
		);
		dropzone.innerHTML = "<span class=\"cfg-image-dropzone-label\">Drop an image here to upload, or click to choose a file</span>";

		const fileInput = document.createElement("input");
		fileInput.type = "file";
		fileInput.accept = "image/*";
		fileInput.className = "cfg-image-file";
		fileInput.hidden = true;

		const actions = document.createElement("div");
		actions.className = "cfg-image-actions";
		const downloadBtn = document.createElement("button");
		downloadBtn.type = "button";
		downloadBtn.className = "cfg-image-download-btn";
		downloadBtn.textContent = "Download selected";
		downloadBtn.disabled = true;
		actions.appendChild(downloadBtn);

		picker.appendChild(dropzone);
		picker.appendChild(fileInput);
		picker.appendChild(actions);

		/** @type {object[]} */
		let catalog = [];
		let customMode = false;

		/**
		 * @param {string} source
		 * @returns {object|null}
		 */
		function findCatalogItem (source) {
			const selected = String(source ?? "");
			return catalog.find((item) => item.source === selected) || null;
		}

		/**
		 * @param {string} source
		 * @returns {string}
		 */
		function downloadUrlForSource (source) {
			const item = findCatalogItem(source);
			if (item?.thumbUrl) return absoluteMediaUrl(item.thumbUrl);
			const value = String(source || "");
			if (value.startsWith("/media/") || value.startsWith("/modules/")) {
				return absoluteMediaUrl(value);
			}
			if ((/^https?:\/\//i).test(value)) return value;
			return "";
		}

		/**
		 * Sync selection chrome and custom-path visibility.
		 * @param {string} source
		 * @param {{forceCustom?: boolean}} [opts]
		 */
		function syncSelection (source, opts = {}) {
			const selected = String(source ?? "");
			const matched = findCatalogItem(selected);
			if (opts.forceCustom) {
				customMode = true;
			} else if (matched) {
				customMode = false;
			} else if (selected) {
				customMode = true;
			}

			customRow.hidden = !customMode;
			for (const btn of grid.querySelectorAll(".cfg-image-pick")) {
				const isCustomBtn = btn.dataset.custom === "1";
				const on = isCustomBtn ? customMode : (!customMode && btn.dataset.source === selected);
				btn.classList.toggle("is-selected", on);
				btn.setAttribute("aria-pressed", on ? "true" : "false");
			}

			const downloadUrl = downloadUrlForSource(selected);
			downloadBtn.disabled = !downloadUrl;
			downloadBtn.dataset.href = downloadUrl || "";
			downloadBtn.dataset.name = matched
				? downloadNameForItem(matched)
				: downloadNameForItem({ label: selected.split(/[\\/]/).pop(), source: selected });
		}

		/**
		 * @param {string} source
		 * @param {{forceCustom?: boolean}} [opts]
		 */
		function setSource (source, opts = {}) {
			input.value = source;
			syncSelection(source, opts);
			input.dispatchEvent(new Event("input", { bubbles: true }));
			input.dispatchEvent(new Event("change", { bubbles: true }));
		}

		/**
		 * @param {object[]} items
		 */
		function fillGrid (items) {
			catalog = items;
			grid.replaceChildren();
			for (const item of items) {
				const btn = document.createElement("button");
				btn.type = "button";
				btn.className = "cfg-image-pick";
				btn.dataset.source = item.source;
				btn.title = item.label || item.source;
				btn.setAttribute("aria-label", item.label || item.source);
				btn.setAttribute("aria-pressed", "false");
				if (item.kind === "folder" || !item.thumbUrl) {
					btn.classList.add("is-folder");
					btn.innerHTML = `<span class="cfg-image-folder-label">${esc(item.label || "Folder")}</span>`;
				} else {
					btn.innerHTML = `<img src="${esc(item.thumbUrl)}" alt="" loading="lazy" draggable="false" /><span class="cfg-image-pick-label">${esc(item.label || "")}</span>`;
					btn.draggable = true;
					btn.addEventListener("dragstart", (ev) => {
						const abs = absoluteMediaUrl(item.thumbUrl);
						const name = downloadNameForItem(item);
						ev.dataTransfer.setData("text/uri-list", abs);
						ev.dataTransfer.setData("text/plain", abs);
						ev.dataTransfer.setData("DownloadURL", `application/octet-stream:${name}:${abs}`);
						ev.dataTransfer.effectAllowed = "copy";
					});
				}
				btn.addEventListener("click", () => setSource(item.source));
				grid.appendChild(btn);
			}

			const customBtn = document.createElement("button");
			customBtn.type = "button";
			customBtn.className = "cfg-image-pick is-folder cfg-image-pick-custom";
			customBtn.dataset.custom = "1";
			customBtn.title = "Enter a custom path or URL";
			customBtn.setAttribute("aria-label", "Custom path or URL");
			customBtn.setAttribute("aria-pressed", "false");
			customBtn.innerHTML = "<span class=\"cfg-image-folder-label\">Custom path / URL</span>";
			customBtn.addEventListener("click", () => {
				customMode = true;
				customRow.hidden = false;
				syncSelection(input.value, { forceCustom: true });
				input.focus();
				input.select();
			});
			grid.appendChild(customBtn);

			syncSelection(input.value);
		}

		/**
		 *
		 */
		async function loadOptions () {
			const url = field.optionsUrl || "/api/layout/background-images";
			try {
				const res = await fetch(url, { headers: { Accept: "application/json" } });
				const data = await res.json().catch(() => ({}));
				if (!res.ok) throw new Error(data.error || res.statusText);
				const items = Array.isArray(data.items) ? data.items : [];
				fillGrid(items);
				status.textContent = items.length
					? "Click a picture, drag one out to download, or drop a file to upload."
					: "No pictures found yet — drop or choose a file to upload.";
			} catch (err) {
				status.textContent = `Could not load pictures: ${err.message}`;
			}
		}

		/**
		 * @param {File} file
		 */
		async function uploadFile (file) {
			if (!file || !String(file.type || "").startsWith("image/")) {
				status.textContent = "Drop or choose an image file.";
				return;
			}
			status.textContent = `Uploading ${file.name}…`;
			dropzone.classList.add("is-busy");
			downloadBtn.disabled = true;
			try {
				const dataUrl = await new Promise((resolve, reject) => {
					const reader = new FileReader();
					reader.onload = () => resolve(reader.result);
					reader.onerror = () => reject(new Error("Could not read file"));
					reader.readAsDataURL(file);
				});
				const res = await fetch("/api/media", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({
						filename: file.name,
						dataBase64: dataUrl,
						mime: file.type
					})
				});
				const saved = await res.json().catch(() => ({}));
				if (!res.ok) throw new Error(saved.error || res.statusText);
				fileInput.value = "";
				await loadOptions();
				setSource(saved.url);
				status.textContent = `Selected upload: ${saved.id}`;
			} catch (err) {
				status.textContent = err.message;
				syncSelection(input.value);
			} finally {
				dropzone.classList.remove("is-busy");
			}
		}

		input.addEventListener("input", () => syncSelection(input.value, { forceCustom: true }));

		dropzone.addEventListener("click", () => fileInput.click());
		dropzone.addEventListener("keydown", (ev) => {
			if (ev.key === "Enter" || ev.key === " ") {
				ev.preventDefault();
				fileInput.click();
			}
		});
		fileInput.addEventListener("change", () => {
			const file = fileInput.files?.[0];
			if (file) uploadFile(file);
		});

		for (const type of ["dragenter", "dragover"]) {
			dropzone.addEventListener(type, (ev) => {
				ev.preventDefault();
				ev.stopPropagation();
				dropzone.classList.add("is-dragover");
				if (ev.dataTransfer) ev.dataTransfer.dropEffect = "copy";
			});
		}
		for (const type of ["dragleave", "dragend"]) {
			dropzone.addEventListener(type, (ev) => {
				ev.preventDefault();
				dropzone.classList.remove("is-dragover");
			});
		}
		dropzone.addEventListener("drop", (ev) => {
			ev.preventDefault();
			ev.stopPropagation();
			dropzone.classList.remove("is-dragover");
			const file = ev.dataTransfer?.files?.[0];
			if (file) uploadFile(file);
		});

		// Also accept drops on the whole picker (grid + status).
		picker.addEventListener("dragover", (ev) => {
			if (![...ev.dataTransfer.types].includes("Files")) return;
			ev.preventDefault();
			dropzone.classList.add("is-dragover");
		});
		picker.addEventListener("dragleave", (ev) => {
			if (!picker.contains(ev.relatedTarget)) dropzone.classList.remove("is-dragover");
		});
		picker.addEventListener("drop", (ev) => {
			if (![...ev.dataTransfer.types].includes("Files")) return;
			ev.preventDefault();
			dropzone.classList.remove("is-dragover");
			const file = ev.dataTransfer?.files?.[0];
			if (file) uploadFile(file);
		});

		downloadBtn.addEventListener("click", () => {
			const href = downloadBtn.dataset.href;
			if (!href) return;
			const a = document.createElement("a");
			a.href = href;
			a.download = downloadBtn.dataset.name || "background.jpg";
			a.rel = "noopener";
			a.target = "_blank";
			document.body.appendChild(a);
			a.click();
			a.remove();
		});

		wrap.appendChild(picker);
		loadOptions();
		return wrap;
	}

	/**
	 * @param {HTMLElement} fromEl
	 * @returns {string}
	 */
	function readApiKeyFromForm (fromEl) {
		const form = fromEl.closest(".config-form") || fromEl.closest("#block-config-form") || document;
		const keyField = form.querySelector(".cfg-field[data-cfg-key=\"apiKey\"] input");
		return keyField?.value?.trim() || "";
	}

	/**
	 * @param {HTMLElement} scope
	 * @param {string} targetKey
	 * @param {string} stopId
	 */
	function writeTargetStopId (scope, targetKey, stopId) {
		const target = scope.querySelector(`.cfg-field[data-cfg-key="${targetKey}"] input`);
		if (target) target.value = stopId;
	}

	/**
	 * Stop name shown in search results. The GTFS id is stored, never displayed.
	 * @param {{ name?: string, code?: string, gtfsId?: string }} stop
	 * @returns {string}
	 */
	function stopChoiceLabel (stop) {
		const name = String(stop?.name || "Stop");
		const code = stop?.code ? String(stop.code) : "";
		if (!code || code === stop?.gtfsId) return name;
		return `${name} (${code})`;
	}

	/**
	 * @param {object} field
	 * @param {unknown} value
	 * @param {string} id
	 * @param {string} labelText
	 * @param {HTMLElement} wrap
	 * @returns {HTMLElement}
	 */
	function renderDigitransitStopSearch (field, value, id, labelText, wrap) {
		const targetKey = field.targetStopIdKey || "stopId";
		wrap.dataset.cfgTargetStopId = targetKey;

		const label = document.createElement("label");
		label.htmlFor = id;
		label.textContent = labelText;
		wrap.appendChild(label);

		const row = document.createElement("div");
		row.className = "cfg-stop-search-row";
		const searchInput = document.createElement("input");
		searchInput.type = "search";
		searchInput.id = id;
		searchInput.className = "cfg-stop-search-input";
		searchInput.placeholder = field.placeholder || "Stop name…";
		searchInput.value = value ?? "";
		const searchBtn = document.createElement("button");
		searchBtn.type = "button";
		searchBtn.className = "cfg-stop-search-btn";
		searchBtn.textContent = "Search";
		row.appendChild(searchInput);
		row.appendChild(searchBtn);
		wrap.appendChild(row);

		const status = document.createElement("div");
		status.className = "cfg-stop-search-status hint";
		wrap.appendChild(status);

		const results = document.createElement("ul");
		results.className = "cfg-stop-search-results";
		wrap.appendChild(results);

		searchBtn.addEventListener("click", async () => {
			const query = searchInput.value.trim();
			if (!query) {
				status.textContent = "Enter a stop name.";
				return;
			}
			status.textContent = "Searching…";
			results.replaceChildren();
			try {
				const apiKey = readApiKeyFromForm(wrap);
				const res = await fetch("/api/digitransit/stops/search", {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ query, apiKey })
				});
				const data = await res.json();
				if (!res.ok) {
					status.textContent = data.error || "Search failed";
					return;
				}
				const stops = data.stops || [];
				if (!stops.length) {
					status.textContent = "No stops found.";
					return;
				}
				status.textContent = `${stops.length} result(s) — pick one:`;
				for (const stop of stops) {
					const li = document.createElement("li");
					const btn = document.createElement("button");
					btn.type = "button";
					btn.className = "cfg-stop-search-pick";
					const label = stopChoiceLabel(stop);
					btn.textContent = label;
					btn.addEventListener("click", () => {
						const objectScope = wrap.closest(".cfg-object-fields")?.parentElement || wrap.parentElement;
						writeTargetStopId(objectScope || wrap, targetKey, stop.gtfsId);
						searchInput.value = stop.name || "";
						status.textContent = `Selected ${label}`;
						results.replaceChildren();
					});
					li.appendChild(btn);
					results.appendChild(li);
				}
			} catch (err) {
				status.textContent = err.message || "Search failed";
			}
		});

		if (field.help) {
			const hint = document.createElement("p");
			hint.className = "hint";
			hint.textContent = field.help;
			wrap.appendChild(hint);
		}
		return wrap;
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

		if (field.type === "imageSource") {
			return renderImageSourceField(field, current, id, labelText, wrap);
		}

		if (field.type === "digitransitStopSearch") {
			return renderDigitransitStopSearch(field, current, id, labelText, wrap);
		}

		if (field.type === "hidden") {
			// Do not set the hidden attribute: readConfigForm skips those fields.
			wrap.classList.add("cfg-hidden-value");
			const input = document.createElement("input");
			input.type = "hidden";
			input.id = id;
			input.value = current ?? "";
			wrap.appendChild(input);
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
			const knownKeys = new Set((field.fields || []).map((child) => child.key));
			const extra = Object.fromEntries(Object.entries(obj).filter(([key]) => !knownKeys.has(key)));
			if (Object.keys(extra).length) wrap.dataset.cfgExtra = JSON.stringify(extra);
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
			wrap.dataset.cfgOptionValues = JSON.stringify(opts.map((opt) => (opt && typeof opt === "object" ? opt.value : opt)));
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
	 * Selected option value, keeping boolean/number option values typed.
	 * @param {HTMLElement} wrap
	 * @returns {unknown}
	 */
	function readSelectValue (wrap) {
		const select = wrap.querySelector("select");
		if (!select) return "";
		let values = null;
		try {
			values = JSON.parse(wrap.dataset.cfgOptionValues || "null");
		} catch {
			values = null;
		}
		if (Array.isArray(values) && select.selectedIndex >= 0 && select.selectedIndex < values.length) {
			const typed = values[select.selectedIndex];
			if (typeof typed === "boolean" || typeof typed === "number") return typed;
		}
		return select.value ?? "";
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
			let out = {};
			try {
				out = { ...JSON.parse(wrap.dataset.cfgExtra || "{}") };
			} catch {
				out = {};
			}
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
		if (type === "select") return readSelectValue(wrap);
		if (type === "text") return wrap.querySelector("textarea")?.value ?? "";
		if (type === "password") return wrap.querySelector("input")?.value ?? "";
		if (type === "imageSource") {
			return wrap.querySelector(".cfg-image-source-input")?.value ?? "";
		}
		if (type === "digitransitStopSearch") {
			return wrap.querySelector(".cfg-stop-search-input")?.value ?? "";
		}
		if (type === "hidden") return wrap.querySelector("input")?.value ?? "";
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
