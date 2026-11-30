Module.register("googlemap", {
	defaults: {
		lat: 60.17,
		lon: 24.94,
		zoom: 12,
		width: "100%",
		height: "280px",
		// Optional Google Maps Embed API key. Without key, uses OSM embed fallback.
		apiKey: null,
		mode: "place", // place | view
		query: ""
	},

	getStyles () {
		return ["googlemap.css"];
	},

	getDom () {
		const wrap = document.createElement("div");
		wrap.className = "googlemap";
		const frame = document.createElement("iframe");
		frame.style.width = this.config.width;
		frame.style.height = this.config.height;
		frame.style.border = "0";
		frame.loading = "lazy";
		frame.referrerPolicy = "no-referrer-when-downgrade";

		if (this.config.apiKey) {
			const q = encodeURIComponent(this.config.query || `${this.config.lat},${this.config.lon}`);
			frame.src = `https://www.google.com/maps/embed/v1/${this.config.mode}?key=${encodeURIComponent(this.config.apiKey)}&q=${q}&zoom=${this.config.zoom}`;
		} else {
			const delta = 0.08 / Math.max(1, this.config.zoom / 8);
			const bbox = [
				this.config.lon - delta,
				this.config.lat - delta,
				this.config.lon + delta,
				this.config.lat + delta
			].join("%2C");
			frame.src = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${this.config.lat}%2C${this.config.lon}`;
		}

		wrap.appendChild(frame);
		return wrap;
	}
});
