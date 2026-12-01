const store = require("./store");
const schedule = require("./schedule");
const compiler = require("./compiler");
const background = require("./background");

module.exports = {
	...store,
	...schedule,
	...compiler,
	...background
};
