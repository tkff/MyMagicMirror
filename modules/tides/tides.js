Module.register("tides", {
	defaults: {
		stationId: "9414290", // e.g. San Francisco
		updateInterval: 60 * 60 * 1000,
		maxEntries: 6
	},
	start () {
		this.entries = [];
		this.error = null;
		this.refresh();
		this.timer = setInterval(() => this.refresh(), this.config.updateInterval);
	},
	getScripts () {
		return ["moment.js"];
	},
	getStyles () {
		return ["tides.css"];
	},
	refresh () {
		this.sendSocketNotification("TIDES_FETCH", {
			identifier: this.identifier,
			stationId: this.config.stationId,
			maxEntries: this.config.maxEntries
		});
	},
	socketNotificationReceived (notification, payload) {
		if (payload?.identifier && payload.identifier !== this.identifier) return;
		if (notification === "TIDES_RESULT") {
			this.entries = payload.entries || [];
			this.error = null;
			this.updateDom(200);
		}
		if (notification === "TIDES_ERROR") {
			this.error = payload.message;
			this.updateDom(200);
		}
	},
	getDom () {
		const wrap = document.createElement("div");
		wrap.className = "tides";
		if (this.error) {
			wrap.textContent = this.error;
			return wrap;
		}
		if (!this.entries.length) {
			wrap.textContent = "…";
			return wrap;
		}
		for (const e of this.entries) {
			const row = document.createElement("div");
			row.className = `tide-row ${e.type}`;
			row.innerHTML = `<span class="type">${e.type}</span><span class="time">${e.time}</span><span class="hgt">${e.height} ft</span>`;
			wrap.appendChild(row);
		}
		return wrap;
	}
});
