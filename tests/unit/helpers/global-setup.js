const { writeLiveLayoutSnapshot } = require("./live_layout_guard");

module.exports = async () => {
	process.env.TZ = "UTC";
	writeLiveLayoutSnapshot();
};
