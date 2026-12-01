const NodeHelper = require("node_helper");
const QRCode = require("qrcode");
const Log = require("logger");
const { buildQrPayload, hexWithOpacity } = require("./payload");

module.exports = NodeHelper.create({
	start () {
		Log.log("Starting node helper: qrcode");
	},

	socketNotificationReceived (notification, payload) {
		if (notification !== "QRCODE_GENERATE") return;

		const options = {
			errorCorrectionLevel: payload.errorCorrectionLevel || "M",
			type: "image/png",
			margin: payload.margin ?? 1,
			width: payload.width || 180,
			color: {
				dark: payload.colorDark || "#000000",
				light: hexWithOpacity(payload.colorLight || "#ffffff", payload.backgroundOpacity)
			}
		};

		let content;
		try {
			content = buildQrPayload(payload.content || { text: payload.text });
		} catch (err) {
			Log.error("qrcode:", err.message);
			this.sendSocketNotification("QRCODE_ERROR", { identifier: payload.identifier, message: err.message });
			return;
		}

		QRCode.toDataURL(content, options)
			.then((dataUrl) => {
				this.sendSocketNotification("QRCODE_READY", { identifier: payload.identifier, dataUrl });
			})
			.catch((err) => {
				Log.error("qrcode:", err.message);
				this.sendSocketNotification("QRCODE_ERROR", { identifier: payload.identifier, message: err.message });
			});
	}
});
