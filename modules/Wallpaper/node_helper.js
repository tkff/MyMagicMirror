"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const http = require("http");
const https = require("https");
const express = require("express");
const NodeHelper = require("node_helper");
const Log = require("logger");
const { createFlickr } = require("flickr-sdk");
const { NodeCache } = require("@cacheable/node-cache");

// Use node-fetch for Node.js environments
let fetch;
try {
	fetch = require("node-fetch");
} catch (e) {
	// Fallback to global fetch if available (Node 18+)
	if (typeof globalThis.fetch === "function") {
		fetch = globalThis.fetch;
	} else {
		Log.error("MMM-Wallpaper: fetch is not available. Please install node-fetch.");
	}
}

/**
 * Shuffle an array.
 * @param {Array} a - The array to shuffle.
 * @returns {Array} The shuffled array.
 */
const shuffle = (a) => {
	const source = a.slice(0);
	const result = [];
	for (let i = a.length; i > 0; --i) {
		const j = Math.floor(Math.random() * i);
		result.push(source[j]);
		source[j] = source[i - 1];
	}
	return result;
};

/**
 * Parse a value as boolean.
 * @param {*} val - The value to parse.
 * @returns {boolean} True if value is truthy, false otherwise.
 */
const parseBool = (val) => {
	const num = +val;
	return !!(val && isNaN(num) ? String(val).toLowerCase().replace(!1, "") : num);
};

/**
 * Pick a random element from an array or return the value.
 * @param {*} a - The array or value.
 * @returns {*} The picked value.
 */
const pick = (a) => (Array.isArray(a) ? a[Math.floor(Math.random() * a.length)] : a);

/**
 * Zero pad a number.
 * @param {number} n - The number to pad.
 * @returns {string} The zero-padded number as a string.
 */
const z = (n) => ((0 <= n && n < 10) ? "0" : "") + n;

/**
 * Decode base62.
 * @param {string} s - The base62 string.
 * @returns {number|string} The decoded value.
 */
const b62decode = (s) => {
	const alphabet = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
	let result = s.split("").reduce((result, c) => result * 62 + alphabet.indexOf(c), 0);
	if (result.length === 1) {
		result = `0${result}`;
	}
	return result;
};

module.exports = NodeHelper.create({

	/**
	 * Called when the node helper starts
	 */
	start () {
		this.cache = {};
		this.handlers = {};
		this.firetv = null;
		this.chromecast = null;
		this.flickr = null;
		this.flickrFeeds = null;
		this.flickrDataCache = null;
		Log.log(`Starting node helper for: ${this.name}`);
	},

	/**
	 * Called when the node helper is stopped
	 * Cleans up resources
	 * @returns {void}
	 */
	stop () {
		// Clear cache
		this.cache = {};
		this.handlers = {};

		// Clear Flickr cache if it exists
		if (this.flickrDataCache) {
			this.flickrDataCache.flushAll();
			this.flickrDataCache = null;
		}

		// Reset Flickr instances
		this.flickr = null;
		this.flickrFeeds = null;

		Log.log(`Stopping node helper for: ${this.name}`);
	},

	/**
	 * Handles socket notifications from the front-end
	 * @param {string} notification - The notification type
	 * @param {*} payload - The payload sent from the front-end
	 * @returns {void}
	 */
	socketNotificationReceived (notification, payload) {
		if (notification === "FETCH_WALLPAPERS") {
			this.fetchWallpapers(payload);
		}
	},

	/**
	 * Fetches wallpapers based on the config
	 * @param {object} config - The configuration object
	 * @returns {void}
	 */
	fetchWallpapers (config) {
		config.source = pick(config.source);
		const cacheEntry = this.getCacheEntry(config);
		if (
			config.maximumEntries <= cacheEntry.images.length
			&& Date.now() < cacheEntry.expires
		) {
			this.sendResult(config);
			return;
		}
		const source = config.source.toLowerCase();
		if (source === "firetv") {
			if (this.firetv === null) {
				this.firetv = JSON.parse(fs.readFileSync(`${__dirname}/firetv.json`));
			}
			this.cacheResult(config, shuffle(this.firetv.images));
		} else if (source === "chromecast") {
			if (this.chromecast === null) {
				this.chromecast = JSON.parse(fs.readFileSync(`${__dirname}/chromecast.json`));
			}
			this.cacheResult(config, shuffle(this.chromecast));
		} else if (source.startsWith("local:")) {
			this.readdir(config);
		} else if (source.startsWith("/media/")) {
			this.cacheResult(config, [
				{
					url: config.source,
					caption: config.source
				}
			]);
		} else if (source.startsWith("http://") || source.startsWith("https://")) {
			let url = config.source;
			if (config.addCacheBuster) {
				url = `${url}${url.indexOf("?") !== -1 ? "&" : "?"}mmm-wallpaper-ts=${Date.now()}`;
			}
			this.cacheResult(config, [
				{
					url,
					caption: config.source
				}
			]);
		} else if (source.startsWith("/r/")) {
			this.request(config, {
				url: `https://www.reddit.com${config.source}/hot.json`,
				headers: {
					"user-agent": "MagicMirror:MMM-Wallpaper:v1.0 (by /u/kolbyhack)"
				}
			});
		} else if (source.startsWith("/user/")) {
			this.request(config, {
				url: `https://www.reddit.com${config.source}.json`,
				headers: {
					"user-agent": "MagicMirror:MMM-Wallpaper:v1.0 (by /u/kolbyhack)"
				}
			});
		} else if (source === "pexels") {
			this.request(config, {
				url: `https://api.pexels.com/v1/search?query=${config.pexels_search}`,
				headers: {
					Authorization: config.pexels_key
				}
			});
		} else if (source.startsWith("icloud:")) {
			const album = config.source.substring(7).trim();
			const partition = b62decode(album[0] === "A" ? album[1] : album.substring(1, 3));
			this.iCloudHost = `p${partition}-sharedstreams.icloud.com`;
			this.iCloudState = "webstream";
			this.request(config, {
				method: "POST",
				url: `https://${this.iCloudHost}/${album}/sharedstreams/webstream`,
				headers: {
					"Content-Type": "text/plain",
					"User-Agent": "MagicMirror:MMM-Wallpaper:v1.0 (by /u/kolbyhack)"
				},
				body: "{\"streamCtag\":null}"
			});
		} else if (source.startsWith("flickr-api:")) {
			this.fetchFlickrApi(config);
		} else if (source.startsWith("lightroom:")) {
			this.request(config, {
				url: `https://${config.source.substring(10).trim()}`
			});
		} else if (source.startsWith("synology-moments:")) {
			this.synologyMomentsState = "create_session";
			this.request(config, {
				url: config.source.substring(17).trim()
			});
		} else if (source.startsWith("metmuseum:")) {
			const args = config.source.substring(10).split(",");
			this.request(config, {
				url: `https://collectionapi.metmuseum.org/public/collection/v1/search?hasImages=true&departmentId=${args[0]}&isHighlight=${args[1]}&q=${args[2]}`
			});
		} else if (source.startsWith("nasa:")) {
			const searchTerm = config.source.split(":")[1];
			if (!searchTerm || searchTerm.length === 0 || searchTerm === "") {
				Log.error("MMM-Wallpaper: Please specify search term for NASA API");
				return;
			}
			this.request(config, {
				url: `https://images-api.nasa.gov/search?q=${searchTerm}`
			});
		} else if (source === "apod" || source === "apodhd") {
			let startDate = new Date();
			startDate.setDate(startDate.getDate() - config.maximumEntries);
			startDate = `${startDate.getFullYear()}-${z(startDate.getMonth() + 1)}-${z(startDate.getDate())}`;
			this.request(config, {
				url: `https://api.nasa.gov/planetary/apod?api_key=${config.nasaApiKey}&start_date=${startDate}`
			});
		} else {
			this.request(config, {
				url: `https://www.bing.com/HPImageArchive.aspx?format=js&idx=0&n=${config.maximumEntries}`
			});
		}
	},

	/**
	 * Resolve a local: source path safely.
	 * Relative paths are confined under this module directory (blocks .. escapes).
	 * Absolute paths are allowed for admin-configured folders and normalized.
	 * @param {string} rawSourcePath Path after the "local:" prefix.
	 * @returns {string|null} Absolute directory path, or null if rejected.
	 */
	resolveLocalSourcePath (rawSourcePath) {
		const trimmed = String(rawSourcePath || "").trim();
		if (!trimmed || trimmed.includes("\0")) {
			Log.error("MMM-Wallpaper: invalid local source path.");
			return null;
		}

		if (path.isAbsolute(trimmed)) {
			return path.normalize(trimmed);
		}

		const moduleRoot = path.resolve(this.path);
		const resolved = path.resolve(moduleRoot, trimmed);
		const relative = path.relative(moduleRoot, resolved);
		if (relative.startsWith("..") || path.isAbsolute(relative)) {
			Log.error(`MMM-Wallpaper: local path escapes module directory: ${trimmed}`);
			return null;
		}
		return resolved;
	},

	/**
	 * True when candidate stays under rootDir (after normalize).
	 * @param {string} rootDir Allowed root directory.
	 * @param {string} candidate Path to check.
	 * @returns {boolean} Whether candidate is inside rootDir.
	 */
	isPathInside (rootDir, candidate) {
		const root = path.resolve(rootDir);
		const target = path.resolve(candidate);
		const relative = path.relative(root, target);
		return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
	},

	/**
	 * Serve a single local image file through the wallpaper static mount.
	 * @param {object} config Wallpaper config.
	 * @param {string} filePath Absolute image path.
	 * @returns {void}
	 */
	cacheLocalFile (config, filePath) {
		const result = this.getCacheEntry(config);
		const dir = path.dirname(filePath);
		const fileName = path.basename(filePath);
		const urlPath = `/${this.name}/images/${result.key}/`;
		if (!(result.key in this.handlers)) {
			this.handlers[result.key] = express.static(dir);
			this.expressApp.use(urlPath, this.handlers[result.key]);
		}
		this.cacheResult(config, [
			{
				url: `${urlPath}${fileName}`,
				caption: filePath
			}
		]);
	},

	/**
	 * Reads local images from a directory (or a single file) and caches the result.
	 * @param {object} config - The configuration object.
	 * @returns {void}
	 */
	readdir (config) {
		const result = this.getCacheEntry(config);
		const sourcePath = this.resolveLocalSourcePath(config.source.substring(6));
		if (!sourcePath) {
			this.cacheResult(config, []);
			return;
		}

		let sourceStat;
		try {
			sourceStat = fs.statSync(sourcePath);
		} catch (err) {
			Log.error(`MMM-Wallpaper: local source not found: ${sourcePath}`, err);
			this.cacheResult(config, []);
			return;
		}

		if (sourceStat.isFile()) {
			this.cacheLocalFile(config, sourcePath);
			return;
		}

		const urlPath = `/${this.name}/images/${result.key}/`;
		const fileMatcher = /\.(?:a?png|avif|gif|p?jpe?g|jfif|pjp|svg|webp|bmp)$/;

		if (!(result.key in this.handlers)) {
			const handler = express.static(sourcePath);
			this.handlers[result.key] = handler;
			this.expressApp.use(urlPath, handler);
		}

		/**
		 * Recursively get files from a directory
		 * @param {string} dir - Directory path
		 * @param {string} prefix - URL prefix
		 * @returns {Promise<Array>} - Array of image objects
		 */
		const getFiles = async (dir, prefix) => {
			try {
				if (!this.isPathInside(sourcePath, dir)) {
					Log.error(`MMM-Wallpaper: refusing to read outside source dir: ${dir}`);
					return [];
				}
				await fs.promises.access(dir);
				const dirents = await fs.promises.readdir(dir, { withFileTypes: true });
				const files = [];
				const nestedDirs = [];
				for (const dirent of dirents) {
					// Use basename only — never trust a crafted dirent.name with separators.
					const safeName = path.basename(dirent.name);
					const entpath = path.resolve(dir, safeName);
					if (!this.isPathInside(sourcePath, entpath)) {
						continue;
					}
					if (dirent.isDirectory() && config.recurseLocalDirectories) {
						nestedDirs.push({ entpath, prefix: `${prefix}${safeName}/` });
					} else if (dirent.isFile() && safeName.toLowerCase().match(fileMatcher) !== null) {
						files.push({
							url: `${urlPath}${prefix.substring(1)}${safeName}`,
							caption: entpath
						});
					}
				}
				const nested = await Promise.all(
					nestedDirs.map((entry) => getFiles(entry.entpath, entry.prefix))
				);
				return files.concat(...nested);
			} catch (err) {
				Log.error(`Directory not found: ${dir}`, err);
				return [];
			}
		};

		getFiles(sourcePath, "/")
			.then((images) => {
				let resultImages = images;
				if (config.shuffle) {
					resultImages = shuffle(images);
				}
				this.cacheResult(config, resultImages);
			})
			.catch((err) => {
				Log.error("Error reading files:", err);
				this.cacheResult(config, []);
			});
	},

	/**
	 * Makes a network request and processes the response
	 * @param {object} config - The configuration object
	 * @param {object} params - Request parameters
	 * @returns {void}
	 */
	request (config, params) {
		if (!fetch) {
			Log.error("MMM-Wallpaper: fetch is not available. Cannot make network request.");
			return;
		}
		if (!params.headers) {
			params.headers = {};
		}
		if (!params.headers["cache-control"]) {
			params.headers["cache-control"] = "no-cache";
		}
		fetch(params.url, params)
			.then((response) => {
				// Preserve response object for processResponse
				// Convert Headers object to plain object if needed
				let headers = {};
				if (response.headers) {
					if (response.headers.raw) {
						// node-fetch Headers object
						headers = response.headers.raw();
					} else if (response.headers.forEach) {
						// Standard Headers object
						response.headers.forEach((value, key) => {
							headers[key] = Array.isArray(value) ? value : [value];
						});
					} else {
						// Already a plain object
						headers = response.headers;
					}
				}
				const responseObj = {
					status: response.status,
					headers: headers
				};
				if (!response.ok && response.status !== 330) {
					// 330 is used for iCloud redirects, so we allow it
					throw new Error(`HTTP error! status: ${response.status}`);
				}
				return response.text().then((body) => {
					return { response: responseObj, body: body };
				});
			})
			.then(({ response, body }) => {
				this.processResponse(response, body, config);
			})
			.catch((err) => {
				Log.error("MMM-Wallpaper: Network request failed:", err);
				// Send empty result to prevent module from hanging
				this.cacheResult(config, []);
			});
	},

	/**
	 * Caches the result and sends it to the front-end
	 * @param {object} config - The configuration object
	 * @param {Array} images - Array of image objects
	 * @returns {void}
	 */
	cacheResult (config, images) {
		const cache = this.getCacheEntry(config);
		cache.expires = Date.now() + config.updateInterval * 0.9;
		cache.images = images;
		this.sendResult(config);
	},

	/**
	 * Sends the result to the front-end
	 * @param {object} config - The configuration object
	 * @returns {void}
	 */
	sendResult (config) {
		const result = this.getCacheEntry(config);
		this.sendSocketNotification("WALLPAPERS", {
			source: config.source,
			orientation: config.orientation,
			images: result.images.slice(0, config.maximumEntries)
		});
	},

	/**
	 * Processes the response from a network request
	 * @param {object} response - The response object
	 * @param {string} body - The response body
	 * @param {object} config - The configuration object
	 * @returns {void}
	 */
	processResponse (response, body, config) {
		const source = config.source.toLowerCase();
		let images = [];

		try {
			if (source.startsWith("/r/") || source.startsWith("/user/")) {
				images = this.processRedditData(config, JSON.parse(body));
			} else if (source.startsWith("icloud:")) {
				images = this.processiCloudData(response, JSON.parse(body), config);
			} else if (source === "pexels") {
				images = this.processPexelsData(config, JSON.parse(body));
			} else if (source.startsWith("lightroom:")) {
				images = this.processLightroomData(config, body);
			} else if (source.startsWith("synology-moments:")) {
				images = this.processSynologyMomentsData(response, body, config);
			} else if (source.startsWith("metmuseum:")) {
				images = this.processMetMuseumData(config, JSON.parse(body));
			} else if (source.startsWith("nasa:")) {
				images = this.processNasaData(config, JSON.parse(body));
			} else if (source === "apod" || source === "apodhd") {
				images = this.processApodData(config, JSON.parse(body));
			} else {
				images = this.processBingData(config, JSON.parse(body));
			}
		} catch (err) {
			Log.error("MMM-Wallpaper: Error processing response:", err);
			images = [];
		}

		if (images.length === 0) {
			Log.warn("MMM-Wallpaper: No images found in response");
			return;
		}

		this.cacheResult(config, images);
	},

	/**
	 * Processes Pexels data
	 * @param {object} config - The configuration object
	 * @param {object} data - The Pexels API response data
	 * @returns {Array} - Array of image objects
	 */
	processPexelsData (config, data) {
		const orientation = (config.orientation === "vertical") ? "portrait" : "landscape";
		const images = [];
		for (const image of data.photos) {
			images.push({
				url: image.src[orientation],
				caption: `Photographer: ${image.photographer}`
			});
		}
		return images;
	},

	/**
	 * Processes Bing data
	 * @param {object} config - The configuration object
	 * @param {object} data - The Bing API response data
	 * @returns {Array} - Array of image objects
	 */
	processBingData (config, data) {
		const width = (config.orientation === "vertical") ? 1080 : 1920;
		const height = (config.orientation === "vertical") ? 1920 : 1080;
		const suffix = `_${width}x${height}.jpg`;
		const images = [];
		for (const image of data.images) {
			images.push({
				url: `https://www.bing.com${image.urlbase}${suffix}`,
				caption: image.copyright
			});
		}
		return images;
	},

	/**
	 * Processes Reddit data
	 * @param {object} config - The configuration object
	 * @param {object} data - The Reddit API response data
	 * @returns {Array} - Array of image objects
	 */
	processRedditData (config, data) {
		const images = [];
		for (const post of data.data.children) {
			if (post.kind === "t3"
			  && !post.data.pinned
			  && !post.data.stickied
			  && post.data.post_hint === "image"
			  && (config.nsfw || !post.data.over_18)) {
				const variants = post.data.preview.images[0].resolutions.slice(0);

				variants.push(post.data.preview.images[0].source);
				variants.map((v) => {
					v.url = v.url.split("&amp;").join("&");
					return v;
				});
				variants.sort((a, b) => {
					return a.width * a.height - b.width * b.height;
				});

				images.push({
					url: post.data.url.replace("&amp;", "&"),
					caption: post.data.title,
					variants: variants
				});

				if (images.length === config.maximumEntries) {
					break;
				}
			}
		}
		return images;
	},

	/**
	 * Processes iCloud data
	 * @param {object} response - The response object
	 * @param {object} body - The response body
	 * @param {object} config - The configuration object
	 * @returns {Array} - Array of image objects
	 */
	processiCloudData (response, body, config) {
		const album = config.source.substring(7).trim();
		let images = [];

		if (this.iCloudState === "webstream") {
			if (response.status === 330) {
				this.iCloudHost = body["X-Apple-MMe-Host"] || this.iCloudHost;
				this.request(config, {
					method: "POST",
					url: `https://${this.iCloudHost}/${album}/sharedstreams/webstream`,
					body: "{\"streamCtag\":null}"
				});
			} else if (response.status === 200) {
				if (config.shuffle) {
					body.photos = shuffle(body.photos);
				}
				this.iCloudPhotos = body.photos.filter((p) => p !== null && p.mediaAssetType !== "video").slice(0, config.maximumEntries);
				this.iCloudState = "webasseturls";

				const photoGuids = this.iCloudPhotos.map((p) => { return p.photoGuid; });
				this.request(config, {
					method: "POST",
					url: `https://${this.iCloudHost}/${album}/sharedstreams/webasseturls`,
					body: JSON.stringify({ photoGuids: photoGuids })
				});
			}
		} else if (this.iCloudState === "webasseturls") {
			for (const checksum in body.items) {
				const p = body.items[checksum];
				const loc = body.locations[p.url_location];
				const host = loc.hosts[Math.floor(Math.random() * loc.hosts.length)];

				for (const photo of this.iCloudPhotos) {
					for (const d in photo.derivatives) {
						const m = photo.derivatives[d];
						if (m.checksum === checksum) {
							m.url = `${loc.scheme}://${host}${p.url_path}`;
							break;
						}
					}
				}
			}

			images = this.iCloudPhotos.map((p) => {
				const result = {
					url: null,
					caption: p.caption,
					variants: []
				};

				for (const i in p.derivatives) {
					const d = p.derivatives[i];

					if (+d.width > 0) {
						result.variants.push({
							url: d.url,
							width: +d.width,
							height: +d.height
						});
					}
				}

				result.variants.sort((a, b) => { return a.width * a.height - b.width * b.height; });
				result.url = result.variants[result.variants.length - 1].url;

				return result;
			});
		}

		return images;
	},

	/**
	 * Processes Lightroom data
	 * @param {object} config - The configuration object
	 * @param {string} body - The response body
	 * @returns {Array} - Array of image objects
	 */
	processLightroomData (config, body) {
		let data = body.match(/data-srcset="[^"]+/g);

		if (config.shuffle) {
			data = shuffle(data);
		}

		const images = [];
		for (const srcset of data) {
			const variants = srcset.substring(13).split(",");
			const result = {
				url: null,
				variants: []
			};

			for (const v of variants) {
				const d = v.split(" ");
				const width = Number.parseInt(d[1]);

				if (width > 0) {
					result.variants.push({
						url: d[0],
						width: width,
						height: 1
					});
				}
			}

			if (result.variants.length === 0) {
				continue;
			}

			result.variants.sort((a, b) => { return a.width * a.height - b.width * b.height; });
			result.url = result.variants[result.variants.length - 1].url;
			images.push(result);

			if (images.length === config.maximumEntries) {
				break;
			}
		}

		return images;
	},

	/**
	 * Processes Synology Moments data
	 * @param {object} response - The response object
	 * @param {string} body - The response body
	 * @param {object} config - The configuration object
	 * @returns {Array} - Array of image objects
	 */
	processSynologyMomentsData (response, body, config) {
		const url = new URL(config.source.substring(17).trim());
		const last_slash = url.pathname.lastIndexOf("/");
		const api_path = `${url.pathname.substring(0, last_slash)}/webapi/entry.cgi`;
		const api_url = `${url.protocol}//${url.host}${api_path}`;
		const album = url.pathname.substring(last_slash + 1);
		let images = [];
		const cache_entry = this.getCacheEntry(config);

		if (!("image_map" in cache_entry)) {
			cache_entry.image_map = {};
			cache_entry.session_cookie = null;
		}

		if (!(cache_entry.key in this.handlers)) {
			// https://stackoverflow.com/a/10435819
			const handler = (oreq, ores, next) => {
				const options = {
					host: url.host,
					port: url.port,
					protocol: url.protocol,
					path: cache_entry.image_map[oreq.url],
					method: "GET",
					headers: {
						"cache-control": "none",
						cookie: cache_entry.session_cookie
					}
				};

				const module = (url.protocol === "http:") ? http : https;
				const preq = module.request(options, (pres) => {
					ores.writeHead(pres.statusCode, pres.headers);
					pres.on("data", (chunk) => { ores.write(chunk); });
					pres.on("close", () => { ores.end(); });
					pres.on("end", () => { ores.end(); });
				}).on("error", (e) => {
					try {
						ores.writeHead(500);
						ores.write(e.message);
					} catch (e) {
						Log.error(`ERROR: ${e.message}`);
					}
					ores.end();
				});

				preq.end();
			};

			this.handlers[cache_entry.key] = handler;
			this.expressApp.use(`/${this.name}/images/${cache_entry.key}/`, handler);
		}

		if (response.status !== 200) {
			Log.error(`ERROR: ${response.status} -- ${body}`);
		} else if (this.synologyMomentsState === "create_session") {
			if ("set-cookie" in response.headers) {
				cache_entry.session_cookie = response.headers["set-cookie"][0].split(";")[0];
				this.synologyMomentsState = "browse_item";
				this.request(config, {
					method: "POST",
					url: api_url,
					body: `additional=["thumbnail","resolution","orientation","video_convert","video_meta"]&offset=0&limit=${config.maximumEntries}&passphrase="${album}"&api="SYNO.Photo.Browse.Item"&method="list"&version=3`,
					headers: {
						cookie: cache_entry.session_cookie,
						"x-syno-sharing": album
					}
				});
			}
		} else {
			const parsedBody = JSON.parse(body);
			images = parsedBody.data.list.map((i) => {
				cache_entry.image_map[`/${i.id}`] = `${api_path}?id=${i.id}&cache_key=${i.additional.thumbnail.cache_key}&type="unit"&size="xl"&api="SYNO.Photo.Thumbnail"&method="get"&version=1&_sharing_id="${album}"&passphrase="${album}"`;
				return {
					url: `/${this.name}/images/${cache_entry.key}/${i.id}`
				};
			});
		}

		return images;
	},

	/**
	 * Processes Met Museum data
	 * @param {object} config - The configuration object
	 * @param {object} data - The Met Museum API response data
	 * @returns {Array} - Array of image objects
	 */
	processMetMuseumData (config, data) {
		let images = [];

		if (data.objectIDs === null) {
			return [];
		}

		if (config.shuffle) {
			data.objectIDs = shuffle(data.objectIDs);
		}

		const objectIDs = data.objectIDs.slice(0, Math.min(60, config.maximumEntries));
		let pendingRequests = objectIDs.length;

		for (const id of objectIDs) {
			const url = `https://collectionapi.metmuseum.org/public/collection/v1/objects/${id}`;

			fetch(url)
				.then((response) => {
					if (!response.ok) {
						throw new Error(`HTTP error! status: ${response.status}`);
					}
					return response.json();
				})
				.then((obj) => {
					if (obj && obj.isPublicDomain && obj.primaryImageSmall) {
						images.push({
							url: obj.primaryImageSmall,
							caption: `${obj.title || "Untitled"} - ${obj.artistDisplayName || "Unknown"}`
						});
					}
				})
				.catch((err) => {
					Log.error("MMM-Wallpaper: Error fetching Met Museum object:", err);
				})
				.finally(() => {
					if (--pendingRequests === 0) {
						this.cacheResult(config, images);
					}
				});
		}

		return [];
	},

	/**
	 * Processes NASA data
	 * @param {object} config - The configuration object
	 * @param {object} data - The NASA API response data
	 * @returns {Array} - Array of image objects
	 */
	processNasaData (config, data) {
		if (!data.collection.items) {
			return [];
		}
		// filter for images, since the API also returns videos
		const filteredImages = data.collection.items.filter((item) => item.data[0].media_type === "image");
		let images = [];
		for (const image of filteredImages) {
			if (image.links && image.links.length > 0) {
				images.push({
					url: image.links[0].href,
					caption: image.data[0].description_508 ? image.data[0].description_508 : image.data[0].title
				});
			}
		}

		return images;
	},

	/**
	 * Processes APOD data
	 * @param {object} config - The configuration object
	 * @param {Array} data - The APOD API response data
	 * @returns {Array} - Array of image objects
	 */
	processApodData (config, data) {
		const images = [];
		const key = (config.source === "apod") ? "url" : "hdurl";

		for (const image of data) {
			if ((image.media_type === "image") && (key in image)) {
				images.unshift({
					url: image[key],
					caption: image.title
				});
			}
		}

		return images;
	},

	/**
	 * Fetches photos from Flickr API
	 * @param {object} config - The configuration object
	 * @returns {void}
	 */
	fetchFlickrApi (config) {
		const self = this;
		const sources = config.source.substring(11).split(";");

		if (!config.flickrApiKey || config.flickrApiKey.trim() === "") {
			Log.error("MMM-Wallpaper: Flickr API key is required for flickr-api source");
			this.cacheResult(config, []);
			return;
		}

		if (!self.flickr) {
			try {
				// createFlickr returns { flickr, upload, ... }
				const flickrInstance = createFlickr(config.flickrApiKey);
				self.flickr = flickrInstance.flickr;
				// Initialize flickrFeeds if available
				if (flickrInstance.feeds) {
					self.flickrFeeds = flickrInstance.feeds;
				} else if (self.flickr && self.flickr.feeds) {
					self.flickrFeeds = self.flickr.feeds;
				}
			} catch (err) {
				Log.error("MMM-Wallpaper: Error initializing Flickr API:", err);
				this.cacheResult(config, []);
				return;
			}
		}
		if (!self.flickrDataCache) {
			self.flickrDataCache = new NodeCache();
		}

		const promises = [];
		for (const source of sources) {
			promises.push(new Promise((resolve, reject) => {
				try {
					self.fetchOneFlickrSource(config, source, resolve);
				} catch (err) {
					Log.error("MMM-Wallpaper: Error in fetchOneFlickrSource:", err);
					resolve([]);
				}
			}));
		}
		Promise.all(promises)
			.then((results) => {
				let images = [];
				for (const result of results) {
					if (Array.isArray(result)) {
						images.push(...result);
					}
				}
				// Each source fetches up to maximumImages images (in case some have fewer).
				// Apply shuffle now, as the consumer will truncate.
				if (config.shuffle) {
					images = shuffle(images);
				}
				return images; // processFlickrPhotos truncates the array to maximumEntries
			})
			.then((images) => {
				return new Promise((resolve, reject) => {
					try {
						self.processFlickrPhotos(config, images, resolve);
					} catch (err) {
						Log.error("MMM-Wallpaper: Error in processFlickrPhotos:", err);
						resolve([]);
					}
				});
			})
			.then((images) => this.cacheResult(config, images))
			.catch((err) => {
				Log.error("MMM-Wallpaper: Error in Flickr API fetch:", err);
				this.cacheResult(config, []);
			});
	},

	/**
	 * Fetches photos from a single Flickr source (e.g., user, tags, galleries)
	 * @param {object} config - The configuration object
	 * @param {string} source - The Flickr source string
	 * @param {Function} resolve - The resolve callback
	 * @returns {void}
	 */
	fetchOneFlickrSource (config, source, resolve) {
		const self = this;
		const args = source.split("/").filter((s) => s.length > 0);

		// Check if flickrFeeds is available
		if (!self.flickrFeeds) {
			Log.error("MMM-Wallpaper: Flickr feeds API is not available. Please check your flickr-sdk installation.");
			resolve([]);
			return;
		}

		if (args[0] === "publicPhotos") {
			self.flickrFeeds.publicPhotos({
				per_page: config.flickrResultsPerPage
			}).then((res) => {
				self.processFlickrFeedPhotos(config, res.body.items, resolve);
			}).catch((err) => {
				Log.error("MMM-Wallpaper: Error fetching Flickr public photos:", err);
				resolve([]);
			});
		} else if (args[0] === "tags" && args.length > 1) {
			self.flickrFeeds.publicPhotos({
				tags: args[1],
				tagmode: (args.length > 2) ? args[2] : "all",
				per_page: config.flickrResultsPerPage
			}).then((res) => {
				self.processFlickrFeedPhotos(config, res.body.items, resolve);
			}).catch((err) => {
				Log.error("MMM-Wallpaper: Error fetching Flickr tagged photos:", err);
				resolve([]);
			});
		} else if (args[0] === "photos" && args.length > 1) {
			if (args.length === 4 && args[2] === "galleries") {
				self.fetchFlickrApiPhotos(config, "galleries", "photos", {
					gallery_id: args[3],
					extras: "owner_name"
				}, resolve);
			} else {
				self.flickr("flickr.people.findByUsername", { username: args[1] })
					.then((res) => {
						if (args.length === 2) {
							self.fetchFlickrApiPhotos(config, "people", "photos", {
								user_id: res.user.id,
								extras: "owner_name"
							}, resolve);
						} else if (args.length === 3 && args[2] === "favorites") {
							self.fetchFlickrApiPhotos(config, "favorites", "photos", {
								user_id: res.user.id,
								extras: "owner_name"
							}, resolve);
						} else if (args.length === 4) {
							if (args[2] === "albums") {
								self.fetchFlickrApiPhotos(config, "photosets", "photoset", {
									user_id: res.user.id,
									photoset_id: args[3],
									extras: "owner_name"
								}, resolve);
							}
						}
					})
					.catch((err) => {
						Log.error("MMM-Wallpaper: Error fetching Flickr user:", err);
						resolve([]);
					});
			}
		} else if (args[0] === "groups" && args.length > 1) {
			self.flickr("flickr.urls.lookupGroup", {
				url: `https://www.flickr.com/groups/${args[1]}/`
			}).then((res) => {
				self.fetchFlickrApiPhotos(config, "groups.pools", "photos", {
					group_id: res.group.id,
					extras: "owner_name"
				}, resolve);
			}).catch((err) => {
				Log.error("MMM-Wallpaper: Error fetching Flickr group:", err);
				resolve([]);
			});
		} else {
			Log.warn(`MMM-Wallpaper: Unrecognised Flickr source ${source}, ignoring`);
			resolve([]);
		}
	},

	/**
	 * Fetches photos from Flickr API (specific photo details)
	 * @param {object} config - The configuration object
	 * @param {string} sourceType - The Flickr source type
	 * @param {string} resultType - The result type
	 * @param {object} args - Arguments for the API call
	 * @param {Function} resolve - The resolve callback
	 * @returns {void}
	 */
	fetchFlickrApiPhotos (config, sourceType, resultType, args, resolve) {
		const self = this;
		let source = self.flickr;

		for (const s of sourceType.split(".")) {
			source = source[s];
		}

		args.per_page = args.per_page || config.flickrResultsPerPage;
		source.getPhotos(args).then((res) => {
			resolve(res.body[resultType].photo.map((p) => {
				return {
					id: p.id,
					title: p.title,
					owner: p.ownername
				};
			}));
		});
	},

	/**
	 * Processes Flickr feed photos (e.g., from tags, user feeds)
	 * @param {object} config - The configuration object
	 * @param {Array} items - Array of Flickr feed items
	 * @param {Function} resolve - The resolve callback
	 * @returns {void}
	 */
	processFlickrFeedPhotos (config, items, resolve) {
		const self = this;
		resolve(items.map((i) => {
			return {
				id: i.link.split("/").filter((s) => s.length > 0).slice(-1)[0],
				title: i.title,
				owner: i.author.split("\"").filter((s) => s.length > 0).slice(-2)[0]
			};
		}));
	},

	/**
	 * Processes Flickr photos (full details)
	 * @param {object} config - The configuration object
	 * @param {Array} photos - Array of Flickr photo objects
	 * @param {Function} resolve - The resolve callback
	 * @returns {void}
	 */
	processFlickrPhotos (config, photos, resolve) {
		const self = this;
		const images = [];

		const limitedPhotos = photos.slice(0, config.maximumEntries);
		let pendingRequests = limitedPhotos.length;

		for (const p of limitedPhotos) {
			const cacheResult = self.flickrDataCache.get(p.id);
			if (cacheResult !== undefined) {
				images.push(cacheResult);
				if (--pendingRequests === 0) {
					resolve(images);
				}
				continue;
			}

			self.flickr("flickr.photos.getSizes", {
				photo_id: p.id
			}).then((res) => {
				if (!res || !res.sizes || !res.sizes.size) {
					throw new Error("Invalid response from Flickr API");
				}

				const result = {
					url: null,
					caption: `${p.title || "Untitled"} (by ${p.owner || "Unknown"})`,
					variants: []
				};

				for (const s of res.sizes.size) {
					if (s.media === "photo" && s.source) {
						result.variants.push({
							url: s.source,
							width: +s.width || 0,
							height: +s.height || 0
						});
					}
				}

				if (result.variants.length > 0) {
					let selection = result.variants.reduce((prev, variant) => {
						return ((variant.width <= config.maxWidth) && (variant.height <= config.maxHeight)) ? variant : prev;
					}, undefined);
					if (selection !== undefined) {
						result.url = selection.url;
						self.flickrDataCache.set(p.id, result, config.flickrDataCacheTime);
						images.push(result);
					}
				}

				if (--pendingRequests === 0) {
					resolve(images);
				}
			}).catch((err) => {
				Log.error(`MMM-Wallpaper: Error fetching Flickr photo sizes for ${p.id}:`, err);
				if (--pendingRequests === 0) {
					resolve(images);
				}
			});
		}
	},

	/**
	 * Gets the cache entry for a given config
	 * @param {object} config - The configuration object
	 * @returns {object} - The cache entry object
	 */
	getCacheEntry (config) {
		const key = crypto.createHash("sha1").update(`${config.source}::${config.orientation}`).digest("hex");

		if (!(key in this.cache)) {
			this.cache[key] = {
				key: key,
				expires: Date.now(),
				images: []
			};
		}

		return this.cache[key];
	}
});
