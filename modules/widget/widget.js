Module.register("widget", {
	defaults: {
		html: "<div style='padding:1rem'>Custom widget</div>",
		css: "",
		js: "",
		width: "100%",
		height: "240px",
		sandbox: "allow-scripts allow-same-origin"
	},

	getStyles () {
		return ["widget.css"];
	},

	getDom () {
		const wrap = document.createElement("div");
		wrap.className = "mm-widget";
		const frame = document.createElement("iframe");
		frame.style.width = this.config.width;
		frame.style.height = this.config.height;
		frame.style.border = "0";
		frame.setAttribute("sandbox", this.config.sandbox);
		const doc = `<!doctype html><html><head><meta charset="utf-8"><style>
			html,body{margin:0;padding:0;background:transparent;color:#fff;font-family:sans-serif}
			${this.config.css || ""}
		</style></head><body>${this.config.html || ""}<script>${this.config.js || ""}<\/script></body></html>`;
		frame.srcdoc = doc;
		wrap.appendChild(frame);
		return wrap;
	}
});
