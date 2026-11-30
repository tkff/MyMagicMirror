const NodeHelper = require("node_helper");
const { fetchJson } = require("../../../js/services/fetch_json");

module.exports = NodeHelper.create({
	async socketNotificationReceived (notification, payload) {
		if (notification !== "ASANA_FETCH") return;
		if (!payload.token || !payload.projectGid) {
			this.sendSocketNotification("ASANA_RESULT", {
				identifier: payload.identifier,
				error: "Asana token and projectGid required"
			});
			return;
		}
		const url = `https://app.asana.com/api/1.0/projects/${encodeURIComponent(payload.projectGid)}/tasks?completed_since=now&limit=${payload.maxTasks || 8}`;
		const result = await fetchJson(url, {
			forceJson: true,
			headers: { Authorization: `Bearer ${payload.token}` }
		});
		if (!result.ok) {
			this.sendSocketNotification("ASANA_RESULT", { identifier: payload.identifier, error: result.error });
			return;
		}
		const tasks = (result.data.data || []).map((t) => ({ name: t.name }));
		this.sendSocketNotification("ASANA_RESULT", { identifier: payload.identifier, tasks });
	}
});
