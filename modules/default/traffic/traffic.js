Module.register("traffic", {
	defaults: {
		apiKey: "",
		origin: "",
		destination: "",
		mode: "driving",
		updateInterval: 10 * 60 * 1000
	},
	start () {
		this.info = null;
		this.error = null;
		this.refresh();
		this.timer = setInterval(() => this.refresh(), this.config.updateInterval);
	},
	getStyles () {
		return ["traffic.css"];
	},
	refresh () {
		this.sendSocketNotification("TRAFFIC_FETCH", {
			identifier: this.identifier,
			apiKey: this.config.apiKey,
			origin: this.config.origin,
			destination: this.config.destination,
			mode: this.config.mode
		});
	},
	socketNotificationReceived (notification, payload) {
		if (payload?.identifier && payload.identifier !== this.identifier) return;
		if (notification === "TRAFFIC_RESULT") {
			this.info = payload.info;
			this.error = payload.error || null;
			this.updateDom(200);
		}
	},
	getDom () {
		const wrap = document.createElement("div");
		wrap.className = "traffic";
		if (this.error) {
			wrap.textContent = this.error;
			return wrap;
		}
		if (!this.info) {
			wrap.textContent = "…";
			return wrap;
		}
		wrap.innerHTML = `
			<div class="label">${this.config.origin} → ${this.config.destination}</div>
			<div class="duration">${this.info.durationInTraffic || this.info.duration}</div>
			<div class="distance">${this.info.distance}</div>
		`;
		return wrap;
	}
});
