Module.register("slackmessages", {
	defaults: {
		token: "",
		channel: "",
		maxMessages: 5,
		updateInterval: 60 * 1000
	},
	start () {
		this.messages = [];
		this.error = null;
		this.refresh();
		this.timer = setInterval(() => this.refresh(), this.config.updateInterval);
	},
	getStyles () {
		return ["slackmessages.css"];
	},
	refresh () {
		this.sendSocketNotification("SLACK_FETCH", {
			identifier: this.identifier,
			token: this.config.token,
			channel: this.config.channel,
			maxMessages: this.config.maxMessages
		});
	},
	socketNotificationReceived (notification, payload) {
		if (payload?.identifier && payload.identifier !== this.identifier) return;
		if (notification === "SLACK_RESULT") {
			this.messages = payload.messages || [];
			this.error = payload.error || null;
			this.updateDom(200);
		}
	},
	getDom () {
		const wrap = document.createElement("div");
		wrap.className = "slackmessages";
		if (this.error) {
			wrap.textContent = this.error;
			return wrap;
		}
		if (!this.messages.length) {
			wrap.textContent = "…";
			return wrap;
		}
		for (const m of this.messages) {
			const row = document.createElement("div");
			row.className = "slack-row";
			row.innerHTML = `<div class="user">${m.user || "bot"}</div><div class="text">${m.text}</div>`;
			wrap.appendChild(row);
		}
		return wrap;
	}
});
