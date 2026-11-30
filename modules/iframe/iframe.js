Module.register("iframe", {
	defaults: {
		url: "https://magicmirror.builders",
		width: "100%",
		height: "400px",
		border: "none",
		scrolling: "no", // yes | no | auto
		background: "transparent",
		refreshInterval: 0 // ms; 0 = never
	},

	start () {
		Log.info(`Starting module: ${this.name}`);
		this.frameKey = Date.now();
		if (this.config.refreshInterval > 0) {
			this.timer = setInterval(() => {
				this.frameKey = Date.now();
				this.updateDom(0);
			}, this.config.refreshInterval);
		}
	},

	suspend () {
		if (this.timer) clearInterval(this.timer);
	},

	getStyles () {
		return ["iframe.css"];
	},

	getDom () {
		const wrapper = document.createElement("div");
		wrapper.className = "mm-iframe";

		if (!this.config.url) {
			wrapper.textContent = "No URL configured";
			return wrapper;
		}

		const frame = document.createElement("iframe");
		const sep = this.config.url.includes("?") ? "&" : "?";
		frame.src = this.config.refreshInterval > 0 ? `${this.config.url}${sep}_mm=${this.frameKey}` : this.config.url;
		frame.width = "100%";
		frame.style.width = this.config.width;
		frame.style.height = this.config.height;
		frame.style.border = this.config.border;
		frame.style.background = this.config.background;
		frame.scrolling = this.config.scrolling;
		frame.setAttribute("loading", "lazy");
		frame.setAttribute("referrerpolicy", "no-referrer");
		frame.setAttribute("sandbox", "allow-scripts allow-same-origin allow-forms allow-popups");
		wrapper.appendChild(frame);
		return wrapper;
	}
});
