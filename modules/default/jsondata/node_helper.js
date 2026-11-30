const NodeHelper = require("node_helper");
const Log = require("logger");

module.exports = NodeHelper.create({
	start () {
		Log.log("Starting node helper: jsondata");
	},

	async socketNotificationReceived (notification, payload) {
		if (notification !== "JSONDATA_FETCH") return;

		try {
			const headers = { ...(payload.headers || {}) };
			const options = {
				method: payload.method || "GET",
				headers
			};

			if (payload.body != null && options.method !== "GET" && options.method !== "HEAD") {
				if (typeof payload.body === "object") {
					options.body = JSON.stringify(payload.body);
					if (!headers["Content-Type"] && !headers["content-type"]) {
						headers["Content-Type"] = "application/json";
					}
				} else {
					options.body = String(payload.body);
				}
			}

			const response = await fetch(payload.url, options);
			if (!response.ok) {
				throw new Error(`HTTP ${response.status}`);
			}

			const identifier = payload.identifier;
			if (payload.asText) {
				const text = await response.text();
				this.sendSocketNotification("JSONDATA_RESULT", { identifier, data: text });
				return;
			}

			const data = await response.json();
			this.sendSocketNotification("JSONDATA_RESULT", { identifier, data });
		} catch (err) {
			Log.error(`jsondata: ${err.message}`);
			this.sendSocketNotification("JSONDATA_ERROR", { identifier: payload.identifier, message: err.message });
		}
	}
});
