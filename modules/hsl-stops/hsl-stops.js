Module.register("hsl-stops", {
	defaults: {
		updateInterval: 30 * 1000,
		animationSpeed: 2000,
		initialLoadDelay: 3 * 1000,
		apiKey: "",
		stopId: "",
		stopSearch: "",
		timeRange: 7200,
		maxFetchedDepartures: 20,
		maxListedDepartures: 10,
		timeToStop: 5,
		hurryTime: 2,
		humanizeTimeThreshold: 60,
		routeIdFilter: [],
		stopNickName: "",
		testMode: false
	},

	getScripts () {
		return ["moment.js"];
	},

	getTranslations () {
		return {
			en: "translations/en.json",
			fi: "translations/fi.json",
			sv: "translations/sv.json"
		};
	},

	getStyles () {
		return ["font-awesome.css", "hsl-stops.css"];
	},

	start () {
		this.loaded = false;
		this.error = null;
		this.stopName = "";
		this.stopCode = "";
		this.stopRoutes = [];
		this.stopTimes = [];
		this.scheduleUpdate(this.config.initialLoadDelay);
	},

	scheduleUpdate (delay) {
		const wait = typeof delay === "number" && delay >= 0 ? delay : this.config.updateInterval;
		clearTimeout(this.updateTimer);
		this.updateTimer = setTimeout(() => this.fetchData(), wait);
	},

	fetchData () {
		this.sendSocketNotification("HSL_STOPS_FETCH", {
			identifier: this.identifier,
			apiKey: this.config.apiKey,
			stopId: this.config.stopId,
			stopSearch: this.config.stopSearch,
			timeRange: this.config.timeRange,
			maxFetchedDepartures: this.config.maxFetchedDepartures,
			routeIdFilter: this.config.routeIdFilter,
			timeToStop: this.config.timeToStop,
			testMode: this.config.testMode
		});
	},

	socketNotificationReceived (notification, payload) {
		if (payload?.identifier && payload.identifier !== this.identifier) return;
		if (notification !== "HSL_STOPS_RESULT") return;
		if (payload.error) {
			this.error = payload.error;
			this.loaded = true;
			this.updateDom(this.config.animationSpeed);
			this.scheduleUpdate(this.config.updateInterval);
			return;
		}
		this.error = null;
		this.stopName = payload.stopName;
		this.stopCode = payload.stopCode;
		this.stopRoutes = payload.stopRoutes || [];
		this.stopTimes = payload.stopTimes || [];
		this.loaded = true;
		this.updateDom(this.config.animationSpeed);
		this.scheduleUpdate(this.config.updateInterval);
	},

	svgIcon (glyph) {
		let mode = glyph === "BICYCLE_RENT" ? "bicycle" : String(glyph || "").toLowerCase();
		const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
		svg.setAttribute("class", `icon large large-icon ${mode}`);
		const use = document.createElementNS("http://www.w3.org/2000/svg", "use");
		use.setAttributeNS("http://www.w3.org/1999/xlink", "href", `modules/hsl-stops/images/hsl_icons.svg#icon-icon_${mode}`);
		svg.appendChild(use);
		return svg;
	},

	isOpenRouteFilter () {
		return !Array.isArray(this.config.routeIdFilter) || !this.config.routeIdFilter.length;
	},

	getDom () {
		const wrapper = document.createElement("div");
		wrapper.className = "hsl-stops";

		if (!this.config.testMode && !this.config.stopId && !String(this.config.stopSearch || "").trim()) {
			wrapper.innerHTML = `${this.translate("SETSTOPID")}${this.name}.`;
			wrapper.className = "dimmed light small";
			return wrapper;
		}

		if (this.error) {
			wrapper.textContent = this.error;
			wrapper.className = "dimmed light small";
			return wrapper;
		}

		if (!this.loaded) {
			wrapper.innerHTML = this.translate("LOADING");
			const loader = document.createElement("div");
			loader.className = "loader";
			wrapper.appendChild(loader);
			wrapper.className = "dimmed light small";
			return wrapper;
		}

		if (!this.stopTimes.length) {
			wrapper.textContent = this.translate("NODATA");
			wrapper.className = "small dimmed";
			return wrapper;
		}

		const table = document.createElement("table");
		table.className = "departures";
		table.appendChild(this.buildCaption());
		table.appendChild(this.buildTableHead());

		this.stopTimes.slice(0, this.config.maxListedDepartures).forEach((row) => {
			table.appendChild(this.buildRow(row));
			const alertText = row.trip?.alerts?.[0]?.alertHeaderText;
			if (alertText) {
				const alertRow = document.createElement("tr");
				alertRow.className = "alert";
				const cell = document.createElement("td");
				cell.colSpan = 4;
				cell.appendChild(document.createTextNode(`${this.translate("ALERT")}: ${alertText}`));
				alertRow.appendChild(cell);
				table.appendChild(alertRow);
			}
		});

		wrapper.appendChild(table);
		return wrapper;
	},

	buildCaption () {
		const caption = document.createElement("caption");
		const stopName = document.createElement("div");
		stopName.className = "stop-name bright";
		stopName.appendChild(document.createTextNode(this.config.stopNickName || this.stopName));

		const stopCode = document.createElement("span");
		stopCode.className = "stop-code dimmed";
		stopCode.appendChild(document.createTextNode(this.stopCode));
		stopName.appendChild(stopCode);

		const walk = document.createElement("div");
		walk.className = "to-stop";
		walk.appendChild(this.svgIcon("walk"));
		walk.appendChild(document.createTextNode(` ${this.config.timeToStop} ${this.translate("MINUTES")}`));

		const routes = document.createElement("div");
		routes.className = "routes";
		this.stopRoutes.forEach((route) => {
			const pill = document.createElement("div");
			const highlighted = this.isOpenRouteFilter()
			  || this.config.routeIdFilter.includes(route.shortName);
			pill.className = highlighted ? "route bright" : "route dimmed";
			pill.appendChild(this.svgIcon(route.mode));
			pill.appendChild(document.createTextNode(` ${route.shortName}`));
			routes.appendChild(pill);
		});

		caption.appendChild(stopName);
		caption.appendChild(walk);
		caption.appendChild(routes);
		return caption;
	},

	buildTableHead () {
		const thead = document.createElement("thead");
		thead.className = "xsmall dimmed";
		const headers = ["LINEHEADER", "DESTINATIONHEADER", "TIMECURRENT", "TIMENEXT"];
		headers.forEach((key, index) => {
			const th = document.createElement("th");
			th.className = index >= 2 ? "light time" : "light";
			th.appendChild(document.createTextNode(this.translate(key)));
			thead.appendChild(th);
		});
		return thead;
	},

	buildRow (row) {
		const depart = moment.unix(row.serviceDay + (row.realtime ? row.realtimeArrival : row.scheduledArrival));
		const tr = document.createElement("tr");
		if (row.realtime) tr.className = "realtime";

		const minutesUntil = this.minutesUntil(depart);
		if (minutesUntil - this.config.timeToStop <= this.config.hurryTime && minutesUntil - this.config.timeToStop >= 0) {
			tr.className += `${tr.className ? " " : ""}hurry`;
		}
		if (minutesUntil - this.config.timeToStop < 0) {
			tr.className += `${tr.className ? " " : ""}outatime dimmed`;
		}

		const line = document.createElement("td");
		line.appendChild(this.svgIcon(row.trip.route.mode));
		line.appendChild(document.createTextNode(row.trip.route.shortName));

		const dest = document.createElement("td");
		dest.className = "destination light";
		dest.appendChild(document.createTextNode(row.trip.tripHeadsign));

		const leave = document.createElement("td");
		leave.className = "time light";
		if (row.realtime) leave.appendChild(this.svgIcon("realtime"));
		leave.appendChild(document.createTextNode(this.formatDeparture(depart)));

		const next = document.createElement("td");
		next.className = row.trip.nextrealtime
			? "time light time-next time-next-realtime"
			: "time light time-next time-next-scheduled";
		if (row.trip.next !== null && row.trip.next !== undefined) {
			if (row.trip.nextrealtime) next.appendChild(this.svgIcon("realtime"));
			const nextDepart = moment.unix(row.serviceDay + row.trip.next);
			next.appendChild(document.createTextNode(this.formatDeparture(nextDepart)));
		}

		tr.appendChild(line);
		tr.appendChild(dest);
		tr.appendChild(leave);
		tr.appendChild(next);
		return tr;
	},

	minutesUntil (when) {
		const diff = moment.duration(moment(when) - moment());
		return diff.minutes() + diff.hours() * 60;
	},

	formatDeparture (when) {
		const minutes = this.minutesUntil(when);
		if (minutes === 0) return this.translate("NOW");
		if (minutes === 1) return this.translate("1MIN");
		if (minutes < this.config.humanizeTimeThreshold) {
			return `${minutes} ${this.translate("MINUTES")}`;
		}
		return moment(when).format("LT");
	}
});
