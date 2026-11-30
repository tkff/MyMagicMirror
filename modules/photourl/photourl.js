Module.register("photourl", {
	defaults: {
		url: "",
		mediaId: null, // filename from media library → /media/<id>
		width: "100%",
		height: "auto",
		objectFit: "contain", // contain | cover | fill
		opacity: 1,
		borderRadius: "0",
		alt: ""
	},

	getStyles () {
		return ["photourl.css"];
	},

	resolveSrc () {
		if (this.config.mediaId) {
			return `/media/${encodeURIComponent(this.config.mediaId)}`;
		}
		return this.config.url || "";
	},

	getDom () {
		const wrapper = document.createElement("div");
		wrapper.className = "photourl";

		const src = this.resolveSrc();
		if (!src) {
			wrapper.textContent = "No image URL / mediaId";
			return wrapper;
		}

		const img = document.createElement("img");
		img.src = src;
		img.alt = this.config.alt || "";
		img.style.width = this.config.width;
		img.style.height = this.config.height;
		img.style.objectFit = this.config.objectFit;
		img.style.opacity = String(this.config.opacity);
		img.style.borderRadius = this.config.borderRadius;
		wrapper.appendChild(img);
		return wrapper;
	}
});
