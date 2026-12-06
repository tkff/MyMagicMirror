const store = require("./store");
const schedule = require("./schedule");
const compiler = require("./compiler");
const background = require("./background");
const backgroundImages = require("./background-images");
const runtime = require("./runtime");

module.exports = {
	...store,
	...schedule,
	...compiler,
	...background,
	...backgroundImages,
	...runtime
};
