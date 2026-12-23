const NodeHelper = require("node_helper");
const { fetchJson } = require("../../js/services/fetch_json");
const { resolveStopId, DIGITRANSIT_URL } = require("../../js/services/digitransit_hsl_stops");
const { processTimetableRows, buildStopQuery, resolveTimetableLocale } = require("./timetable");

module.exports = NodeHelper.create({
	async socketNotificationReceived (notification, payload) {
		if (notification !== "HSL_TIMETABLE_FETCH") return;
		const identifier = payload.identifier;
		const stops = Array.isArray(payload.stops) ? payload.stops : [];
		if (!stops.length) {
			this.sendSocketNotification("HSL_TIMETABLE_RESULT", {
				identifier,
				error: "Add at least one stop"
			});
			return;
		}

		const headers = { "Content-Type": "application/json" };
		if (payload.apiKey) {
			headers["digitransit-subscription-key"] = payload.apiKey;
		}

		const busCount = Number(payload.busCount) || 5;
		const locale = resolveTimetableLocale(payload.locale, payload.language);
		const tables = [];

		for (const stop of stops) {
			const resolved = await resolveStopId({
				stopId: typeof stop === "object" ? stop.stopId : stop,
				stopSearch: typeof stop === "object" ? stop.stopSearch : "",
				apiKey: payload.apiKey
			});
			if (!resolved.ok || !resolved.stopId) {
				this.sendSocketNotification("HSL_TIMETABLE_RESULT", {
					identifier,
					error: resolved.error || "Invalid stop"
				});
				return;
			}
			const stopId = resolved.stopId;

			const result = await fetchJson(DIGITRANSIT_URL, {
				method: "POST",
				headers,
				body: { query: buildStopQuery(stopId, busCount) },
				forceJson: true
			});

			if (!result.ok) {
				this.sendSocketNotification("HSL_TIMETABLE_RESULT", {
					identifier,
					error: result.error || "Digitransit request failed"
				});
				return;
			}

			const data = result.data?.data?.stop;
			if (!data) {
				const message = result.data?.errors?.[0]?.message || "Stop not found";
				this.sendSocketNotification("HSL_TIMETABLE_RESULT", {
					identifier,
					error: message
				});
				return;
			}

			const minutesFrom = typeof stop === "object" ? Number(stop.minutesFrom) || 0 : 0;
			const displayName = typeof stop === "object" && stop.displayName
				? stop.displayName
				: data.name;

			tables.push({
				stopId,
				name: displayName,
				rows: processTimetableRows(data.stoptimesWithoutPatterns || [], {
					busCount,
					minutesFrom,
					locale
				})
			});
		}

		if (!tables.length) {
			this.sendSocketNotification("HSL_TIMETABLE_RESULT", {
				identifier,
				error: "Configure at least one stop ID"
			});
			return;
		}

		this.sendSocketNotification("HSL_TIMETABLE_RESULT", {
			identifier,
			tables
		});
	}
});
