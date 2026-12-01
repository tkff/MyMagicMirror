/**
 * Schedule evaluation for screens and blocks.
 * Foundations for content scheduling — time-of-day + weekday windows.
 */

/** Canonical weekday numbers: 0=Sun … 6=Sat (Date#getDay). */
const WEEKDAY_SUN_TO_SAT = [0, 1, 2, 3, 4, 5, 6];

/** Display / picker order: Mon … Sun. */
const WEEKDAY_MON_TO_SUN = [1, 2, 3, 4, 5, 6, 0];

const WEEKDAY_NAME_TO_INDEX = {
	sun: 0,
	sunday: 0,
	mon: 1,
	monday: 1,
	tue: 2,
	tues: 2,
	tuesday: 2,
	wed: 3,
	wednesday: 3,
	thu: 4,
	thur: 4,
	thurs: 4,
	thursday: 4,
	fri: 5,
	friday: 5,
	sat: 6,
	saturday: 6
};

/**
 * Normalize a weekday token to 0–6 (Sun–Sat).
 * Accepts numbers (incl. numeric strings) and English day names.
 * @param {unknown} value
 * @returns {number|null}
 */
function weekdayToIndex (value) {
	if (typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 6) {
		return value;
	}
	if (typeof value === "string") {
		const trimmed = value.trim();
		if (!trimmed) return null;
		if ((/^[0-6]$/).test(trimmed)) return Number(trimmed);
		const key = trimmed.toLowerCase();
		if (Object.hasOwn(WEEKDAY_NAME_TO_INDEX, key)) return WEEKDAY_NAME_TO_INDEX[key];
	}
	return null;
}

/**
 * Normalize a days list to unique 0–6 integers (Sun–Sat order).
 * Empty / missing input → all days. Keeps numeric storage compatible.
 * @param {unknown} days
 * @returns {number[]}
 */
function normalizeScheduleDays (days) {
	if (!Array.isArray(days) || days.length === 0) return [...WEEKDAY_SUN_TO_SAT];
	const seen = new Set();
	const out = [];
	for (const raw of days) {
		const day = weekdayToIndex(raw);
		if (day === null || seen.has(day)) continue;
		seen.add(day);
		out.push(day);
	}
	return out.length ? out : [...WEEKDAY_SUN_TO_SAT];
}

/**
 * Parse "HH:MM" into minutes from midnight.
 * @param {string} hhmm
 * @returns {number|null}
 */
function parseTimeToMinutes (hhmm) {
	if (typeof hhmm !== "string") return null;
	const match = (/^(\d{1,2}):(\d{2})$/).exec(hhmm.trim());
	if (!match) return null;
	const hours = Number(match[1]);
	const minutes = Number(match[2]);
	if (hours > 23 || minutes > 59) return null;
	return hours * 60 + minutes;
}

/**
 * Get weekday (0=Sun) and minutes-from-midnight in a timezone.
 * @param {Date} date
 * @param {string|null} timezone
 * @returns {{ day: number, minutes: number }}
 */
function getZonedParts (date, timezone) {
	const tz = timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
	try {
		const parts = new Intl.DateTimeFormat("en-US", {
			timeZone: tz,
			weekday: "short",
			hour: "2-digit",
			minute: "2-digit",
			hourCycle: "h23"
		}).formatToParts(date);

		const map = {};
		for (const part of parts) {
			if (part.type !== "literal") map[part.type] = part.value;
		}

		const dayMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
		const day = dayMap[map.weekday] ?? date.getDay();
		const minutes = Number(map.hour) * 60 + Number(map.minute);
		return { day, minutes };
	} catch {
		return { day: date.getDay(), minutes: date.getHours() * 60 + date.getMinutes() };
	}
}

/**
 * Whether a single rule matches now.
 * Rules: { days: number[], start: "HH:MM", end: "HH:MM" }
 * Overnight windows (end < start) are supported.
 * @param {object} rule
 * @param {{ day: number, minutes: number }} parts
 * @returns {boolean}
 */
function ruleMatches (rule, parts) {
	if (!rule || typeof rule !== "object") return false;

	const days = normalizeScheduleDays(rule.days);
	if (!days.includes(parts.day)) return false;

	const start = parseTimeToMinutes(rule.start ?? "00:00");
	const end = parseTimeToMinutes(rule.end ?? "23:59");
	if (start === null || end === null) return true;

	if (start === end) return true;

	if (start < end) {
		return parts.minutes >= start && parts.minutes < end;
	}

	// Overnight: e.g. 22:00–06:00
	return parts.minutes >= start || parts.minutes < end;
}

/**
 * Evaluate a schedule object.
 * @param {object|null|undefined} schedule
 * @param {Date} [now]
 * @returns {boolean} true when content should be shown
 */
function isScheduleActive (schedule, now = new Date()) {
	if (!schedule || schedule.enabled === false) return true;
	if (schedule.enabled !== true && !Array.isArray(schedule.rules)) return true;

	const rules = Array.isArray(schedule.rules) ? schedule.rules : [];
	if (rules.length === 0) return true;

	const parts = getZonedParts(now, schedule.timezone || null);
	return rules.some((rule) => ruleMatches(rule, parts));
}

/**
 * Whether a block should be visible right now.
 * @param {object} block
 * @param {Date} [now]
 * @returns {boolean}
 */
function isBlockVisible (block, now = new Date()) {
	if (!block || block.disabled === true) return false;
	return isScheduleActive(block.schedule, now);
}

/**
 * Whether a screen should be eligible right now (its own schedule).
 * @param {object} screen
 * @param {Date} [now]
 * @returns {boolean}
 */
function isScreenActive (screen, now = new Date()) {
	if (!screen || screen.disabled === true) return false;
	return isScheduleActive(screen.schedule, now);
}

module.exports = {
	isScheduleActive,
	isBlockVisible,
	isScreenActive,
	parseTimeToMinutes,
	getZonedParts,
	weekdayToIndex,
	normalizeScheduleDays,
	WEEKDAY_SUN_TO_SAT,
	WEEKDAY_MON_TO_SUN
};
