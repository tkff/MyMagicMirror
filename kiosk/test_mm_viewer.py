"""Regression tests for viewer recovery, without a display or WebKit installed."""
import enum
import runpy
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

VIEWER = runpy.run_path(str(Path(__file__).with_name("mm-viewer.py")))
URL = "http://127.0.0.1:8080/"


def _retry_timeouts(glib):
	poll = VIEWER["RUNTIME_POLL_SECONDS"]
	return [call for call in glib.timeout_add_seconds.call_args_list if call.args[0] != poll]


class LoadEvent(enum.IntEnum):
	STARTED = 0
	FINISHED = 3


class View:
	def __init__(self):
		self.handlers = {}
		self.settings = Mock()
		self.load_uri = Mock()

	def get_settings(self):
		return self.settings

	def connect(self, name, handler):
		self.handlers[name] = handler

	def changed(self, event):
		self.handlers["load-changed"](self, event)

	def fail(self):
		self.handlers["load-failed"](self, LoadEvent.STARTED, URL, "connection refused")


class ViewerRetryTest(unittest.TestCase):
	def start_viewer(self, backend):
		view = View()
		glib = Mock(SOURCE_REMOVE=False)
		glib.timeout_add_seconds.return_value = 42
		webkit = SimpleNamespace(WebView=lambda: view, LoadEvent=LoadEvent)
		gtk = Mock()

		class Application:
			def __init__(self, **_kwargs):
				pass

			def run(self, _args):
				self.do_activate()
				return 0

		gtk.Application = Application
		run_viewer = VIEWER[f"run_{backend}"]
		with patch.dict(run_viewer.__globals__, {"_inhibit_idle": Mock()}), patch("signal.signal"):
			self.assertEqual(run_viewer(gtk, webkit, glib, URL), 0)
		view.load_uri.assert_called_once_with(URL)
		return view, glib

	def test_failed_finish_keeps_retry_and_next_failure_rearms(self):
		for backend in ("gtk3", "gtk4"):
			with self.subTest(backend=backend):
				view, glib = self.start_viewer(backend)
				view.changed(LoadEvent.STARTED)
				view.fail()
				view.changed(LoadEvent.FINISHED)
				glib.source_remove.assert_not_called()
				retries = _retry_timeouts(glib)
				self.assertEqual(len(retries), 1)
				retry = retries[0].args[1]
				self.assertFalse(retry())
				self.assertEqual(view.load_uri.call_count, 2)
				view.changed(LoadEvent.STARTED)
				view.fail()
				view.changed(LoadEvent.FINISHED)
				self.assertEqual(len(_retry_timeouts(glib)), 2)
				glib.source_remove.assert_not_called()

	def test_successful_navigation_cancels_pending_retry(self):
		for backend in ("gtk3", "gtk4"):
			with self.subTest(backend=backend):
				view, glib = self.start_viewer(backend)
				view.changed(LoadEvent.STARTED)
				view.fail()
				view.changed(LoadEvent.FINISHED)
				glib.source_remove.assert_not_called()
				view.changed(LoadEvent.STARTED)
				view.changed(LoadEvent.FINISHED)
				glib.source_remove.assert_called_once_with(42)

	def test_success_without_failure_does_not_schedule_retry(self):
		for backend in ("gtk3", "gtk4"):
			with self.subTest(backend=backend):
				view, glib = self.start_viewer(backend)
				view.changed(LoadEvent.STARTED)
				view.changed(LoadEvent.FINISHED)
				self.assertEqual(_retry_timeouts(glib), [])


class RuntimePollTest(unittest.TestCase):
	def test_decision_samples_then_reloads_on_new_revision(self):
		decide = VIEWER["runtime_reload_decision"]
		reload, previous = decide(None, "aaa", True)
		self.assertFalse(reload)
		self.assertEqual(previous, "aaa")
		reload, previous = decide(previous, "aaa", True)
		self.assertFalse(reload)
		reload, previous = decide(previous, "bbb", True)
		self.assertTrue(reload)
		self.assertEqual(previous, "bbb")

	def test_decision_reloads_once_when_the_server_disappears(self):
		decide = VIEWER["runtime_reload_decision"]
		reload, previous = decide("aaa", None, False)
		self.assertTrue(reload)
		self.assertIsNone(previous)
		reload, previous = decide(previous, None, False)
		self.assertFalse(reload)
		self.assertIsNone(previous)

	def test_poll_reloads_the_page_when_revision_changes(self):
		view, glib = ViewerRetryTest().start_viewer("gtk4")
		poll = [call.args[1] for call in glib.timeout_add_seconds.call_args_list if call.args[0] == VIEWER["RUNTIME_POLL_SECONDS"]][0]
		globals_ = VIEWER["_fetch_runtime"].__globals__
		with patch.dict(globals_, {"_fetch_runtime": Mock(return_value={"revision": "aaa"})}):
			self.assertTrue(poll())
		self.assertEqual(view.load_uri.call_count, 1)
		with patch.dict(globals_, {"_fetch_runtime": Mock(return_value={"revision": "bbb"})}):
			self.assertTrue(poll())
		self.assertEqual(view.load_uri.call_count, 2)
		self.assertEqual(view.load_uri.call_args.args[0], URL)


if __name__ == "__main__":
	unittest.main()
