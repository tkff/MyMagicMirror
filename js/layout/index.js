const store = require("./store");
const schedule = require("./schedule");
const compiler = require("./compiler");

module.exports = {
	...store,
	...schedule,
	...compiler
};
