Module.register("weatheralerts", {
	defaults: {
		lat: 60.17,
		lon: 24.94,
		updateInterval: 15 * 60 * 1000,
		maxAlerts: 3
	},
	start () {
		this.alerts = [];
		this.error = null;
		this.refresh();
		this.timer = setInterval(() => this.refresh(), this.config.updateInterval);
	},
	getStyles () {
		return ["weatheralerts.css"];
	},
	refresh () {
		this.sendSocketNotification("ALERTS_FETCH", {
			identifier: this.identifier,
			lat: this.config.lat,
			lon: this.config.lon,
			maxAlerts: this.config.maxAlerts
		});
	},
	socketNotificationReceived (notification, payload) {
		if (payload?.identifier && payload.identifier !== this.identifier) return;
		if (notification === "ALERTS_RESULT") {
			this.alerts = payload.alerts || [];
			this.error = null;
			this.updateDom(200);
		}
		if (notification === "ALERTS_ERROR") {
			this.error = payload.message;
			this.updateDom(200);
		}
	},
	getDom () {
		const wrap = document.createElement("div");
		wrap.className = "weatheralerts";
		if (this.error) {
			wrap.textContent = this.error;
			return wrap;
		}
		if (!this.alerts.length) {
			wrap.classList.add("empty");
			wrap.textContent = "No alerts";
			return wrap;
		}
		for (const a of this.alerts) {
			const row = document.createElement("div");
			row.className = `alert-row severity-${(a.severity || "unknown").toLowerCase()}`;
			row.innerHTML = `<div class="event">${a.event || "Alert"}</div><div class="desc">${a.headline || a.description || ""}</div>`;
			wrap.appendChild(row);
		}
		return wrap;
	}
});
