const NodeHelper = require("node_helper");
const Log = require("logger");

function extract (data, path) {
	if (!path) return data;
	const parts = String(path).split(".").filter(Boolean);
	let cur = data;
	for (const part of parts) {
		if (cur == null) return undefined;
		cur = cur[part];
	}
	return cur;
}

module.exports = NodeHelper.create({
	start () {
		Log.log("Starting node helper: gauge");
	},

	async socketNotificationReceived (notification, payload) {
		if (notification !== "GAUGE_FETCH") return;
		try {
			const response = await fetch(payload.url, { headers: payload.headers || {} });
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
			const data = await response.json();
			const value = extract(data, payload.path || "value");
			this.sendSocketNotification("GAUGE_VALUE", { identifier: payload.identifier, value });
		} catch (err) {
			Log.error(`gauge: ${err.message}`);
		}
	}
});
