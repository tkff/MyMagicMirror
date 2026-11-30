const NodeHelper = require("node_helper");
const { fetchJson } = require("../../../js/services/fetch_json");

module.exports = NodeHelper.create({
	async socketNotificationReceived (notification, payload) {
		if (notification !== "SLACK_FETCH") return;
		if (!payload.token || !payload.channel) {
			this.sendSocketNotification("SLACK_RESULT", {
				identifier: payload.identifier,
				error: "Slack token and channel required"
			});
			return;
		}
		const url = `https://slack.com/api/conversations.history?channel=${encodeURIComponent(payload.channel)}&limit=${payload.maxMessages || 5}`;
		const result = await fetchJson(url, {
			forceJson: true,
			headers: { Authorization: `Bearer ${payload.token}` }
		});
		if (!result.ok || result.data?.ok === false) {
			this.sendSocketNotification("SLACK_RESULT", {
				identifier: payload.identifier,
				error: result.error || result.data?.error || "Slack error"
			});
			return;
		}
		const messages = (result.data.messages || [])
			.filter((m) => m.type === "message" && !m.subtype)
			.map((m) => ({ user: m.username || m.user, text: m.text }));
		this.sendSocketNotification("SLACK_RESULT", { identifier: payload.identifier, messages });
	}
});
