const { fetchJson } = require("./fetch_json");

const DIGITRANSIT_URL = "https://api.digitransit.fi/routing/v2/hsl/gtfs/v1";

/**
 * @param {unknown} id
 * @returns {string}
 */
function normalizeStopId (id) {
	const raw = String(id ?? "").trim();
	if (!raw) return "";
	return raw.startsWith("HSL:") ? raw : `HSL:${raw}`;
}

/**
 * @param {string} value
 * @returns {string}
 */
function escapeGraphQlString (value) {
	return String(value).replace(/\\/g, "\\\\").replace(/"/g, "\\\"");
}

/**
 * @param {string} name
 * @returns {string}
 */
function buildStopsByNameQuery (name) {
	const safe = escapeGraphQlString(name.trim());
	return `{ stops(name: "${safe}") { name gtfsId code } }`;
}

/**
 * @param {object[]} stops
 * @returns {object[]}
 */
function normalizeStopList (stops) {
	if (!Array.isArray(stops)) return [];
	return stops
		.filter((s) => s?.gtfsId)
		.map((s) => ({
			gtfsId: normalizeStopId(s.gtfsId),
			name: String(s.name || "").trim(),
			code: s.code !== undefined && s.code !== null ? String(s.code) : ""
		}));
}

/**
 * @param {string} query
 * @param {object[]} stops
 * @returns {object|null}
 */
function pickBestStopMatch (query, stops) {
	const list = normalizeStopList(stops);
	if (!list.length) return null;
	const q = String(query || "").trim().toLowerCase();
	if (!q) return list[0];

	const exact = list.find((s) => s.name.toLowerCase() === q);
	if (exact) return exact;

	const contains = list.find((s) => s.name.toLowerCase().includes(q) || q.includes(s.name.toLowerCase()));
	if (contains) return contains;

	return list[0];
}

/**
 * @param {{ query: string, apiKey?: string, limit?: number }} options
 * @returns {Promise<{ ok: boolean, stops?: object[], error?: string }>}
 */
async function searchStopsByName (options) {
	const query = String(options?.query || "").trim();
	if (!query) {
		return { ok: false, error: "Search text is required" };
	}

	const headers = { "Content-Type": "application/json" };
	if (options.apiKey) {
		headers["digitransit-subscription-key"] = options.apiKey;
	}

	const result = await fetchJson(DIGITRANSIT_URL, {
		method: "POST",
		headers,
		body: { query: buildStopsByNameQuery(query) },
		forceJson: true
	});

	if (!result.ok) {
		return { ok: false, error: result.error || "Digitransit request failed" };
	}

	const stops = normalizeStopList(result.data?.data?.stops);
	if (!stops.length) {
		const message = result.data?.errors?.[0]?.message || "No stops found";
		return { ok: false, error: message, stops: [] };
	}

	return { ok: true, stops };
}

/**
 * @param {{ stopId?: string, stopSearch?: string, apiKey?: string }} options
 * @returns {Promise<{ ok: boolean, stopId?: string, stopName?: string, error?: string }>}
 */
async function resolveStopId (options) {
	const direct = normalizeStopId(options?.stopId);
	if (direct) {
		return { ok: true, stopId: direct };
	}

	const search = String(options?.stopSearch || "").trim();
	if (!search) {
		return { ok: false, error: "Stop GTFS ID or search name is required" };
	}

	const found = await searchStopsByName({ query: search, apiKey: options?.apiKey });
	if (!found.ok || !found.stops?.length) {
		return { ok: false, error: found.error || "No matching stop" };
	}

	const match = pickBestStopMatch(search, found.stops);
	if (!match) {
		return { ok: false, error: "No matching stop" };
	}

	return { ok: true, stopId: match.gtfsId, stopName: match.name };
}

module.exports = {
	DIGITRANSIT_URL,
	normalizeStopId,
	buildStopsByNameQuery,
	escapeGraphQlString,
	normalizeStopList,
	pickBestStopMatch,
	searchStopsByName,
	resolveStopId
};
