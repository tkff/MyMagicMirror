Module.register("upnext", {
	defaults: {
		calendars: [], // [{ url }]
		maxEvents: 5,
		fetchInterval: 10 * 60 * 1000,
		showPast: false
	},
	start () {
		this.events = [];
		this.error = null;
		this.refresh();
		this.timer = setInterval(() => this.refresh(), this.config.fetchInterval);
	},
	getScripts () {
		return ["moment.js"];
	},
	getStyles () {
		return ["upnext.css"];
	},
	refresh () {
		this.sendSocketNotification("UPNEXT_FETCH", {
			identifier: this.identifier,
			calendars: this.config.calendars,
			maxEvents: this.config.maxEvents
		});
	},
	socketNotificationReceived (notification, payload) {
		if (payload?.identifier && payload.identifier !== this.identifier) return;
		if (notification === "UPNEXT_RESULT") {
			this.events = payload.events || [];
			this.error = payload.error || null;
			this.updateDom(200);
		}
	},
	getDom () {
		const wrap = document.createElement("div");
		wrap.className = "upnext";
		if (this.error) {
			wrap.textContent = this.error;
			return wrap;
		}
		if (!this.events.length) {
			wrap.textContent = "No upcoming events";
			return wrap;
		}
		const [next, ...rest] = this.events;
		const hero = document.createElement("div");
		hero.className = "upnext-hero";
		hero.innerHTML = `<div class="eyebrow">Up next</div><div class="title">${next.title}</div><div class="when">${next.when}</div>`;
		wrap.appendChild(hero);
		if (rest.length) {
			const list = document.createElement("div");
			list.className = "upnext-list";
			for (const e of rest) {
				const row = document.createElement("div");
				row.className = "row";
				row.innerHTML = `<span class="t">${e.title}</span><span class="w">${e.when}</span>`;
				list.appendChild(row);
			}
			wrap.appendChild(list);
		}
		return wrap;
	}
});
