module.exports = {
	apps: [
		{
			name: "MagicMirror",
			script: "./node_modules/.bin/electron",
			args: "js/electron.js",
			cwd: "/home/ucmedia/MyMagicMirror",
			instances: 1,
			exec_mode: "fork",
			env: {
				DISPLAY: ":0",
				NODE_ENV: "production"
			},
			// Auto restart settings
			watch: false,
			max_memory_restart: "1G",
			// Logging
			error_file: "./logs/pm2-error.log",
			out_file: "./logs/pm2-out.log",
			log_date_format: "YYYY-MM-DD HH:mm:ss Z",
			merge_logs: true,
			// Restart behavior
			autorestart: true,
			max_restarts: 10,
			min_uptime: "10s"
		}
	]
};

