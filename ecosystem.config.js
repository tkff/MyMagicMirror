/**
 * REMOVED FROM STARTUP PATH.
 *
 * MagicMirror on this project uses systemd --user:
 *   kiosk/systemd/magicmirror-server.service
 *   ./kiosk/enable-server-user.sh
 *
 * Do not `pm2 start` this file. Kept only so old docs/bookmarks fail loudly.
 */
throw new Error(
	"PM2 ecosystem removed. Use: ./kiosk/enable-server-user.sh (systemd --user)"
);
