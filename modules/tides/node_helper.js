const NodeHelper = require("node_helper");
const Log = require("logger");
const { fetchJson } = require("../../../js/services/fetch_json");

module.exports = NodeHelper.create({
	async socketNotificationReceived (notification, payload) {
		if (notification !== "TIDES_FETCH") return;
		const begin = new Date();
		const end = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);
		const fmt = (d) => d.toISOString().slice(0, 10).replaceAll("-", "");
		const url = `https://api.tidesandcurrents.noaa.gov/api/prod/datagetter?product=predictions&application=MyMagicMirror&begin_date=${fmt(begin)}&end_date=${fmt(end)}&datum=MLLW&station=${encodeURIComponent(payload.stationId)}&time_zone=lst_ldt&units=english&interval=hilo&format=json`;
		const result = await fetchJson(url, { forceJson: true });
		if (!result.ok) {
			Log.error(`tides: ${result.error}`);
			this.sendSocketNotification("TIDES_ERROR", { identifier: payload.identifier, message: result.error });
			return;
		}
		const preds = result.data.predictions || [];
		const entries = preds.slice(0, payload.maxEntries || 6).map((p) => ({
			time: p.t,
			height: p.v,
			type: p.type === "H" ? "high" : "low"
		}));
		this.sendSocketNotification("TIDES_RESULT", { identifier: payload.identifier, entries });
	}
});
