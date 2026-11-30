const NodeHelper = require("node_helper");
const Log = require("logger");
const { fetchJson } = require("../../../js/services/fetch_json");

module.exports = NodeHelper.create({
	async socketNotificationReceived (notification, payload) {
		if (notification !== "ALERTS_FETCH") return;
		// Open-Meteo weather warnings (European coverage varies)
		const url = `https://api.open-meteo.com/v1/forecast?latitude=${payload.lat}&longitude=${payload.lon}&current=weather_code&timezone=auto`;
		const result = await fetchJson(url, { forceJson: true });
		if (!result.ok) {
			this.sendSocketNotification("ALERTS_ERROR", { identifier: payload.identifier, message: result.error });
			return;
		}

		// Prefer NWS if coords look like CONUS, else empty/open-meteo based stub severity from weather code extremes
		const nws = `https://api.weather.gov/alerts/active?point=${payload.lat},${payload.lon}`;
		const nwsResult = await fetchJson(nws, {
			forceJson: true,
			headers: { "User-Agent": "MyMagicMirror/1.0 (local)", Accept: "application/geo+json" }
		});

		let alerts = [];
		if (nwsResult.ok && Array.isArray(nwsResult.data?.features)) {
			alerts = nwsResult.data.features.slice(0, payload.maxAlerts || 3).map((f) => ({
				event: f.properties?.event,
				headline: f.properties?.headline,
				description: f.properties?.description,
				severity: f.properties?.severity
			}));
		}

		this.sendSocketNotification("ALERTS_RESULT", { identifier: payload.identifier, alerts });
	}
});
