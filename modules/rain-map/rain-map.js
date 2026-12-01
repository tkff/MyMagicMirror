/* global L */

Module.register("rain-map", {
	// Default module config.
	defaults: {
		animationSpeedMs: 400,
		colorizeTime: true,
		colorScheme: 2,
		defaultZoomLevel: 8,
		displayClockSymbol: true,
		displayTime: true,
		displayTimeline: true,
		displayHoursBeforeRain: -1,
		invertColors: false,
		substitudeModules: [],
		extraDelayLastFrameMs: 2000,
		extraDelayCurrentFrameMs: 2000,
		markers: [
			{ lat: 49.41, lng: 8.717, color: "red" },
			{ lat: 48.856, lng: 2.35, color: "green" }
		],
		mapPositions: [
			{ lat: 49.41, lng: 8.717, zoom: 9, loops: 1 },
			{ lat: 49.41, lng: 8.717, zoom: 6, loops: 2 },
			{ lat: 48.856, lng: 2.35, zoom: 6, loops: 1 },
			{ lat: 48.856, lng: 2.35, zoom: 9, loops: 2 },
			{ lat: 49.15, lng: 6.154, zoom: 5, loops: 2 }
		],
		mapUrl: "https://a.tile.openstreetmap.de/${z}/${x}/${y}.png",
		mapHeight: "420px",
		mapWidth: "420px",
		maxHistoryFrames: -1,
		maxForecastFrames: -1,
		timeFormat: config.timeFormat || 24,
		timezone: null,
		updateIntervalInSeconds: 300
	},

	// Runtime data
	runtimeData: {
		animationPosition: 0,
		animationTimer: null,
		map: null,
		mapPosition: 0,
		numHistoryFrames: 0,
		numForecastFrames: 0,
		loopNumber: 1,
		radarLayers: [],
		timeDiv: null,
		timelineDiv: null,
		sliderDiv: null,
		timeframes: []
	},

	// Utility constants
	supportedIconColors: ["black", "blue", "gold", "green", "grey", "orange", "red", "violet", "yellow"],
	rainConditions: ["09d", "09n", "10d", "10n", "11d", "11n", "13d", "13n", "showers", "thunderstorm", "sleet", "rain", "snow"],

	getStyles () {
		return ["font-awesome.css", "leaflet.css", "rain-map.css"];
	},

	getScripts () {
		return ["moment.js", "moment-timezone.js", "https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"];
	},

	getTranslations () {
		return {
			en: "translations/en.json",
			de: "translations/de.json"
		};
	},

	getIconColor (marker) {
		return marker.color && this.supportedIconColors.includes(marker.color) ? marker.color : "red";
	},

	/**
	 * Resolve Leaflet zoom for a map position.
	 * Single-position layouts treat admin `defaultZoomLevel` as the map zoom so
	 * changing Zoom level in admin actually moves the view. Multi-position
	 * layouts keep per-position zoom with defaultZoomLevel as fallback.
	 * @param {{ zoom?: number }|null|undefined} position Map position entry (optional zoom).
	 * @returns {number} Leaflet zoom level to apply.
	 */
	resolveZoom (position) {
		const fallback = Number(this.config.defaultZoomLevel);
		const defaultZoom = Number.isFinite(fallback) ? fallback : 8;
		const positions = this.config.mapPositions;
		if (Array.isArray(positions) && positions.length <= 1) {
			return defaultZoom;
		}
		const explicit = position && Number(position.zoom);
		return Number.isFinite(explicit) ? explicit : defaultZoom;
	},

	sanitizeAndFilterFrames (results, config) {
		let historyFrames = results.radar?.past || [];
		let forecastFrames = results.radar?.nowcast || [];

		if (config.maxHistoryFrames >= 0 && historyFrames.length >= config.maxHistoryFrames) {
			try {
				historyFrames = historyFrames.slice(historyFrames.length - config.maxHistoryFrames);
			} catch (err) {
				Log.warn("Error to limit history frames", err);
			}
		}

		if (config.maxForecastFrames >= 0 && forecastFrames.length >= config.maxForecastFrames) {
			try {
				forecastFrames = forecastFrames.slice(forecastFrames.length - config.maxForecastFrames);
			} catch (err) {
				Log.warn("Error to limit forecast frames", err);
			}
		}

		return { historyFrames, forecastFrames };
	},

	changeSubstituteModuleVisibility (show, config) {
		if (config.substitudeModules) {
			try {
				for (const moduleName of config.substitudeModules) {
					const substituteModule = MM.getModules().find((module) => module.name === moduleName);
					if (!substituteModule) {
						Log.warn(`No substitute module found with name ${moduleName}`);
						continue;
					}
					if (show) {
						substituteModule.show(300, () => {}, { lockString: "rain-map" });
					} else {
						substituteModule.hide(300, () => {}, { lockString: "rain-map" });
					}
				}
			} catch (err) {
				Log.error(err);
			}
		}
	},

	getDom () {
		// Create app-wrapper
		const app = document.createElement("div");
		app.classList.add("rain-map-wrapper");
		if (this.config.invertColors) {
			app.classList.add("inverted-colors");
		}

		// Create time-wrapper
		if (this.config.displayTime) {
			const timeWrapperDiv = document.createElement("div");
			timeWrapperDiv.classList.add("rain-map-time-wrapper");
			timeWrapperDiv.innerHTML = `${this.config.displayClockSymbol ? "<i class='fas fa-clock'></i>" : ""}`;
			this.runtimeData.timeDiv = document.createElement("span");
			this.runtimeData.timeDiv.classList.add("rain-map-time");
			timeWrapperDiv.appendChild(this.runtimeData.timeDiv);

			if (this.config.displayTimeline) {
				const timelineWrapper = document.createElement("span");
				timelineWrapper.classList.add("rain-map-timeline-wrapper");

				this.runtimeData.sliderDiv = document.createElement("span");
				this.runtimeData.sliderDiv.classList.add("rain-map-timeslider");
				timelineWrapper.appendChild(this.runtimeData.sliderDiv);
				this.runtimeData.timelineDiv = document.createElement("span");
				this.runtimeData.timelineDiv.classList.add("rain-map-timeline");
				timelineWrapper.appendChild(this.runtimeData.timelineDiv);

				timeWrapperDiv.appendChild(timelineWrapper);
			}

			app.appendChild(timeWrapperDiv);
		}

		// Create map
		const mapDiv = document.createElement("div");
		mapDiv.style.height = this.config.mapHeight;
		mapDiv.style.width = this.config.mapWidth;
		app.appendChild(mapDiv);

		// Temporary add app-wrapper to body, otherwise leaflet won't initialize correctly
		document.body.appendChild(app);

		const firstPosition = this.config.mapPositions[0];

		// Wait for Leaflet to be available
		if (typeof L === "undefined") {
			Log.error("Leaflet library not loaded. Please check getScripts() configuration.");
			document.body.removeChild(app);
			return app;
		}

		this.runtimeData.map = L.map(mapDiv, {
			zoomControl: false,
			trackResize: false,
			attributionControl: false
		}).setView([firstPosition.lat, firstPosition.lng], this.resolveZoom(firstPosition));

		// Sanitize map URL
		L.tileLayer(this.config.mapUrl.split("$").join("")).addTo(this.runtimeData.map);

		for (const marker of this.config.markers) {
			L.marker([marker.lat, marker.lng], {
				icon: new L.Icon({
					iconUrl: this.file(`img/marker-icon-2x-${this.getIconColor(marker)}.png`),
					shadowUrl: this.file("img/marker-shadow.png"),
					iconSize: [25, 41],
					shadowSize: [41, 41]
				})
			}).addTo(this.runtimeData.map);
		}

		// Once the map is initialized, we can remove the app-wrapper from the body and return it to the getDom() function
		document.body.removeChild(app);

		return app;
	},

	start () {
		if (this.config.displayOnlyOnRain) {
			Log.warn("rain-map option 'displayOnlyOnRain' is deprecated. Use 'displayHoursBeforeRain' instead.");
		}
		this.scheduleUpdate();
		this.play();
	},

	scheduleUpdate () {
		this.loadData();
		setInterval(() => {
			this.loadData();
		}, this.config.updateIntervalInSeconds * 1000);
	},

	play () {
		let extraDelay = 0;
		if (this.runtimeData.animationPosition === this.runtimeData.timeframes.length - 1) {
			extraDelay = this.config.extraDelayLastFrameMs;
		} else if (this.runtimeData.animationPosition === this.runtimeData.numHistoryFrames - 1) {
			extraDelay = this.config.extraDelayCurrentFrameMs;
		}

		this.runtimeData.animationTimer = setTimeout(() => {
			this.tick();
			this.play();
		}, this.config.animationSpeedMs + extraDelay);
	},

	tick () {
		if (!this.runtimeData.map || this.runtimeData.timeframes.length === 0) {
			return;
		}

		const nextAnimationPosition
			= this.runtimeData.animationPosition < this.runtimeData.timeframes.length - 1
				? this.runtimeData.animationPosition + 1
				: 0;

		// Manage map positions
		if (nextAnimationPosition === 0 && this.config.mapPositions.length > 1) {
			const currentMapPosition = this.config.mapPositions[this.runtimeData.mapPosition];

			if (this.runtimeData.loopNumber === (currentMapPosition.loops || 1)) {
				this.runtimeData.loopNumber = 1;
				const nextMapPosition
					= this.runtimeData.mapPosition === this.config.mapPositions.length - 1 ? 0 : this.runtimeData.mapPosition + 1;
				this.runtimeData.mapPosition = nextMapPosition;
				const nextPosition = this.config.mapPositions[nextMapPosition];
				this.runtimeData.map.setView(
					new L.LatLng(nextPosition.lat, nextPosition.lng),
					this.resolveZoom(nextPosition),
					{
						animation: false
					}
				);
			} else {
				this.runtimeData.loopNumber += 1;
			}
		}

		// Manage radar layers
		const currentTimeframe = this.runtimeData.timeframes[this.runtimeData.animationPosition];
		const currentRadarLayer = this.runtimeData.radarLayers[currentTimeframe.time];

		const nextTimeframe = this.runtimeData.timeframes[nextAnimationPosition];
		const nextRadarLayer = this.runtimeData.radarLayers[nextTimeframe.time];

		if (nextRadarLayer) {
			nextRadarLayer.setOpacity(1);
		}
		if (currentRadarLayer) {
			currentRadarLayer.setOpacity(0.001);
		}

		// Manage time
		if (this.config.displayTime) {
			const time = moment(nextTimeframe.time * 1000);
			if (this.config.timezone) {
				time.tz(this.config.timezone);
			}
			const hourSymbol = this.config.timeFormat === 24 ? "HH" : "h";
			this.runtimeData.timeDiv.innerHTML = `${time.format(`${hourSymbol}:mm`)}`;

			if (this.config.colorizeTime) {
				if (nextAnimationPosition < this.runtimeData.numHistoryFrames - 1) {
					this.runtimeData.timeDiv.classList = "rain-map-time rain-map-history";
				} else if (nextAnimationPosition === this.runtimeData.numHistoryFrames - 1) {
					this.runtimeData.timeDiv.classList = "rain-map-time rain-map-now";
				} else {
					this.runtimeData.timeDiv.classList = "rain-map-time rain-map-forecast";
				}
			}

			if (this.config.displayTimeline) {
				this.runtimeData.sliderDiv.style.left = `${this.runtimeData.percentPerFrame * nextAnimationPosition}%`;
			}
		}
		this.runtimeData.animationPosition = nextAnimationPosition;
	},

	loadData () {
		fetch("https://api.rainviewer.com/public/weather-maps.json")
			.then(async (response) => {
				if (response.ok) {
					const results = await response.json();

					// Sanitize and filter new frames
					const { historyFrames, forecastFrames } = this.sanitizeAndFilterFrames(results, this.config);
					this.runtimeData.numHistoryFrames = historyFrames.length;
					this.runtimeData.numForecastFrames = forecastFrames.length;
					this.runtimeData.timeframes = [...historyFrames, ...forecastFrames];

					// Clear old radar layers
					this.runtimeData.map.eachLayer((layer) => {
						if (layer instanceof L.TileLayer && layer._url.includes("rainviewer.com")) {
							this.runtimeData.map.removeLayer(layer);
						}
					});

					this.runtimeData.radarLayers = [];

					// Add new radar layers
					for (const timeframe of this.runtimeData.timeframes) {
						const radarLayer = new L.TileLayer(
							`https://tilecache.rainviewer.com${timeframe.path}/256/{z}/{x}/{y}/${this.config.colorScheme}/1_1.png`,
							{
								tileSize: 256,
								opacity: 0.001,
								zIndex: timeframe
							}
						);
						this.runtimeData.radarLayers[timeframe.time] = radarLayer;
						if (!this.runtimeData.map.hasLayer(radarLayer)) {
							this.runtimeData.map.addLayer(radarLayer);
						}
					}

					this.runtimeData.animationPosition = 0;

					// Prepare timeline
					if (this.config.displayTimeline) {
						try {
							this.runtimeData.percentPerFrame
								= 100 / (this.runtimeData.numHistoryFrames + this.runtimeData.numForecastFrames);
							const historyPart = (this.runtimeData.numHistoryFrames - 1) * this.runtimeData.percentPerFrame;
							const forecastPart = this.runtimeData.numForecastFrames * this.runtimeData.percentPerFrame;
							this.runtimeData.timelineDiv.style.background = `linear-gradient(to right, var(--color-history) 0% ${historyPart}%, var(--color-now) ${historyPart}% ${
								historyPart + this.runtimeData.percentPerFrame
							}%, var(--color-forecast) ${forecastPart}%)`;
						} catch (err) {
							Log.warn(`Error rendering the map timeline: ${err}`);
						}
					}

					Log.log("Done processing latest RainViewer API request.");
				} else {
					Log.error("Error fetching RainViewer timeframes", response.statusText);
				}
			})
			.catch((err) => {
				Log.error("Error loading rain map data:", err);
			});
	},

	notificationReceived (notificationIdentifier, payload) {
		if (this.config.displayHoursBeforeRain >= 0) {
			if (notificationIdentifier === "DOM_OBJECTS_CREATED") {
				this.changeSubstituteModuleVisibility(false, this.config);
			}
			if (this.config.displayHoursBeforeRain === 0) {
				if (notificationIdentifier === "OPENWEATHER_FORECAST_WEATHER_UPDATE") {
					const currentCondition = payload.current?.weather[0]?.icon;
					this.handleCurrentWeatherCondition(currentCondition);
				} else if (notificationIdentifier === "CURRENTWEATHER_TYPE") {
					const currentCondition = payload.type;
					this.handleCurrentWeatherCondition(currentCondition);
				}
			} else if (this.config.displayHoursBeforeRain > 0) {
				if (notificationIdentifier === "WEATHER_UPDATED") {
					this.handleWeatherUpdate(payload);
				}
			}
		}
	},

	handleWeatherUpdate (update) {
		const hourlyData = update.hourlyArray;
		let closestRain = Infinity;
		const now = Date.now();
		for (const entry of hourlyData) {
			if (this.rainConditions.findIndex((condition) => entry.weatherType.includes(condition)) >= 0) {
				if (entry.date - now < closestRain) {
					closestRain = entry.date - now;
				}
			}
		}
		closestRain = closestRain / 1000 / 60 / 60; // convert to hours
		Log.log(`Next rain will be in ${closestRain.toFixed(1)} hours.`);
		if (closestRain < this.config.displayHoursBeforeRain) {
			this.handleCurrentWeatherCondition("rain");
		} else {
			this.handleCurrentWeatherCondition("");
		}
	},

	handleCurrentWeatherCondition (currentCondition) {
		if (currentCondition && this.rainConditions.findIndex((condition) => currentCondition.includes(condition)) >= 0) {
			if (!this.runtimeData.animationTimer) {
				this.changeSubstituteModuleVisibility(false, this.config);
				this.show(300, () => {}, { lockString: this.identifier });
				this.play();
			}
		} else if (this.runtimeData.animationTimer) {
			this.hide(300, () => {}, { lockString: this.identifier });
			clearTimeout(this.runtimeData.animationTimer);
			this.runtimeData.animationTimer = null;
			this.changeSubstituteModuleVisibility(true, this.config);
		}
	}
});

