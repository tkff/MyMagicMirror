Module.register("immichphotos", {
	defaults: {
		baseUrl: "",
		apiKey: "",
		albumId: "",
		updateInterval: 15 * 60 * 1000,
		width: "100%",
		height: "240px",
		objectFit: "cover"
	},
	start () {
		this.photo = null;
		this.error = null;
		this.refresh();
		this.timer = setInterval(() => this.refresh(), this.config.updateInterval);
	},
	getStyles () {
		return ["immichphotos.css"];
	},
	refresh () {
		this.sendSocketNotification("IMMICH_FETCH", {
			identifier: this.identifier,
			baseUrl: this.config.baseUrl,
			apiKey: this.config.apiKey,
			albumId: this.config.albumId
		});
	},
	socketNotificationReceived (notification, payload) {
		if (payload?.identifier && payload.identifier !== this.identifier) return;
		if (notification === "IMMICH_RESULT") {
			this.photo = payload.photo;
			this.error = payload.error || null;
			this.updateDom(200);
		}
	},
	getDom () {
		const wrap = document.createElement("div");
		wrap.className = "immichphotos";
		if (this.error) {
			wrap.textContent = this.error;
			return wrap;
		}
		if (!this.photo) {
			wrap.textContent = "…";
			return wrap;
		}
		const img = document.createElement("img");
		img.src = this.photo.url;
		img.alt = this.photo.title || "Immich";
		img.style.width = this.config.width;
		img.style.height = this.config.height;
		img.style.objectFit = this.config.objectFit;
		wrap.appendChild(img);
		return wrap;
	}
});
