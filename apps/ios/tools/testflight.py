"""Interner TestFlight-Build mit festem Anmeldeziel und ohne lokale Beispieldaten."""

import argparse
import os
import plistlib
import re
import subprocess
import tempfile
from pathlib import Path

PROJECT = Path(__file__).resolve().parents[1]
HOST = "mitte.de"
BUNDLE = "de.mitte.os.iphone"
ALTERNATIVES = {"GipfelMitSchrift", "Abendrot", "Lichtkante", "Gipfel"}


def identifier(name, pattern):
    value = os.environ.get(name, "")
    if not re.fullmatch(pattern, value):
        raise SystemExit(f"{name} fehlt oder ist ungültig.")
    return value


def check_archive(archive, bundle):
    app = archive / "Products/Applications/Mitte.app"
    info = plistlib.loads((app / "Info.plist").read_bytes())
    if bundle != BUNDLE or info.get("CFBundleIdentifier") != bundle or info.get("DTPlatformName") != "iphoneos":
        raise SystemExit("Das Archiv passt nicht zur iPhone-App.")
    if info.get("MITTENetwork") != "YES" or info.get("MITTEService") != HOST:
        raise SystemExit("Das Archiv muss die Anmeldung auf mitte.de verwenden.")
    if any(app.rglob("Testdaten.json")) or any(app.rglob("Testbereich.swift")):
        raise SystemExit("Das App-Archiv enthält Testdaten.")
    if info.get("UIUserInterfaceStyle") != "Light":
        raise SystemExit("Das Archiv muss die helle Darstellung verwenden.")
    icons = info.get("CFBundleIcons", {})
    if not icons.get("CFBundlePrimaryIcon") or set(icons.get("CFBundleAlternateIcons", {})) != ALTERNATIVES:
        raise SystemExit("Die fünf App-Symbole sind unvollständig.")
    if not re.fullmatch(r"[1-9][0-9]*", info.get("CFBundleVersion", "")) or int(info["CFBundleVersion"]) < 2:
        raise SystemExit("Ungültige iPhone-Buildnummer.")
    if "ITSAppUsesNonExemptEncryption" in info or "ITSEncryptionExportComplianceCode" in info:
        raise SystemExit("Die Exportangaben werden separat in App Store Connect geprüft.")
    print(f"iPhone-Archiv für mitte.de geprüft. Version {info['CFBundleShortVersionString']}, Build {info['CFBundleVersion']}.", flush=True)


def check_signature(archive, team):
    app = archive / "Products/Applications/Mitte.app"
    data = subprocess.check_output(["/usr/bin/codesign", "-d", "--entitlements", "-", str(app)])
    entitlements = plistlib.loads(data)
    if (entitlements.get("application-identifier") != team + "." + BUNDLE or
            set(entitlements.get("com.apple.developer.associated-domains", [])) !=
            {"applinks:" + HOST, "webcredentials:" + HOST}):
        raise SystemExit("Signierte Kennung oder Domainzuordnung für die Anmeldung fehlt.")


def credentials(folder):
    # Locally, Xcode can use the signed-in Apple account.
    private = os.environ.pop("ASC_PRIVATE_KEY", "")
    if not private and not os.getenv("CI") and not os.getenv("GITHUB_ACTIONS"):
        return ["-allowProvisioningUpdates"]
    if not private.startswith("-----BEGIN PRIVATE KEY-----") or not private.strip().endswith("-----END PRIVATE KEY-----"):
        raise SystemExit("Der App-Store-Connect-Schlüssel fehlt oder ist unvollständig.")
    key = identifier("ASC_KEY_ID", r"[A-Z0-9]{10}")
    issuer = identifier("ASC_ISSUER_ID", r"[a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}")
    path = folder / f"AuthKey_{key}.p8"
    with open(os.open(path, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), "w") as file:
        file.write(private.strip() + "\n")
    return ["-allowProvisioningUpdates", "-authenticationKeyPath", str(path),
            "-authenticationKeyID", key, "-authenticationKeyIssuerID", issuer]


def start(upload):
    with tempfile.TemporaryDirectory(prefix="mitte-iphone-") as temp:
        folder = Path(temp)
        archive = folder / "Mitte.xcarchive"
        if upload:
            team = identifier("APPLE_TEAM_ID", r"[A-Z0-9]{10}")
            bundle = identifier("APPLE_BUNDLE_ID", r"[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+")
            if bundle != BUNDLE:
                raise SystemExit("Unbekannte App-Kennung.")
            apple = credentials(folder)
            signature = [f"DEVELOPMENT_TEAM={team}", "CODE_SIGN_STYLE=Automatic", *apple]
        else:
            os.environ.pop("ASC_PRIVATE_KEY", None)
            bundle = BUNDLE
            signature = ["CODE_SIGNING_ALLOWED=NO"]

        subprocess.run(["xcodebuild", "-quiet", "-project", str(PROJECT / "Mitte.xcodeproj"),
                        "-scheme", "Mitte", "-configuration", "Release", "-destination", "generic/platform=iOS",
                        "-archivePath", str(archive), f"MITTE_APP_IDENTIFIER={bundle}",
                        "MITTE_NETWORK=YES", f"MITTE_SERVICE={HOST}", *signature, "archive"], check=True)
        check_archive(archive, bundle)
        if not upload:
            return

        check_signature(archive, team)
        export = folder / "ExportOptions.plist"
        export.write_bytes(plistlib.dumps({
            "method": "app-store-connect", "destination": "upload", "teamID": team,
            "signingStyle": "automatic", "testFlightInternalTestingOnly": True,
            "manageAppVersionAndBuildNumber": True,
        }))
        subprocess.run(["xcodebuild", "-exportArchive", "-archivePath", str(archive),
                        "-exportOptionsPlist", str(export), "-exportPath", str(folder / "Export"),
                        *apple], check=True)
        print("Upload abgeschlossen. In TestFlight die Verarbeitung und interne Testergruppe prüfen.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("aktion", choices=["pruefen", "hochladen"])
    try:
        start(parser.parse_args().aktion == "hochladen")
    except subprocess.CalledProcessError as error:
        raise SystemExit(f"Xcode ist mit Code {error.returncode} abgebrochen.") from None
