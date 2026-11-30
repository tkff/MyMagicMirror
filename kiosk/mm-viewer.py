#!/usr/bin/env python3
"""MagicMirror Wayland-native fullscreen WebKit viewer.

Loads the local MM server in a black fullscreen window with idle inhibit
and automatic reload on load failure. Prefers GTK4 + WebKit 6 when the
gir bindings are installed; falls back to GTK3 + WebKit2 4.1 (available
on this Ubuntu image today).
"""

from __future__ import annotations

import argparse
import logging
import os
import signal
import sys
from typing import Any

LOG = logging.getLogger("mm-viewer")

DEFAULT_URL = os.environ.get("MM_VIEWER_URL", "http://127.0.0.1:8080/")
RELOAD_SECONDS = int(os.environ.get("MM_VIEWER_RELOAD_SECONDS", "15"))


def _setup_logging(verbose: bool) -> None:
	level = logging.DEBUG if verbose else logging.INFO
	logging.basicConfig(
		level=level,
		format="%(asctime)s [mm-viewer] %(levelname)s %(message)s",
		datefmt="%Y-%m-%d %H:%M:%S",
	)


def _typelib_available(namespace: str, version: str) -> bool:
	"""Return True if a GI typelib is present (safe before require_version)."""
	from pathlib import Path

	names = (f"{namespace}-{version}.typelib",)
	search = [
		Path("/usr/lib/aarch64-linux-gnu/girepository-1.0"),
		Path("/usr/lib/girepository-1.0"),
		Path("/usr/lib/x86_64-linux-gnu/girepository-1.0"),
	]
	for directory in search:
		for name in names:
			if (directory / name).exists():
				return True
	try:
		import gi

		repo = gi.Repository.get_default()
		return version in (repo.enumerate_versions(namespace) or [])
	except Exception:
		return False


def _try_gtk4() -> tuple[Any, Any, Any, str] | None:
	# Require WebKit-6 typelib *before* locking Gtk to 4.0 (cannot fall back after).
	if not _typelib_available("WebKit", "6.0"):
		LOG.debug("GTK4/WebKit6 unavailable: WebKit-6.0 typelib missing")
		return None
	try:
		import gi

		gi.require_version("Gtk", "4.0")
		gi.require_version("WebKit", "6.0")
		from gi.repository import GLib, Gtk, WebKit

		return Gtk, WebKit, GLib, "gtk4"
	except (ValueError, ImportError) as err:
		LOG.debug("GTK4/WebKit6 unavailable: %s", err)
		return None


def _try_gtk3() -> tuple[Any, Any, Any, str] | None:
	try:
		import gi

		gi.require_version("Gtk", "3.0")
		gi.require_version("WebKit2", "4.1")
		from gi.repository import GLib, Gtk, WebKit2 as WebKit

		return Gtk, WebKit, GLib, "gtk3"
	except (ValueError, ImportError) as err:
		LOG.error("GTK3/WebKit2 unavailable: %s", err)
		return None


def _inhibit_idle(Gtk: Any, window: Any, app: Any | None, toolkit: str) -> int | None:
	"""Inhibit suspend/idle; return cookie/handle if applicable."""
	try:
		if toolkit == "gtk4" and app is not None:
			# Gtk.ApplicationInhibitFlags: SUSPEND=4, IDLE=8
			cookie = app.inhibit(window, 4 | 8, "MagicMirror kiosk display")
			LOG.info("Idle/suspend inhibit active (gtk4 cookie=%s)", cookie)
			return cookie
	except Exception as err:
		LOG.debug("GTK inhibit failed: %s", err)

	try:
		import dbus

		bus = dbus.SessionBus()
		try:
			sm = bus.get_object("org.gnome.SessionManager", "/org/gnome/SessionManager")
			iface = dbus.Interface(sm, "org.gnome.SessionManager")
			# flags bit 3 (8) = idle; also inhibit suspend (4) when supported
			cookie = iface.Inhibit("mm-viewer", 0, "MagicMirror kiosk display", 8 | 4)
			LOG.info("GNOME SessionManager idle inhibit cookie=%s", cookie)
			return int(cookie)
		except dbus.exceptions.DBusException:
			ss = bus.get_object("org.freedesktop.ScreenSaver", "/org/freedesktop/ScreenSaver")
			iface = dbus.Interface(ss, "org.freedesktop.ScreenSaver")
			cookie = iface.Inhibit("mm-viewer", "MagicMirror kiosk display")
			LOG.info("ScreenSaver inhibit cookie=%s", cookie)
			return int(cookie)
	except Exception as err:
		LOG.warning("Could not inhibit idle/blanking: %s", err)
		return None


def run_gtk4(Gtk: Any, WebKit: Any, GLib: Any, url: str) -> int:
	class ViewerApp(Gtk.Application):
		def __init__(self) -> None:
			super().__init__(application_id="builders.magicmirror.viewer")
			self._window = None
			self._view = None
			self._reload_source = None

		def do_activate(self) -> None:
			if self._window is not None:
				self._window.present()
				return

			window = Gtk.ApplicationWindow(application=self)
			window.set_title("MagicMirror")
			window.set_decorated(False)
			css = Gtk.CssProvider()
			css.load_from_data(b"window { background: #000; }")
			Gtk.StyleContext.add_provider_for_display(
				window.get_display(), css, Gtk.STYLE_PROVIDER_PRIORITY_APPLICATION
			)

			view = WebKit.WebView()
			settings = view.get_settings()
			settings.set_enable_media_stream(True)
			try:
				settings.set_media_playback_requires_user_gesture(False)
			except Exception:
				pass

			view.connect("load-failed", self._on_load_failed)
			view.connect("load-changed", self._on_load_changed)
			window.set_child(view)
			window.fullscreen()
			window.present()

			self._window = window
			self._view = view
			_inhibit_idle(Gtk, window, self, "gtk4")
			LOG.info("Loading %s (gtk4/webkit6)", url)
			view.load_uri(url)

		def _on_load_changed(self, _view: Any, event: Any) -> None:
			# WebKit.LoadEvent.FINISHED == 3
			if int(event) == 3 and self._reload_source is not None:
				GLib.source_remove(self._reload_source)
				self._reload_source = None
				LOG.info("Page load finished")

		def _on_load_failed(self, _view: Any, _event: Any, failing_uri: str, error: Any) -> bool:
			LOG.warning("Load failed for %s: %s — retry in %ss", failing_uri, error, RELOAD_SECONDS)
			if self._reload_source is None:
				self._reload_source = GLib.timeout_add_seconds(RELOAD_SECONDS, self._reload)
			return True

		def _reload(self) -> bool:
			self._reload_source = None
			if self._view is not None:
				LOG.info("Reloading %s", url)
				self._view.load_uri(url)
			return False

	app = ViewerApp()
	return app.run(None)


def run_gtk3(Gtk: Any, WebKit: Any, GLib: Any, url: str) -> int:
	reload_source: dict[str, Any] = {"id": None}
	GLib.set_prgname("mm-viewer")
	GLib.set_application_name("MagicMirror")

	window = Gtk.Window(title="MagicMirror")
	window.set_decorated(False)
	try:
		window.set_wmclass("mm-viewer", "mm-viewer")
	except Exception:
		pass
	window.maximize()
	window.fullscreen()
	window.connect("destroy", Gtk.main_quit)

	view = WebKit.WebView()
	settings = view.get_settings()
	try:
		settings.set_property("enable-media-stream", True)
		settings.set_property("media-playback-requires-user-gesture", False)
		settings.set_property("auto-load-images", True)
	except Exception as err:
		LOG.debug("WebKit settings: %s", err)

	def schedule_reload() -> None:
		if reload_source["id"] is None:
			reload_source["id"] = GLib.timeout_add_seconds(RELOAD_SECONDS, do_reload)

	def do_reload() -> bool:
		reload_source["id"] = None
		LOG.info("Reloading %s", url)
		view.load_uri(url)
		return False

	def on_load_failed(_view: Any, _event: Any, failing_uri: str, error: Any) -> bool:
		LOG.warning("Load failed for %s: %s — retry in %ss", failing_uri, error, RELOAD_SECONDS)
		schedule_reload()
		return True

	def on_load_changed(_view: Any, event: Any) -> None:
		if int(event) == 3 and reload_source["id"] is not None:
			GLib.source_remove(reload_source["id"])
			reload_source["id"] = None
			LOG.info("Page load finished")

	view.connect("load-failed", on_load_failed)
	view.connect("load-changed", on_load_changed)
	window.add(view)
	window.show_all()
	_inhibit_idle(Gtk, window, None, "gtk3")
	LOG.info("Loading %s (gtk3/webkit2)", url)
	view.load_uri(url)

	signal.signal(signal.SIGTERM, lambda *_: Gtk.main_quit())
	Gtk.main()
	return 0


def main(argv: list[str] | None = None) -> int:
	parser = argparse.ArgumentParser(description="MagicMirror Wayland WebKit viewer")
	parser.add_argument("url", nargs="?", default=DEFAULT_URL, help="URL to load")
	parser.add_argument("-v", "--verbose", action="store_true")
	parser.add_argument(
		"--toolkit",
		choices=("auto", "gtk4", "gtk3"),
		default=os.environ.get("MM_VIEWER_TOOLKIT", "auto"),
	)
	args = parser.parse_args(argv)
	_setup_logging(args.verbose)

	bundle = None
	if args.toolkit in ("auto", "gtk4"):
		bundle = _try_gtk4()
	if bundle is None and args.toolkit in ("auto", "gtk3"):
		bundle = _try_gtk3()
	if bundle is None:
		LOG.error("No usable GTK/WebKit stack found. Install gir1.2-webkit-6.0 or gir1.2-webkit2-4.1")
		return 1

	Gtk, WebKit, GLib, toolkit = bundle
	LOG.info("Using toolkit=%s DISPLAY=%s WAYLAND_DISPLAY=%s", toolkit, os.environ.get("DISPLAY"), os.environ.get("WAYLAND_DISPLAY"))
	if toolkit == "gtk4":
		return run_gtk4(Gtk, WebKit, GLib, args.url)
	return run_gtk3(Gtk, WebKit, GLib, args.url)


if __name__ == "__main__":
	sys.exit(main())
