/**
 * Enrich plugin catalog entries with admin form schemas.
 * Sources (highest wins): schema.json beside the module → Module.adminSchema →
 * catalog configSchema → inferred fields from Module.defaults.
 */
const fs = require("node:fs");
const path = require("node:path");
const acorn = require("acorn");

let Log;
try {
	Log = require("logger");
} catch {
	Log = { warn () {}, debug () {} };
}

const COLOR_KEY = /color|colour|background|fill|stroke|tint/i;
const HEX_COLOR = /^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

/**
 * @param {string} moduleName
 * @returns {string|null}
 */
function resolveModuleFile (moduleName) {
	const root = path.join(global.root_path, "modules");
	const candidates = [
		path.join(root, moduleName, `${moduleName}.js`),
		path.join(root, "default", moduleName, `${moduleName}.js`)
	];
	if (moduleName === "Wallpaper") {
		candidates.unshift(path.join(root, "Wallpaper", "Wallpaper.js"));
	}
	for (const candidate of candidates) {
		if (fs.existsSync(candidate)) return candidate;
	}
	return null;
}

/**
 * @param {string} moduleName
 * @returns {string|null}
 */
function resolveSchemaFile (moduleName) {
	const root = path.join(global.root_path, "modules");
	const candidates = [
		path.join(root, moduleName, "schema.json"),
		path.join(root, moduleName, "adminSchema.json"),
		path.join(root, "default", moduleName, "schema.json"),
		path.join(root, "default", moduleName, "adminSchema.json")
	];
	for (const candidate of candidates) {
		if (fs.existsSync(candidate)) return candidate;
	}
	return null;
}

/**
 * Evaluate a limited AST node (literals / plain objects / arrays only).
 * @param {object} node
 * @returns {unknown}
 */
function evalNode (node) {
	if (!node) return undefined;
	switch (node.type) {
		case "Literal":
			return node.value;
		case "TemplateLiteral":
			if (node.expressions?.length) return undefined;
			return node.quasis.map((q) => q.value.cooked).join("");
		case "UnaryExpression":
			if (node.operator === "-" && node.argument?.type === "Literal") return -node.argument.value;
			if (node.operator === "!" && node.argument?.type === "Literal") return !node.argument.value;
			return undefined;
		case "ArrayExpression":
			return node.elements.map((el) => (el ? evalNode(el) : null));
		case "ObjectExpression": {
			const out = {};
			for (const prop of node.properties) {
				if (prop.type !== "Property" || prop.computed) continue;
				const key = prop.key.type === "Identifier" ? prop.key.name : evalNode(prop.key);
				if (typeof key !== "string" && typeof key !== "number") continue;
				const val = evalNode(prop.value);
				if (val !== undefined) out[key] = val;
			}
			return out;
		}
		case "Identifier":
			if (node.name === "null") return null;
			if (node.name === "undefined") return undefined;
			if (node.name === "true") return true;
			if (node.name === "false") return false;
			return undefined;
		default:
			return undefined;
	}
}

/**
 * @param {string} code
 * @returns {{ defaults: object, adminSchema: object|null }}
 */
function parseModuleMeta (code) {
	const result = { defaults: {}, adminSchema: null };
	let ast;
	try {
		ast = acorn.parse(code, { ecmaVersion: "latest", sourceType: "script", allowReturnOutsideFunction: true });
	} catch (err) {
		Log.debug?.(`admin-schema parse failed: ${err.message}`);
		return result;
	}

	/**
	 * @param {object} node
	 */
	function walk (node) {
		if (!node || typeof node !== "object") return;
		if (node.type === "CallExpression"
		  && node.callee?.type === "MemberExpression"
		  && node.callee.object?.name === "Module"
		  && node.callee.property?.name === "register"
		  && node.arguments?.[1]?.type === "ObjectExpression") {
			for (const prop of node.arguments[1].properties) {
				if (prop.type !== "Property" || prop.computed) continue;
				const key = prop.key.type === "Identifier" ? prop.key.name : evalNode(prop.key);
				if (key === "defaults") {
					const val = evalNode(prop.value);
					if (val && typeof val === "object" && !Array.isArray(val)) result.defaults = val;
				}
				if (key === "adminSchema") {
					const val = evalNode(prop.value);
					if (val && typeof val === "object") result.adminSchema = val;
				}
			}
		}
		for (const value of Object.values(node)) {
			if (Array.isArray(value)) value.forEach(walk);
			else if (value && typeof value === "object" && value.type) walk(value);
		}
	}
	walk(ast);
	return result;
}

/**
 * @param {string} key
 * @returns {string}
 */
function labelFromKey (key) {
	return String(key)
		.replaceAll(/([a-z])([A-Z])/g, "$1 $2")
		.replaceAll(/[_-]+/g, " ")
		.replace(/^\w/, (c) => c.toUpperCase());
}

/**
 * @param {string} key
 * @param {unknown} value
 * @param {object} [hint]
 * @returns {object}
 */
function inferField (key, value, hint = {}) {
	const weakHint = !hint?.type || hint.type === "json"
	  || (hint.type === "list" && hint.item?.type === "string" && Array.isArray(value) && value.some((v) => v && typeof v === "object"))
	  || (hint.type === "string" && value !== null && value !== undefined && typeof value !== "string");

	if (hint && hint.type && !weakHint) {
		const preferredDefault = (hint.default === undefined || hint.default === null
		  || (Array.isArray(hint.default) && !hint.default.length && Array.isArray(value) && value.length))
			? value
			: hint.default;
		return normalizeField({ key, label: hint.label || labelFromKey(key), ...hint, default: preferredDefault ?? value });
	}

	if (typeof value === "boolean") {
		return { key, label: labelFromKey(key), type: "boolean", default: value };
	}
	if (typeof value === "number") {
		return { key, label: labelFromKey(key), type: "number", default: value };
	}
	if (Array.isArray(value)) {
		const sample = value.find((v) => v !== null && v !== undefined);
		if (sample && typeof sample === "object" && !Array.isArray(sample)) {
			return {
				key,
				label: labelFromKey(key),
				type: "list",
				default: value,
				item: { type: "object", fields: Object.keys(sample).map((k) => inferField(k, sample[k])) }
			};
		}
		return {
			key,
			label: labelFromKey(key),
			type: "list",
			default: value,
			item: { type: typeof sample === "number" ? "number" : "string" }
		};
	}
	if (value && typeof value === "object") {
		return {
			key,
			label: labelFromKey(key),
			type: "object",
			default: value,
			fields: Object.keys(value).map((k) => inferField(k, value[k]))
		};
	}
	if (typeof value === "string" && (COLOR_KEY.test(key) || HEX_COLOR.test(value))) {
		return { key, label: labelFromKey(key), type: "color", default: HEX_COLOR.test(value) ? value : "#ffffff" };
	}
	if (typeof value === "string" && (value.includes("\n") || value.length > 120 || (/html|css|js|markdown|template/i).test(key))) {
		return { key, label: labelFromKey(key), type: "text", default: value };
	}
	return { key, label: labelFromKey(key), type: "string", default: value ?? "" };
}

/**
 * @param {object} field
 * @returns {object}
 */
function normalizeField (field) {
	const out = { ...field };
	out.key = String(out.key);
	out.label = String(out.label || labelFromKey(out.key)).replace(/\s*\(JSON\)\s*$/i, "");

	if (out.showIf && typeof out.showIf === "object" && !Array.isArray(out.showIf)) {
		const cleaned = {};
		for (const [depKey, allowed] of Object.entries(out.showIf)) {
			cleaned[depKey] = Array.isArray(allowed) ? allowed.map(String) : [String(allowed)];
		}
		out.showIf = cleaned;
	} else {
		delete out.showIf;
	}

	if (out.type === "json") {
		const sample = out.default;
		if (Array.isArray(sample)) {
			out.type = "list";
			const first = sample.find((v) => v !== null && v !== undefined);
			if (first && typeof first === "object" && !Array.isArray(first)) {
				out.item = { type: "object", fields: Object.keys(first).map((k) => inferField(k, first[k])) };
			} else {
				out.item = { type: "string" };
			}
		} else if (sample && typeof sample === "object") {
			out.type = "object";
			out.fields = Object.keys(sample).map((k) => inferField(k, sample[k]));
		} else {
			out.type = "list";
			out.item = { type: "string" };
			out.default = Array.isArray(sample) ? sample : [];
		}
	}

	if (out.type === "string" && (COLOR_KEY.test(out.key) || HEX_COLOR.test(String(out.default ?? "")))) {
		out.type = "color";
	}

	if (out.type === "select" && Array.isArray(out.options)) {
		// Booleans and numbers stay typed so the form can save them back unchanged.
		const optionValue = (v) => (typeof v === "boolean" || typeof v === "number" ? v : String(v));
		out.options = out.options.map((opt) => {
			if (opt && typeof opt === "object") return { value: optionValue(opt.value), label: String(opt.label ?? opt.value) };
			return { value: optionValue(opt), label: String(opt) };
		});
	}

	if (out.type === "list" && out.item) {
		if (out.item.type === "object" && Array.isArray(out.item.fields)) {
			out.item = { type: "object", fields: out.item.fields.map(normalizeField) };
		} else {
			out.item = normalizeField({ key: "value", ...out.item });
		}
	}

	if (out.type === "object" && Array.isArray(out.fields)) {
		out.fields = out.fields.map(normalizeField);
	}

	return out;
}

/**
 * @param {unknown} schema
 * @returns {object[]}
 */
function fieldsFromSchema (schema) {
	if (!schema) return [];
	if (Array.isArray(schema)) return schema.map(normalizeField);
	if (Array.isArray(schema.fields)) return schema.fields.map(normalizeField);
	if (Array.isArray(schema.configSchema)) return schema.configSchema.map(normalizeField);
	return [];
}

/**
 * @param {object} prev
 * @param {object} next
 * @returns {object}
 */
function mergeOneField (prev, next) {
	if (!prev) return normalizeField(next);
	const merged = normalizeField({ ...prev, ...next, key: next.key || prev.key });

	// Keep richer list/object shapes when a catalog hint only had empty JSON.
	if (prev.type === "list" && merged.type === "list") {
		const prevObj = prev.item?.type === "object";
		const nextObj = merged.item?.type === "object";
		if (prevObj && !nextObj) merged.item = prev.item;
		if (Array.isArray(prev.default) && prev.default.length
		  && (!Array.isArray(merged.default) || !merged.default.length)) {
			merged.default = prev.default;
		}
	}
	if (prev.type === "object" && merged.type === "object"
	  && Array.isArray(prev.fields) && prev.fields.length
	  && (!Array.isArray(merged.fields) || !merged.fields.length)) {
		merged.fields = prev.fields;
	}
	if ((!merged.options || !merged.options.length) && prev.options?.length) {
		merged.options = prev.options;
		if (prev.type === "select") merged.type = "select";
	}
	if (prev.type === "color" && merged.type === "string") merged.type = "color";
	if (prev.type === "select" && merged.type === "string" && prev.options?.length) {
		merged.type = "select";
		merged.options = prev.options;
	}
	return normalizeField(merged);
}

/**
 * @param {object[]} base
 * @param {object[]} extra
 * @returns {object[]}
 */
function mergeFields (base, extra) {
	const map = new Map();
	for (const field of base) map.set(field.key, field);
	for (const field of extra) {
		map.set(field.key, mergeOneField(map.get(field.key), field));
	}
	return [...map.values()];
}

/**
 * @param {object} plugin
 * @returns {object}
 */
function enrichPlugin (plugin) {
	const moduleName = plugin.module || plugin.id;
	let defaults = {};
	let adminSchema = null;

	const schemaPath = resolveSchemaFile(moduleName);
	if (schemaPath) {
		try {
			adminSchema = JSON.parse(fs.readFileSync(schemaPath, "utf8"));
		} catch (err) {
			Log.warn(`admin-schema: bad ${schemaPath}: ${err.message}`);
		}
	}

	const moduleFile = resolveModuleFile(moduleName);
	if (moduleFile) {
		try {
			const meta = parseModuleMeta(fs.readFileSync(moduleFile, "utf8"));
			defaults = meta.defaults || {};
			if (!adminSchema && meta.adminSchema) adminSchema = meta.adminSchema;
		} catch (err) {
			Log.debug?.(`admin-schema module read failed for ${moduleName}: ${err.message}`);
		}
	}

	const catalogFields = fieldsFromSchema(plugin.configSchema);
	const fileFields = fieldsFromSchema(adminSchema);
	const skipInferred = Boolean(adminSchema && adminSchema.includeDefaults === false);
	const inferred = skipInferred
		? []
		: Object.keys(defaults).map((key) => {
			const hint = [...fileFields, ...catalogFields].find((f) => f.key === key);
			return inferField(key, defaults[key], hint);
		});

	let fields = mergeFields(inferred, catalogFields);
	fields = mergeFields(fields, fileFields);

	// Catalog may narrow select options / defaults per plugin (e.g. weather-current type).
	for (const hint of catalogFields) {
		if (hint.type !== "select" || !hint.options?.length) continue;
		const field = fields.find((f) => f.key === hint.key);
		if (!field || field.type !== "select") continue;
		field.options = normalizeField({ ...field, options: hint.options }).options;
		if (hint.default !== undefined) field.default = hint.default;
	}

	// Prefer explicit schema order when present
	const preferred = fileFields.length ? fileFields : catalogFields;
	if (preferred.length) {
		const order = preferred.map((f) => f.key);
		fields.sort((a, b) => {
			const ai = order.indexOf(a.key);
			const bi = order.indexOf(b.key);
			if (ai === -1 && bi === -1) return 0;
			if (ai === -1) return 1;
			if (bi === -1) return -1;
			return ai - bi;
		});
	}

	return {
		...plugin,
		defaults,
		configSchema: fields,
		adminSchema: fields
	};
}

/**
 * @param {object} catalog
 * @returns {object}
 */
function enrichCatalog (catalog) {
	const plugins = (catalog.plugins || []).map((plugin) => {
		try {
			return enrichPlugin(plugin);
		} catch (err) {
			Log.warn(`admin-schema enrich failed for ${plugin?.id}: ${err.message}`);
			return {
				...plugin,
				configSchema: fieldsFromSchema(plugin.configSchema)
			};
		}
	});
	return { ...catalog, plugins };
}

module.exports = {
	enrichCatalog,
	enrichPlugin,
	inferField,
	normalizeField,
	fieldsFromSchema,
	resolveModuleFile,
	resolveSchemaFile
};
