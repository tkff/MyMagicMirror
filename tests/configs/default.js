if (typeof exports === "object") {
	// running in nodejs (not in browser)
	exports.configFactory = (options) => {
		return Object.assign(
			{
				modules: []
			},
			options
		);
	};
}
