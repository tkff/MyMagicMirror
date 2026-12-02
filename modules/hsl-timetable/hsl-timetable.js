Module.register("hsl-timetable", {
	defaults: {
		stops: [],
		busCount: 5,
		updateInterval: 50 * 1000,
		initialLoadDelay: 0,
		retryDelay: 2500,
		animationSpeed: 1000,
		apiKey: "",
		locale: "fi",
		timetableClass: "hsl-timetable"
	},

	getScripts () {
		return ["moment.js"];
	},

	getTranslations () {
		return {
			en: "translations/en.json",
			fi: "translations/fi.json",
			sv: "translations/sv.json"
		};
	},

	getStyles () {
		return ["hsl-timetable.css"];
	},

	start () {
		this.loaded = false;
		this.error = null;
		this.tables = [];
		this.scheduleUpdate(this.config.initialLoadDelay);
	},

	scheduleUpdate (delay) {
		const wait = typeof delay === "number" && delay >= 0 ? delay : this.config.updateInterval;
		clearTimeout(this.updateTimer);
		this.updateTimer = setTimeout(() => this.fetchData(), wait);
	},

	fetchData () {
		this.sendSocketNotification("HSL_TIMETABLE_FETCH", {
			identifier: this.identifier,
			apiKey: this.config.apiKey,
			stops: this.config.stops,
			busCount: this.config.busCount,
			locale: this.config.locale
		});
	},

	socketNotificationReceived (notification, payload) {
		if (payload?.identifier && payload.identifier !== this.identifier) return;
		if (notification !== "HSL_TIMETABLE_RESULT") return;

		if (payload.error) {
			this.error = payload.error;
			this.loaded = true;
			this.updateDom(this.config.animationSpeed);
			this.scheduleUpdate(this.config.retryDelay);
			return;
		}

		this.error = null;
		this.tables = payload.tables || [];
		this.loaded = true;
		this.updateDom(this.config.animationSpeed);
		this.scheduleUpdate(this.config.updateInterval);
	},

	getDom () {
		const wrapper = document.createElement("div");
		wrapper.className = "hsl-timetable-wrap";

		if (!this.config.stops?.length) {
			wrapper.innerHTML = `${this.translate("SETSTOPS")}${this.name}.`;
			wrapper.className = "dimmed light small";
			return wrapper;
		}

		if (this.error) {
			wrapper.textContent = this.error;
			wrapper.className = "dimmed light small";
			return wrapper;
		}

		if (!this.loaded) {
			wrapper.textContent = this.translate("LOADING");
			wrapper.className = "dimmed light small";
			return wrapper;
		}

		const panel = document.createElement("div");
		panel.className = `light small ${this.config.timetableClass}`;

		if (!this.tables.length) {
			panel.textContent = this.translate("NODATA");
		} else {
			for (const table of this.tables) {
				panel.appendChild(this.buildTable(table));
			}
		}

		wrapper.appendChild(panel);
		return wrapper;
	},

	buildTable (data) {
		const table = document.createElement("table");
		const head = document.createElement("tr");
		const th = document.createElement("th");
		th.colSpan = 2;
		th.textContent = data.name || data.stopId;
		head.appendChild(th);
		table.appendChild(head);

		for (const row of data.rows || []) {
			const tr = document.createElement("tr");
			const line = document.createElement("td");
			line.className = "line";
			line.textContent = row.line;
			const time = document.createElement("td");
			time.className = "departure";
			const label = row.info ? `${row.until} (${row.time}) — ${row.info}` : `${row.until} (${row.time})`;
			time.textContent = label;
			tr.appendChild(line);
			tr.appendChild(time);
			table.appendChild(tr);
		}

		if (!(data.rows || []).length) {
			const tr = document.createElement("tr");
			const td = document.createElement("td");
			td.colSpan = 2;
			td.textContent = this.translate("NODATA");
			tr.appendChild(td);
			table.appendChild(tr);
		}

		return table;
	}
});
