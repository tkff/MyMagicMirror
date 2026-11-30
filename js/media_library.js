const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");

const ALLOWED_EXT = new Set([".jpg", ".jpeg", ".png", ".gif", ".webp", ".svg"]);
const MAX_BYTES = 8 * 1024 * 1024;

function mediaDir () {
	return path.join(global.root_path, "data", "media");
}

function ensureMediaDir () {
	fs.mkdirSync(mediaDir(), { recursive: true });
}

function listMedia () {
	ensureMediaDir();
	return fs
		.readdirSync(mediaDir())
		.filter((name) => ALLOWED_EXT.has(path.extname(name).toLowerCase()))
		.map((name) => {
			const full = path.join(mediaDir(), name);
			const stat = fs.statSync(full);
			return {
				id: name,
				url: `/media/${encodeURIComponent(name)}`,
				size: stat.size,
				mtime: stat.mtime.toISOString()
			};
		})
		.sort((a, b) => (a.mtime < b.mtime ? 1 : -1));
}

/**
 * Save a base64 data-URL or raw base64 payload.
 * @param {object} payload
 * @param {string} payload.dataBase64
 * @param {string} [payload.filename]
 * @param {string} [payload.mime]
 * @returns {object}
 */
function saveMedia (payload) {
	ensureMediaDir();
	if (!payload || !payload.dataBase64) {
		throw new Error("dataBase64 is required");
	}

	let base64 = payload.dataBase64;
	let mime = payload.mime || "";
	const dataUrlMatch = /^data:([^;]+);base64,(.+)$/s.exec(base64);
	if (dataUrlMatch) {
		mime = dataUrlMatch[1];
		base64 = dataUrlMatch[2];
	}

	const buf = Buffer.from(base64, "base64");
	if (buf.length === 0) throw new Error("Empty file");
	if (buf.length > MAX_BYTES) throw new Error(`File too large (max ${MAX_BYTES} bytes)`);

	const extFromMime = {
		"image/jpeg": ".jpg",
		"image/jpg": ".jpg",
		"image/png": ".png",
		"image/gif": ".gif",
		"image/webp": ".webp",
		"image/svg+xml": ".svg"
	};

	let ext = path.extname(payload.filename || "").toLowerCase();
	if (!ALLOWED_EXT.has(ext)) {
		ext = extFromMime[mime] || ".png";
	}
	if (!ALLOWED_EXT.has(ext)) {
		throw new Error("Unsupported image type");
	}

	const safeBase = String(payload.filename || "upload")
		.replace(path.extname(payload.filename || ""), "")
		.replace(/[^a-zA-Z0-9_-]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, 40) || "upload";

	const id = `${safeBase}-${crypto.randomBytes(4).toString("hex")}${ext}`;
	const dest = path.join(mediaDir(), id);
	fs.writeFileSync(dest, buf);

	return {
		id,
		url: `/media/${encodeURIComponent(id)}`,
		size: buf.length
	};
}

function deleteMedia (id) {
	ensureMediaDir();
	const safe = path.basename(id);
	if (safe !== id) throw new Error("Invalid id");
	const full = path.join(mediaDir(), safe);
	if (!fs.existsSync(full)) throw new Error("Not found");
	fs.unlinkSync(full);
	return { ok: true };
}

module.exports = {
	ensureMediaDir,
	listMedia,
	saveMedia,
	deleteMedia,
	mediaDir
};
