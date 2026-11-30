const NodeHelper = require("node_helper");
const { fetchJson } = require("../../../js/services/fetch_json");

module.exports = NodeHelper.create({
	async socketNotificationReceived (notification, payload) {
		if (notification !== "TRAFFIC_FETCH") return;
		if (!payload.apiKey || !payload.origin || !payload.destination) {
			this.sendSocketNotification("TRAFFIC_RESULT", {
				identifier: payload.identifier,
				error: "Google apiKey, origin, and destination required"
			});
			return;
		}
		const params = new URLSearchParams({
			origins: payload.origin,
			destinations: payload.destination,
			mode: payload.mode || "driving",
			departure_time: "now",
			key: payload.apiKey
		});
		const url = `https://maps.googleapis.com/maps/api/distancematrix/json?${params}`;
		const result = await fetchJson(url, { forceJson: true });
		if (!result.ok) {
			this.sendSocketNotification("TRAFFIC_RESULT", { identifier: payload.identifier, error: result.error });
			return;
		}
		const el = result.data.rows?.[0]?.elements?.[0];
		if (!el || el.status !== "OK") {
			this.sendSocketNotification("TRAFFIC_RESULT", {
				identifier: payload.identifier,
				error: el?.status || result.data.error_message || "No route"
			});
			return;
		}
		this.sendSocketNotification("TRAFFIC_RESULT", {
			identifier: payload.identifier,
			info: {
				duration: el.duration?.text,
				durationInTraffic: el.duration_in_traffic?.text,
				distance: el.distance?.text
			}
		});
	}
});
