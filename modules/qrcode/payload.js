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

module.exports = { buildQrPayload, escapeWifi, escapeVcard, QR_TYPES, WIFI_SECURITY };
