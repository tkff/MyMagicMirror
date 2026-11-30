const NodeHelper = require("node_helper");
const { fetchJson } = require("../../../js/services/fetch_json");

module.exports = NodeHelper.create({
	async socketNotificationReceived (notification, payload) {
		if (notification !== "TODOIST_FETCH") return;
		if (!payload.token) {
			this.sendSocketNotification("TODOIST_RESULT", { identifier: payload.identifier, error: "Todoist token required" });
			return;
		}
		const result = await fetchJson("https://api.todoist.com/rest/v2/tasks", {
			forceJson: true,
			headers: { Authorization: `Bearer ${payload.token}` }
		});
		if (!result.ok) {
			this.sendSocketNotification("TODOIST_RESULT", { identifier: payload.identifier, error: result.error });
			return;
		}
		let tasks = Array.isArray(result.data) ? result.data : [];
		if (payload.projectId) {
			tasks = tasks.filter((t) => String(t.project_id) === String(payload.projectId));
		}
		tasks = tasks.slice(0, payload.maxTasks || 8).map((t) => ({ content: t.content, due: t.due }));
		this.sendSocketNotification("TODOIST_RESULT", { identifier: payload.identifier, tasks });
	}
});
