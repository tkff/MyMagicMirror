/*
 * Built-in Modules List
 * First-party modules shipped under modules/<name>/. Kept for updatenotification
 * and tooling; the loader no longer rewrites these to modules/default/.
 */
const defaultModules = [
	"airports",
	"airquality",
	"alert",
	"asana",
	"bingphoto",
	"calendar",
	"clock",
	"compliments",
	"countdown",
	"crypto",
	"flickrphotos",
	"forex",
	"gauge",
	"googlemap",
	"helloworld",
	"homeassistant",
	"icons",
	"iframe",
	"immichphotos",
	"jsondata",
	"mmbutton",
	"newsfeed",
	"packages",
	"photourl",
	"qrcode",
	"rain-map",
	"redditphotos",
	"scheduledtext",
	"shape",
	"slackmessages",
	"spotify",
	"stocks",
	"textblock",
	"tides",
	"todoist",
	"traffic",
	"trello",
	"upnext",
	"updatenotification",
	"videoembed",
	"weather",
	"weatheralerts",
	"weeklycal",
	"widget"
];

/*************** DO NOT EDIT THE LINE BELOW ***************/
if (typeof module !== "undefined") {
	module.exports = defaultModules;
}
