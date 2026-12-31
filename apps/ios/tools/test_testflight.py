"""Prüft die TestFlight-Sperren mit einem nachgebildeten Xcode-Archiv."""

import io
import os
import plistlib
import subprocess
import unittest
from pathlib import Path
from unittest.mock import patch

import testflight


PRIVATE_KEY = "-----BEGIN PRIVATE KEY-----\nNur ein Testwert!\n-----END PRIVATE KEY-----\n"
CI = {
    "CI": "true",
    "APPLE_TEAM_ID": "TESTTEAM01",
    "APPLE_BUNDLE_ID": "de.mitte.os.iphone",
    "ASC_KEY_ID": "TESTKEY001",
    "ASC_ISSUER_ID": "00000000-0000-0000-0000-000000000001",
    "ASC_PRIVATE_KEY": PRIVATE_KEY,
}


@patch.dict(os.environ, CI, clear=True)
@patch("sys.stdout", io.StringIO())
class TestTestflight(unittest.TestCase):
    def setUp(self):
        process = patch("testflight.subprocess.run", side_effect=self.xcodebuild)
        self.ausfuehren = process.start()
        self.addCleanup(process.stop)
        entitlements = {"application-identifier": CI["APPLE_TEAM_ID"] + "." + CI["APPLE_BUNDLE_ID"],
                  "com.apple.developer.associated-domains": ["applinks:mitte.de", "webcredentials:mitte.de"]}
        signature = patch("testflight.subprocess.check_output", return_value=plistlib.dumps(entitlements))
        self.signature = signature.start()
        self.addCleanup(signature.stop)
        self.testdaten = None
        self.abweichung = {}
        self.abbruch = False

    def xcodebuild(self, command, *, check, env=None):
        self.assertTrue(check)
        self.assertEqual(command[0], "xcodebuild")
        # Inspect the environment at the time of the call, before it is reset.
        environment = os.environ if env is None else env
        self.assertNotIn("ASC_PRIVATE_KEY", environment)
        self.assertNotIn("Nur ein Testwert!", " ".join([*command, *environment.values()]))
        archive = Path(command[command.index("-archivePath") + 1])
        if "-authenticationKeyPath" in command:
            path = Path(command[command.index("-authenticationKeyPath") + 1])
            self.assertEqual(path.parent, archive.parent)
            self.assertEqual(path.read_text(), PRIVATE_KEY)
            self.assertEqual(path.stat().st_mode & 0o777, 0o600)
        if "-exportArchive" in command:
            self.assertEqual(archive, self.archive)
            options = Path(command[command.index("-exportOptionsPlist") + 1])
            self.export = plistlib.loads(options.read_bytes())
            if self.abbruch:
                raise subprocess.CalledProcessError(65, command)
            return

        self.assertEqual(command[-1], "archive")
        self.archive = archive
        app = archive / "Products/Applications/Mitte.app"
        app.mkdir(parents=True)
        values = dict(arg.split("=", 1) for arg in command if "=" in arg)
        self.assertNotIn("PRODUCT_BUNDLE_IDENTIFIER", values)
        self.assertEqual(values["MITTE_NETWORK"], "YES")
        self.assertEqual(values["MITTE_SERVICE"], "mitte.de")
        info = {
            "CFBundleIdentifier": values["MITTE_APP_IDENTIFIER"],
            "DTPlatformName": "iphoneos",
            "MITTENetwork": values["MITTE_NETWORK"],
            "MITTEService": values["MITTE_SERVICE"],
            "CFBundleShortVersionString": "1.0.0", "CFBundleVersion": "2",
            "UIUserInterfaceStyle": "Light",
            "CFBundleIcons": {"CFBundlePrimaryIcon": {"CFBundleIconName": "AppIcon"},
                              "CFBundleAlternateIcons": {name: {} for name in testflight.ALTERNATIVES}},
            **self.abweichung,
        }
        (app / "Info.plist").write_bytes(plistlib.dumps(info))
        if self.testdaten is not None:
            (app / "Testdaten.json").write_bytes(self.testdaten)

    def test_check_run_without_signature_and_export(self):
        testflight.start(False)
        self.ausfuehren.assert_called_once()
        command = self.ausfuehren.call_args.args[0]
        self.assertIn("CODE_SIGNING_ALLOWED=NO", command)
        self.assertNotIn("-allowProvisioningUpdates", command)
        self.assertNotIn("-authenticationKeyPath", command)
        self.assertFalse(self.archive.parent.exists())

    def test_ci_without_key_stops_before_the_build(self):
        del os.environ["ASC_PRIVATE_KEY"]
        with self.assertRaisesRegex(SystemExit, "Schlüssel"):
            testflight.start(True)
        self.ausfuehren.assert_not_called()

    def test_leftover_test_data_blocks_the_export(self):
        self.testdaten = b"{}"
        with self.assertRaisesRegex(SystemExit, "Testdaten"):
            testflight.start(True)
        self.ausfuehren.assert_called_once()
        self.assertFalse(self.archive.parent.exists())

    def test_wrong_archive_values_block_the_export(self):
        wrong_values = {
            "CFBundleIdentifier": "invalid.andere.app",
            "DTPlatformName": "iphonesimulator",
            "MITTENetwork": "NO",
            "UIUserInterfaceStyle": "Dark",
            "CFBundleVersion": "1",
            "CFBundleIcons": {},
            "ITSAppUsesNonExemptEncryption": False,
            "MITTEService": "anderer-dienst.invalid",
        }
        for field, value in wrong_values.items():
            with self.subTest(field=field):
                self.ausfuehren.reset_mock()
                os.environ["ASC_PRIVATE_KEY"] = PRIVATE_KEY
                self.abweichung = {field: value}
                with self.assertRaises(SystemExit):
                    testflight.start(True)
                self.ausfuehren.assert_called_once()
                self.assertFalse(self.archive.parent.exists())

    def test_missing_signed_domain_blocks_export(self):
        self.signature.return_value = plistlib.dumps({
            "application-identifier": CI["APPLE_TEAM_ID"] + "." + CI["APPLE_BUNDLE_ID"],
            "com.apple.developer.associated-domains": ["applinks:mitte.de"]})
        with self.assertRaisesRegex(SystemExit, "Domainzuordnung"):
            testflight.start(True)
        self.ausfuehren.assert_called_once()
        self.assertFalse(self.archive.parent.exists())

    def test_export_only_for_internal_tests(self):
        testflight.start(True)
        archive, export = self.ausfuehren.call_args_list
        for call in (archive, export):
            self.assertIn("-authenticationKeyPath", call.args[0])
        self.assertIn("MITTE_APP_IDENTIFIER=" + CI["APPLE_BUNDLE_ID"], archive.args[0])
        self.assertEqual(self.export["method"], "app-store-connect")
        self.assertEqual(self.export["destination"], "upload")
        self.assertEqual(self.export["teamID"], CI["APPLE_TEAM_ID"])
        self.assertIs(self.export["testFlightInternalTestingOnly"], True)
        self.assertFalse(self.archive.parent.exists())

    def test_aborted_export_removes_key_and_archive(self):
        self.abbruch = True
        with self.assertRaises(subprocess.CalledProcessError):
            testflight.start(True)
        self.assertFalse(self.archive.parent.exists())
