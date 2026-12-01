Module.register("qrcode", {
	defaults: {
		// "" keeps the legacy behaviour: encode `url` if set, else `text`.
		type: "",
		text: "https://magicmirror.builders",
		url: "",
		ssid: "",
		password: "",
		security: "WPA",
		hidden: false,
		name: "",
		organization: "",
		phone: "",
		email: "",
		subject: "",
		message: "",
		label: "",
		width: 180,
		colorDark: "#000000",
		colorLight: "#ffffff",
		backgroundOpacity: 1,
		errorCorrectionLevel: "M",
		margin: 1
	},

	start () {
		Log.info(`Starting module: ${this.name}`);
		this.dataUrl = null;
		this.error = null;
		this.sendSocketNotification("QRCODE_GENERATE", {
			identifier: this.identifier,
			content: this.contentConfig(),
			width: this.config.width,
			colorDark: this.config.colorDark,
			colorLight: this.config.colorLight,
			backgroundOpacity: this.config.backgroundOpacity,
			errorCorrectionLevel: this.config.errorCorrectionLevel,
			margin: this.config.margin
		});
	},

	contentConfig () {
		const keys = ["type", "text", "url", "ssid", "password", "security", "hidden", "name", "organization", "phone", "email", "subject", "message"];
		return Object.fromEntries(keys.map((key) => [key, this.config[key]]));
	},

	getStyles () {
		return ["qrcode.css"];
	},

	socketNotificationReceived (notification, payload) {
		if (payload?.identifier && payload.identifier !== this.identifier) return;
		if (notification === "QRCODE_READY" && payload) {
			this.dataUrl = payload.dataUrl;
			this.error = null;
			this.updateDom(200);
		}
		if (notification === "QRCODE_ERROR") {
			this.error = payload?.message || "QR error";
			this.updateDom(200);
		}
	},

	getDom () {
		const wrapper = document.createElement("div");
		wrapper.className = "mm-qrcode";

		if (this.config.label) {
			const label = document.createElement("div");
			label.className = "mm-qrcode-label";
			label.textContent = this.config.label;
			wrapper.appendChild(label);
		}

		if (this.error) {
			wrapper.appendChild(document.createTextNode(this.error));
			return wrapper;
		}

		if (!this.dataUrl) {
			wrapper.appendChild(document.createTextNode("…"));
			return wrapper;
		}

		const img = document.createElement("img");
		img.src = this.dataUrl;
		img.width = this.config.width;
		img.height = this.config.width;
		img.alt = this.config.label || "QR Code";
		// Match the padded frame to the QR light color + opacity (default opaque).
		img.style.backgroundColor = this.backgroundCssColor();
		wrapper.appendChild(img);
		return wrapper;
	},

	backgroundCssColor () {
		const opacity = Number(this.config.backgroundOpacity);
		const alpha = Number.isFinite(opacity) ? Math.min(1, Math.max(0, opacity)) : 1;
		const raw = String(this.config.colorLight || "#ffffff").trim().replace(/^#/, "");
		let r = 255;
		let g = 255;
		let b = 255;
		if ((/^[0-9a-f]{3}$/i).test(raw)) {
			r = Number.parseInt(raw[0] + raw[0], 16);
			g = Number.parseInt(raw[1] + raw[1], 16);
			b = Number.parseInt(raw[2] + raw[2], 16);
		} else if ((/^[0-9a-f]{6}/i).test(raw)) {
			r = Number.parseInt(raw.slice(0, 2), 16);
			g = Number.parseInt(raw.slice(2, 4), 16);
			b = Number.parseInt(raw.slice(4, 6), 16);
		}
		return `rgba(${r}, ${g}, ${b}, ${alpha})`;
	}
});
