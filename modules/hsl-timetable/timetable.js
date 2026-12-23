"use strict";

const moment = require("moment");

/**
 * @param {object} row
 * @returns {number}
 */
function arrivalEpochSeconds (row) {
	const arrival = row.realtime ? row.realtimeArrival : row.scheduledArrival;
	return row.serviceDay + arrival;
}

const TIMETABLE_LOCALES = ["en", "fi", "sv"];

/**
 * Pick a timetable locale from an explicit module setting, then the wall language.
 * Empty values follow the wall. Unknown languages fall back to English.
 * @param {string} [moduleLocale] Module `locale` config.
 * @param {string} [wallLanguage] Config `language`.
 * @returns {string} Timetable locale: `en`, `fi`, or `sv`.
 */
function resolveTimetableLocale (moduleLocale, wallLanguage) {
	const explicit = String(moduleLocale || "").trim().toLowerCase();
	if (TIMETABLE_LOCALES.includes(explicit)) return explicit;
	const wall = String(wallLanguage || "").trim().toLowerCase();
	if (TIMETABLE_LOCALES.includes(wall)) return wall;
	return "en";
}

/**
 * @param {object[]} stoptimes
 * @param {{ busCount?: number, minutesFrom?: number, locale?: string, language?: string }} options
 * @returns {object[]}
 */
function processTimetableRows (stoptimes, options = {}) {
	if (!Array.isArray(stoptimes)) return [];
	const busCount = Number(options.busCount) || 5;
	const minutesFrom = Number(options.minutesFrom) || 0;
	const locale = resolveTimetableLocale(options.locale, options.language);
	const minTs = Date.now() + minutesFrom * 60 * 1000;

	const rows = [];
	for (const value of stoptimes) {
		if (!value?.trip?.route?.shortName) continue;
		const ts = arrivalEpochSeconds(value) * 1000;
		if (ts < minTs) continue;
		const when = moment(ts).locale(locale);
		rows.push({
			line: value.trip.route.shortName,
			info: value.trip.tripHeadsign || value.headsign || "",
			time: when.format("H:mm"),
			until: when.fromNow(),
			ts
		});
	}
	rows.sort((a, b) => a.ts - b.ts);
	return rows.slice(0, busCount);
}

/**
 * @param {string} stopId
 * @param {number} busCount
 * @returns {string}
 */
function buildStopQuery (stopId, busCount) {
	const id = String(stopId).replace(/"/g, "");
	const fetchCount = Math.min(Math.max(busCount + 2, 5), 50);
	return `{
		stop(id: "${id}") {
			name
			code
			gtfsId
			stoptimesWithoutPatterns(numberOfDepartures: ${fetchCount}) {
				scheduledArrival
				realtimeArrival
				realtime
				serviceDay
				headsign
				trip {
					tripHeadsign
					route { shortName mode }
				}
			}
		}
	}`;
}

module.exports = {
	arrivalEpochSeconds,
	processTimetableRows,
	buildStopQuery,
	resolveTimetableLocale
};
