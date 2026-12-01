// MMM-Wallpaper.js

Module.register("Wallpaper", {

	/**
	 * Default module config
	 */
	defaults: {
		// Relative to this module directory (modules/Wallpaper/Wallpapers).
		// Also accepts absolute local: paths and http(s) image URLs.
		source: "local:Wallpapers",
		updateInterval: 60 * 60 * 1000,
		slideInterval: 5 * 60 * 1000,
		maximumEntries: 10,
		// Dim enough for mirror overlays on a portrait panel.
		filter: "grayscale(0.35) brightness(0.45)",
		// Use "vertical" for portrait mirrors; "auto" follows the viewport.
		orientation: "vertical",
		caption: false,
		crossfade: true,
		maxWidth: Number.MAX_SAFE_INTEGER,
		maxHeight: Number.MAX_SAFE_INTEGER,
		nsfw: true,
		size: "cover",
		// Overall layer opacity (0–1). Crossfade still animates image opacity 0→1.
		opacity: 1,
		shuffle: true,
		addCacheBuster: true,
		userPresenceAction: "none",
		fillRegion: true,
		width: "auto",
		height: "auto",
		flickrApiKey: "",
		flickrDataCacheTime: 24 * 60 * 60 * 1000,
		flickrResultsPerPage: 500, // Flickr API is limited to 500 photos per page
		fadeEdges: false
	},

	/**
	 * Returns the stylesheets required by this module
	 * @returns {void}
	 */
	getStyles () {
		return ["Wallpaper.css"];
	},

	/**
	 * Called when the module is started
	 * @returns {void}
	 */
	start () {
		this.loadNextImageTimer = null;
		this.updateTimer = null;
		this.imageIndex = -1;
		this.images = [];

		this.wrapper = document.createElement("div");
		this.wrapper.className = "MMM-Wallpaper";

		this.content = document.createElement("div");
		this.wrapper.appendChild(this.content);

		this.title = document.createElement("div");
		this.title.className = "title";
		this.content.appendChild(this.title);

		if (this.config.fadeEdges) {
			this.topGradient = document.createElement("div");
			this.topGradient.className = "top-gradient";
			this.content.appendChild(this.topGradient);

			this.bottomGradient = document.createElement("div");
			this.bottomGradient.className = "bottom-gradient";
			this.content.appendChild(this.bottomGradient);
		}

		if (this.config.fillRegion) {
			this.content.className = "content-fill";
		} else {
			this.content.className = "content";
			this.content.style.width = this.config.width;
			this.content.style.height = this.config.height;
		}

		this.applyLayerOpacity();

		this.imageElement = null;
		this.nextImageElement = null;

		this.getData();
		this.updateTimer = setInterval(() => this.getData(), this.config.updateInterval);
	},

	/**
	 * Apply screen-level opacity to the wallpaper layer (not per-image crossfade).
	 */
	applyLayerOpacity () {
		const opacity = Number(this.config.opacity);
		this.wrapper.style.opacity = Number.isFinite(opacity)
			? String(Math.min(1, Math.max(0, opacity)))
			: "1";
	},

	/**
	 * Handles notifications received by the module
	 * @param {string} notification - The notification type.
	 * @param {*} payload - The payload sent from the core.
	 * @param {object} sender - The sender of the notification.
	 * @returns {void}
	 */
	notificationReceived (notification, payload, sender) {
		if (notification === "MODULE_DOM_CREATED" && this.config.userPresenceAction === "show") {
			this.hide();
		} else if (notification === "LOAD_NEXT_WALLPAPER") {
			this.loadNextImage();
		} else if (notification === "USER_PRESENCE") {
			if (this.config.userPresenceAction === "show") {
				payload ? this.show() : this.hide();
			} else if (this.config.userPresenceAction === "hide") {
				payload ? this.hide() : this.show();
			}
		} else if (notification === "UPDATE_WALLPAPER_CONFIG") {
			if (typeof payload === "string" || payload instanceof String) {
				this.config.source = payload;
			} else if (typeof payload === "object" && payload !== null) {
				Object.assign(this.config, payload);
			}
			this.applyLayerOpacity();
			clearInterval(this.updateTimer);
			this.getData();
			this.updateTimer = setInterval(() => this.getData(), this.config.updateInterval);
		}
	},

	/**
	 * Handles socket notifications from node_helper
	 * @param {string} notification - The notification type.
	 * @param {*} payload - The payload sent from the module.
	 * @returns {void}
	 */
	socketNotificationReceived (notification, payload) {
		if (notification === "WALLPAPERS") {
			if (
				payload.orientation === this.getOrientation()
				&& ((Array.isArray(this.config.source) && this.config.source.includes(payload.source))
				  || (!Array.isArray(this.config.source) && this.config.source === payload.source))
			) {
				this.images = Array.isArray(payload.images)
					? payload.images.slice(0, this.config.maximumEntries)
					: [];
				// Prevent division by zero
				if (this.images.length > 0) {
					this.imageIndex = this.imageIndex % this.images.length;
				} else {
					this.imageIndex = -1;
				}

				if (this.imageElement === null && this.images.length > 0) {
					this.loadNextImage();
				}
			}
		}
	},

	/**
	 * Requests new wallpaper data from node_helper
	 */
	getData () {
		const config = { ...this.config };
		config.orientation = this.getOrientation();
		this.sendSocketNotification("FETCH_WALLPAPERS", config);
	},

	/**
	 * Determines the current orientation
	 * @returns {string} The current orientation ('vertical' or 'horizontal')
	 */
	getOrientation () {
		if (this.config.orientation === "auto") {
			const viewport = this.getViewport();
			return viewport.width < viewport.height ? "vertical" : "horizontal";
		}
		return this.config.orientation;
	},

	/**
	 * Called when an image is loaded
	 * @param {object} imageData - The image data object.
	 * @param {HTMLElement} element - The DOM element.
	 * @returns {Function} The onload handler function.
	 */
	onImageLoaded (imageData, element) {
		return () => {
			this.resetLoadImageTimer();
			element.className = `wallpaper ${this.config.crossfade ? "crossfade-image" : ""}`;
			element.style.opacity = 1;
			this.title.style.display = "none";
			setTimeout(() => {
				const caption = imageData.caption;
				if (this.config.caption && caption) {
					this.title.innerHTML = caption;
					this.title.style.display = "initial";
				}
				if (this.imageElement !== null && this.content.contains(this.imageElement)) {
					this.content.removeChild(this.imageElement);
				}
				this.imageElement = this.nextImageElement;
				this.nextImageElement = null;
			}, this.config.crossfade ? 1000 : 0);
		};
	},

	/**
	 * Called when an image fails to load
	 * @param {HTMLElement} element - The DOM element.
	 * @returns {Function} The onerror handler function.
	 */
	onImageError (element) {
		return () => {
			Log.error("MMM-Wallpaper: Failed to load image");
			if (element && this.content.contains(element)) {
				this.content.removeChild(element);
			}
			// Try loading next image after a short delay
			if (this.images.length > 0) {
				setTimeout(() => this.loadNextImage(), 2000);
			}
		};
	},

	/**
	 * Creates an image element for the given image data
	 * @param {object} imageData - The image data object.
	 * @returns {HTMLElement} The created image element.
	 */
	createImage (imageData) {
		const img = document.createElement("img");
		img.style.filter = this.config.filter;
		img.style["object-fit"] = this.config.size;
		img.style.opacity = 0;
		img.onload = this.onImageLoaded(imageData, img);
		img.onerror = this.onImageError(img);
		img.src = this.getImageUrl(imageData);
		return img;
	},

	/**
	 * Returns the DOM element for this module
	 * @returns {void}
	 */
	getDom () {
		return this.wrapper;
	},

	/**
	 * Gets the current viewport size
	 * @returns {void}
	 */
	getViewport () {
		const w = window;
		const e = document.documentElement;
		const g = document.body;
		return {
			width: w.innerWidth || e.clientWidth || g.clientWidth,
			height: w.innerHeight || e.clientHeight || g.clientHeight
		};
	},

	/**
	 * Gets the best image URL for the current viewport and config
	 * @param {object} image - The image object.
	 * @returns {string} The best image URL for the current viewport and config.
	 */
	getImageUrl (image) {
		const viewport = this.getViewport();
		let url = image.url;
		if (Array.isArray(image.variants)) {
			for (const variant of image.variants) {
				if (variant.width > this.config.maxWidth || variant.height > this.config.maxHeight) {
					break;
				}
				url = variant.url;
				if (variant.width >= viewport.width && variant.height >= viewport.height) {
					break;
				}
			}
		}
		return url;
	},

	/**
	 * Loads the next image in the list
	 * @returns {void}
	 */
	loadNextImage () {
		this.resetLoadImageTimer();
		if (this.nextImageElement !== null) {
			this.nextImageElement.onload = null;
			this.content.removeChild(this.nextImageElement);
			this.nextImageElement = null;
		}
		if (!Array.isArray(this.images) || this.images.length === 0) return;
		this.imageIndex = (this.imageIndex + 1) % this.images.length;
		const nextImageData = this.images[this.imageIndex];
		if (nextImageData) {
			this.nextImageElement = this.createImage(nextImageData);
			this.content.insertBefore(this.nextImageElement, this.title);
		}
	},

	/**
	 * Resets the timer for loading the next image
	 * @returns {void}
	 */
	resetLoadImageTimer () {
		if (this.config.slideInterval > 0) {
			clearTimeout(this.loadNextImageTimer);
			this.loadNextImageTimer = setTimeout(() => this.loadNextImage(), this.config.slideInterval);
		}
	},

	/**
	 * Called when the module is suspended (hidden)
	 * Cleans up timers to prevent memory leaks
	 * @returns {void}
	 */
	suspend () {
		if (this.updateTimer) {
			clearInterval(this.updateTimer);
			this.updateTimer = null;
		}
		if (this.loadNextImageTimer) {
			clearTimeout(this.loadNextImageTimer);
			this.loadNextImageTimer = null;
		}
	},

	/**
	 * Called when the module is resumed (shown)
	 * Restarts timers if needed
	 * @returns {void}
	 */
	resume () {
		if (!this.updateTimer) {
			this.getData();
			this.updateTimer = setInterval(() => this.getData(), this.config.updateInterval);
		}
		if (this.images.length > 0 && !this.imageElement && !this.nextImageElement) {
			this.loadNextImage();
		}
	}
});
// End of modernized MMM-Wallpaper.js
