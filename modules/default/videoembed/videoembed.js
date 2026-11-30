Module.register("videoembed", {
	defaults: {
		url: "",
		provider: "auto", // auto | youtube | vimeo | url
		width: "100%",
		height: "315px",
		autoplay: false,
		mute: true,
		loop: false
	},

	getStyles () {
		return ["videoembed.css"];
	},

	resolveEmbed () {
		const raw = this.config.url || "";
		const provider = this.config.provider;
		const autoplay = this.config.autoplay ? 1 : 0;
		const mute = this.config.mute ? 1 : 0;
		const loop = this.config.loop ? 1 : 0;

		const yt = raw.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([\w-]{6,})/i);
		if ((provider === "youtube" || provider === "auto") && yt) {
			return `https://www.youtube.com/embed/${yt[1]}?autoplay=${autoplay}&mute=${mute}&loop=${loop}&playlist=${yt[1]}`;
		}
		const vim = raw.match(/vimeo\.com\/(?:video\/)?(\d+)/i);
		if ((provider === "vimeo" || provider === "auto") && vim) {
			return `https://player.vimeo.com/video/${vim[1]}?autoplay=${autoplay}&muted=${mute}&loop=${loop}`;
		}
		return raw;
	},

	getDom () {
		const wrap = document.createElement("div");
		wrap.className = "videoembed";
		const src = this.resolveEmbed();
		if (!src) {
			wrap.textContent = "No video URL";
			return wrap;
		}
		const frame = document.createElement("iframe");
		frame.src = src;
		frame.style.width = this.config.width;
		frame.style.height = this.config.height;
		frame.allow = "accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture";
		frame.setAttribute("allowfullscreen", "true");
		frame.referrerPolicy = "strict-origin-when-cross-origin";
		wrap.appendChild(frame);
		return wrap;
	}
});
