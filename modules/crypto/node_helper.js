const NodeHelper = require("node_helper");
const Log = require("logger");
const { fetchJson } = require("../../../js/services/fetch_json");

module.exports = NodeHelper.create({
	async socketNotificationReceived (notification, payload) {
		if (notification !== "CRYPTO_FETCH") return;
		const ids = (payload.ids || ["bitcoin"]).join(",");
		const vs = payload.vsCurrency || "eur";
		const url = `https://api.coingecko.com/api/v3/simple/price?ids=${encodeURIComponent(ids)}&vs_currencies=${encodeURIComponent(vs)}&include_24hr_change=true`;
		const result = await fetchJson(url, { forceJson: true });
		if (!result.ok) {
			Log.error(`crypto: ${result.error}`);
			this.sendSocketNotification("CRYPTO_ERROR", { identifier: payload.identifier, message: result.error });
			return;
		}
		const items = Object.entries(result.data || {}).map(([id, vals]) => ({
			id,
			name: id,
			price: vals[vs],
			change24h: vals[`${vs}_24h_change`]
		}));
		this.sendSocketNotification("CRYPTO_RESULT", { identifier: payload.identifier, items });
	}
});
