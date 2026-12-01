const path = require("node:path");
const {
	listBackgroundImages,
	listBuiltinWallpapers,
	DEFAULT_FOLDER
} = require("../../../js/layout/background-images");

describe("layout background images", () => {
	beforeAll(() => {
		global.root_path = path.resolve(__dirname, "../../..");
	});

	it("lists the Wallpapers folder slideshow option first", () => {
		const items = listBuiltinWallpapers();
		expect(items[0]).toMatchObject({
			source: `local:${DEFAULT_FOLDER}`,
			kind: "folder"
		});
	});

	it("includes individual built-in wallpaper files", () => {
		const items = listBuiltinWallpapers();
		const files = items.filter((item) => item.kind === "image");
		expect(files.length).toBeGreaterThan(0);
		expect(files[0].source).toMatch(/^local:Wallpapers\//);
		expect(files[0].thumbUrl).toMatch(/^\/modules\/Wallpaper\/Wallpapers\//);
	});

	it("combines built-in and media library entries", () => {
		const { items } = listBackgroundImages();
		expect(items.some((item) => item.kind === "folder")).toBe(true);
		expect(items.some((item) => item.kind === "image")).toBe(true);
	});
});
