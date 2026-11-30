Module.register("redditphotos", {
	defaults: {
		subreddit: "EarthPorn",
		limit: 1,
		updateInterval: 30 * 60 * 1000,
		width: "100%",
		height: "240px",
		objectFit: "cover",
		showTitle: true
	},
	start () {
		this.posts = [];
		this.refresh();
		this.timer = setInterval(() => this.refresh(), this.config.updateInterval);
	},
	getStyles () {
		return ["redditphotos.css"];
	},
	refresh () {
		this.sendSocketNotification("REDDIT_FETCH", {
			identifier: this.identifier,
			subreddit: this.config.subreddit,
			limit: this.config.limit
		});
	},
	socketNotificationReceived (notification, payload) {
		if (payload?.identifier && payload.identifier !== this.identifier) return;
		if (notification === "REDDIT_RESULT") {
			this.posts = payload.posts || [];
			this.updateDom(200);
		}
	},
	getDom () {
		const wrap = document.createElement("div");
		wrap.className = "redditphotos";
		const post = this.posts[0];
		if (!post) {
			wrap.textContent = "…";
			return wrap;
		}
		const img = document.createElement("img");
		img.src = post.url;
		img.alt = post.title || "";
		img.style.width = this.config.width;
		img.style.height = this.config.height;
		img.style.objectFit = this.config.objectFit;
		wrap.appendChild(img);
		if (this.config.showTitle) {
			const t = document.createElement("div");
			t.className = "title";
			t.textContent = post.title;
			wrap.appendChild(t);
		}
		return wrap;
	}
});
