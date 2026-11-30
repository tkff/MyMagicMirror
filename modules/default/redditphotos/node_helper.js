const NodeHelper = require("node_helper");
const { fetchJson } = require("../../../js/services/fetch_json");

module.exports = NodeHelper.create({
	async socketNotificationReceived (notification, payload) {
		if (notification !== "REDDIT_FETCH") return;
		const sub = payload.subreddit || "EarthPorn";
		const url = `https://www.reddit.com/r/${encodeURIComponent(sub)}/hot.json?limit=25`;
		const result = await fetchJson(url, {
			forceJson: true,
			headers: { "User-Agent": "MyMagicMirror/1.0" }
		});
		if (!result.ok) {
			this.sendSocketNotification("REDDIT_RESULT", { identifier: payload.identifier, posts: [] });
			return;
		}
		const children = result.data?.data?.children || [];
		const posts = children
			.map((c) => c.data)
			.filter((d) => d && !d.over_18 && (d.post_hint === "image" || /\.(jpg|jpeg|png|webp)$/i.test(d.url)))
			.slice(0, payload.limit || 1)
			.map((d) => ({ title: d.title, url: d.url }));
		this.sendSocketNotification("REDDIT_RESULT", { identifier: payload.identifier, posts });
	}
});
