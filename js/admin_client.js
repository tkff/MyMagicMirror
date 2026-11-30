/* global io, config */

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

	socket.on("admin", (payload) => {
		if (payload && payload.action === "reload") {
			window.location.reload();
		}
	});
})();
