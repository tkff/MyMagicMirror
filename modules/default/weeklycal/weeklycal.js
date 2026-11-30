Module.register("weeklycal", {
	defaults: {
		calendars: [],
		fetchInterval: 10 * 60 * 1000,
		startHour: 8,
		endHour: 20
	},
	start () {
		this.days = [];
		this.error = null;
		this.refresh();
		this.timer = setInterval(() => this.refresh(), this.config.fetchInterval);
	},
	getScripts () {
		return ["moment.js"];
	},
	getStyles () {
		return ["weeklycal.css"];
	},
	refresh () {
		this.sendSocketNotification("WEEKLY_FETCH", {
			identifier: this.identifier,
			calendars: this.config.calendars
		});
	},
	socketNotificationReceived (notification, payload) {
		if (payload?.identifier && payload.identifier !== this.identifier) return;
		if (notification === "WEEKLY_RESULT") {
			this.days = payload.days || [];
			this.error = payload.error || null;
			this.updateDom(200);
		}
	},
	getDom () {
		const wrap = document.createElement("div");
		wrap.className = "weeklycal";
		if (this.error) {
			wrap.textContent = this.error;
			return wrap;
		}
		if (!this.days.length) {
			wrap.textContent = "…";
			return wrap;
		}
		for (const day of this.days) {
			const col = document.createElement("div");
			col.className = "day";
			col.innerHTML = `<div class="dlabel">${day.label}</div>`;
			for (const e of day.events) {
				const ev = document.createElement("div");
				ev.className = "event";
				ev.innerHTML = `<span class="t">${e.time}</span> ${e.title}`;
				col.appendChild(ev);
			}
			if (!day.events.length) {
				const empty = document.createElement("div");
				empty.className = "empty";
				empty.textContent = "—";
				col.appendChild(empty);
			}
			wrap.appendChild(col);
		}
		return wrap;
	}
});
