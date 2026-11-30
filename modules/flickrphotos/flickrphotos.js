Module.register("flickrphotos", {
	defaults: {
		apiKey: "",
		userId: "",
		photosetId: "",
		tags: "",
		updateInterval: 30 * 60 * 1000,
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
		return ["flickrphotos.css"];
	},
	refresh () {
		this.sendSocketNotification("FLICKR_FETCH", {
			identifier: this.identifier,
			apiKey: this.config.apiKey,
			userId: this.config.userId,
			photosetId: this.config.photosetId,
			tags: this.config.tags
		});
	},
	socketNotificationReceived (notification, payload) {
		if (payload?.identifier && payload.identifier !== this.identifier) return;
		if (notification === "FLICKR_RESULT") {
			this.photo = payload.photo;
			this.error = payload.error || null;
			this.updateDom(200);
		}
	},
	getDom () {
		const wrap = document.createElement("div");
		wrap.className = "flickrphotos";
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
		img.alt = this.photo.title || "";
		img.style.width = this.config.width;
		img.style.height = this.config.height;
		img.style.objectFit = this.config.objectFit;
		wrap.appendChild(img);
		return wrap;
	}
});
