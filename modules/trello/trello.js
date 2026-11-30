Module.register("trello", {
	defaults: {
		apiKey: "",
		token: "",
		listId: "",
		maxCards: 8,
		updateInterval: 5 * 60 * 1000
	},
	start () {
		this.cards = [];
		this.error = null;
		this.refresh();
		this.timer = setInterval(() => this.refresh(), this.config.updateInterval);
	},
	getStyles () {
		return ["trello.css"];
	},
	refresh () {
		this.sendSocketNotification("TRELLO_FETCH", {
			identifier: this.identifier,
			apiKey: this.config.apiKey,
			token: this.config.token,
			listId: this.config.listId,
			maxCards: this.config.maxCards
		});
	},
	socketNotificationReceived (notification, payload) {
		if (payload?.identifier && payload.identifier !== this.identifier) return;
		if (notification === "TRELLO_RESULT") {
			this.cards = payload.cards || [];
			this.error = payload.error || null;
			this.updateDom(200);
		}
	},
	getDom () {
		const wrap = document.createElement("div");
		wrap.className = "trello";
		if (this.error) {
			wrap.textContent = this.error;
			return wrap;
		}
		if (!this.cards.length) {
			wrap.textContent = "No cards";
			return wrap;
		}
		const ul = document.createElement("ul");
		for (const c of this.cards) {
			const li = document.createElement("li");
			li.textContent = c.name;
			ul.appendChild(li);
		}
		wrap.appendChild(ul);
		return wrap;
	}
});
