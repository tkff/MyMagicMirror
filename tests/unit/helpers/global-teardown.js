const { assertLiveLayoutUntouched } = require("./live_layout_guard");

module.exports = async () => {
	assertLiveLayoutUntouched();
};
