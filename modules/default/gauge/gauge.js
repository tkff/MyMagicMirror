/* global Chart */

Module.register("gauge", {
	defaults: {
		value: 0,
		min: 0,
		max: 100,
		label: "",
		unit: "",
		// Optional: pull value from JSON via node helper
		url: null,
		path: "value",
		updateInterval: 5 * 60 * 1000,
		headers: {},
		color: "#3d9cf0",
		trackColor: "rgba(255,255,255,0.15)",
		size: 180,
		showValue: true
	},

	start () {
		Log.info(`Starting module: ${this.name}`);
		this.chart = null;
		this.currentValue = Number(this.config.value) || 0;
		if (this.config.url) {
			this.fetchValue();
			if (this.config.updateInterval > 0) {
				this.timer = setInterval(() => this.fetchValue(), this.config.updateInterval);
			}
		}
	},

	getScripts () {
		return ["chart.js"];
	},

	getStyles () {
		return ["gauge.css"];
	},

	fetchValue () {
		this.sendSocketNotification("GAUGE_FETCH", {
			identifier: this.identifier,
			url: this.config.url,
			path: this.config.path,
			headers: this.config.headers
		});
	},

	socketNotificationReceived (notification, payload) {
		if (notification !== "GAUGE_VALUE" || !payload) return;
		if (payload.identifier && payload.identifier !== this.identifier) return;
		const next = Number(payload.value);
		if (!Number.isNaN(next)) {
			this.currentValue = next;
			this.updateChart();
			const valueEl = document.querySelector(`#${this.identifier} .mm-gauge-value`);
			if (valueEl) {
				valueEl.textContent = `${this.clamp(this.currentValue)}${this.config.unit || ""}`;
			} else {
				this.updateDom(0);
			}
		}
	},

	clamp (value) {
		const min = Number(this.config.min);
		const max = Number(this.config.max);
		return Math.min(max, Math.max(min, value));
	},

	getDom () {
		const wrapper = document.createElement("div");
		wrapper.className = "mm-gauge";
		wrapper.style.width = `${this.config.size}px`;

		if (this.config.label) {
			const label = document.createElement("div");
			label.className = "mm-gauge-label";
			label.textContent = this.config.label;
			wrapper.appendChild(label);
		}

		const canvas = document.createElement("canvas");
		canvas.width = this.config.size;
		canvas.height = this.config.size;
		wrapper.appendChild(canvas);

		if (this.config.showValue) {
			const valueEl = document.createElement("div");
			valueEl.className = "mm-gauge-value";
			valueEl.textContent = `${this.clamp(this.currentValue)}${this.config.unit || ""}`;
			wrapper.appendChild(valueEl);
		}

		// Chart must be created after canvas is in DOM
		setTimeout(() => this.buildChart(canvas), 0);
		return wrapper;
	},

	buildChart (canvas) {
		if (typeof Chart === "undefined") {
			Log.error("gauge: Chart.js not loaded");
			return;
		}
		if (this.chart) {
			this.chart.destroy();
			this.chart = null;
		}

		const min = Number(this.config.min);
		const max = Number(this.config.max);
		const value = this.clamp(this.currentValue);
		const filled = value - min;
		const rest = Math.max(0, max - value);

		this.chart = new Chart(canvas.getContext("2d"), {
			type: "doughnut",
			data: {
				datasets: [
					{
						data: [filled, rest],
						backgroundColor: [this.config.color, this.config.trackColor],
						borderWidth: 0,
						circumference: 270,
						rotation: 225
					}
				]
			},
			options: {
				responsive: false,
				cutout: "72%",
				plugins: {
					legend: { display: false },
					tooltip: { enabled: false }
				},
				animation: { duration: 400 }
			}
		});
	},

	updateChart () {
		if (!this.chart) return;
		const min = Number(this.config.min);
		const max = Number(this.config.max);
		const value = this.clamp(this.currentValue);
		this.chart.data.datasets[0].data = [value - min, Math.max(0, max - value)];
		this.chart.update();
	}
});
