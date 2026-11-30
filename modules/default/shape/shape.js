Module.register("shape", {
	defaults: {
		type: "rectangle", // rectangle | oval | line
		width: "200px",
		height: "100px",
		color: "#ffffff",
		opacity: 0.35,
		gradient: null, // e.g. "linear-gradient(135deg, #fff 0%, #3d9cf0 100%)"
		borderRadius: null,
		border: null,
		rotate: 0
	},

	getStyles () {
		return ["shape.css"];
	},

	getDom () {
		const el = document.createElement("div");
		el.className = `mm-shape type-${this.config.type}`;
		el.style.width = this.config.width;
		el.style.height = this.config.height;
		el.style.opacity = String(this.config.opacity);

		if (this.config.gradient) {
			el.style.background = this.config.gradient;
		} else {
			el.style.background = this.config.color;
		}

		if (this.config.type === "oval") {
			el.style.borderRadius = "50%";
		} else if (this.config.borderRadius) {
			el.style.borderRadius = this.config.borderRadius;
		}

		if (this.config.type === "line") {
			el.style.height = this.config.height || "2px";
			el.style.borderRadius = "0";
		}

		if (this.config.border) el.style.border = this.config.border;
		if (this.config.rotate) el.style.transform = `rotate(${this.config.rotate}deg)`;

		return el;
	}
});
