const NodeHelper = require("node_helper");
const Log = require("logger");
const { fetchJson } = require("../../../js/services/fetch_json");

module.exports = NodeHelper.create({
	async socketNotificationReceived (notification, payload) {
		if (notification !== "AQI_FETCH") return;
		const url = `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${payload.lat}&longitude=${payload.lon}&current=european_aqi,pm10,pm2_5`;
		const result = await fetchJson(url, { forceJson: true });
		if (!result.ok) {
			Log.error(`airquality: ${result.error}`);
			this.sendSocketNotification("AQI_ERROR", { identifier: payload.identifier, message: result.error });
			return;
		}
		const cur = result.data.current || {};
		this.sendSocketNotification("AQI_RESULT", {
			identifier: payload.identifier,
			data: {
				europeanAqi: cur.european_aqi,
				pm10: cur.pm10,
				pm2_5: cur.pm2_5
			}
		});
	}
});
