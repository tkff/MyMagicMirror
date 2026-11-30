Module.register("packages", {
	defaults: {
		// Simple list: [{ carrier, trackingNumber, label }]
		shipments: [],
		// Optional AfterShip-like API (17track)
		apiKey: "",
		updateInterval: 60 * 60 * 1000
	},
	start () {
		this.items = [];
		this.error = null;
		this.refresh();
		this.timer = setInterval(() => this.refresh(), this.config.updateInterval);
	},
	getStyles () {
		return ["packages.css"];
	},
	refresh () {
		this.sendSocketNotification("PACKAGES_FETCH", {
			identifier: this.identifier,
			shipments: this.config.shipments,
			apiKey: this.config.apiKey
		});
	},
	socketNotificationReceived (notification, payload) {
		if (payload?.identifier && payload.identifier !== this.identifier) return;
		if (notification === "PACKAGES_RESULT") {
			this.items = payload.items || [];
			this.error = payload.error || null;
			this.updateDom(200);
		}
	},
	getDom () {
		const wrap = document.createElement("div");
		wrap.className = "packages";
		if (this.error) {
			wrap.textContent = this.error;
			return wrap;
		}
		if (!this.items.length) {
			wrap.textContent = "No shipments";
			return wrap;
		}
		for (const item of this.items) {
			const row = document.createElement("div");
			row.className = "pkg-row";
			row.innerHTML = `<div class="label">${item.label || item.trackingNumber}</div><div class="status">${item.status}</div>`;
			wrap.appendChild(row);
		}
		return wrap;
	}
});
