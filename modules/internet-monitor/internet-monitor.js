/* eslint-disable no-redeclare */
/* global Module Log Chart */

/**
 * Modern Internet Monitor Module for MagicMirror²
 *
 * Features:
 * - Real-time internet speed monitoring
 * - Connection quality assessment
 * - Modern ES6+ JavaScript practices
 * - Robust error handling and retry mechanisms
 * - Responsive design with customizable themes
 * - Performance optimizations
 */

// Wrap entire module registration in try-catch to prevent blank screen
(function () {
	"use strict";

	try {
		// Ensure Map is available (fallback for older browsers)
		if (typeof Map === "undefined") {
			// Simple Map polyfill
			window.Map = function () {
				this.data = {};
				this.keys = [];
				this.set = function (key, value) {
					if (this.keys.indexOf(key) === -1) {
						this.keys.push(key);
					}
					this.data[key] = value;
				};
				this.get = function (key) {
					return this.data[key];
				};
				this.delete = function (key) {
					delete this.data[key];
					var index = this.keys.indexOf(key);
					if (index > -1) {
						this.keys.splice(index, 1);
					}
				};
				this.clear = function () {
					this.data = {};
					this.keys = [];
				};
				this.forEach = function (callback) {
					for (var i = 0; i < this.keys.length; i++) {
						callback(this.data[this.keys[i]], this.keys[i]);
					}
				};
			};
		}

		Module.register("internet-monitor", {
	// Module configuration with modern defaults
	defaults: {
		// Speed test settings
		serverId: null, // null = auto-select best server, or specify a server ID number
		testType: "auto", // "auto", "download", "upload", "ping"
		updateInterval: 30 * 60 * 1000, // 30 minutes
		testTimeout: 90 * 1000, // download + upload need headroom

		// Display settings
		displayMode: "full", // "full", "minimal", "gauge-only"
		showSpeed: true,
		showStrength: true,
		showPing: true,
		showServer: false,
		showLastUpdate: true,

		// Visual settings
		gaugeSize: 140,
		strengthIconSize: 60,
		maxSpeedScale: 100, // Mbps
		animationDuration: 300,
		showUnits: true,
		downloadColor: "#FF8C00",
		uploadColor: "#7CFC00",

		// Error handling
		retryAttempts: 3,
		retryDelay: 5000,
		showErrors: true,

		// Theme configuration
		theme: {
			primary: "#4CAF50",
			secondary: "#2196F3",
			warning: "#FF9800",
			error: "#F44336",
			background: "#2C2C2C",
			text: "#FFFFFF",
			textSecondary: "#B0B0B0"
		},

		// Connection quality thresholds (ms)
		thresholds: {
			excellent: 20,
			good: 50,
			fair: 100,
			poor: 200
		}
	},

	// Modern state management
	state: {
		isRunning: false,
		isUpdating: false,
		retryCount: 0,
		lastUpdate: null,
		error: null,
		connectionQuality: "unknown",
		speedData: {
			download: 0,
			upload: 0,
			ping: 0
		},
		serverInfo: null
	},

	// Chart instances with modern Chart.js configuration
	charts: null,

	// DOM elements cache
	elements: null,

	// Performance optimization
	updateQueue: null,
	updateTimeout: null,

	/**
	 * Module initialization with modern practices and fail-safe
	 */
	start () {
		try {
			Log.info("Internet Monitor: Starting modern module...");

			// Initialize Map objects safely
			try {
				if (typeof Map !== "undefined") {
					this.charts = new Map();
					this.elements = new Map();
				} else {
					// Fallback to plain objects if Map not available
					this.charts = {};
					this.elements = {};
					Log.warn("Internet Monitor: Map not available, using object fallback");
				}
			} catch (error) {
				Log.error("Internet Monitor: Failed to initialize Maps", error);
				this.charts = {};
				this.elements = {};
			}

			// Initialize update queue
			if (!this.updateQueue) {
				this.updateQueue = [];
			}

			// Initialize with proper error handling
			try {
				this.initializeState();
			} catch (error) {
				Log.error("Internet Monitor: Failed to initialize state", error);
				// Continue with defaults
			}

			try {
				this.initializeModule();
			} catch (error) {
				Log.error("Internet Monitor: Failed to initialize module", error);
				// Continue anyway
			}

			try {
				this.setupEventListeners();
			} catch (error) {
				Log.error("Internet Monitor: Failed to setup event listeners", error);
				// Continue anyway
			}
		} catch (error) {
			Log.error("Internet Monitor: Critical error in start()", error);
			// Don't throw - let module continue with degraded functionality
		}
	},

	/**
	 * Helper method to safely get from Map or object
	 */
	safeGet (collection, key) {
		if (!collection) return undefined;
		return collection instanceof Map ? collection.get(key) : collection[key];
	},

	/**
	 * Helper method to safely set in Map or object
	 */
	safeSet (collection, key, value) {
		if (!collection) return;
		if (collection instanceof Map) {
			collection.set(key, value);
		} else {
			collection[key] = value;
		}
	},

	/**
	 * Helper method to safely delete from Map or object
	 */
	safeDelete (collection, key) {
		if (!collection) return;
		if (collection instanceof Map) {
			collection.delete(key);
		} else {
			delete collection[key];
		}
	},

	/**
	 * Helper method to safely clear Map or object
	 */
	safeClear (collection) {
		if (!collection) return;
		if (collection instanceof Map) {
			collection.clear();
		} else {
			if (collection instanceof Array) {
				collection.length = 0;
			} else {
				for (const key in collection) {
					delete collection[key];
				}
			}
		}
	},

	/**
	 * Map Tomi / legacy admin schema keys onto the modern config shape.
	 * Live layout uses displaySpeed, maxGaugeScale, maxTime, type, etc.
	 * @param {object} config Raw module config
	 * @returns {object} Config with aliases applied
	 */
	normalizeLegacyConfig (config) {
		const next = { ...(config || {}) };

		// Prefer explicit Tomi/admin schema keys even when MM already merged defaults
		// (defaults always define showSpeed/maxSpeedScale/testTimeout).
		if (Object.hasOwn(next, "displaySpeed")) {
			next.showSpeed = Boolean(next.displaySpeed);
		}
		if (Object.hasOwn(next, "displayStrength")) {
			next.showStrength = Boolean(next.displayStrength);
			// Original module tied ping UI to the strength block.
			next.showPing = next.showStrength;
		}
		if (Object.hasOwn(next, "maxGaugeScale")) {
			const scale = Number(next.maxGaugeScale);
			if (Number.isFinite(scale) && scale > 0) next.maxSpeedScale = scale;
		}
		if (Object.hasOwn(next, "maxTime")) {
			const maxTime = Number(next.maxTime);
			if (Number.isFinite(maxTime) && maxTime > 0) {
				// Match helper floor so client/server stay aligned for Ookla duration.
				const testType = next.testType || "auto";
				const floor = (!testType || testType === "auto") ? 90000 : 60000;
				next.testTimeout = Math.max(maxTime, floor);
			}
		}
		if (next.type === "minimal" && (!next.displayMode || next.displayMode === "full")) {
			next.displayMode = "gauge-only";
		}

		return next;
	},

	/**
	 * Initialize module state with defaults and fail-safe
	 */
	initializeState () {
		try {
			// Ensure state exists
			if (!this.state) {
				this.state = {
					isRunning: false,
					isUpdating: false,
					retryCount: 0,
					lastUpdate: null,
					error: null,
					connectionQuality: "unknown",
					speedData: {
						download: 0,
						upload: 0,
						ping: 0
					},
					serverInfo: null
				};
			}

			// Ensure defaults exist
			if (!this.defaults) {
				Log.error("Internet Monitor: Defaults not defined");
				return;
			}

			// MM already merges defaults in setConfig(); apply Tomi/admin aliases on top.
			this.config = this.normalizeLegacyConfig(this.config || {});

			// Validate configuration
			try {
				this.validateConfig();
			} catch (error) {
				Log.error("Internet Monitor: Config validation error", error);
				// Use defaults if validation fails
				this.config = { ...this.defaults };
			}

			// Initialize state
			this.state.isRunning = true;
			this.state.connectionQuality = "unknown";

			// Ensure speedData exists
			if (!this.state.speedData) {
				this.state.speedData = {
					download: 0,
					upload: 0,
					ping: 0
				};
			}

			Log.debug("Internet Monitor: State initialized", this.config);
		} catch (error) {
			Log.error("Internet Monitor: Critical error initializing state", error);
			// Set minimal safe defaults
			this.config = { ...this.defaults };
			this.state = {
				isRunning: false,
				isUpdating: false,
				retryCount: 0,
				lastUpdate: null,
				error: "Initialization error",
				connectionQuality: "unknown",
				speedData: { download: 0, upload: 0, ping: 0 },
				serverInfo: null
			};
		}
	},

	/**
	 * Validate configuration parameters
	 */
	validateConfig () {
		const { updateInterval, retryAttempts, retryDelay, maxSpeedScale, gaugeSize } = this.config;

		// 0 means run on load / CHECK only (no auto-reschedule). Non-zero must be >= 60s.
		if (updateInterval !== 0 && updateInterval < 60000) {
			Log.warn("Internet Monitor: Update interval too short, using minimum 60 seconds");
			this.config.updateInterval = 60000;
		}

		if (retryAttempts < 1 || retryAttempts > 10) {
			Log.warn("Internet Monitor: Invalid retry attempts, using default 3");
			this.config.retryAttempts = 3;
		}

		if (retryDelay < 1000 || retryDelay > 30000) {
			Log.warn("Internet Monitor: Invalid retry delay, using default 5000ms");
			this.config.retryDelay = 5000;
		}

		if (maxSpeedScale < 10 || maxSpeedScale > 1000) {
			Log.warn("Internet Monitor: Invalid max speed scale, using default 100");
			this.config.maxSpeedScale = 100;
		}

		if (!Number.isFinite(gaugeSize) || gaugeSize < 40 || gaugeSize > 400) {
			this.config.gaugeSize = 120;
		}
	},

	/**
	 * Initialize module communication
	 */
	initializeModule () {
		Log.info("Internet Monitor: [INIT] Sending START notification to backend", JSON.stringify(this.config, null, 2));
		this.sendSocketNotification("START", this.config);
		Log.info("Internet Monitor: [INIT] Module initialized successfully");
	},

	/**
	 * Setup event listeners for modern event handling
	 */
	setupEventListeners () {
		// Handle visibility changes for performance
		document.addEventListener("visibilitychange", () => {
			if (document.hidden) {
				this.handleVisibilityChange(false);
			} else {
				this.handleVisibilityChange(true);
			}
		});
	},

	/**
	 * Handle visibility changes for performance optimization
	 * @param isVisible
	 */
	handleVisibilityChange (isVisible) {
		if (isVisible && this.state.isRunning) {
			Log.info("Internet Monitor: [EVENT] Page became visible, sending CHECK notification");
			this.sendSocketNotification("CHECK", this.config);
		} else {
			Log.debug(`Internet Monitor: [EVENT] Visibility changed: ${isVisible}, isRunning: ${this.state.isRunning}`);
		}
	},

	/**
	 * Get required scripts. Chart.js is resolved via MagicMirror vendor map.
	 */
	getScripts () {
		return ["chart.js"];
	},

	/**
	 * Get required styles
	 */
	getStyles () {
		return ["internet-monitor.css"];
	},

	/**
	 * Handle MagicMirror notifications with modern switch
	 * @param notification
	 * @param payload
	 * @param sender
	 */
	notificationReceived (notification, payload, sender) {
		const notificationHandlers = {
			MODULE_DOM_CREATED: () => this.handleDomCreated(),
			USER_PRESENCE: (payload) => this.handleUserPresence(payload),
			SCREEN_WAKEUP: () => this.handleScreenWakeup()
		};

		const handler = notificationHandlers[notification];
		if (handler) {
			handler(payload);
		}
	},

	/**
	 * Handle DOM creation
	 */
	handleDomCreated () {
		Log.info("Internet Monitor: [EVENT] DOM created, sending CHECK notification");
		this.sendSocketNotification("CHECK", this.config);
	},

	/**
	 * Handle user presence changes
	 * @param payload
	 */
	handleUserPresence (payload) {
		if (payload) {
			Log.info("Internet Monitor: [EVENT] User presence detected, sending CHECK notification");
			this.sendSocketNotification("CHECK", this.config);
		}
	},

	/**
	 * Handle screen wakeup
	 */
	handleScreenWakeup () {
		Log.info("Internet Monitor: [EVENT] Screen wakeup, sending CHECK notification");
		this.sendSocketNotification("CHECK", this.config);
	},

	/**
	 * Handle socket notifications with modern error handling and fail-safe
	 * @param notification
	 * @param payload
	 */
	socketNotificationReceived (notification, payload) {
		Log.info(`Internet Monitor: [SOCKET] Received notification: ${notification}`, payload ? JSON.stringify(payload, null, 2) : "no payload");
		try {
			const notificationHandlers = {
				DOWNLOAD_SPEED_PROGRESS: (speed) => {
					try {
						this.handleSpeedProgress("download", speed);
					} catch (error) {
						Log.error("Internet Monitor: Error handling download progress", error);
					}
				},
				UPLOAD_SPEED_PROGRESS: (speed) => {
					try {
						this.handleSpeedProgress("upload", speed);
					} catch (error) {
						Log.error("Internet Monitor: Error handling upload progress", error);
					}
				},
				SPEED_TEST_DATA: (data) => {
					try {
						this.handleSpeedTestComplete(data);
					} catch (error) {
						Log.error("Internet Monitor: Error handling speed test data", error);
					}
				},
				PING_DATA: (ping) => {
					try {
						this.handlePingData(ping);
					} catch (error) {
						Log.error("Internet Monitor: Error handling ping data", error);
					}
				},
				ERROR: (error) => {
					try {
						this.handleError(error);
					} catch (e) {
						Log.error("Internet Monitor: Error handling error notification", e);
					}
				},
				STATUS: (status) => {
					try {
						this.handleStatusUpdate(status);
					} catch (error) {
						Log.error("Internet Monitor: Error handling status update", error);
					}
				}
			};

			const handler = notificationHandlers[notification];
			if (handler) {
				handler(payload);
			} else {
				Log.warn(`Internet Monitor: Unknown notification: ${notification}`);
			}
		} catch (error) {
			Log.error("Internet Monitor: Critical error handling socket notification", error);
			// Don't break the module - just log the error
		}
	},

	/**
	 * Handle speed progress updates with debouncing
	 * @param type
	 * @param speed
	 */
	handleSpeedProgress (type, speed) {
		Log.info(`Internet Monitor: [DATA RECEIVED] ${type} speed progress: ${speed} Mbps`);
		
		if (!this.config.showSpeed) {
			Log.debug(`Internet Monitor: ${type} speed display is disabled in config`);
			return;
		}

		// Update state
		const oldSpeed = this.state.speedData[type];
		this.state.speedData[type] = speed;
		Log.info(`Internet Monitor: [STATE UPDATE] ${type} speed changed from ${oldSpeed} to ${speed} Mbps`);

		// Queue update for performance
		this.queueUpdate(() => {
			Log.info(`Internet Monitor: [UI UPDATE] Updating ${type} speed display to ${speed} Mbps`);
			this.updateSpeedDisplay(type, speed);
			this.updateSpeedChart(type, speed);
		});
	},

	/**
	 * Handle speed test completion
	 * @param data
	 */
	handleSpeedTestComplete (data) {
		Log.info("Internet Monitor: [SPEED TEST] Test completed - Full data received:", JSON.stringify(data, null, 2));

		// Extract final speeds from result (bandwidth is in bits per second)
		if (data.download && data.download.bandwidth) {
			const downloadMbps = this.convertToMbps(data.download.bandwidth);
			Log.info(`Internet Monitor: [DATA PROCESSING] Download: ${data.download.bandwidth} bps = ${downloadMbps} Mbps`);
			const oldDownload = this.state.speedData.download;
			this.state.speedData.download = downloadMbps;
			Log.info(`Internet Monitor: [STATE UPDATE] Download speed: ${oldDownload} → ${downloadMbps} Mbps`);
			
			if (this.config.showSpeed) {
				Log.info(`Internet Monitor: [SCREEN UPDATE] Displaying download speed: ${downloadMbps} Mbps`);
				this.queueUpdate(() => {
					this.updateSpeedDisplay("download", downloadMbps);
					this.updateSpeedChart("download", downloadMbps);
				});
			} else {
				Log.debug("Internet Monitor: Download speed display is disabled");
			}
		} else {
			Log.warn("Internet Monitor: No download data in speed test result");
		}

		if (data.upload && data.upload.bandwidth) {
			const uploadMbps = this.convertToMbps(data.upload.bandwidth);
			Log.info(`Internet Monitor: [DATA PROCESSING] Upload: ${data.upload.bandwidth} bps = ${uploadMbps} Mbps`);
			const oldUpload = this.state.speedData.upload;
			this.state.speedData.upload = uploadMbps;
			Log.info(`Internet Monitor: [STATE UPDATE] Upload speed: ${oldUpload} → ${uploadMbps} Mbps`);
			
			if (this.config.showSpeed) {
				Log.info(`Internet Monitor: [SCREEN UPDATE] Displaying upload speed: ${uploadMbps} Mbps`);
				this.queueUpdate(() => {
					this.updateSpeedDisplay("upload", uploadMbps);
					this.updateSpeedChart("upload", uploadMbps);
				});
			} else {
				Log.debug("Internet Monitor: Upload speed display is disabled");
			}
		} else {
			Log.warn("Internet Monitor: No upload data in speed test result");
		}

		if (data.ping && data.ping.latency) {
			const pingMs = Math.round(data.ping.latency);
			Log.info(`Internet Monitor: [DATA PROCESSING] Ping: ${data.ping.latency}ms (rounded to ${pingMs}ms)`);
			const oldPing = this.state.speedData.ping;
			const oldQuality = this.state.connectionQuality;
			this.state.speedData.ping = pingMs;
			this.state.connectionQuality = this.assessConnectionQuality(pingMs);
			Log.info(`Internet Monitor: [STATE UPDATE] Ping: ${oldPing}ms → ${pingMs}ms, Quality: ${oldQuality} → ${this.state.connectionQuality}`);
			
			if (this.config.showPing || this.config.showStrength) {
				Log.info(`Internet Monitor: [SCREEN UPDATE] Displaying ping: ${pingMs}ms (${this.state.connectionQuality} quality)`);
				this.queueUpdate(() => {
					if (this.config.showStrength) {
						this.updateConnectionStrength(pingMs);
					}
					if (this.config.showPing) {
						this.updatePingDisplay(pingMs);
					}
				});
			} else {
				Log.debug("Internet Monitor: Ping/Strength display is disabled");
			}
		} else {
			Log.warn("Internet Monitor: No ping data in speed test result");
		}

		// Update state
		const previousUpdate = this.state.lastUpdate;
		this.state.lastUpdate = new Date();
		this.state.retryCount = 0;
		this.state.error = null;
		this.state.serverInfo = data.server || null;
		
		Log.info(`Internet Monitor: [STATE UPDATE] Last update: ${previousUpdate ? previousUpdate.toISOString() : "Never"} → ${this.state.lastUpdate.toISOString()}`);
		Log.info(`Internet Monitor: [STATE UPDATE] Retry count reset to 0, error cleared`);
		
		if (data.server) {
			Log.info(`Internet Monitor: [DATA RECEIVED] Server info: ${JSON.stringify(data.server)}`);
		}

		// Update displays
		this.queueUpdate(() => {
			Log.info(`Internet Monitor: [SCREEN UPDATE] Updating last update time display`);
			this.updateLastUpdateDisplay();
			if (this.config.showServer && this.state.serverInfo) {
				Log.info(`Internet Monitor: [SCREEN UPDATE] Displaying server info: ${JSON.stringify(this.state.serverInfo)}`);
				this.updateServerInfo(this.state.serverInfo);
			}
		});
		
		// Log summary of what's being displayed
		Log.info("Internet Monitor: [DISPLAY SUMMARY] Current screen data:", {
			download: `${this.state.speedData.download} Mbps`,
			upload: `${this.state.speedData.upload} Mbps`,
			ping: `${this.state.speedData.ping}ms`,
			quality: this.state.connectionQuality,
			lastUpdate: this.state.lastUpdate ? this.getTimeAgo(this.state.lastUpdate) : "Never",
			server: this.state.serverInfo ? (this.state.serverInfo.name || this.state.serverInfo.host) : "None"
		});
	},

	/**
	 * Handle ping data with quality assessment
	 * @param ping
	 */
	handlePingData (ping) {
		Log.info(`Internet Monitor: [DATA RECEIVED] Ping data: ${ping}ms`);
		
		if (!this.config.showPing && !this.config.showStrength) {
			Log.debug("Internet Monitor: Ping/Strength display is disabled");
			return;
		}

		// Update state
		const oldPing = this.state.speedData.ping;
		const oldQuality = this.state.connectionQuality;
		this.state.speedData.ping = ping;
		this.state.connectionQuality = this.assessConnectionQuality(ping);
		
		Log.info(`Internet Monitor: [STATE UPDATE] Ping: ${oldPing}ms → ${ping}ms`);
		Log.info(`Internet Monitor: [STATE UPDATE] Connection quality: ${oldQuality} → ${this.state.connectionQuality}`);

		// Queue update
		this.queueUpdate(() => {
			if (this.config.showStrength) {
				Log.info(`Internet Monitor: [SCREEN UPDATE] Updating connection strength indicator: ${this.state.connectionQuality}`);
				this.updateConnectionStrength(ping);
			}
			if (this.config.showPing) {
				Log.info(`Internet Monitor: [SCREEN UPDATE] Updating ping display: ${ping}ms`);
				this.updatePingDisplay(ping);
			}
		});
	},

	/**
	 * Assess connection quality based on ping
	 * @param ping
	 */
	assessConnectionQuality (ping) {
		const { thresholds } = this.config;

		if (ping < thresholds.excellent) return "excellent";
		if (ping < thresholds.good) return "good";
		if (ping < thresholds.fair) return "fair";
		if (ping < thresholds.poor) return "poor";
		return "very-poor";
	},

	/**
	 * Handle errors with modern error handling
	 * @param error
	 */
	handleError (error) {
		const errorMessage = error?.message || error || "Unknown error";
		Log.error("Internet Monitor: Error occurred", errorMessage);

		this.state.error = errorMessage;
		this.state.retryCount++;

		this.queueUpdate(() => {
			if (this.config.showErrors) {
				this.updateErrorDisplay(errorMessage);
			}
		});

		// Retry logic
		if (this.state.retryCount < this.config.retryAttempts) {
			setTimeout(() => {
				this.sendSocketNotification("CHECK", this.config);
			}, this.config.retryDelay);
		}
	},

	/**
	 * Handle status updates
	 * @param status
	 */
	handleStatusUpdate (status) {
		Log.info(`Internet Monitor: [STATUS UPDATE] Received status update: ${JSON.stringify(status)}`);
		const oldUpdating = this.state.isUpdating;
		this.state.isUpdating = status.isUpdating;
		Log.info(`Internet Monitor: [STATE UPDATE] isUpdating: ${oldUpdating} → ${this.state.isUpdating}`);

		this.queueUpdate(() => {
			this.updateStatusDisplay(status);
		});
	},

	/**
	 * Queue updates for performance optimization with fail-safe
	 * @param updateFunction
	 */
	queueUpdate (updateFunction) {
		try {
			if (typeof updateFunction !== "function") {
				Log.warn("Internet Monitor: Invalid update function provided");
				return;
			}

			if (!this.updateQueue) {
				this.updateQueue = [];
			}

			this.updateQueue.push(updateFunction);

			if (!this.updateTimeout) {
				this.updateTimeout = setTimeout(() => {
					this.processUpdateQueue();
				}, 16); // ~60fps
			}
		} catch (error) {
			Log.error("Internet Monitor: Error queuing update", error);
		}
	},

	/**
	 * Process queued updates with fail-safe
	 */
	processUpdateQueue () {
		try {
			if (!this.updateQueue) {
				this.updateQueue = [];
			}

			// Limit processing to prevent infinite loops
			let processed = 0;
			const maxUpdates = 100;

			while (this.updateQueue.length > 0 && processed < maxUpdates) {
				const updateFunction = this.updateQueue.shift();
				if (typeof updateFunction === "function") {
					try {
						updateFunction();
					} catch (error) {
						Log.error("Internet Monitor: Error in update function", error);
					}
				}
				processed++;
			}

			// Clear remaining if limit reached
			if (this.updateQueue.length > 0) {
				Log.warn(`Internet Monitor: Update queue limit reached, clearing ${this.updateQueue.length} remaining updates`);
				this.updateQueue = [];
			}
		} catch (error) {
			Log.error("Internet Monitor: Critical error processing update queue", error);
			this.updateQueue = [];
		} finally {
			this.updateTimeout = null;
		}
	},

	/**
	 * Update speed display with modern formatting
	 * @param type
	 * @param value
	 */
	updateSpeedDisplay (type, value) {
		try {
			const element = this.safeGet(this.elements, `${type}SpeedDisplay`);
			if (!element) {
				Log.warn(`Internet Monitor: [UI UPDATE] ${type} speed display element not found`);
				return;
			}

			const formattedValue = this.formatSpeed(value);
			const speedClass = this.getSpeedClass(value);
			const oldText = element.textContent;
			const oldClass = element.className;
			
			element.textContent = formattedValue;
			element.className = `speed-display ${type}-speed ${speedClass}`;
			
			Log.info(`Internet Monitor: [SCREEN UPDATE] ${type} speed display: "${oldText}" → "${formattedValue}", class: "${oldClass}" → "${element.className}"`);
		} catch (error) {
			Log.error("Internet Monitor: Error updating speed display", error);
		}
	},

	/**
	 * Update speed chart with modern Chart.js and fail-safe
	 * @param type
	 * @param value
	 */
	updateSpeedChart (type, value) {
		try {
			const chart = this.safeGet(this.charts, type);
			if (!chart) {
				Log.debug(`Internet Monitor: [CHART UPDATE] ${type} chart not available`);
				return;
			}

			// Check if chart is still valid
			if (typeof chart.update !== "function") {
				Log.warn(`Internet Monitor: [CHART UPDATE] Chart for ${type} is invalid`);
				this.safeDelete(this.charts, type);
				return;
			}

			const scale = this.config.maxSpeedScale || 100;
			const normalizedValue = Math.min(Math.max(value, 0), scale);
			const remaining = scale - normalizedValue;
			const oldData = chart.data && chart.data.datasets && chart.data.datasets[0]
				? chart.data.datasets[0].data
				: null;

			if (chart.data && chart.data.datasets && chart.data.datasets[0]) {
				const fill = this.getGaugeFillColor(type);
				chart.data.datasets[0].data = [normalizedValue, remaining];
				chart.data.datasets[0].backgroundColor = [fill, this.getGaugeTrackColor()];
				chart.update("none");
				Log.info(`Internet Monitor: [CHART UPDATE] ${type} chart: data ${JSON.stringify(oldData)} → [${normalizedValue}, ${remaining}], color: ${fill}`);
			}
		} catch (error) {
			Log.error(`Internet Monitor: [CHART UPDATE] Error updating ${type} chart`, error);
			this.safeDelete(this.charts, type);
		}
	},

	/**
	 * Update connection strength with modern styling
	 * @param ping
	 */
	updateConnectionStrength (ping) {
		const element = this.safeGet(this.elements, "connectionStrength");
		if (!element) {
			Log.warn("Internet Monitor: [UI UPDATE] Connection strength element not found");
			return;
		}

		const quality = this.state.connectionQuality;
		const color = this.getQualityColor(quality);
		const icon = this.getQualityIcon(quality);
		const oldClass = element.className;
		const oldColor = element.style.color;

		element.className = `connection-strength ${quality}`;
		element.style.color = color;
		element.innerHTML = icon;
		element.setAttribute("title", `${ping}ms - ${quality} connection`);
		
		Log.info(`Internet Monitor: [SCREEN UPDATE] Connection strength: class "${oldClass}" → "${element.className}", color "${oldColor}" → "${color}", quality: ${quality}`);
	},

	/**
	 * Update ping display
	 * @param ping
	 */
	updatePingDisplay (ping) {
		const element = this.safeGet(this.elements, "pingDisplay");
		if (!element) {
			Log.warn("Internet Monitor: [UI UPDATE] Ping display element not found");
			return;
		}

		const oldText = element.textContent;
		const oldClass = element.className;
		element.textContent = `${ping}ms`;
		element.className = `ping-display ${this.state.connectionQuality}`;
		
		Log.info(`Internet Monitor: [SCREEN UPDATE] Ping display: "${oldText}" → "${element.textContent}", class: "${oldClass}" → "${element.className}"`);
	},

	/**
	 * Update server information
	 * @param server
	 */
	updateServerInfo (server) {
		const element = this.safeGet(this.elements, "serverInfo");
		if (!element || !server) {
			if (!element) Log.warn("Internet Monitor: [UI UPDATE] Server info element not found");
			if (!server) Log.debug("Internet Monitor: [UI UPDATE] No server data to display");
			return;
		}

		const serverText = server.name || server.host || "Unknown server";
		const oldText = element.textContent;
		element.textContent = serverText;
		element.className = "server-info";
		
		Log.info(`Internet Monitor: [SCREEN UPDATE] Server info: "${oldText}" → "${serverText}"`);
	},

	/**
	 * Update error display
	 * @param error
	 */
	updateErrorDisplay (error) {
		const element = this.safeGet(this.elements, "errorDisplay");
		if (!element) {
			Log.warn("Internet Monitor: [UI UPDATE] Error display element not found");
			return;
		}

		if (error) {
			const oldText = element.textContent;
			element.textContent = `Error: ${error}`;
			element.className = "error-display visible";
			element.style.display = "block";
			Log.info(`Internet Monitor: [SCREEN UPDATE] Error display shown: "${oldText}" → "${element.textContent}"`);
		} else {
			const wasVisible = element.style.display !== "none";
			element.style.display = "none";
			element.className = "error-display";
			if (wasVisible) {
				Log.info("Internet Monitor: [SCREEN UPDATE] Error display hidden");
			}
		}
	},

	/**
	 * Update status display
	 * @param status
	 */
	updateStatusDisplay (status) {
		const element = this.safeGet(this.elements, "statusDisplay");
		if (!element) {
			Log.warn("Internet Monitor: [UI UPDATE] Status display element not found");
			return;
		}

		const statusText = status.isUpdating ? "Testing..." : "Ready";
		const statusClass = status.isUpdating ? "updating" : "ready";
		const oldText = element.textContent;
		const oldClass = element.className;

		element.textContent = statusText;
		element.className = `status-display ${statusClass}`;
		
		Log.info(`Internet Monitor: [SCREEN UPDATE] Status: "${oldText}" → "${statusText}", class: "${oldClass}" → "${element.className}"`);
	},

	/**
	 * Update last update display
	 */
	updateLastUpdateDisplay () {
		const element = this.safeGet(this.elements, "lastUpdate");
		if (!element || !this.state.lastUpdate) {
			if (!element) Log.warn("Internet Monitor: [UI UPDATE] Last update element not found");
			if (!this.state.lastUpdate) Log.debug("Internet Monitor: [UI UPDATE] No last update time available");
			return;
		}

		const timeAgo = this.getTimeAgo(this.state.lastUpdate);
		const oldText = element.textContent;
		element.textContent = `Last: ${timeAgo}`;
		element.className = "last-update";
		
		Log.info(`Internet Monitor: [SCREEN UPDATE] Last update: "${oldText}" → "${element.textContent}"`);
	},

	/**
	 * Convert bandwidth from bits per second to Mbps
	 * @param bandwidth
	 */
	convertToMbps (bandwidth) {
		if (!bandwidth || bandwidth <= 0) return 0;
		// Convert from bits per second to Mbps
		const mbps = bandwidth / 1000000;
		return Math.round(mbps * 100) / 100; // Round to 2 decimal places
	},

	/**
	 * Format speed like the mock: "83Mbps" (no space), rounded for readability.
	 * @param speed
	 */
	formatSpeed (speed) {
		const safe = Number.isFinite(speed) ? Math.max(speed, 0) : 0;

		if (safe >= 1000) {
			const gbps = safe / 1000;
			const text = gbps >= 10 ? gbps.toFixed(0) : gbps.toFixed(1);
			return this.config.showUnits ? `${text}Gbps` : text;
		}

		const text = safe >= 10 ? Math.round(safe).toString() : safe.toFixed(1);
		return this.config.showUnits ? `${text}Mbps` : text;
	},

	/**
	 * Fixed fill colors matching the speedtest mock (download orange / upload green).
	 * @param {"download"|"upload"} type
	 */
	getGaugeFillColor (type) {
		if (type === "upload") {
			return this.config.uploadColor || "#7CFC00";
		}
		return this.config.downloadColor || "#FF8C00";
	},

	/**
	 * Track / background color for gauge arcs
	 */
	getGaugeTrackColor () {
		return "rgba(255, 255, 255, 0.28)";
	},

	/**
	 * Get speed class for styling
	 * @param speed
	 */
	getSpeedClass (speed) {
		const percentage = (speed / this.config.maxSpeedScale) * 100;

		if (percentage >= 80) return "excellent";
		if (percentage >= 60) return "good";
		if (percentage >= 40) return "fair";
		return "poor";
	},

	/**
	 * Get quality color - use MagicMirror colors
	 * @param quality
	 */
	getQualityColor (quality) {
		// Use MagicMirror color variables
		const colorMap = {
			excellent: getComputedStyle(document.documentElement).getPropertyValue("--color-text-bright") || "#fff",
			good: getComputedStyle(document.documentElement).getPropertyValue("--color-text") || "#999",
			fair: getComputedStyle(document.documentElement).getPropertyValue("--color-text-dimmed") || "#666",
			poor: getComputedStyle(document.documentElement).getPropertyValue("--color-text-dimmed") || "#666",
			"very-poor": getComputedStyle(document.documentElement).getPropertyValue("--color-text-dimmed") || "#666"
		};
		return colorMap[quality] || getComputedStyle(document.documentElement).getPropertyValue("--color-text-dimmed") || "#666";
	},

	/**
	 * Get quality icon
	 * @param quality
	 */
	getQualityIcon (quality) {
		const iconMap = {
			excellent: "●",
			good: "●",
			fair: "●",
			poor: "●",
			"very-poor": "●"
		};
		return iconMap[quality] || "○";
	},

	/**
	 * Get time ago string
	 * @param date
	 */
	getTimeAgo (date) {
		const now = new Date();
		const diff = Math.floor((now - date) / 1000);

		if (diff < 60) return `${diff}s ago`;
		if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
		if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
		return `${Math.floor(diff / 86400)}d ago`;
	},

	/**
	 * Create modern speed chart with fail-safe error handling
	 * @param elementId
	 * @param type download|upload
	 */
	createSpeedChart (elementId, type) {
		try {
			// Check if Chart.js is available
			if (typeof Chart === "undefined" || !Chart) {
				Log.warn("Internet Monitor: Chart.js not available, skipping chart creation");
				const canvas = document.getElementById(elementId);
				if (canvas) {
					canvas.style.display = "none";
					const parent = canvas.parentElement;
					if (parent) {
						const fallback = document.createElement("div");
						fallback.className = "chart-fallback";
						fallback.textContent = type === "upload" ? "Upload Speed" : "Download Speed";
						parent.insertBefore(fallback, canvas);
					}
				}
				return null;
			}

			const canvas = document.getElementById(elementId);
			if (!canvas) {
				Log.warn(`Internet Monitor: Canvas element ${elementId} not found`);
				return null;
			}

			const ctx = canvas.getContext("2d");
			if (!ctx) {
				Log.error(`Internet Monitor: Could not get 2D context for ${elementId}`);
				return null;
			}

			const { maxSpeedScale, animationDuration, gaugeSize } = this.config;

			if (!maxSpeedScale || !animationDuration) {
				Log.error("Internet Monitor: Invalid configuration for chart");
				return null;
			}

			// Semicircle fills a W x W/2 canvas; keep sizes bounded so bottom slots stay stable.
			const size = Math.round(Number(gaugeSize) || 140);
			const height = Math.round(size / 2);
			canvas.width = size;
			canvas.height = height;
			canvas.style.width = `${size}px`;
			canvas.style.height = `${height}px`;

			const chartColor = this.getGaugeFillColor(type);
			const chartBgColor = this.getGaugeTrackColor();

			const chart = new Chart(ctx, {
				type: "doughnut",
				data: {
					datasets: [
						{
							data: [0, maxSpeedScale],
							backgroundColor: [chartColor, chartBgColor],
							borderWidth: 0,
							cutout: "72%"
						}
					]
				},
				options: {
					responsive: false,
					maintainAspectRatio: false,
					rotation: 270,
					circumference: 180,
					layout: {
						padding: 0
					},
					plugins: {
						legend: { display: false },
						tooltip: { enabled: false },
						title: { display: false }
					},
					animation: {
						duration: animationDuration
					}
				}
			});

			return chart;
		} catch (error) {
			Log.error(`Internet Monitor: Error creating chart for ${elementId}`, error);
			try {
				const canvas = document.getElementById(elementId);
				if (canvas) {
					canvas.style.display = "none";
				}
			} catch (e) {
				// Ignore errors in cleanup
			}
			return null;
		}
	},

	/**
	 * Create modern DOM structure with fail-safe error handling
	 */
	getDom () {
		try {
			Log.info("Internet Monitor: [DOM CREATION] Creating modern DOM structure");

			const wrapper = document.createElement("div");
			wrapper.className = "internet-monitor-module";
			wrapper.setAttribute("role", "region");
			wrapper.setAttribute("aria-label", "Internet Connection Monitor");

			try {
				// Create containers based on display mode
				Log.info(`Internet Monitor: [DOM CREATION] Creating containers for display mode: ${this.config.displayMode}`);
				const containers = this.createContainers();
				Log.info(`Internet Monitor: [DOM CREATION] Created ${containers.length} containers`);
				containers.forEach((container, index) => {
					if (container) {
						wrapper.appendChild(container);
						Log.debug(`Internet Monitor: [DOM CREATION] Added container ${index + 1} to wrapper`);
					}
				});
			} catch (error) {
				Log.error("Internet Monitor: [DOM CREATION] Error creating containers", error);
				// Add error message to wrapper
				const errorMsg = document.createElement("div");
				errorMsg.className = "error-display";
				errorMsg.textContent = "Error initializing display";
				wrapper.appendChild(errorMsg);
			}

			// Initialize charts after DOM is ready (with error handling)
			setTimeout(() => {
				try {
					Log.info("Internet Monitor: [CHART INIT] Initializing charts");
					this.initializeCharts();
				} catch (error) {
					Log.error("Internet Monitor: [CHART INIT] Error initializing charts", error);
					// Don't break the module if charts fail
				}
			}, 100);

			Log.info("Internet Monitor: [DOM CREATION] DOM structure created successfully");
			return wrapper;
		} catch (error) {
			Log.error("Internet Monitor: Critical error in getDom()", error);
			// Always return a valid DOM element, even on error
			const errorWrapper = document.createElement("div");
			errorWrapper.className = "internet-monitor-module error-state";
			errorWrapper.innerHTML = "<div class='error-display'>Internet Monitor: Initialization error</div>";
			return errorWrapper;
		}
	},

	/**
	 * Create containers based on display mode with error handling
	 */
	createContainers () {
		const containers = [];
		try {
			const { displayMode, showSpeed, showStrength, showPing, showServer, showLastUpdate, showErrors } = this.config;

			// Speed gauges first — status (Ready/Testing) belongs under them.
			if (showSpeed && (displayMode === "full" || displayMode === "gauge-only")) {
				try {
					const speedContainer = this.createSpeedContainer();
					if (speedContainer) containers.push(speedContainer);
				} catch (error) {
					Log.error("Internet Monitor: Error creating speed container", error);
				}
			}

			// Status sits directly under the gauges
			try {
				const statusContainer = this.createStatusContainer();
				if (statusContainer) containers.push(statusContainer);
			} catch (error) {
				Log.error("Internet Monitor: Error creating status container", error);
			}

			// Connection quality container
			if (showStrength && displayMode === "full") {
				try {
					const qualityContainer = this.createQualityContainer();
					if (qualityContainer) containers.push(qualityContainer);
				} catch (error) {
					Log.error("Internet Monitor: Error creating quality container", error);
				}
			}

			// Info container
			if ((showServer || showLastUpdate) && displayMode === "full") {
				try {
					const infoContainer = this.createInfoContainer();
					if (infoContainer) containers.push(infoContainer);
				} catch (error) {
					Log.error("Internet Monitor: Error creating info container", error);
				}
			}

			// Error container
			if (showErrors) {
				try {
					const errorContainer = this.createErrorContainer();
					if (errorContainer) containers.push(errorContainer);
				} catch (error) {
					Log.error("Internet Monitor: Error creating error container", error);
				}
			}
		} catch (error) {
			Log.error("Internet Monitor: Error in createContainers", error);
			// Return at least an error message container
			const errorContainer = document.createElement("div");
			errorContainer.className = "error-container";
			const errorMsg = document.createElement("div");
			errorMsg.className = "error-display";
			errorMsg.textContent = "Display initialization error";
			errorContainer.appendChild(errorMsg);
			containers.push(errorContainer);
		}

		return containers;
	},

	/**
	 * Create status container
	 */
	createStatusContainer () {
		const container = document.createElement("div");
		container.className = "status-container";

		const status = document.createElement("div");
		status.className = "status-display ready";
		status.textContent = "Ready";
		this.safeSet(this.elements, "statusDisplay", status);

		container.appendChild(status);
		return container;
	},

	/**
	 * Create speed container
	 */
	createSpeedContainer () {
		const container = document.createElement("div");
		container.className = "speed-container";

		// Download speed
		if (this.config.showSpeed) {
			const downloadContainer = this.createSpeedGauge("download");
			container.appendChild(downloadContainer);
		}

		// Upload speed
		if (this.config.showSpeed) {
			const uploadContainer = this.createSpeedGauge("upload");
			container.appendChild(uploadContainer);
		}

		return container;
	},

	/**
	 * Create speed gauge
	 * @param type
	 */
	createSpeedGauge (type) {
		const size = Math.round(Number(this.config.gaugeSize) || 140);
		const height = Math.round(size / 2);
		const scale = this.config.maxSpeedScale || 100;
		const labelText = type === "upload" ? "Upload Speed" : "Download Speed";

		const container = document.createElement("div");
		container.className = `speed-gauge ${type}-gauge`;
		container.style.width = `${size}px`;

		const label = document.createElement("div");
		label.className = "speed-label";
		label.textContent = labelText;

		const canvasWrap = document.createElement("div");
		canvasWrap.className = "speed-canvas-wrap";
		canvasWrap.style.width = `${size}px`;
		canvasWrap.style.height = `${height}px`;

		const canvas = document.createElement("canvas");
		canvas.id = `${type}SpeedGauge`;
		canvas.className = "speed-canvas";
		canvas.width = size;
		canvas.height = height;
		canvas.style.width = `${size}px`;
		canvas.style.height = `${height}px`;
		canvas.setAttribute("role", "img");
		canvas.setAttribute("aria-label", `${type} speed gauge`);

		const display = document.createElement("div");
		display.className = `speed-display ${type}-speed`;
		display.textContent = this.formatSpeed(0);
		this.safeSet(this.elements, `${type}SpeedDisplay`, display);

		const scaleRow = document.createElement("div");
		scaleRow.className = "speed-scale";
		const minLabel = document.createElement("span");
		minLabel.textContent = "0";
		const maxLabel = document.createElement("span");
		maxLabel.textContent = String(scale);
		scaleRow.appendChild(minLabel);
		scaleRow.appendChild(maxLabel);

		canvasWrap.appendChild(canvas);
		canvasWrap.appendChild(display);
		container.appendChild(label);
		container.appendChild(canvasWrap);
		container.appendChild(scaleRow);

		return container;
	},

	/**
	 * Create quality container
	 */
	createQualityContainer () {
		const container = document.createElement("div");
		container.className = "quality-container";

		const strength = document.createElement("div");
		strength.className = "connection-strength unknown";
		strength.setAttribute("role", "img");
		strength.setAttribute("aria-label", "Connection quality indicator");
		this.safeSet(this.elements, "connectionStrength", strength);

		if (this.config.showPing) {
			const ping = document.createElement("div");
			ping.className = "ping-display";
			ping.textContent = "0ms";
			this.safeSet(this.elements, "pingDisplay", ping);
			container.appendChild(ping);
		}

		container.appendChild(strength);
		return container;
	},

	/**
	 * Create info container
	 */
	createInfoContainer () {
		const container = document.createElement("div");
		container.className = "info-container";

		if (this.config.showServer) {
			const serverInfo = document.createElement("div");
			serverInfo.className = "server-info";
			this.safeSet(this.elements, "serverInfo", serverInfo);
			container.appendChild(serverInfo);
		}

		if (this.config.showLastUpdate) {
			const lastUpdate = document.createElement("div");
			lastUpdate.className = "last-update";
			lastUpdate.textContent = "Last: Never";
			this.safeSet(this.elements, "lastUpdate", lastUpdate);
			container.appendChild(lastUpdate);
		}

		return container;
	},

	/**
	 * Create error container
	 */
	createErrorContainer () {
		const container = document.createElement("div");
		container.className = "error-container";

		const error = document.createElement("div");
		error.className = "error-display";
		error.style.display = "none";
		this.safeSet(this.elements, "errorDisplay", error);

		container.appendChild(error);
		return container;
	},

	/**
	 * Initialize charts with modern error handling and fail-safe
	 */
	initializeCharts () {
		try {
			// Check if Chart.js is available before attempting to create charts
			if (typeof Chart === "undefined" || !Chart) {
				Log.warn("Internet Monitor: Chart.js not loaded, charts will be disabled");
				this.config.showSpeed = false; // Disable speed display if charts unavailable
				return;
			}

			if (this.config && this.config.showSpeed) {
				try {
					const downloadChart = this.createSpeedChart("downloadSpeedGauge", "download");
					if (downloadChart) {
						this.safeSet(this.charts, "download", downloadChart);
					}
				} catch (error) {
					Log.error("Internet Monitor: Error creating download chart", error);
				}

				try {
					const uploadChart = this.createSpeedChart("uploadSpeedGauge", "upload");
					if (uploadChart) {
						this.safeSet(this.charts, "upload", uploadChart);
					}
				} catch (error) {
					Log.error("Internet Monitor: Error creating upload chart", error);
				}
			}
		} catch (error) {
			Log.error("Internet Monitor: Error initializing charts", error);
			// Don't break the module if charts fail
		}
	},

	/**
	 * Module suspension
	 */
	suspend () {
		Log.info("Internet Monitor: Module suspended");
		this.state.isRunning = false;
		this.sendSocketNotification("SUSPEND");
	},

	/**
	 * Module resume
	 */
	resume () {
		Log.info("Internet Monitor: Module resumed");
		this.state.isRunning = true;
		this.sendSocketNotification("RESUME", this.config);
	},

	/**
	 * Module cleanup
	 */
	stop () {
		Log.info("Internet Monitor: Module stopped");
		this.state.isRunning = false;

		// Clean up charts
		if (this.charts) {
			if (this.charts instanceof Map) {
				this.charts.forEach((chart) => {
					if (chart && typeof chart.destroy === "function") {
						chart.destroy();
					}
				});
			} else {
				for (const key in this.charts) {
					const chart = this.charts[key];
					if (chart && typeof chart.destroy === "function") {
						chart.destroy();
					}
				}
			}
			this.safeClear(this.charts);
		}

		// Clean up elements
		if (this.elements) {
			this.safeClear(this.elements);
		}

		// Clear update queue
		this.updateQueue.length = 0;
		if (this.updateTimeout) {
			clearTimeout(this.updateTimeout);
			this.updateTimeout = null;
		}
	}
});

	} catch (error) {
		// Critical error during module registration - create minimal safe module
		console.error("Internet Monitor: CRITICAL ERROR during module registration:", error);
		
		// Register a minimal safe module that won't break the screen
		Module.register("internet-monitor", {
			defaults: {
				showErrors: true
			},
			start () {
				Log.error("Internet Monitor: Module failed to initialize properly");
			},
			getDom () {
				const wrapper = document.createElement("div");
				wrapper.className = "internet-monitor-module error-state";
				wrapper.innerHTML = "<div class='error-display'>Internet Monitor: Initialization failed. Check console for details.</div>";
				return wrapper;
			},
			socketNotificationReceived () {
				// Do nothing - module is in error state
			}
		});
	}
})();
