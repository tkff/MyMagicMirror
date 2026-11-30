const NodeHelper = require("node_helper");
const Log = require("logger");
const { fetchJson } = require("../../../js/services/fetch_json");

module.exports = NodeHelper.create({
	async socketNotificationReceived (notification, payload) {
		if (notification !== "FOREX_FETCH") return;
		const base = (payload.base || "EUR").toUpperCase();
		const symbols = (payload.symbols || ["USD"]).map((s) => String(s).toUpperCase());
		const url = `https://api.frankfurter.app/latest?from=${encodeURIComponent(base)}&to=${encodeURIComponent(symbols.join(","))}`;
		const result = await fetchJson(url, { forceJson: true });
		if (!result.ok) {
			Log.error(`forex: ${result.error}`);
			this.sendSocketNotification("FOREX_ERROR", { identifier: payload.identifier, message: result.error });
			return;
		}
		const rates = Object.entries(result.data.rates || {}).map(([symbol, rate]) => ({ symbol, rate }));
		this.sendSocketNotification("FOREX_RESULT", { identifier: payload.identifier, rates });
	}
});
