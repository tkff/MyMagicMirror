Module.register("spotify", {
	defaults: {
		accessToken: "",
		updateInterval: 15 * 1000
	},
	start () {
		this.track = null;
		this.error = null;
		this.refresh();
		this.timer = setInterval(() => this.refresh(), this.config.updateInterval);
	},
	getStyles () {
		return ["spotify.css"];
	},
	refresh () {
		this.sendSocketNotification("SPOTIFY_FETCH", {
			identifier: this.identifier,
			accessToken: this.config.accessToken
		});
	},
	socketNotificationReceived (notification, payload) {
		if (payload?.identifier && payload.identifier !== this.identifier) return;
		if (notification === "SPOTIFY_RESULT") {
			this.track = payload.track;
			this.error = payload.error || null;
			this.updateDom(200);
		}
	},
	getDom () {
		const wrap = document.createElement("div");
		wrap.className = "spotify";
		if (this.error) {
			wrap.textContent = this.error;
			return wrap;
		}
		if (!this.track) {
			wrap.textContent = "Nothing playing";
			return wrap;
		}
		if (this.track.image) {
			const img = document.createElement("img");
			img.src = this.track.image;
			img.alt = "";
			wrap.appendChild(img);
		}
		const meta = document.createElement("div");
		meta.className = "meta";
		meta.innerHTML = `<div class="title">${this.track.name}</div><div class="artist">${this.track.artists}</div>`;
		wrap.appendChild(meta);
		return wrap;
	}
});
