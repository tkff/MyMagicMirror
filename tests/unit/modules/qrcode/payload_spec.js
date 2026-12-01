// cspell:words qrcode vcard SMSTO nopass
const fs = require("node:fs");
const path = require("node:path");
const { buildQrPayload, escapeWifi, clampOpacity, hexWithOpacity, QR_TYPES, WIFI_SECURITY } = require("../../../../modules/qrcode/payload");

const schema = JSON.parse(fs.readFileSync(path.join(__dirname, "../../../../modules/qrcode/schema.json"), "utf8"));

describe("qrcode payload", () => {
	describe("legacy config", () => {
		it("encodes text when no type is set", () => {
			expect(buildQrPayload({ text: "hello" })).toBe("hello");
		});

		it("prefers url over text when no type is set", () => {
			expect(buildQrPayload({ text: "https://magicmirror.builders", url: "https://example.com" })).toBe("https://example.com");
		});

		it("returns an empty string for an empty config", () => {
			expect(buildQrPayload()).toBe("");
		});

		it("ignores non-text values", () => {
			expect(buildQrPayload({ text: { a: 1 } })).toBe("");
			expect(buildQrPayload({ type: "text", text: 42 })).toBe("42");
		});
	});

	describe("text and url", () => {
		it("encodes text", () => {
			expect(buildQrPayload({ type: "text", text: "Hi there", url: "https://x" })).toBe("Hi there");
		});

		it("encodes url and falls back to text", () => {
			expect(buildQrPayload({ type: "url", url: "https://example.com" })).toBe("https://example.com");
			expect(buildQrPayload({ type: "URL", text: "https://legacy.example" })).toBe("https://legacy.example");
		});
	});

	describe("wifi", () => {
		it("builds a WPA payload", () => {
			expect(buildQrPayload({ type: "wifi", ssid: "Home", password: "secret", security: "WPA" })).toBe("WIFI:T:WPA;S:Home;P:secret;H:false;;");
		});

		it("defaults to WPA and supports hidden networks", () => {
			expect(buildQrPayload({ type: "wifi", ssid: "Home", password: "pw", hidden: true })).toBe("WIFI:T:WPA;S:Home;P:pw;H:true;;");
			expect(buildQrPayload({ type: "wifi", ssid: "Home", password: "pw", security: "bogus", hidden: "true" })).toBe("WIFI:T:WPA;S:Home;P:pw;H:true;;");
		});

		it("normalizes security case and omits the password for open networks", () => {
			expect(buildQrPayload({ type: "wifi", ssid: "Cafe", password: "ignored", security: "NOPASS" })).toBe("WIFI:T:nopass;S:Cafe;H:false;;");
			expect(buildQrPayload({ type: "wifi", ssid: "Old", password: "abc", security: "wep" })).toBe("WIFI:T:WEP;S:Old;P:abc;H:false;;");
		});

		it("escapes special characters", () => {
			expect(escapeWifi(String.raw`a\b;c,d:e"f`)).toBe(String.raw`a\\b\;c\,d\:e\"f`);
			expect(buildQrPayload({ type: "wifi", ssid: "My;Net", password: String.raw`p:a,s\s"` })).toBe(String.raw`WIFI:T:WPA;S:My\;Net;P:p\:a\,s\\s\";H:false;;`);
		});

		it("requires an ssid", () => {
			expect(() => buildQrPayload({ type: "wifi", password: "x" })).toThrow("ssid is required");
		});
	});

	describe("contact", () => {
		it("builds a vCard", () => {
			expect(buildQrPayload({ type: "contact", name: "Doe, Jane", organization: "ACME; Inc", phone: "+358 40 1234567", email: "jane@example.com" })).toBe(
				[
					"BEGIN:VCARD",
					"VERSION:3.0",
					String.raw`N:Doe\, Jane`,
					String.raw`FN:Doe\, Jane`,
					String.raw`ORG:ACME\; Inc`,
					"TEL:+358 40 1234567",
					"EMAIL:jane@example.com",
					"END:VCARD"
				].join("\n")
			);
		});

		it("accepts the vcard alias and requires some data", () => {
			expect(buildQrPayload({ type: "vcard", phone: "123" })).toContain("TEL:123");
			expect(() => buildQrPayload({ type: "contact" })).toThrow("contact");
		});
	});

	describe("email, sms, phone", () => {
		it("builds mailto links", () => {
			expect(buildQrPayload({ type: "email", email: "a@b.fi" })).toBe("mailto:a@b.fi");
			expect(buildQrPayload({ type: "email", email: "a@b.fi", subject: "Hi & bye", message: "Line 1\nLine 2" })).toBe("mailto:a@b.fi?subject=Hi%20%26%20bye&body=Line%201%0ALine%202");
			expect(() => buildQrPayload({ type: "email" })).toThrow("email is required");
		});

		it("builds SMSTO payloads", () => {
			expect(buildQrPayload({ type: "sms", phone: "+35840123", message: "Hello" })).toBe("SMSTO:+35840123:Hello");
			expect(buildQrPayload({ type: "sms", phone: "+35840123" })).toBe("SMSTO:+35840123:");
			expect(() => buildQrPayload({ type: "sms" })).toThrow("phone is required");
		});

		it("builds tel links", () => {
			expect(buildQrPayload({ type: "phone", phone: " +35840123 " })).toBe("tel:+35840123");
			expect(buildQrPayload({ type: "tel", phone: "112" })).toBe("tel:112");
			expect(() => buildQrPayload({ type: "phone" })).toThrow("phone is required");
		});
	});

	it("rejects unknown types", () => {
		expect(() => buildQrPayload({ type: "bitcoin" })).toThrow("unknown type");
	});

	describe("background opacity", () => {
		it("defaults missing opacity to fully opaque white", () => {
			expect(clampOpacity(undefined)).toBe(1);
			expect(clampOpacity(null)).toBe(1);
			expect(clampOpacity("")).toBe(1);
			expect(hexWithOpacity("#ffffff")).toBe("#ffffffff");
			expect(hexWithOpacity(undefined, undefined)).toBe("#ffffffff");
		});

		it("clamps and encodes alpha as #RRGGBBAA", () => {
			expect(clampOpacity(-1)).toBe(0);
			expect(clampOpacity(2)).toBe(1);
			expect(hexWithOpacity("#fff", 0.5)).toBe("#ffffff80");
			expect(hexWithOpacity("#00ff00", 0)).toBe("#00ff0000");
			expect(hexWithOpacity("#11223344", 1)).toBe("#112233ff");
		});
	});

	describe("admin schema.json", () => {
		const fields = new Map(schema.fields.map((f) => [f.key, f]));
		const optionValues = (key) => fields.get(key).options.map((o) => o.value);

		it("offers every supported type and security mode", () => {
			expect(optionValues("type")).toEqual(QR_TYPES);
			expect(optionValues("security")).toEqual(WIFI_SECURITY);
		});

		it("only references known fields and values in showIf", () => {
			for (const field of schema.fields) {
				for (const [key, values] of Object.entries(field.showIf || {})) {
					expect(fields.has(key)).toBe(true);
					for (const value of values) expect(optionValues(key)).toContain(value);
				}
			}
		});

		it("only describes keys the module understands", () => {
			const qrModule = path.join(__dirname, "../../../../modules/qrcode/qrcode.js");
			const source = fs.readFileSync(qrModule, "utf8");
			for (const key of fields.keys()) expect(source).toContain(`${key}:`);
		});

		it("exposes backgroundOpacity as a 0–1 range slider field", () => {
			const field = fields.get("backgroundOpacity");
			expect(field).toEqual(expect.objectContaining({
				type: "range",
				default: 1,
				min: 0,
				max: 1,
				step: 0.05
			}));
		});
	});
});
