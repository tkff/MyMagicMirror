/**
 * Legacy PM2 config — prefer systemd --user (kiosk/systemd/magicmirror-server.service).
 * Electron + DISPLAY=:0 is the old X11 path and fights Ubuntu Wayland.
 * Kept only as a fallback reference; do not use for the Wayland kiosk stack.
 */
module.exports = {
	apps: [
		{
			name: "magicmirror-server",
			script: "/usr/bin/node",
			args: "./serveronly",
			cwd: "/home/ucmedia/MyMagicMirror",
			instances: 1,
			exec_mode: "fork",
			env: {
				NODE_ENV: "production"
			},
			watch: false,
			max_memory_restart: "768M",
			error_file: "./logs/pm2-error.log",
			out_file: "./logs/pm2-out.log",
			log_date_format: "YYYY-MM-DD HH:mm:ss Z",
			merge_logs: true,
			autorestart: true,
			max_restarts: 10,
			min_uptime: "10s"
		}
	]
};
