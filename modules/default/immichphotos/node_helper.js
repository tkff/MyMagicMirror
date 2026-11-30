const NodeHelper = require("node_helper");
const { fetchJson } = require("../../../js/services/fetch_json");

module.exports = NodeHelper.create({
	async socketNotificationReceived (notification, payload) {
		if (notification !== "IMMICH_FETCH") return;
		const base = String(payload.baseUrl || "").replace(/\/$/, "");
		if (!base || !payload.apiKey || !payload.albumId) {
			this.sendSocketNotification("IMMICH_RESULT", {
				identifier: payload.identifier,
				error: "Immich baseUrl, apiKey, and albumId required"
			});
			return;
		}

		const albumUrl = `${base}/api/albums/${encodeURIComponent(payload.albumId)}`;
		const result = await fetchJson(albumUrl, {
			forceJson: true,
			headers: { "x-api-key": payload.apiKey, Accept: "application/json" }
		});
		if (!result.ok) {
			this.sendSocketNotification("IMMICH_RESULT", { identifier: payload.identifier, error: result.error });
			return;
		}
		const assets = result.data.assets || [];
		const images = assets.filter((a) => a.type === "IMAGE" || a.originalMimeType?.startsWith("image/"));
		if (!images.length) {
			this.sendSocketNotification("IMMICH_RESULT", { identifier: payload.identifier, error: "No images in album" });
			return;
		}
		const pick = images[Math.floor(Math.random() * images.length)];
		const thumbUrl = `${base}/api/assets/${pick.id}/thumbnail?size=preview`;
		try {
			const imgRes = await fetch(thumbUrl, { headers: { "x-api-key": payload.apiKey } });
			if (!imgRes.ok) throw new Error(`HTTP ${imgRes.status}`);
			const buf = Buffer.from(await imgRes.arrayBuffer());
			const mime = imgRes.headers.get("content-type") || "image/jpeg";
			const dataUrl = `data:${mime};base64,${buf.toString("base64")}`;
			this.sendSocketNotification("IMMICH_RESULT", {
				identifier: payload.identifier,
				photo: { title: pick.originalFileName, url: dataUrl }
			});
		} catch (err) {
			this.sendSocketNotification("IMMICH_RESULT", { identifier: payload.identifier, error: err.message });
		}
	}
});
