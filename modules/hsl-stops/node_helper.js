const path = require("node:path");
const NodeHelper = require("node_helper");
const { fetchJson } = require("../../js/services/fetch_json");
const { resolveStopId, DIGITRANSIT_URL } = require("../../js/services/digitransit_hsl_stops");
const { processStoptimes, bumpStoptimesToNow } = require("./departures");

/**
 * @param {object} payload
 * @returns {string}
 */
function buildStopQuery (payload) {
	const startTime = Math.floor(Date.now() / 1000);
	return `{
		stop(id: "${String(payload.stopId).replace(/"/g, "")}") {
			gtfsId
			name
			code
			routes { shortName mode }
			stoptimesWithoutPatterns(
				startTime: ${startTime}
				timeRange: ${Number(payload.timeRange) || 7200}
				numberOfDepartures: ${Number(payload.maxFetchedDepartures) || 20}
			) {
				scheduledArrival
				realtimeArrival
				realtime
				serviceDay
				trip {
					tripHeadsign
					route { shortName mode }
					alerts { alertHeaderText }
				}
			}
		}
	}`;
}

module.exports = NodeHelper.create({
	async socketNotificationReceived (notification, payload) {
		if (notification !== "HSL_STOPS_FETCH") return;
		const identifier = payload.identifier;
		if (payload.testMode) {
			const fixturePath = path.join(__dirname, "fixtures", "departures.json");
			let fixture;
			try {
				fixture = require(fixturePath);
			} catch (err) {
				this.sendSocketNotification("HSL_STOPS_RESULT", {
					identifier,
					error: `Test fixture missing: ${err.message}`
				});
				return;
			}
			const stop = fixture.data?.stop;
			if (!stop) {
				this.sendSocketNotification("HSL_STOPS_RESULT", {
					identifier,
					error: "Invalid test fixture"
				});
				return;
			}
			const aligned = bumpStoptimesToNow(stop.stoptimesWithoutPatterns || []);
			const stopTimes = processStoptimes(aligned, {
				routeIdFilter: payload.routeIdFilter,
				timeToStop: payload.timeToStop
			});
			this.sendSocketNotification("HSL_STOPS_RESULT", {
				identifier,
				stopName: stop.name,
				stopCode: stop.code,
				stopGtfsId: stop.gtfsId,
				stopRoutes: stop.routes || [],
				stopTimes
			});
			return;
		}

		const resolved = await resolveStopId({
			stopId: payload.stopId,
			stopSearch: payload.stopSearch,
			apiKey: payload.apiKey
		});
		if (!resolved.ok || !resolved.stopId) {
			this.sendSocketNotification("HSL_STOPS_RESULT", {
				identifier,
				error: resolved.error || "Stop GTFS ID is required"
			});
			return;
		}

		payload.stopId = resolved.stopId;

		const headers = { "Content-Type": "application/json" };
		if (payload.apiKey) {
			headers["digitransit-subscription-key"] = payload.apiKey;
		}

		const result = await fetchJson(DIGITRANSIT_URL, {
			method: "POST",
			headers,
			body: { query: buildStopQuery(payload) },
			forceJson: true
		});

		if (!result.ok) {
			this.sendSocketNotification("HSL_STOPS_RESULT", {
				identifier,
				error: result.error || "Digitransit request failed"
			});
			return;
		}

		const stop = result.data?.data?.stop;
		if (!stop) {
			const message = result.data?.errors?.[0]?.message || "Stop not found";
			this.sendSocketNotification("HSL_STOPS_RESULT", {
				identifier,
				error: message
			});
			return;
		}

		const rawTimes = stop.stoptimesWithoutPatterns || [];
		const stopTimes = processStoptimes(rawTimes, {
			routeIdFilter: payload.routeIdFilter,
			timeToStop: payload.timeToStop
		});

		this.sendSocketNotification("HSL_STOPS_RESULT", {
			identifier,
			stopName: stop.name,
			stopCode: stop.code,
			stopGtfsId: stop.gtfsId,
			stopRoutes: stop.routes || [],
			stopTimes
		});
	}
});
