/**
 * Shared JSON/text fetch helper for built-in plugin node_helpers.
 * Keeps HTTP client consolidated on undici/global fetch.
 */

/**
 * @param {string} url
 * @param {object} [options]
 * @returns {Promise<{ ok: true, data: any, text?: string } | { ok: false, error: string }>}
 */
async function fetchJson (url, options = {}) {
	try {
		const headers = { ...(options.headers || {}) };
		const init = {
			method: options.method || "GET",
			headers
		};
		if (options.body != null && init.method !== "GET" && init.method !== "HEAD") {
			if (typeof options.body === "object") {
				init.body = JSON.stringify(options.body);
				if (!headers["Content-Type"] && !headers["content-type"]) {
					headers["Content-Type"] = "application/json";
				}
			} else {
				init.body = String(options.body);
			}
		}

		const response = await fetch(url, init);
		if (response.status === 204) {
			return { ok: true, data: null };
		}
		if (!response.ok) {
			return { ok: false, error: `HTTP ${response.status}` };
		}
		if (options.asText) {
			return { ok: true, data: await response.text(), text: true };
		}
		const contentType = response.headers.get("content-type") || "";
		if (contentType.includes("application/json") || options.forceJson) {
			return { ok: true, data: await response.json() };
		}
		const text = await response.text();
		try {
			return { ok: true, data: JSON.parse(text) };
		} catch {
			return { ok: true, data: text, text: true };
		}
	} catch (err) {
		return { ok: false, error: err.message };
	}
}

/**
 * Dot-path extract.
 * @param {any} data
 * @param {string} path
 * @returns {any}
 */
function extractPath (data, path) {
	if (!path) return data;
	const parts = String(path).split(".").filter(Boolean);
	let cur = data;
	for (const part of parts) {
		if (cur == null) return undefined;
		const key = /^\d+$/.test(part) ? Number(part) : part;
		cur = cur[key];
	}
	return cur;
}

module.exports = { fetchJson, extractPath };
