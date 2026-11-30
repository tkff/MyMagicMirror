const NodeHelper = require("node_helper");
const { fetchJson } = require("../../../js/services/fetch_json");

module.exports = NodeHelper.create({
	async socketNotificationReceived (notification, payload) {
		if (notification !== "AIRPORT_FETCH") return;
		const icao = String(payload.icao || "EFHK").toUpperCase();
		const url = `https://aviationweather.gov/api/data/metar?ids=${encodeURIComponent(icao)}&format=json`;
		const result = await fetchJson(url, { forceJson: true });
		if (!result.ok) {
			this.sendSocketNotification("AIRPORT_RESULT", { identifier: payload.identifier, error: result.error });
			return;
		}
		const row = Array.isArray(result.data) ? result.data[0] : null;
		this.sendSocketNotification("AIRPORT_RESULT", {
			identifier: payload.identifier,
			metar: row?.rawOb || row?.raw_text || JSON.stringify(row) || "No METAR"
		});
	}
});
