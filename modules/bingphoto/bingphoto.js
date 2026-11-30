Module.register("bingphoto", {
	defaults: {
		market: "en-US",
		updateInterval: 6 * 60 * 60 * 1000,
		showCaption: true,
		width: "100%",
		height: "240px",
		objectFit: "cover"
	},
	start () {
		this.photo = null;
		this.refresh();
		this.timer = setInterval(() => this.refresh(), this.config.updateInterval);
	},
	getStyles () {
		return ["bingphoto.css"];
	},
	refresh () {
		this.sendSocketNotification("BING_FETCH", { identifier: this.identifier, market: this.config.market });
	},
	socketNotificationReceived (notification, payload) {
		if (payload?.identifier && payload.identifier !== this.identifier) return;
		if (notification === "BING_RESULT") {
			this.photo = payload.photo;
			this.updateDom(200);
		}
	},
	getDom () {
		const wrap = document.createElement("div");
		wrap.className = "bingphoto";
		if (!this.photo) {
			wrap.textContent = "…";
			return wrap;
		}
		const img = document.createElement("img");
		img.src = this.photo.url;
		img.alt = this.photo.title || "Bing photo";
		img.style.width = this.config.width;
		img.style.height = this.config.height;
		img.style.objectFit = this.config.objectFit;
		wrap.appendChild(img);
		if (this.config.showCaption && this.photo.title) {
			const cap = document.createElement("div");
			cap.className = "caption";
			cap.textContent = this.photo.title;
			wrap.appendChild(cap);
		}
		return wrap;
	}
});
