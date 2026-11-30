Module.register("stocks", {
	defaults: {
		symbols: ["AAPL", "MSFT", "GOOGL"],
		updateInterval: 10 * 60 * 1000,
		currency: "USD"
	},

	start () {
		this.quotes = [];
		this.error = null;
		this.refresh();
		this.timer = setInterval(() => this.refresh(), this.config.updateInterval);
	},

	getStyles () {
		return ["stocks.css"];
	},

	refresh () {
		this.sendSocketNotification("STOCKS_FETCH", {
			identifier: this.identifier,
			symbols: this.config.symbols
		});
	},

	socketNotificationReceived (notification, payload) {
		if (payload?.identifier && payload.identifier !== this.identifier) return;
		if (notification === "STOCKS_RESULT") {
			this.quotes = payload.quotes || [];
			this.error = null;
			this.updateDom(200);
		}
		if (notification === "STOCKS_ERROR") {
			this.error = payload.message;
			this.updateDom(200);
		}
	},

	getDom () {
		const wrap = document.createElement("div");
		wrap.className = "stocks";
		if (this.error) {
			wrap.textContent = this.error;
			return wrap;
		}
		if (!this.quotes.length) {
			wrap.textContent = "…";
			return wrap;
		}
		const table = document.createElement("div");
		table.className = "stocks-list";
		for (const q of this.quotes) {
			const row = document.createElement("div");
			row.className = "stocks-row";
			const change = Number(q.changePercent) || 0;
			row.innerHTML = `<span class="sym">${q.symbol}</span><span class="price">${q.price != null ? Number(q.price).toFixed(2) : "—"}</span><span class="chg ${change >= 0 ? "up" : "down"}">${change >= 0 ? "+" : ""}${change.toFixed(2)}%</span>`;
			table.appendChild(row);
		}
		wrap.appendChild(table);
		return wrap;
	}
});
