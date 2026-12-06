/* global io */

/**
 * Listens for admin layout apply events and reloads the mirror display.
 */
(function () {
	if (typeof io === "undefined") return;

	let base = "/";
	if (typeof config !== "undefined" && typeof config.basePath === "string") {
		base = config.basePath;
	}

	const socket = io({
		path: `${base}socket.io`.replace("//", "/"),
		pingInterval: 120000,
		pingTimeout: 120000
	});

	// First connect is the page that just loaded. A later connect means the
	// server process restarted (or the socket dropped) and node helpers no
	// longer have the feeds/calendars this page registered in start().
	let connectedBefore = false;
	socket.on("connect", () => {
		if (connectedBefore) {
			window.location.reload();
			return;
		}
		connectedBefore = true;
	});

	socket.on("admin", (payload) => {
		if (payload && payload.action === "reload") {
			window.location.reload();
		}
	});
}());
