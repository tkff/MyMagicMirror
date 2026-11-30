const NodeHelper = require("node_helper");
const { fetchJson } = require("../../../js/services/fetch_json");

module.exports = NodeHelper.create({
	async socketNotificationReceived (notification, payload) {
		if (notification !== "TRELLO_FETCH") return;
		if (!payload.apiKey || !payload.token || !payload.listId) {
			this.sendSocketNotification("TRELLO_RESULT", {
				identifier: payload.identifier,
				error: "Trello apiKey, token, and listId required"
			});
			return;
		}
		const url = `https://api.trello.com/1/lists/${encodeURIComponent(payload.listId)}/cards?key=${encodeURIComponent(payload.apiKey)}&token=${encodeURIComponent(payload.token)}&fields=name`;
		const result = await fetchJson(url, { forceJson: true });
		if (!result.ok) {
			this.sendSocketNotification("TRELLO_RESULT", { identifier: payload.identifier, error: result.error });
			return;
		}
		const cards = (Array.isArray(result.data) ? result.data : []).slice(0, payload.maxCards || 8);
		this.sendSocketNotification("TRELLO_RESULT", { identifier: payload.identifier, cards });
	}
});
