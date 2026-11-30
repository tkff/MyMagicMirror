Module.register("icons", {
	defaults: {
		icon: "fa-solid fa-house",
		size: "2em",
		color: null,
		label: "",
		align: "center"
	},

	getStyles () {
		return ["font-awesome.css", "icons.css"];
	},

	getDom () {
		const wrapper = document.createElement("div");
		wrapper.className = `mm-icons align-${this.config.align}`;

		const icon = document.createElement("i");
		icon.className = this.config.icon;
		icon.style.fontSize = this.config.size;
		if (this.config.color) icon.style.color = this.config.color;
		wrapper.appendChild(icon);

		if (this.config.label) {
			const label = document.createElement("div");
			label.className = "mm-icons-label";
			label.textContent = this.config.label;
			wrapper.appendChild(label);
		}

		return wrapper;
	}
});
