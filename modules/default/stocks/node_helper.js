const NodeHelper = require("node_helper");
const Log = require("logger");
const { fetchJson } = require("../../../js/services/fetch_json");

module.exports = NodeHelper.create({
	async socketNotificationReceived (notification, payload) {
		if (notification !== "STOCKS_FETCH") return;
		const symbols = (payload.symbols || []).map((s) => String(s).toUpperCase()).slice(0, 12);
		const quotes = [];
		try {
			for (const symbol of symbols) {
				// Stooq free CSV quote endpoint (no API key)
				const url = `https://stooq.com/q/l/?s=${encodeURIComponent(symbol.toLowerCase())}&f=sd2t2ohlcv&h&e=csv`;
				const result = await fetchJson(url, { asText: true });
				if (!result.ok) continue;
				const lines = String(result.data).trim().split(/\r?\n/);
				if (lines.length < 2) continue;
				const cols = lines[1].split(",");
				// Symbol,Date,Time,Open,High,Low,Close,Volume
				const price = Number(cols[6]);
				const open = Number(cols[3]);
				const changePercent = open ? ((price - open) / open) * 100 : 0;
				quotes.push({ symbol, price, changePercent });
			}
			this.sendSocketNotification("STOCKS_RESULT", { identifier: payload.identifier, quotes });
		} catch (err) {
			Log.error(`stocks: ${err.message}`);
			this.sendSocketNotification("STOCKS_ERROR", { identifier: payload.identifier, message: err.message });
		}
	}
});
