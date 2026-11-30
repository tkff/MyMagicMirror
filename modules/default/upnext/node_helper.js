const NodeHelper = require("node_helper");
const ical = require("node-ical");
const moment = require("moment");

module.exports = NodeHelper.create({
	async socketNotificationReceived (notification, payload) {
		if (notification !== "UPNEXT_FETCH") return;
		try {
			const now = moment();
			const events = [];
			for (const cal of payload.calendars || []) {
				if (!cal.url) continue;
				const data = await ical.async.fromURL(cal.url);
				for (const item of Object.values(data)) {
					if (!item || item.type !== "VEVENT") continue;
					const start = moment(item.start);
					if (!start.isValid() || start.isBefore(now)) continue;
					events.push({
						title: item.summary || "Event",
						start: start.toISOString(),
						when: start.calendar()
					});
				}
			}
			events.sort((a, b) => (a.start < b.start ? -1 : 1));
			this.sendSocketNotification("UPNEXT_RESULT", {
				identifier: payload.identifier,
				events: events.slice(0, payload.maxEvents || 5)
			});
		} catch (err) {
			this.sendSocketNotification("UPNEXT_RESULT", { identifier: payload.identifier, error: err.message });
		}
	}
});
