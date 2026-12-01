/**
 * Modern Internet Monitor Node Helper
 *
 * Features:
 * - Modern ES6+ JavaScript practices
 * - Robust error handling and retry mechanisms
 * - Performance optimizations
 * - Comprehensive logging
 * - Configurable speed testing
 */

const Log = require("logger");
const NodeHelper = require("node_helper");

let UniversalSpeedTest = null;
let speedtestLoadError = null;

try {
	const speedtestModule = require("universal-speedtest");
	UniversalSpeedTest = speedtestModule.UniversalSpeedTest;
} catch (error) {
	speedtestLoadError = error;
}

class InternetMonitorHelper extends NodeHelper {
	constructor () {
		super();

		// Modern state management
		this.state = {
			isRunning: false,
			isUpdating: false,
			retryCount: 0,
			lastUpdate: null,
			error: null,
			currentTest: null,
			interval: null,
			speedtestAvailable: Boolean(UniversalSpeedTest),
			selectedServer: null, // Store full server object, not just ID
			servers: null
		};

		// Create speedtest instance (upload is off by default in universal-speedtest)
		this.speedtestInstance = null;
		if (UniversalSpeedTest) {
			try {
				this.speedtestInstance = this.createSpeedtestInstance();
			} catch (error) {
				Log.error("Internet Monitor: Failed to create speedtest instance", error);
			}
		}

		// Configuration
		this.config = null;

		// Performance tracking
		this.performanceMetrics = {
			testsCompleted: 0,
			testsFailed: 0,
			averageTestTime: 0,
			lastTestDuration: 0
		};

		// Event handlers mapping
		this.notificationHandlers = {
			START: this.handleStart.bind(this),
			CHECK: this.handleCheck.bind(this),
			SUSPEND: this.handleSuspend.bind(this),
			RESUME: this.handleResume.bind(this)
		};
	}

	/**
	 * Initialize the helper
	 */
	start () {
		Log.info("Internet Monitor: Modern helper started");
		this.resetState();
	}

	/**
	 * Build a UniversalSpeedTest instance with download + upload enabled.
	 * Library default is measureUpload: false, which left the Upload gauge at 0.
	 * @param {object} [config] Optional module config for testType filtering
	 * @returns {InstanceType<typeof UniversalSpeedTest>|null}
	 */
	createSpeedtestInstance (config) {
		if (!UniversalSpeedTest) return null;

		const testType = config?.testType || "auto";
		const measureDownload = testType === "auto" || testType === "download";
		const measureUpload = testType === "auto" || testType === "upload";

		return new UniversalSpeedTest({
			tests: {
				measureDownload,
				measureUpload
			}
		});
	}

	/**
	 * Reset state to initial values
	 */
	resetState () {
		this.state = {
			isRunning: false,
			isUpdating: false,
			retryCount: 0,
			lastUpdate: null,
			error: null,
			currentTest: null,
			interval: null,
			speedtestAvailable: Boolean(UniversalSpeedTest),
			selectedServer: null,
			servers: null
		};
		this.config = null;
	}

	/**
	 * Handle socket notifications with modern error handling
	 * @param notification
	 * @param payload
	 */
	socketNotificationReceived (notification, payload) {
		try {
			const handler = this.notificationHandlers[notification];
			if (handler) {
				const result = handler(payload);
				// Handle async handlers
				if (result && typeof result.catch === "function") {
					result.catch((error) => {
						Log.error("Internet Monitor: Error in async notification handler", error);
						this.handleError(error);
					});
				}
			} else {
				Log.warn(`Internet Monitor: Unknown notification: ${notification}`);
			}
		} catch (error) {
			Log.error("Internet Monitor: Error handling socket notification", error);
			this.handleError(error);
		}
	}

	/**
	 * Handle module start
	 * @param config
	 */
	async handleStart (config) {
		Log.info("Internet Monitor: Starting with configuration", {
			serverId: config.serverId || "auto-select",
			testType: config.testType,
			updateInterval: config.updateInterval
		});

		this.config = this.validateAndMergeConfig(config);
		this.state.isRunning = true;
		this.state.retryCount = 0;
		this.state.error = null;
		this.state.selectedServer = null; // Reset selected server
		this.state.servers = null; // Reset servers cache
		this.speedtestInstance = this.createSpeedtestInstance(this.config);
		this.checkSpeedtestAvailability();

		this.sendStatusUpdate({ isUpdating: false });

		// Run the first test immediately on load (legacy Check-on-DOM_CREATED behavior).
		if (this.state.speedtestAvailable) {
			await this.performSpeedTest();
		} else {
			this.handleMissingSpeedtest();
		}
	}

	/**
	 * Handle speed test check request
	 * @param config
	 */
	handleCheck (config) {
		if (config) {
			this.config = this.validateAndMergeConfig(config);
			this.speedtestInstance = this.createSpeedtestInstance(this.config);
			this.checkSpeedtestAvailability();
		}

		if (!this.config) {
			Log.error("Internet Monitor: No configuration available");
			return;
		}

		if (!this.state.speedtestAvailable) {
			this.handleMissingSpeedtest();
			return;
		}

		if (this.state.isRunning && !this.state.isUpdating) {
			void this.performSpeedTest();
		}
	}

	/**
	 * Handle module suspension
	 */
	handleSuspend () {
		Log.info("Internet Monitor: Suspending module");
		this.state.isRunning = false;
		this.stopCurrentTest();
		this.clearInterval();
	}

	/**
	 * Handle module resume
	 * @param config
	 */
	async handleResume (config) {
		Log.info("Internet Monitor: Resuming module");
		this.config = this.validateAndMergeConfig(config);
		this.state.isRunning = true;
		this.state.retryCount = 0;
		this.state.error = null;
		this.state.selectedServer = null; // Reset selected server
		this.state.servers = null; // Reset servers cache
		this.speedtestInstance = this.createSpeedtestInstance(this.config);
		this.checkSpeedtestAvailability();

		if (this.state.speedtestAvailable) {
			await this.performSpeedTest();
		} else {
			this.handleMissingSpeedtest();
		}
	}

	/**
	 * Map Tomi / legacy admin schema keys onto the helper config shape.
	 * @param {object} config Raw config from the browser module
	 * @returns {object} Config with aliases applied
	 */
	normalizeLegacyConfig (config) {
		const next = { ...(config || {}) };

		// Prefer explicit maxTime from admin schema over default testTimeout.
		// Ookla download+upload each run ~15s; keep a practical floor so tests don't time out mid-upload.
		if (Object.hasOwn(next, "maxTime")) {
			const maxTime = Number(next.maxTime);
			if (Number.isFinite(maxTime) && maxTime > 0) {
				const testType = next.testType || "auto";
				const floor = (!testType || testType === "auto") ? 90000 : 60000;
				if (maxTime < floor) {
					Log.warn(`Internet Monitor: maxTime ${maxTime}ms is short for Ookla; using ${floor}ms floor`);
					next.testTimeout = floor;
				} else {
					next.testTimeout = maxTime;
				}
			}
		}

		return next;
	}

	/**
	 * Validate and merge configuration with defaults
	 * @param config
	 */
	validateAndMergeConfig (config) {
		const defaults = {
			serverId: null, // null means auto-select (better than empty string)
			testType: "auto",
			updateInterval: 30 * 60 * 1000, // 30 minutes
			testTimeout: 90 * 1000, // download+upload each ~15s plus setup
			retryAttempts: 3,
			retryDelay: 5000
		};

		const mergedConfig = { ...defaults, ...this.normalizeLegacyConfig(config) };

		// Normalize serverId: treat empty string, 0, or null as auto-select
		if (mergedConfig.serverId === "" || mergedConfig.serverId === 0 || mergedConfig.serverId === null || mergedConfig.serverId === undefined) {
			mergedConfig.serverId = null;
			Log.info("Internet Monitor: serverId not specified or empty, will auto-select best server");
		} else {
			// Ensure serverId is a number
			mergedConfig.serverId = Number(mergedConfig.serverId);
			if (isNaN(mergedConfig.serverId)) {
				Log.warn("Internet Monitor: Invalid serverId, will auto-select best server");
				mergedConfig.serverId = null;
			}
		}

		// Download (~15s) + upload (~15s) + ping/setup needs headroom beyond a single-leg test.
		const measuresBoth = !mergedConfig.testType || mergedConfig.testType === "auto";
		const timeoutFloor = measuresBoth ? 90000 : 60000;
		if (!Number.isFinite(mergedConfig.testTimeout) || mergedConfig.testTimeout < timeoutFloor) {
			Log.warn(`Internet Monitor: testTimeout too short for ${mergedConfig.testType || "auto"}; using ${timeoutFloor}ms floor`);
			mergedConfig.testTimeout = timeoutFloor;
		}

		// 0 = no auto-reschedule (run on Start/Check only). Non-zero minimum 60s.
		if (mergedConfig.updateInterval !== 0 && mergedConfig.updateInterval < 60000) {
			Log.warn("Internet Monitor: Update interval too short, using minimum 60 seconds");
			mergedConfig.updateInterval = 60000;
		}

		if (mergedConfig.retryAttempts < 1 || mergedConfig.retryAttempts > 10) {
			Log.warn("Internet Monitor: Invalid retry attempts, using default 3");
			mergedConfig.retryAttempts = 3;
		}

		if (mergedConfig.retryDelay < 1000 || mergedConfig.retryDelay > 30000) {
			Log.warn("Internet Monitor: Invalid retry delay, using default 5000ms");
			mergedConfig.retryDelay = 5000;
		}

		return mergedConfig;
	}

	/**
	 * Fetch and select server for the test
	 * Uses universal-speedtest's listOoklaServers to find servers
	 */
	async fetchAndSelectServer () {
		if (!this.speedtestInstance) {
			Log.error("Internet Monitor: Speedtest instance not available");
			return;
		}

		// If serverId is already configured and valid, find that server
		if (this.config.serverId && this.config.serverId !== "" && this.config.serverId !== 0 && this.config.serverId !== null) {
			try {
				// Fetch servers and find the one matching our serverId
				if (!this.state.servers) {
					Log.info(`Internet Monitor: Fetching servers to find server ID: ${this.config.serverId}`);
					this.state.servers = await this.speedtestInstance.listOoklaServers(50);
				}

				const server = this.state.servers.find(s => s.id === this.config.serverId);
				if (server) {
					this.state.selectedServer = server;
					Log.info(`Internet Monitor: Found configured server: ${server.name} (ID: ${server.id})`);
					return;
				} else {
					Log.warn(`Internet Monitor: Server ID ${this.config.serverId} not found. Will auto-select best server.`);
					// Fall through to auto-select
				}
			} catch (error) {
				Log.warn(`Internet Monitor: Could not fetch servers for server ID ${this.config.serverId}:`, error.message);
				// Fall through to auto-select
			}
		}

		// If we already have a selected server from a previous test, use it
		if (this.state.selectedServer) {
			Log.debug(`Internet Monitor: Reusing previously selected server: ${this.state.selectedServer.name} (ID: ${this.state.selectedServer.id})`);
			return;
		}

		// Auto-select: fetch servers and use the first one (closest/best)
		try {
			Log.info("Internet Monitor: Fetching servers to auto-select best one...");
			if (!this.state.servers) {
				this.state.servers = await this.speedtestInstance.listOoklaServers(20);
			}

			if (this.state.servers && this.state.servers.length > 0) {
				// First server is usually the closest/best
				this.state.selectedServer = this.state.servers[0];
				Log.info(`Internet Monitor: Auto-selected server: ${this.state.selectedServer.name} (ID: ${this.state.selectedServer.id})`);
			} else {
				Log.warn("Internet Monitor: No servers available. Test will use auto-selection.");
				this.state.selectedServer = null;
			}
		} catch (error) {
			Log.error("Internet Monitor: Failed to fetch servers:", error.message);
			this.state.selectedServer = null; // Will use auto-selection
		}
	}

	/**
	 * Perform speed test with modern async/await
	 */
	async performSpeedTest () {
		if (!this.state.speedtestAvailable) {
			this.handleMissingSpeedtest();
			return;
		}

		if (this.state.isUpdating || this.state.currentTest) {
			Log.debug("Internet Monitor: Speed test already in progress");
			return;
		}

		const testStartTime = Date.now();

		try {
			this.state.isUpdating = true;
			this.state.currentTest = true;
			this.sendStatusUpdate({ isUpdating: true });

			// Fetch and select server if needed (only once, or if serverId changed)
			await this.fetchAndSelectServer();

			Log.info("Internet Monitor: Starting speed test...");

			// Get server for test (null = auto-select)
			const server = this.getServerForTest();
			if (server) {
				Log.debug(`Internet Monitor: Using server: ${server.name} (ID: ${server.id})`);
			} else {
				Log.debug("Internet Monitor: Using auto-selection (no server specified)");
			}

			// Perform the test
			const testPromise = this.speedtestInstance.performOoklaTest(server || undefined);

			// Set up timeout
			const timeoutPromise = new Promise((_, reject) => {
				setTimeout(() => reject(new Error("Speed test timeout")), this.config.testTimeout);
			});

			// Race between test completion and timeout
			const result = await Promise.race([
				testPromise,
				timeoutPromise
			]);

			// Validate result exists
			if (!result) {
				throw new Error("Speed test returned no result");
			}

			const testDuration = Date.now() - testStartTime;
			this.updatePerformanceMetrics(testDuration, true);

			// Capture server info from result if we didn't have one
			if (result && result.bestServer && !this.state.selectedServer) {
				this.state.selectedServer = result.bestServer;
				Log.info(`Internet Monitor: Auto-selected server from test result: ${result.bestServer.name} (ID: ${result.bestServer.id})`);
			}

			// Convert result to format expected by frontend
			const convertedResult = this.convertTestResult(result);

			Log.info("Internet Monitor: Speed test completed successfully", {
				download: convertedResult.download?.bandwidth,
				upload: convertedResult.upload?.bandwidth,
				ping: convertedResult.ping?.latency,
				server: convertedResult.server ? (convertedResult.server.name || convertedResult.server.host || convertedResult.server.id) : "unknown",
				duration: testDuration
			});

			this.sendSocketNotification("SPEED_TEST_DATA", convertedResult);
			this.state.retryCount = 0;
			this.state.error = null;
			this.state.lastUpdate = new Date();

			this.scheduleNextTest();

		} catch (error) {
			const testDuration = Date.now() - testStartTime;
			this.updatePerformanceMetrics(testDuration, false);

			// Check for specific server-related errors
			const errorMessage = error?.message || String(error);
			if (errorMessage.includes("No servers") || errorMessage.includes("server") || errorMessage.includes("EAI_AGAIN") || errorMessage.includes("getaddrinfo")) {
				Log.error("Internet Monitor: Speed test failed - Server connection issue. This usually means:");
				Log.error("  1. Cannot connect to speedtest.net servers (check internet connection)");
				Log.error("  2. Firewall blocking speedtest.net");
				Log.error("  3. Network configuration issue");
				Log.error("  4. If using a specific serverId, it may be invalid or unavailable");
				
				// If we have a configured serverId that's failing, try clearing it for next attempt
				if (this.config.serverId && this.config.serverId !== "" && this.config.serverId !== 0 && this.config.serverId !== null) {
					Log.warn(`Internet Monitor: Server ID ${this.config.serverId} may be invalid. Will try auto-selection on next retry.`);
					this.state.selectedServer = null; // Clear it so next attempt will auto-select
					this.state.servers = null; // Clear servers cache
				}
			}

			Log.error("Internet Monitor: Speed test failed", error);
			this.handleError(error);
		} finally {
			this.state.currentTest = null;
			this.state.isUpdating = false;
			this.sendStatusUpdate({ isUpdating: false });
		}
	}

	/**
	 * Get server object to use for the test
	 * Returns null for auto-selection
	 */
	getServerForTest () {
		// Return the selected server object, or null for auto-selection
		return this.state.selectedServer || null;
	}

	/**
	 * Convert universal-speedtest result to format expected by frontend
	 * @param result - OAResult from universal-speedtest
	 * @returns Converted result matching speedtest-net format
	 */
	convertTestResult (result) {
		// Convert from universal-speedtest format to speedtest-net format
		const converted = {
			ping: {
				latency: result.pingResult?.latency || 0,
				jitter: result.pingResult?.jitter || 0
			},
			download: {
				bandwidth: this.convertFromMbps(this.readMbps(result.downloadResult)),
				bytes: result.downloadResult?.transferredBytes || 0,
				elapsed: result.downloadResult?.elapsedTime || result.downloadResult?.totalTime || 0
			},
			upload: {
				bandwidth: this.convertFromMbps(this.readMbps(result.uploadResult)),
				bytes: result.uploadResult?.transferredBytes || 0,
				elapsed: result.uploadResult?.elapsedTime || result.uploadResult?.totalTime || 0
			},
			server: result.bestServer ? {
				id: result.bestServer.id,
				name: result.bestServer.name,
				host: result.bestServer.host,
				location: `${result.bestServer.name}, ${result.bestServer.country}`,
				country: result.bestServer.country,
				sponsor: result.bestServer.sponsor
			} : null
		};

		return converted;
	}

	/**
	 * Read Mbps from a universal-speedtest download/upload result.
	 * Newer builds expose `speed`; some versions used `bandwidthMbps`.
	 * @param {object|null|undefined} part
	 * @returns {number}
	 */
	readMbps (part) {
		if (!part || typeof part !== "object") return 0;
		const value = part.speed ?? part.bandwidthMbps ?? part.bandwidth;
		const mbps = Number(value);
		return Number.isFinite(mbps) && mbps > 0 ? mbps : 0;
	}

	/**
	 * Convert Mbps to bits per second
	 * @param mbps - Speed in Mbps
	 * @returns Speed in bits per second
	 */
	convertFromMbps (mbps) {
		if (!mbps || mbps <= 0) return 0;
		return mbps * 1000000; // Convert Mbps to bps
	}

	/**
	 * Check if universal-speedtest is available and notify user if not
	 */
	checkSpeedtestAvailability () {
		this.state.speedtestAvailable = Boolean(UniversalSpeedTest) && Boolean(this.speedtestInstance);

		if (!this.state.speedtestAvailable) {
			this.handleMissingSpeedtest();
		}
	}

	/**
	 * Handle missing speedtest dependency gracefully
	 */
	handleMissingSpeedtest () {
		const message = "Internet Monitor: universal-speedtest module is unavailable. Run `npm install universal-speedtest` in the internet-monitor module directory to enable speed tests.";

		if (speedtestLoadError) {
			Log.error(message, speedtestLoadError);
		} else {
			Log.error(message);
		}

		this.sendSocketNotification("ERROR", message);
		this.scheduleNextTest();
	}

	// Note: universal-speedtest doesn't provide progress events like speedtest-net
	// Progress updates are handled differently - we'll rely on the final result

	/**
	 * Validate speed data
	 * @param data
	 */
	isValidSpeedData (data) {
		return data
		  && typeof data.bandwidth === "number"
		  && data.bandwidth > 0
		  && !isNaN(data.bandwidth);
	}

	/**
	 * Validate ping data
	 * @param data
	 */
	isValidPingData (data) {
		return data
		  && typeof data.latency === "number"
		  && data.latency > 0
		  && !isNaN(data.latency);
	}

	/**
	 * Convert bandwidth to Mbps with modern formatting
	 * @param bandwidth
	 */
	convertToMbps (bandwidth) {
		if (!bandwidth || bandwidth <= 0) return 0;

		// Convert from bits per second to Mbps
		const mbps = bandwidth / 1000000;
		return Math.round(mbps * 100) / 100; // Round to 2 decimal places
	}

	/**
	 * Handle errors with modern error handling
	 * @param error
	 */
	handleError (error) {
		const errorMessage = this.formatErrorMessage(error);
		Log.error("Internet Monitor: Error occurred", errorMessage);

		this.state.error = errorMessage;
		this.state.retryCount++;

			// If server-related error and we have a configured serverId, try auto-select on retry
			if ((errorMessage.includes("No servers") || errorMessage.includes("server") || errorMessage.includes("EAI_AGAIN")) 
				&& this.config.serverId && this.config.serverId !== "" && this.config.serverId !== 0 && this.config.serverId !== null
				&& this.state.retryCount === 1) {
				Log.warn(`Internet Monitor: Server ID ${this.config.serverId} failed. Will try auto-selection on retry.`);
				this.state.selectedServer = null; // Clear it so next attempt will auto-select
				this.state.servers = null; // Clear servers cache
			}

		this.sendSocketNotification("ERROR", errorMessage);

		// Retry logic with exponential backoff
		if (this.state.retryCount < this.config.retryAttempts) {
			const backoffDelay = this.calculateBackoffDelay();
			Log.info(`Internet Monitor: Retrying in ${backoffDelay}ms (attempt ${this.state.retryCount + 1}/${this.config.retryAttempts})`);

			setTimeout(() => {
				void this.performSpeedTest();
			}, backoffDelay);
		} else {
			Log.error("Internet Monitor: Max retry attempts reached");
			// Reset selectedServer for next scheduled test if serverId is invalid
			if (this.config.serverId && (this.config.serverId === "" || this.config.serverId === 0 || this.config.serverId === null)) {
				this.state.selectedServer = null;
				this.state.servers = null;
			}
			this.scheduleNextTest(); // Schedule next regular test
		}
	}

	/**
	 * Format error message for better readability
	 * @param error
	 */
	formatErrorMessage (error) {
		if (typeof error === "string") return error;
		if (error?.message) return error.message;
		if (error?.toString) return error.toString();
		return "Unknown error occurred";
	}

	/**
	 * Calculate exponential backoff delay
	 */
	calculateBackoffDelay () {
		const baseDelay = this.config.retryDelay;
		const exponentialFactor = Math.pow(2, this.state.retryCount - 1);
		const jitter = Math.random() * 0.1; // 10% jitter

		return Math.min(baseDelay * exponentialFactor * (1 + jitter), 30000); // Max 30 seconds
	}

	/**
	 * Stop current test with cleanup
	 */
	stopCurrentTest () {
		if (this.state.currentTest) {
			try {
				if (typeof this.state.currentTest.abort === "function") {
					this.state.currentTest.abort();
				}
			} catch (error) {
				Log.warn("Internet Monitor: Error stopping current test", error);
			}
			this.state.currentTest = null;
		}
	}

	/**
	 * Schedule next test with modern timing
	 */
	scheduleNextTest () {
		this.clearInterval();

		if (!this.state.isRunning || !this.config) return;

		// updateInterval 0: run once on Start/Check only (admin schema default).
		if (!this.config.updateInterval || this.config.updateInterval <= 0) {
			Log.info("Internet Monitor: Auto-reschedule disabled (updateInterval is 0)");
			return;
		}

		const interval = Math.max(this.config.updateInterval, 60000); // Minimum 1 minute

		Log.info(`Internet Monitor: Scheduling next test in ${interval / 1000} seconds`);

		this.state.interval = setTimeout(() => {
			if (this.state.isRunning) {
				void this.performSpeedTest();
			}
		}, interval);
	}

	/**
	 * Clear interval with safety check
	 */
	clearInterval () {
		if (this.state.interval) {
			clearTimeout(this.state.interval);
			this.state.interval = null;
		}
	}

	/**
	 * Update performance metrics
	 * @param duration
	 * @param success
	 */
	updatePerformanceMetrics (duration, success) {
		this.performanceMetrics.lastTestDuration = duration;

		if (success) {
			this.performanceMetrics.testsCompleted++;
		} else {
			this.performanceMetrics.testsFailed++;
		}

		// Calculate average test time
		const totalTests = this.performanceMetrics.testsCompleted + this.performanceMetrics.testsFailed;
		if (totalTests > 0) {
			this.performanceMetrics.averageTestTime
				= (this.performanceMetrics.averageTestTime * (totalTests - 1) + duration) / totalTests;
		}
	}

	/**
	 * Send status update
	 * @param status
	 */
	sendStatusUpdate (status) {
		this.sendSocketNotification("STATUS", status);
	}

	/**
	 * Get performance statistics
	 */
	getPerformanceStats () {
		return {
			...this.performanceMetrics,
			successRate: this.performanceMetrics.testsCompleted
			  / (this.performanceMetrics.testsCompleted + this.performanceMetrics.testsFailed) * 100
		};
	}

	/**
	 * Cleanup on stop
	 */
	stop () {
		Log.info("Internet Monitor: Stopping helper");
		this.state.isRunning = false;
		this.stopCurrentTest();
		this.clearInterval();

		// Log final statistics
		const stats = this.getPerformanceStats();
		Log.info("Internet Monitor: Final statistics", stats);
	}
}

module.exports = InternetMonitorHelper;

