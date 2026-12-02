"use strict";

const moment = require("moment");

/**
 * @param {string[]|null|undefined} routeIdFilter
 * @returns {boolean}
 */
function isOpenRouteFilter (routeIdFilter) {
	return !Array.isArray(routeIdFilter) || routeIdFilter.length === 0;
}

/**
 * @param {object[]} stoptimes
 * @returns {object[]}
 */
function addNextArrivals (stoptimes) {
	return stoptimes.map((entry, index) => {
		const trip = { ...entry.trip };
		trip.next = null;
		trip.nextrealtime = false;
		for (let j = index + 1; j < stoptimes.length; j += 1) {
			const candidate = stoptimes[j];
			if (candidate.trip.route.shortName !== entry.trip.route.shortName) continue;
			trip.next = candidate.realtime
				? candidate.realtimeArrival
				: candidate.scheduledArrival;
			trip.nextrealtime = Boolean(candidate.realtime);
			break;
		}
		return { ...entry, trip };
	});
}

/**
 * @param {object[]} stoptimes
 * @param {string[]} routeIdFilter
 * @returns {object[]}
 */
function filterRoutes (stoptimes, routeIdFilter) {
	if (isOpenRouteFilter(routeIdFilter)) return stoptimes;
	return stoptimes.filter((row) => routeIdFilter.includes(row.trip.route.shortName));
}

/**
 * @param {object} row
 * @returns {moment.Moment}
 */
function arrivalMoment (row) {
	const seconds = row.realtime ? row.realtimeArrival : row.scheduledArrival;
	return moment.unix(row.serviceDay + seconds);
}

/**
 * @param {object[]} stoptimes
 * @param {number} timeToStopMinutes
 * @returns {object[]}
 */
function filterByWalkTime (stoptimes, timeToStopMinutes) {
	return stoptimes.filter((row) => {
		const arrival = arrivalMoment(row);
		const diff = moment.duration(arrival - moment());
		const minutes = diff.minutes() + diff.hours() * 60;
		return timeToStopMinutes - 2 <= minutes;
	});
}

/**
 * @param {object[]} stoptimes
 * @param {{ routeIdFilter?: string[], timeToStop?: number }} options
 * @returns {object[]}
 */
function processStoptimes (stoptimes, options = {}) {
	if (!Array.isArray(stoptimes)) return [];
	const routeIdFilter = options.routeIdFilter || [];
	const timeToStop = Number(options.timeToStop) || 0;
	const withNext = addNextArrivals(stoptimes);
	const routed = filterRoutes(withNext, routeIdFilter);
	return filterByWalkTime(routed, timeToStop);
}

/**
 * Shift fixture serviceDay values to today (for offline test JSON).
 * @param {object[]} stoptimes
 * @returns {object[]}
 */
function alignServiceDayToToday (stoptimes) {
	const serviceDay = moment().startOf("day").unix();
	return stoptimes.map((row) => ({ ...row, serviceDay }));
}

/**
 * Push fixture rows a few minutes into the future so walk-time filtering still works.
 * @param {object[]} stoptimes
 * @returns {object[]}
 */
function bumpStoptimesToNow (stoptimes) {
	const serviceDay = moment().startOf("day").unix();
	const nowOffset = moment().unix() - serviceDay;
	return stoptimes.map((row, index) => {
		const arrival = nowOffset + 180 + index * 120;
		const realtime = Boolean(row.realtime);
		return {
			...row,
			serviceDay,
			scheduledArrival: arrival,
			realtimeArrival: realtime ? arrival + 30 : arrival,
			realtime
		};
	});
}

module.exports = {
	addNextArrivals,
	filterRoutes,
	filterByWalkTime,
	processStoptimes,
	alignServiceDayToToday,
	bumpStoptimesToNow,
	isOpenRouteFilter
};
