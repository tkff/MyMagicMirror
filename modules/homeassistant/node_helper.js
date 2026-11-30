const NodeHelper = require("node_helper");
const { fetchJson } = require("../../../js/services/fetch_json");

module.exports = NodeHelper.create({
	async socketNotificationReceived (notification, payload) {
		if (notification !== "HA_FETCH") return;
		const base = String(payload.baseUrl || "").replace(/\/$/, "");
		if (!base || !payload.token) {
			this.sendSocketNotification("HA_RESULT", { identifier: payload.identifier, error: "Home Assistant baseUrl and token required" });
			return;
		}
		const entities = payload.entities || [];
		const states = [];
		for (const id of entities.slice(0, 20)) {
			const result = await fetchJson(`${base}/api/states/${encodeURIComponent(id)}`, {
				forceJson: true,
				headers: { Authorization: `Bearer ${payload.token}`, "Content-Type": "application/json" }
			});
			if (result.ok) states.push(result.data);
		}
		this.sendSocketNotification("HA_RESULT", { identifier: payload.identifier, states });
	}
});
