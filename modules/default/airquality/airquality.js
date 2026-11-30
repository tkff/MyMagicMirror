Module.register("airquality", {
	defaults: {
		lat: 60.17,
		lon: 24.94,
		updateInterval: 30 * 60 * 1000
	},
	start () {
		this.data = null;
		this.error = null;
		this.refresh();
		this.timer = setInterval(() => this.refresh(), this.config.updateInterval);
	},
	getStyles () {
		return ["airquality.css"];
	},
	refresh () {
		this.sendSocketNotification("AQI_FETCH", {
			identifier: this.identifier,
			lat: this.config.lat,
			lon: this.config.lon
		});
	},
	socketNotificationReceived (notification, payload) {
		if (payload?.identifier && payload.identifier !== this.identifier) return;
		if (notification === "AQI_RESULT") {
			this.data = payload.data;
			this.error = null;
			this.updateDom(200);
		}
		if (notification === "AQI_ERROR") {
			this.error = payload.message;
			this.updateDom(200);
		}
	},
	level (aqi) {
		if (aqi <= 20) return { label: "Good", cls: "good" };
		if (aqi <= 40) return { label: "Fair", cls: "fair" };
		if (aqi <= 60) return { label: "Moderate", cls: "moderate" };
		if (aqi <= 80) return { label: "Poor", cls: "poor" };
		if (aqi <= 100) return { label: "Very poor", cls: "very-poor" };
		return { label: "Hazardous", cls: "hazard" };
	},
	getDom () {
		const wrap = document.createElement("div");
		wrap.className = "airquality";
		if (this.error) {
			wrap.textContent = this.error;
			return wrap;
		}
		if (!this.data) {
			wrap.textContent = "…";
			return wrap;
		}
		const lvl = this.level(this.data.europeanAqi);
		wrap.innerHTML = `
			<div class="aqi-value ${lvl.cls}">${this.data.europeanAqi ?? "—"}</div>
			<div class="aqi-label">${lvl.label}</div>
			<div class="aqi-meta">PM2.5 ${this.data.pm2_5 ?? "—"} · PM10 ${this.data.pm10 ?? "—"}</div>
		`;
		return wrap;
	}
});
