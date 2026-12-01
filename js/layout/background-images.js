/**
 * List pickable background images for Admin Screen settings.
 */

const fs = require("node:fs");
const path = require("node:path");
const media = require("../media_library");

const IMAGE_EXT = new Set([".jpg", ".jpeg", ".png", ".gif", ".webp", ".svg", ".bmp", ".avif"]);
const DEFAULT_FOLDER = "Wallpapers";

/**
 * @param {string} name
 * @returns {boolean}
 */
function isImageName (name) {
	return IMAGE_EXT.has(path.extname(name).toLowerCase());
}

/**
 * Absolute Wallpapers directory under modules/Wallpaper.
 * @returns {string}
 */
function wallpapersDir () {
	return path.join(global.root_path, "modules", "Wallpaper", "Wallpapers");
}

/**
 * Public URL for a built-in wallpaper file (served via /modules).
 * @param {string} fileName
 * @returns {string}
 */
function wallpaperPublicUrl (fileName) {
	return `/modules/Wallpaper/Wallpapers/${encodeURIComponent(fileName)}`;
}

/**
 * Built-in Wallpapers folder + individual files.
 * @returns {object[]}
 */
function listBuiltinWallpapers () {
	const dir = wallpapersDir();
	const items = [
		{
			id: "folder-wallpapers",
			label: "Wallpapers folder (slideshow)",
			source: `local:${DEFAULT_FOLDER}`,
			kind: "folder",
			thumbUrl: null
		}
	];

	let names = [];
	try {
		names = fs.readdirSync(dir).filter(isImageName).sort((a, b) => a.localeCompare(b));
	} catch {
		return items;
	}

	if (names.length) {
		items[0].thumbUrl = wallpaperPublicUrl(names[0]);
	}

	for (const name of names) {
		items.push({
			id: `wp-${name}`,
			label: name,
			source: `local:${DEFAULT_FOLDER}/${name}`,
			kind: "image",
			thumbUrl: wallpaperPublicUrl(name)
		});
	}
	return items;
}

/**
 * Uploaded media library images as /media/… sources.
 * @returns {object[]}
 */
function listMediaBackgrounds () {
	return media.listMedia().map((item) => ({
		id: `media-${item.id}`,
		label: item.id,
		source: item.url,
		kind: "media",
		thumbUrl: item.url
	}));
}

/**
 * Combined picker catalog for Admin.
 * @returns {{ items: object[] }}
 */
function listBackgroundImages () {
	return {
		items: [...listBuiltinWallpapers(), ...listMediaBackgrounds()]
	};
}

module.exports = {
	DEFAULT_FOLDER,
	listBackgroundImages,
	listBuiltinWallpapers,
	listMediaBackgrounds,
	wallpapersDir,
	isImageName
};
