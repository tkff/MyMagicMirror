Module.register("textblock", {
	defaults: {
		text: "Hello, Mirror!",
		markdown: true,
		align: "left", // left | center | right
		size: "normal", // small | normal | large | xlarge
		color: null,
		classes: ""
	},

	getStyles () {
		return ["textblock.css"];
	},

	getDom () {
		const wrapper = document.createElement("div");
		wrapper.className = `textblock size-${this.config.size} align-${this.config.align}`;
		if (this.config.classes) wrapper.className += ` ${this.config.classes}`;
		if (this.config.color) wrapper.style.color = this.config.color;

		const raw = String(this.config.text ?? "");
		if (this.config.markdown) {
			wrapper.innerHTML = this.renderMarkdown(raw);
		} else {
			wrapper.textContent = raw;
		}
		return wrapper;
	},

	/**
	 * Minimal safe markdown: escape HTML, then apply a small subset.
	 * Supports: **bold**, *italic*, `code`, [label](url), newlines → <br>
	 * @param {string} input
	 * @returns {string}
	 */
	renderMarkdown (input) {
		let text = input
			.replaceAll("&", "&amp;")
			.replaceAll("<", "&lt;")
			.replaceAll(">", "&gt;");

		text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
		text = text.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
		text = text.replace(/\*([^*]+)\*/g, "<em>$1</em>");
		text = text.replace(/`([^`]+)`/g, "<code>$1</code>");
		text = text.replace(/\n/g, "<br>");
		return text;
	}
});
