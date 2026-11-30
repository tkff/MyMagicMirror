Module.register("countdown", {
	defaults: {
		datetime: "2027-01-01T00:00:00",
		timezone: null,
		label: "",
		mode: "auto", // auto | countdown | countup
		showSeconds: true,
		showLabels: true,
		compact: false,
		endedText: "Now!",
		updateInterval: 1000
	},

	start () {
		Log.info(`Starting module: ${this.name}`);
		this.tick();
		this.timer = setInterval(() => this.tick(), this.config.updateInterval);
	},

	suspend () {
		if (this.timer) clearInterval(this.timer);
	},

	resume () {
		this.tick();
		this.timer = setInterval(() => this.tick(), this.config.updateInterval);
	},

	getStyles () {
		return ["countdown.css"];
	},

	getScripts () {
		return ["moment.js", "moment-timezone.js"];
	},

	tick () {
		this.updateDom(0);
	},

	getTarget () {
		if (this.config.timezone) {
			return moment.tz(this.config.datetime, this.config.timezone);
		}
		return moment(this.config.datetime);
	},

	getDom () {
		const wrapper = document.createElement("div");
		wrapper.className = "countdown";

		if (this.config.label) {
			const label = document.createElement("div");
			label.className = "countdown-label";
			label.textContent = this.config.label;
			wrapper.appendChild(label);
		}

		const target = this.getTarget();
		if (!target.isValid()) {
			wrapper.appendChild(document.createTextNode("Invalid datetime"));
			return wrapper;
		}

		const now = this.config.timezone ? moment.tz(this.config.timezone) : moment();
		let diffMs = target.diff(now);
		let countingDown = diffMs >= 0;

		if (this.config.mode === "countdown") {
			countingDown = true;
		} else if (this.config.mode === "countup") {
			countingDown = false;
			diffMs = now.diff(target);
		} else if (!countingDown) {
			diffMs = Math.abs(diffMs);
		}

		if (this.config.mode === "countdown" && target.isBefore(now)) {
			const ended = document.createElement("div");
			ended.className = "countdown-ended";
			ended.textContent = this.config.endedText;
			wrapper.appendChild(ended);
			return wrapper;
		}

		const duration = moment.duration(Math.abs(diffMs));
		const parts = [
			{ value: Math.floor(duration.asDays()), label: "days" },
			{ value: duration.hours(), label: "hours" },
			{ value: duration.minutes(), label: "mins" }
		];
		if (this.config.showSeconds) {
			parts.push({ value: duration.seconds(), label: "secs" });
		}

		const row = document.createElement("div");
		row.className = `countdown-row${this.config.compact ? " compact" : ""}`;

		for (const part of parts) {
			const cell = document.createElement("div");
			cell.className = "countdown-part";
			const value = document.createElement("div");
			value.className = "countdown-value";
			value.textContent = String(part.value).padStart(2, "0");
			cell.appendChild(value);
			if (this.config.showLabels) {
				const lbl = document.createElement("div");
				lbl.className = "countdown-unit";
				lbl.textContent = part.label;
				cell.appendChild(lbl);
			}
			row.appendChild(cell);
		}

		const direction = document.createElement("div");
		direction.className = "countdown-direction";
		direction.textContent = countingDown ? "until" : "since";

		wrapper.appendChild(row);
		wrapper.appendChild(direction);
		return wrapper;
	}
});
