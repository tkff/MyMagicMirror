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
const ADMIN_DIR = path.join(ROOT, "admin");
const PORT = 8081;
const UPSTREAM = "http://127.0.0.1:8080";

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
 * @param {import('node:http').IncomingMessage} req
 * @param {import('node:http').ServerResponse} res
 * @param {string} targetPath
 */
function proxy (req, res, targetPath) {
	const url = new URL(targetPath, UPSTREAM);
	const headers = { ...req.headers, host: url.host };
	delete headers["accept-encoding"];
	const preq = http.request(
		url,
		{ method: req.method, headers },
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

	if (p.startsWith("/api/") || p.startsWith("/media/") || p === "/media") {
		proxy(req, res, p + u.search);
		return;
	}

	if (p === "/" || p === "/admin" || p === "/admin/") {
		serveFile(path.join(ADMIN_DIR, "index.html"), res);
		return;
	}

	if (p.startsWith("/admin/")) {
		const rel = p.slice("/admin/".length);
		const filePath = path.normalize(path.join(ADMIN_DIR, rel));
		if (!filePath.startsWith(ADMIN_DIR)) {
			res.writeHead(403).end("Forbidden");
			return;
		}
		serveFile(filePath, res);
		return;
	}

	res.writeHead(404).end("Not found");
});

server.listen(PORT, "0.0.0.0", () => {
	process.stdout.write(`Admin preview http://0.0.0.0:${PORT}/admin/ (API → ${UPSTREAM})\n`);
});
