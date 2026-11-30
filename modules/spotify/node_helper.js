const NodeHelper = require("node_helper");
const { fetchJson } = require("../../../js/services/fetch_json");

module.exports = NodeHelper.create({
	async socketNotificationReceived (notification, payload) {
		if (notification !== "SPOTIFY_FETCH") return;
		if (!payload.accessToken) {
			this.sendSocketNotification("SPOTIFY_RESULT", {
				identifier: payload.identifier,
				error: "Spotify accessToken required"
			});
			return;
		}
		const result = await fetchJson("https://api.spotify.com/v1/me/player/currently-playing", {
			forceJson: true,
			headers: { Authorization: `Bearer ${payload.accessToken}` }
		});
		if (!result.ok) {
			// 204 no content comes back as fetch error sometimes — treat empty as nothing playing
			this.sendSocketNotification("SPOTIFY_RESULT", {
				identifier: payload.identifier,
				track: null,
				error: result.error === "HTTP 204" ? null : result.error
			});
			return;
		}
		const item = result.data?.item;
		if (!item) {
			this.sendSocketNotification("SPOTIFY_RESULT", { identifier: payload.identifier, track: null });
			return;
		}
		this.sendSocketNotification("SPOTIFY_RESULT", {
			identifier: payload.identifier,
			track: {
				name: item.name,
				artists: (item.artists || []).map((a) => a.name).join(", "),
				image: item.album?.images?.[1]?.url || item.album?.images?.[0]?.url || null
			}
		});
	}
});
