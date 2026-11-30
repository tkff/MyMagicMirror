Module.register("scheduledtext", {
	defaults: {
		// Prefer day/time windows (same model as layout schedules).
		// items: [{ text, days:[1,2,3,4,5], start:"07:00", end:"09:00", timezone }]
		items: [],
		fallback: "",
		markdown: true,
		updateInterval: 30 * 1000
	},

	start () {
		Log.info(`Starting module: ${this.name}`);
		this.currentText = this.config.fallback || "";
		this.evaluate();
		this.timer = setInterval(() => this.evaluate(), this.config.updateInterval);
	},

	getStyles () {
		return ["../textblock/textblock.css", "scheduledtext.css"];
	},

	parseMinutes (hhmm) {
		if (typeof hhmm !== "string") return null;
		const m = /^(\d{1,2}):(\d{2})$/.exec(hhmm.trim());
		if (!m) return null;
		return Number(m[1]) * 60 + Number(m[2]);
	},

	zonedParts (date, timezone) {
		const tz = timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
		try {
			const parts = new Intl.DateTimeFormat("en-US", {
				timeZone: tz,
				weekday: "short",
				hour: "2-digit",
				minute: "2-digit",
				hourCycle: "h23"
			}).formatToParts(date);
			const map = {};
			for (const part of parts) {
				if (part.type !== "literal") map[part.type] = part.value;
			}
			const dayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
			return {
				day: dayMap[map.weekday] ?? date.getDay(),
				minutes: Number(map.hour) * 60 + Number(map.minute)
			};
		} catch {
			return { day: date.getDay(), minutes: date.getHours() * 60 + date.getMinutes() };
		}
	},

	itemActive (item, now) {
		if (!item || !item.text) return false;
		const parts = this.zonedParts(now, item.timezone || null);
		const days = Array.isArray(item.days) ? item.days : [0, 1, 2, 3, 4, 5, 6];
		if (!days.includes(parts.day)) return false;

		const start = this.parseMinutes(item.start ?? "00:00");
		const end = this.parseMinutes(item.end ?? "23:59");
		if (start === null || end === null) return true;
		if (start === end) return true;
		if (start < end) return parts.minutes >= start && parts.minutes < end;
		return parts.minutes >= start || parts.minutes < end;
	},

	evaluate () {
		const now = new Date();
		let match = null;
		for (const item of this.config.items || []) {
			if (this.itemActive(item, now)) {
				match = item;
				break;
			}
		}
		const nextText = match ? match.text : this.config.fallback || "";
		if (nextText !== this.currentText) {
			this.currentText = nextText;
			this.updateDom(300);
		}
	},

	renderMarkdown (input) {
		let text = String(input ?? "")
			.replaceAll("&", "&amp;")
			.replaceAll("<", "&lt;")
			.replaceAll(">", "&gt;");
		text = text.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
		text = text.replace(/\*([^*]+)\*/g, "<em>$1</em>");
		text = text.replace(/\n/g, "<br>");
		return text;
	},

	getDom () {
		const wrapper = document.createElement("div");
		wrapper.className = "scheduledtext textblock";
		if (!this.currentText) {
			wrapper.classList.add("empty");
			return wrapper;
		}
		if (this.config.markdown) {
			wrapper.innerHTML = this.renderMarkdown(this.currentText);
		} else {
			wrapper.textContent = this.currentText;
		}
		return wrapper;
	}
});
