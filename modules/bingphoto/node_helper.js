const NodeHelper = require("node_helper");
const { fetchJson } = require("../../../js/services/fetch_json");

module.exports = NodeHelper.create({
	async socketNotificationReceived (notification, payload) {
		if (notification !== "BING_FETCH") return;
		const url = `https://www.bing.com/HPImageArchive.aspx?format=js&idx=0&n=1&mkt=${encodeURIComponent(payload.market || "en-US")}`;
		const result = await fetchJson(url, { forceJson: true });
		if (!result.ok) {
			this.sendSocketNotification("BING_RESULT", { identifier: payload.identifier, photo: null });
			return;
		}
		const img = result.data.images?.[0];
		this.sendSocketNotification("BING_RESULT", {
			identifier: payload.identifier,
			photo: img
				? {
						url: `https://www.bing.com${img.url}`,
						title: img.title || img.copyright
					}
				: null
		});
	}
});
