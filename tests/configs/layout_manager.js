let config = {
	address: "127.0.0.1",
	port: 18080,
	ipWhitelist: ["127.0.0.1", "::ffff:127.0.0.1", "::1"],
	useLayoutManager: true,
	modules: [
		{
			module: "helloworld",
			position: "middle_center",
			config: {
				text: "classic-config-decoy"
			}
		}
	]
};

/*************** DO NOT EDIT THE LINE BELOW ***************/
if (typeof module !== "undefined") {
	module.exports = config;
}
