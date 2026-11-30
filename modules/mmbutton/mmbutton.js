Module.register("mmbutton", {
	defaults: {
		label: "Switch screen",
		action: "screen", // screen | url | notification
		screenId: null,
		url: null,
		notification: null,
		payload: {},
		style: "default", // default | ghost | accent
		align: "center"
	},

	getStyles () {
		return ["mmbutton.css"];
	},

	getDom () {
		const wrapper = document.createElement("div");
		wrapper.className = `mm-button-wrap align-${this.config.align}`;

		const btn = document.createElement("button");
		btn.type = "button";
		btn.className = `mm-button style-${this.config.style}`;
		btn.textContent = this.config.label;
		btn.addEventListener("click", () => this.handleClick());
		wrapper.appendChild(btn);
		return wrapper;
	},

	async handleClick () {
		const action = this.config.action;
		try {
			if (action === "url" && this.config.url) {
				window.open(this.config.url, "_blank", "noopener,noreferrer");
				return;
			}
			if (action === "notification" && this.config.notification) {
				this.sendNotification(this.config.notification, this.config.payload || {});
				return;
			}
			if (action === "screen" && this.config.screenId) {
				const base = (typeof config !== "undefined" && config.basePath) || "/";
				const endpoint = `${base}api/layout/active-screen`.replace("//", "/");
				const res = await fetch(endpoint, {
					method: "POST",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify({ screenId: this.config.screenId })
				});
				if (!res.ok) {
					const data = await res.json().catch(() => ({}));
					throw new Error(data.error || res.statusText);
				}
				// admin_client listens for reload; also force local reload as fallback
				setTimeout(() => window.location.reload(), 400);
				return;
			}
			Log.warn("mmbutton: no valid action configured");
		} catch (err) {
			Log.error(`mmbutton: ${err.message}`);
		}
	}
});
