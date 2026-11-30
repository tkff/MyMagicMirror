Module.register("airports", {
	defaults: {
		icao: "EFHK",
		updateInterval: 15 * 60 * 1000
	},
	start () {
		this.metar = null;
		this.error = null;
		this.refresh();
		this.timer = setInterval(() => this.refresh(), this.config.updateInterval);
	},
	getStyles () {
		return ["airports.css"];
	},
	refresh () {
		this.sendSocketNotification("AIRPORT_FETCH", {
			identifier: this.identifier,
			icao: this.config.icao
		});
	},
	socketNotificationReceived (notification, payload) {
		if (payload?.identifier && payload.identifier !== this.identifier) return;
		if (notification === "AIRPORT_RESULT") {
			this.metar = payload.metar;
			this.error = payload.error || null;
			this.updateDom(200);
		}
	},
	getDom () {
		const wrap = document.createElement("div");
		wrap.className = "airports";
		if (this.error) {
			wrap.textContent = this.error;
			return wrap;
		}
		if (!this.metar) {
			wrap.textContent = "…";
			return wrap;
		}
		wrap.innerHTML = `<div class="icao">${this.config.icao}</div><div class="metar">${this.metar}</div>`;
		return wrap;
	}
});
