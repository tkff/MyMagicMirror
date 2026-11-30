Module.register("todoist", {
	defaults: {
		token: "",
		projectId: null,
		maxTasks: 8,
		updateInterval: 5 * 60 * 1000
	},
	start () {
		this.tasks = [];
		this.error = null;
		this.refresh();
		this.timer = setInterval(() => this.refresh(), this.config.updateInterval);
	},
	getStyles () {
		return ["todoist.css"];
	},
	refresh () {
		this.sendSocketNotification("TODOIST_FETCH", {
			identifier: this.identifier,
			token: this.config.token,
			projectId: this.config.projectId,
			maxTasks: this.config.maxTasks
		});
	},
	socketNotificationReceived (notification, payload) {
		if (payload?.identifier && payload.identifier !== this.identifier) return;
		if (notification === "TODOIST_RESULT") {
			this.tasks = payload.tasks || [];
			this.error = payload.error || null;
			this.updateDom(200);
		}
	},
	getDom () {
		const wrap = document.createElement("div");
		wrap.className = "todoist";
		if (this.error) {
			wrap.textContent = this.error;
			return wrap;
		}
		if (!this.tasks.length) {
			wrap.textContent = "No tasks";
			return wrap;
		}
		const ul = document.createElement("ul");
		for (const t of this.tasks) {
			const li = document.createElement("li");
			li.textContent = t.content;
			ul.appendChild(li);
		}
		wrap.appendChild(ul);
		return wrap;
	}
});
