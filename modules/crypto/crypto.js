Module.register("crypto", {
	defaults: {
		ids: ["bitcoin", "ethereum"],
		vsCurrency: "eur",
		updateInterval: 10 * 60 * 1000
	},
	start () {
		this.items = [];
		this.error = null;
		this.refresh();
		this.timer = setInterval(() => this.refresh(), this.config.updateInterval);
	},
	getStyles () {
		return ["crypto.css"];
	},
	refresh () {
		this.sendSocketNotification("CRYPTO_FETCH", {
			identifier: this.identifier,
			ids: this.config.ids,
			vsCurrency: this.config.vsCurrency
		});
	},
	socketNotificationReceived (notification, payload) {
		if (payload?.identifier && payload.identifier !== this.identifier) return;
		if (notification === "CRYPTO_RESULT") {
			this.items = payload.items || [];
			this.error = null;
			this.updateDom(200);
		}
		if (notification === "CRYPTO_ERROR") {
			this.error = payload.message;
			this.updateDom(200);
		}
	},
	getDom () {
		const wrap = document.createElement("div");
		wrap.className = "crypto";
		if (this.error) {
			wrap.textContent = this.error;
			return wrap;
		}
		if (!this.items.length) {
			wrap.textContent = "…";
			return wrap;
		}
		for (const item of this.items) {
			const row = document.createElement("div");
			row.className = "crypto-row";
			const chg = Number(item.change24h) || 0;
			row.innerHTML = `<span class="name">${item.name}</span><span class="price">${Number(item.price).toLocaleString(undefined, { maximumFractionDigits: 2 })}</span><span class="chg ${chg >= 0 ? "up" : "down"}">${chg.toFixed(2)}%</span>`;
			wrap.appendChild(row);
		}
		return wrap;
	}
});
