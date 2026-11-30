const NodeHelper = require("node_helper");
const ical = require("node-ical");
const moment = require("moment");

module.exports = NodeHelper.create({
	async socketNotificationReceived (notification, payload) {
		if (notification !== "WEEKLY_FETCH") return;
		try {
			const start = moment().startOf("day");
			const end = moment().add(6, "days").endOf("day");
			const buckets = {};
			for (let i = 0; i < 7; i++) {
				const d = moment(start).add(i, "days");
				buckets[d.format("YYYY-MM-DD")] = {
					label: d.format("ddd D"),
					events: []
				};
			}

			for (const cal of payload.calendars || []) {
				if (!cal.url) continue;
				const data = await ical.async.fromURL(cal.url);
				for (const item of Object.values(data)) {
					if (!item || item.type !== "VEVENT") continue;
					const s = moment(item.start);
					if (!s.isValid() || s.isBefore(start) || s.isAfter(end)) continue;
					const key = s.format("YYYY-MM-DD");
					if (!buckets[key]) continue;
					buckets[key].events.push({
						title: item.summary || "Event",
						time: item.datetype === "date" ? "all-day" : s.format("HH:mm"),
						start: s.toISOString()
					});
				}
			}

			const days = Object.values(buckets).map((d) => {
				d.events.sort((a, b) => (a.start < b.start ? -1 : 1));
				return d;
			});
			this.sendSocketNotification("WEEKLY_RESULT", { identifier: payload.identifier, days });
		} catch (err) {
			this.sendSocketNotification("WEEKLY_RESULT", { identifier: payload.identifier, error: err.message });
		}
	}
});
