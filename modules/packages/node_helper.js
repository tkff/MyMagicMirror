const NodeHelper = require("node_helper");
const { fetchJson } = require("../../../js/services/fetch_json");

module.exports = NodeHelper.create({
	async socketNotificationReceived (notification, payload) {
		if (notification !== "PACKAGES_FETCH") return;
		const shipments = payload.shipments || [];
		if (!shipments.length) {
			this.sendSocketNotification("PACKAGES_RESULT", { identifier: payload.identifier, items: [] });
			return;
		}

		// If 17track key present, query; otherwise show configured placeholders
		if (!payload.apiKey) {
			const items = shipments.map((s) => ({
				label: s.label || s.trackingNumber,
				trackingNumber: s.trackingNumber,
				status: s.status || "Awaiting API key / status"
			}));
			this.sendSocketNotification("PACKAGES_RESULT", { identifier: payload.identifier, items });
			return;
		}

		const result = await fetchJson("https://api.17track.net/track/v2.2/gettrackinfo", {
			method: "POST",
			forceJson: true,
			headers: {
				"17token": payload.apiKey,
				"Content-Type": "application/json"
			},
			body: shipments.map((s) => ({ number: s.trackingNumber, carrier: s.carrier }))
		});

		if (!result.ok) {
			this.sendSocketNotification("PACKAGES_RESULT", { identifier: payload.identifier, error: result.error });
			return;
		}

		const accepted = result.data?.data?.accepted || [];
		const items = shipments.map((s) => {
			const hit = accepted.find((a) => a.number === s.trackingNumber);
			const status = hit?.track?.e || hit?.track_info?.latest_status?.status || "Unknown";
			return { label: s.label || s.trackingNumber, trackingNumber: s.trackingNumber, status: String(status) };
		});
		this.sendSocketNotification("PACKAGES_RESULT", { identifier: payload.identifier, items });
	}
});
