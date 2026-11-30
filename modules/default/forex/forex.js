Module.register("forex", {
	defaults: {
		base: "EUR",
		symbols: ["USD", "GBP", "CHF"],
		updateInterval: 60 * 60 * 1000
	},
	start () {
		this.rates = [];
		this.error = null;
		this.refresh();
		this.timer = setInterval(() => this.refresh(), this.config.updateInterval);
	},
	getStyles () {
		return ["forex.css"];
	},
	refresh () {
		this.sendSocketNotification("FOREX_FETCH", {
			identifier: this.identifier,
			base: this.config.base,
			symbols: this.config.symbols
		});
	},
	socketNotificationReceived (notification, payload) {
		if (payload?.identifier && payload.identifier !== this.identifier) return;
		if (notification === "FOREX_RESULT") {
			this.rates = payload.rates || [];
			this.error = null;
			this.updateDom(200);
		}
		if (notification === "FOREX_ERROR") {
			this.error = payload.message;
			this.updateDom(200);
		}
	},
	getDom () {
		const wrap = document.createElement("div");
		wrap.className = "forex";
		if (this.error) {
			wrap.textContent = this.error;
			return wrap;
		}
		if (!this.rates.length) {
			wrap.textContent = "…";
			return wrap;
		}
		const head = document.createElement("div");
		head.className = "forex-base";
		head.textContent = `1 ${this.config.base}`;
		wrap.appendChild(head);
		for (const r of this.rates) {
			const row = document.createElement("div");
			row.className = "forex-row";
			row.innerHTML = `<span>${r.symbol}</span><span>${Number(r.rate).toFixed(4)}</span>`;
			wrap.appendChild(row);
		}
		return wrap;
	}
});
