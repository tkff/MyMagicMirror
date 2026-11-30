Module.register("jsondata", {
	defaults: {
		url: "",
		method: "GET",
		headers: {},
		body: null,
		updateInterval: 5 * 60 * 1000,
		path: "", // dot path into JSON, e.g. "main.temp" — empty = whole payload
		template: "{{value}}", // {{value}} replaced with extracted value (stringified if object)
		asText: false, // treat response as plain text
		fallback: "—",
		label: "",
		size: "normal"
	},

	start () {
		Log.info(`Starting module: ${this.name}`);
		this.payload = null;
		this.error = null;
		this.fetchData();
		if (this.config.updateInterval > 0) {
			this.timer = setInterval(() => this.fetchData(), this.config.updateInterval);
		}
	},

	getStyles () {
		return ["jsondata.css"];
	},

	fetchData () {
		if (!this.config.url) {
			this.error = "No URL configured";
			this.updateDom(200);
			return;
		}
		this.sendSocketNotification("JSONDATA_FETCH", {
			identifier: this.identifier,
			url: this.config.url,
			method: this.config.method,
			headers: this.config.headers,
			body: this.config.body,
			asText: this.config.asText
		});
	},

	socketNotificationReceived (notification, payload) {
		if (payload?.identifier && payload.identifier !== this.identifier) return;
		if (notification === "JSONDATA_RESULT") {
			this.payload = payload.data;
			this.error = null;
			this.updateDom(200);
		}
		if (notification === "JSONDATA_ERROR") {
			this.error = payload?.message || "Fetch failed";
			this.updateDom(200);
		}
	},

	extract (data, path) {
		if (!path) return data;
		const parts = String(path).split(".").filter(Boolean);
		let cur = data;
		for (const part of parts) {
			if (cur == null) return undefined;
			cur = cur[part];
		}
		return cur;
	},

	formatValue (value) {
		if (value === undefined || value === null) return this.config.fallback;
		if (typeof value === "object") return JSON.stringify(value, null, 2);
		return String(value);
	},

	getDom () {
		const wrapper = document.createElement("div");
		wrapper.className = `jsondata size-${this.config.size}`;

		if (this.config.label) {
			const label = document.createElement("div");
			label.className = "jsondata-label";
			label.textContent = this.config.label;
			wrapper.appendChild(label);
		}

		const body = document.createElement("div");
		body.className = "jsondata-value";

		if (this.error) {
			body.textContent = this.error;
			body.classList.add("error");
		} else if (this.payload === null) {
			body.textContent = "…";
		} else {
			const extracted = this.config.asText ? this.payload : this.extract(this.payload, this.config.path);
			const formatted = this.formatValue(extracted);
			const rendered = String(this.config.template || "{{value}}").replaceAll("{{value}}", formatted);
			body.textContent = rendered;
		}

		wrapper.appendChild(body);
		return wrapper;
	}
});
