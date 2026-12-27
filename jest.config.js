const config = {
	verbose: true,
	testTimeout: 20000,
	testSequencer: "<rootDir>/tests/utils/test_sequencer.js",
	projects: [
		{
			displayName: "unit",
			globalSetup: "<rootDir>/tests/unit/helpers/global-setup.js",
			globalTeardown: "<rootDir>/tests/unit/helpers/global-teardown.js",
			setupFiles: ["<rootDir>/tests/unit/helpers/layout_file_setup.js"],
			moduleNameMapper: {
				logger: "<rootDir>/js/logger.js"
			},
			testMatch: ["**/tests/unit/**/*.[jt]s?(x)"],
			testPathIgnorePatterns: ["<rootDir>/tests/unit/mocks", "<rootDir>/tests/unit/helpers"]
		},
		{
			displayName: "e2e",
			testMatch: ["**/tests/e2e/**/*.[jt]s?(x)"],
			modulePaths: ["<rootDir>/js/"],
			testPathIgnorePatterns: ["<rootDir>/tests/e2e/helpers", "<rootDir>/tests/e2e/mocks"]
		}
	],
	collectCoverageFrom: [
		"<rootDir>/js/**/*.js",
		"<rootDir>/modules/**/*.js",
		"<rootDir>/serveronly/**/*.js"
	],
	coverageReporters: ["lcov", "text"],
	coverageProvider: "v8"
};

module.exports = config;
