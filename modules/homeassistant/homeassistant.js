Module.register("homeassistant", {
	defaults: {
		baseUrl: "",
		token: "",
		entities: [], // ["sensor.outdoor_temperature", "light.living_room"]
		updateInterval: 30 * 1000
	},
	start () {
		this.states = [];
		this.error = null;
		this.refresh();
		this.timer = setInterval(() => this.refresh(), this.config.updateInterval);
	},
	getStyles () {
		return ["homeassistant.css"];
	},
	refresh () {
		this.sendSocketNotification("HA_FETCH", {
			identifier: this.identifier,
			baseUrl: this.config.baseUrl,
			token: this.config.token,
			entities: this.config.entities
		});
	},
	socketNotificationReceived (notification, payload) {
		if (payload?.identifier && payload.identifier !== this.identifier) return;
		if (notification === "HA_RESULT") {
			this.states = payload.states || [];
			this.error = payload.error || null;
			this.updateDom(200);
		}
	},
	getDom () {
		const wrap = document.createElement("div");
		wrap.className = "homeassistant";
		if (this.error) {
			wrap.textContent = this.error;
			return wrap;
		}
		if (!this.states.length) {
			wrap.textContent = "…";
			return wrap;
		}
		for (const s of this.states) {
			const row = document.createElement("div");
			row.className = "ha-row";
			const name = s.attributes?.friendly_name || s.entity_id;
			const unit = s.attributes?.unit_of_measurement || "";
			row.innerHTML = `<span class="name">${name}</span><span class="state">${s.state}${unit ? ` ${unit}` : ""}</span>`;
			wrap.appendChild(row);
		}
		return wrap;
	}
});
