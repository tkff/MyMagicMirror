const QR_TYPES = ["text", "url", "wifi", "contact", "email", "sms", "phone"];
const WIFI_SECURITY = ["WPA", "WEP", "nopass"];

/**
 * Convert a config value to text; objects and null/undefined become "".
 * @param {unknown} value Raw field value.
 * @returns {string} Text value.
 */
function toText (value) {
	if (typeof value === "string") return value;
	if (typeof value === "number" || typeof value === "boolean") return String(value);
	return "";
}

/**
 * Escape a value for the WIFI: / MECARD-style payload (\ ; , : " are special).
 * @param {unknown} value Raw field value.
 * @returns {string} Escaped value.
 */
function escapeWifi (value) {
	return toText(value).replaceAll(/[\\;,:"]/g, (ch) => `\\${ch}`);
}

/**
 * Escape a vCard 3.0 text value.
 * @param {unknown} value Raw field value.
 * @returns {string} Escaped value.
 */
function escapeVcard (value) {
	return toText(value)
		.replaceAll(/[\\;,]/g, (ch) => `\\${ch}`)
		.replaceAll(/\r?\n/g, String.raw`\n`);
}

/**
 * Trim a config value to a string.
 * @param {unknown} value Raw field value.
 * @returns {string} Trimmed string ("" for null/undefined).
 */
function str (value) {
	return toText(value).trim();
}

/**
 * @param {object} config Module config.
 * @returns {string} WIFI: payload.
 */
function buildWifi (config) {
	const ssid = toText(config.ssid);
	if (!ssid) throw new Error("QR wifi: ssid is required");
	const requested = str(config.security).toUpperCase();
	const security = WIFI_SECURITY.find((s) => s.toUpperCase() === requested) || "WPA";
	const hidden = config.hidden === true || config.hidden === "true";
	let payload = `WIFI:T:${security};S:${escapeWifi(ssid)};`;
	if (security !== "nopass") payload += `P:${escapeWifi(config.password)};`;
	payload += `H:${hidden};;`;
	return payload;
}

/**
 * @param {object} config Module config.
 * @returns {string} vCard 3.0 payload.
 */
function buildContact (config) {
	const name = str(config.name);
	const phone = str(config.phone);
	const email = str(config.email);
	if (!name && !phone && !email) throw new Error("QR contact: name, phone or email is required");
	const lines = ["BEGIN:VCARD", "VERSION:3.0", `N:${escapeVcard(name)}`, `FN:${escapeVcard(name)}`];
	if (str(config.organization)) lines.push(`ORG:${escapeVcard(str(config.organization))}`);
	if (phone) lines.push(`TEL:${escapeVcard(phone)}`);
	if (email) lines.push(`EMAIL:${escapeVcard(email)}`);
	lines.push("END:VCARD");
	return lines.join("\n");
}

/**
 * @param {object} config Module config.
 * @returns {string} mailto: payload.
 */
function buildEmail (config) {
	const email = str(config.email);
	if (!email) throw new Error("QR email: email is required");
	const params = [];
	if (str(config.subject)) params.push(`subject=${encodeURIComponent(str(config.subject))}`);
	if (str(config.message)) params.push(`body=${encodeURIComponent(toText(config.message))}`);
	const query = params.length ? `?${params.join("&")}` : "";
	return `mailto:${email}${query}`;
}

/**
 * @param {object} config Module config.
 * @returns {string} SMSTO: payload.
 */
function buildSms (config) {
	const phone = str(config.phone);
	if (!phone) throw new Error("QR sms: phone is required");
	return `SMSTO:${phone}:${toText(config.message)}`;
}

/**
 * @param {object} config Module config.
 * @returns {string} tel: payload.
 */
function buildPhone (config) {
	const phone = str(config.phone);
	if (!phone) throw new Error("QR phone: phone is required");
	return `tel:${phone}`;
}

/**
 * Build the string to encode from the qrcode module config.
 * Without `type`, falls back to the legacy `url` / `text` options.
 * @param {object} config Module config.
 * @returns {string} QR payload.
 */
function buildQrPayload (config = {}) {
	const type = str(config.type).toLowerCase();
	switch (type) {
		case "wifi":
			return buildWifi(config);
		case "contact":
		case "vcard":
			return buildContact(config);
		case "email":
			return buildEmail(config);
		case "sms":
			return buildSms(config);
		case "phone":
		case "tel":
			return buildPhone(config);
		case "url":
			return toText(config.url ?? config.text);
		case "text":
			return toText(config.text);
		case "":
			return toText(config.url || config.text);
		default:
			throw new Error(`QR: unknown type "${config.type}" (expected ${QR_TYPES.join(", ")})`);
	}
}

/**
 * Clamp a background opacity to 0–1. Missing/invalid values default to 1
 * so existing configs keep an opaque light background.
 * @param {unknown} value Raw opacity.
 * @returns {number} Opacity in [0, 1].
 */
function clampOpacity (value) {
	if (value === null || value === undefined || value === "") return 1;
	const n = Number(value);
	if (!Number.isFinite(n)) return 1;
	return Math.min(1, Math.max(0, n));
}

/**
 * Expand #RGB / #RRGGBB / #RRGGBBAA into RRGGBB (alpha from the hex is ignored;
 * callers supply opacity separately).
 * @param {unknown} hex Color string.
 * @returns {string|null} Six hex digits, or null if unusable.
 */
function expandRgbHex (hex) {
	if (typeof hex !== "string") return null;
	const raw = hex.trim().replace(/^#/, "");
	if ((/^[0-9a-f]{3}$/i).test(raw)) {
		return raw.split("").map((ch) => `${ch}${ch}`).join("").toLowerCase();
	}
	if ((/^[0-9a-f]{6}([0-9a-f]{2})?$/i).test(raw)) {
		return raw.slice(0, 6).toLowerCase();
	}
	return null;
}

/**
 * Combine a light/background color with opacity into `#RRGGBBAA` for the qrcode library.
 * @param {unknown} hex Light color (#RGB / #RRGGBB / #RRGGBBAA).
 * @param {unknown} opacity Opacity 0–1 (default 1).
 * @returns {string} Eight-digit hex color.
 */
function hexWithOpacity (hex, opacity) {
	const rgb = expandRgbHex(hex) || "ffffff";
	const alpha = Math.round(clampOpacity(opacity) * 255).toString(16).padStart(2, "0");
	return `#${rgb}${alpha}`;
}

module.exports = { buildQrPayload, escapeWifi, escapeVcard, clampOpacity, hexWithOpacity, QR_TYPES, WIFI_SECURITY };
