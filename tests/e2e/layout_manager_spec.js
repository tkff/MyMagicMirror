const fs = require("node:fs");
const net = require("node:net");
const path = require("node:path");
const { spawn } = require("node:child_process");

const ROOT = path.resolve(__dirname, "../..");
const LAYOUT_PATH = path.join(ROOT, "data", "layouts", "active.json");
const FIXTURE_PATH = path.join(__dirname, "mocks", "layout_manager_clock.json");
const CONFIG_PATH = "tests/configs/layout_manager.js";
const SMOKE_HEADER = "LayoutSmoke";

/**
 * Bind an unused loopback TCP port for the test server.
 * @returns {Promise<number>} Free port number.
 */
function getFreePort () {
	return new Promise((resolve, reject) => {
		const server = net.createServer();
		server.listen(0, "127.0.0.1", () => {
			const address = server.address();
			const port = typeof address === "object" && address ? address.port : 0;
			server.close((err) => {
				if (err) reject(err);
				else resolve(port);
			});
		});
		server.on("error", reject);
	});
}

/**
 * Read the hermetic layout fixture used to boot the layout manager.
 * @returns {object} Layout document with a clock block and no secrets.
 */
function readFixtureLayout () {
	return JSON.parse(fs.readFileSync(FIXTURE_PATH, "utf8"));
}

/**
 * Poll an HTTP URL until it returns success or the timeout elapses.
 * @param {string} url Absolute URL.
 * @param {number} [timeoutMs] Maximum wait in milliseconds.
 * @returns {Promise<Response>} Successful fetch response.
 */
async function waitForHttp (url, timeoutMs = 20000) {
	const started = Date.now();
	let lastError = new Error(`Timed out waiting for ${url}`);

	while (Date.now() - started < timeoutMs) {
		try {
			const res = await fetch(url);
			if (res.ok) return res;
			lastError = new Error(`${url} returned ${res.status}`);
		} catch (err) {
			lastError = err;
		}
		await new Promise((resolve) => setTimeout(resolve, 100));
	}

	throw lastError;
}

/**
 * Fetch JSON from the test server and fail with the response body on error.
 * @param {string} url Absolute URL.
 * @param {object} [options] Fetch options.
 * @returns {Promise<object>} Parsed JSON body.
 */
async function fetchJson (url, options) {
	const res = await fetch(url, options);
	const text = await res.text();
	if (!res.ok) {
		throw new Error(`${options?.method || "GET"} ${url} -> ${res.status}: ${text}`);
	}
	return JSON.parse(text);
}

describe("Layout manager serveronly checks", () => {
	let serverProcess = null;
	let serverOutput = "";
	let previousLayout = null;
	let hadPreviousLayout = false;
	let baseUrl = "";

	beforeAll(async () => {
		hadPreviousLayout = fs.existsSync(LAYOUT_PATH);
		if (hadPreviousLayout) {
			previousLayout = fs.readFileSync(LAYOUT_PATH);
		}

		fs.mkdirSync(path.dirname(LAYOUT_PATH), { recursive: true });
		fs.writeFileSync(LAYOUT_PATH, `${JSON.stringify(readFixtureLayout(), null, "\t")}\n`, "utf8");

		const port = await getFreePort();
		baseUrl = `http://127.0.0.1:${port}`;

		serverProcess = spawn(process.execPath, ["./serveronly/index.js"], {
			cwd: ROOT,
			env: {
				...process.env,
				MM_CONFIG_FILE: CONFIG_PATH,
				MM_PORT: String(port),
				mmTestMode: "true"
			},
			stdio: ["ignore", "pipe", "pipe"]
		});

		serverProcess.stdout.on("data", (chunk) => {
			serverOutput += chunk.toString();
		});
		serverProcess.stderr.on("data", (chunk) => {
			serverOutput += chunk.toString();
		});

		try {
			await waitForHttp(`${baseUrl}/api/layout/runtime`);
		} catch (err) {
			throw new Error(`${err.message}\nserveronly output:\n${serverOutput}`);
		}
	}, 30000);

	afterAll(async () => {
		if (serverProcess && !serverProcess.killed) {
			serverProcess.kill("SIGTERM");
			await new Promise((resolve) => {
				const timer = setTimeout(() => {
					if (serverProcess.exitCode === null) serverProcess.kill("SIGKILL");
					resolve();
				}, 3000);
				serverProcess.once("exit", () => {
					clearTimeout(timer);
					resolve();
				});
			});
		}

		if (hadPreviousLayout && previousLayout) {
			fs.writeFileSync(LAYOUT_PATH, previousLayout);
		} else if (fs.existsSync(LAYOUT_PATH)) {
			fs.unlinkSync(LAYOUT_PATH);
		}
	});

	it("boots serveronly with the layout manager and serves a compiled clock module", async () => {
		const compiled = await fetchJson(`${baseUrl}/api/layout/compiled`);
		const moduleNames = (compiled.modules || []).map((entry) => entry.module);

		expect(compiled.screen?.id).toBe("home");
		expect(moduleNames).toContain("clock");
		expect(moduleNames).not.toContain("helloworld");
		expect(moduleNames.some((name) => String(name).includes("hsl"))).toBe(false);

		const liveRes = await fetch(`${baseUrl}/config/live.js`);
		expect(liveRes.status).toBe(200);
		const liveJs = await liveRes.text();
		expect(liveJs).toContain("\"module\":\"clock\"");
		expect(liveJs).not.toContain("classic-config-decoy");
	});

	it("saves a layout, stores it, and compiles the saved module", async () => {
		const layout = await fetchJson(`${baseUrl}/api/layout`);
		const screen = (layout.screens || []).find((entry) => entry.id === "home");
		expect(screen).toBeTruthy();

		screen.blocks.push({
			id: "test-compliments",
			plugin: "compliments",
			slot: "lower_third",
			header: SMOKE_HEADER,
			config: {},
			schedule: null
		});

		const saved = await fetchJson(`${baseUrl}/api/layout`, {
			method: "PUT",
			headers: { "Content-Type": "application/json" },
			body: JSON.stringify(layout)
		});
		const savedBlock = (saved.screens || [])
			.flatMap((entry) => entry.blocks || [])
			.find((block) => block.id === "test-compliments");
		expect(savedBlock?.header).toBe(SMOKE_HEADER);

		const stored = await fetchJson(`${baseUrl}/api/layout`);
		const storedBlock = (stored.screens || [])
			.flatMap((entry) => entry.blocks || [])
			.find((block) => block.id === "test-compliments");
		expect(storedBlock?.plugin).toBe("compliments");

		const compiled = await fetchJson(`${baseUrl}/api/layout/compiled`);
		const compiledCompliments = (compiled.modules || []).find((entry) => entry.module === "compliments");
		expect(compiledCompliments?.header).toBe(SMOKE_HEADER);
		expect((compiled.modules || []).map((entry) => entry.module)).toContain("clock");

		const applied = await fetchJson(`${baseUrl}/api/layout/apply`, {
			method: "POST",
			headers: { "Content-Type": "application/json" },
			body: "{}"
		});
		expect(applied.ok).toBe(true);
		expect(applied.moduleCount).toBeGreaterThanOrEqual(2);

		const liveRes = await fetch(`${baseUrl}/config/live.js`);
		expect(liveRes.status).toBe(200);
		const liveJs = await liveRes.text();
		expect(liveJs).toContain("\"module\":\"compliments\"");
		expect(liveJs).toContain(SMOKE_HEADER);
	});
});
