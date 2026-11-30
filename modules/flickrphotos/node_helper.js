const NodeHelper = require("node_helper");
const { fetchJson } = require("../../../js/services/fetch_json");

module.exports = NodeHelper.create({
	async socketNotificationReceived (notification, payload) {
		if (notification !== "FLICKR_FETCH") return;
		if (!payload.apiKey) {
			this.sendSocketNotification("FLICKR_RESULT", { identifier: payload.identifier, error: "Flickr apiKey required" });
			return;
		}

		let url;
		if (payload.photosetId && payload.userId) {
			url = `https://www.flickr.com/services/rest/?method=flickr.photosets.getPhotos&api_key=${encodeURIComponent(payload.apiKey)}&photoset_id=${encodeURIComponent(payload.photosetId)}&user_id=${encodeURIComponent(payload.userId)}&per_page=20&format=json&nojsoncallback=1&extras=url_l,url_c`;
		} else if (payload.tags) {
			url = `https://www.flickr.com/services/rest/?method=flickr.photos.search&api_key=${encodeURIComponent(payload.apiKey)}&tags=${encodeURIComponent(payload.tags)}&per_page=20&format=json&nojsoncallback=1&extras=url_l,url_c&sort=interestingness-desc`;
		} else if (payload.userId) {
			url = `https://www.flickr.com/services/rest/?method=flickr.people.getPublicPhotos&api_key=${encodeURIComponent(payload.apiKey)}&user_id=${encodeURIComponent(payload.userId)}&per_page=20&format=json&nojsoncallback=1&extras=url_l,url_c`;
		} else {
			this.sendSocketNotification("FLICKR_RESULT", { identifier: payload.identifier, error: "Set userId, photosetId, or tags" });
			return;
		}

		const result = await fetchJson(url, { forceJson: true });
		if (!result.ok) {
			this.sendSocketNotification("FLICKR_RESULT", { identifier: payload.identifier, error: result.error });
			return;
		}
		const photos = result.data.photoset?.photo || result.data.photos?.photo || [];
		if (!photos.length) {
			this.sendSocketNotification("FLICKR_RESULT", { identifier: payload.identifier, error: "No photos" });
			return;
		}
		const pick = photos[Math.floor(Math.random() * photos.length)];
		this.sendSocketNotification("FLICKR_RESULT", {
			identifier: payload.identifier,
			photo: { title: pick.title, url: pick.url_l || pick.url_c }
		});
	}
});
