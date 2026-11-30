#!/usr/bin/env node
/**
 * Local admin preview on :8081 — serves worktree admin/ and proxies API to live :8080.
 * Does not touch the live MagicMirror checkout or :8080 process.
 */
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const { URL } = require("node:url");

const ROOT = path.resolve(__dirname, "..");
const ADMIN_DIR = path.resolve(path.join(ROOT, "admin"));
const PORT = 8081;
const UPSTREAM_HOST = "127.0.0.1";
const UPSTREAM_PORT = 8080;

const MIME = {
	".html": "text/html; charset=utf-8",
	".css": "text/css; charset=utf-8",
	".js": "application/javascript; charset=utf-8",
	".json": "application/json; charset=utf-8",
	".png": "image/png",
	".jpg": "image/jpeg",
	".svg": "image/svg+xml",
	".ico": "image/x-icon"
};

/**
 * Allow only fixed local API/media paths (blocks SSRF via absolute URL / host injection).
 * @param {string} pathname
 * @returns {boolean}
 */
function isAllowedProxyPath (pathname) {
	if (typeof pathname !== "string" || !pathname.startsWith("/")) return false;
	if (pathname.includes("..") || pathname.includes("\\") || pathname.includes("//")) return false;
	return pathname === "/media" || pathname.startsWith("/media/") || pathname.startsWith("/api/");
}

/**
 * Proxy to the fixed upstream host only (never from user-controlled URL).
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 * @param {string} pathname
 * @param {string} search
 */
function proxyToUpstream (req, res, pathname, search) {
	if (!isAllowedProxyPath(pathname)) {
		res.writeHead(403, { "Content-Type": "text/plain" });
		res.end("Forbidden");
		return;
	}

	const headers = { ...req.headers, host: `${UPSTREAM_HOST}:${UPSTREAM_PORT}` };
	delete headers["accept-encoding"];

	const preq = http.request(
		{
			protocol: "http:",
			hostname: UPSTREAM_HOST,
			port: UPSTREAM_PORT,
			path: `${pathname}${search || ""}`,
			method: req.method,
			headers
		},
		(pres) => {
			res.writeHead(pres.statusCode || 502, pres.headers);
			pres.pipe(res);
		}
	);
	preq.on("error", (err) => {
		res.writeHead(502, { "Content-Type": "text/plain" });
		res.end(`Upstream error: ${err.message}`);
	});
	req.pipe(preq);
}

/**
 * @param {string} filePath
 * @param {import('node:http').ServerResponse} res
 */
function serveFile (filePath, res) {
	fs.readFile(filePath, (err, data) => {
		if (err) {
			res.writeHead(404, { "Content-Type": "text/plain" });
			res.end("Not found");
			return;
		}
		const ext = path.extname(filePath).toLowerCase();
		res.writeHead(200, {
			"Content-Type": MIME[ext] || "application/octet-stream",
			"Cache-Control": "no-store"
		});
		res.end(data);
	});
}

/**
 * Resolve an admin asset path under ADMIN_DIR (no path traversal).
 * @param {string} rel
 * @returns {string|null}
 */
function resolveAdminAsset (rel) {
	const resolved = path.resolve(ADMIN_DIR, rel);
	const rootWithSep = ADMIN_DIR.endsWith(path.sep) ? ADMIN_DIR : `${ADMIN_DIR}${path.sep}`;
	if (resolved !== ADMIN_DIR && !resolved.startsWith(rootWithSep)) {
		return null;
	}
	return resolved;
}

const server = http.createServer((req, res) => {
	const u = new URL(req.url || "/", `http://127.0.0.1:${PORT}`);
	const p = u.pathname;

	// Prefer worktree templates so the preview gallery matches this branch
	if (p === "/api/templates") {
		try {
			const dir = path.join(ROOT, "data", "templates");
			const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json"));
			const templates = files.map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), "utf8")));
			res.writeHead(200, { "Content-Type": "application/json", "Cache-Control": "no-store" });
			res.end(JSON.stringify(templates));
		} catch (err) {
			res.writeHead(500, { "Content-Type": "application/json" });
			res.end(JSON.stringify({ error: err.message }));
		}
		return;
	}

	if (isAllowedProxyPath(p)) {
		proxyToUpstream(req, res, p, u.search);
		return;
	}

	if (p === "/" || p === "/admin" || p === "/admin/") {
		serveFile(path.join(ADMIN_DIR, "index.html"), res);
		return;
	}

	if (p.startsWith("/admin/")) {
		const rel = decodeURIComponent(p.slice("/admin/".length));
		const filePath = resolveAdminAsset(rel);
		if (!filePath) {
			res.writeHead(403).end("Forbidden");
			return;
		}
		serveFile(filePath, res);
		return;
	}

	res.writeHead(404).end("Not found");
});

server.listen(PORT, "127.0.0.1", () => {
	process.stdout.write(`Admin preview http://127.0.0.1:${PORT}/admin/ (API → ${UPSTREAM_HOST}:${UPSTREAM_PORT})\n`);
});
