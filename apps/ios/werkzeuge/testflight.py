"""Interner TestFlight-Build mit ausschließlich eingebauten Beispieldaten."""

import argparse
import os
import plistlib
import re
import subprocess
import tempfile
from pathlib import Path

PROJEKT = Path(__file__).resolve().parents[1]
TESTHOST = "testdaten.invalid"


def kennung(name, muster):
    wert = os.environ.get(name, "")
    if not re.fullmatch(muster, wert):
        raise SystemExit(f"{name} fehlt oder ist ungültig.")
    return wert


def pruefen(archiv, bundle):
    app = archiv / "Products/Applications/Mitte.app"
    info = plistlib.loads((app / "Info.plist").read_bytes())
    if info.get("CFBundleIdentifier") != bundle or info.get("DTPlatformName") != "iphoneos":
        raise SystemExit("Das Archiv passt nicht zur iPhone-App.")
    if info.get("MITTENetz") != "NEIN" or info.get("MITTEDienst") != TESTHOST:
        raise SystemExit("Der MITTE-Dienst ist im Archiv nicht sicher deaktiviert.")
    if (app / "Testdaten.json").read_bytes() != (PROJEKT / "Mitte/Testdaten.json").read_bytes():
        raise SystemExit("Die Testdaten im Archiv weichen von der geprüften Fassung ab.")
    print(f"iPhone-Archiv mit lokalen Testdaten geprüft. Version {info['CFBundleShortVersionString']}, Build {info['CFBundleVersion']}.", flush=True)


def zugang(ordner):
    # Lokal kann Xcode das angemeldete Apple-Konto verwenden.
    privat = os.environ.pop("ASC_PRIVATE_KEY", "")
    if not privat and not os.getenv("CI") and not os.getenv("GITHUB_ACTIONS"):
        return ["-allowProvisioningUpdates"]
    if not privat.startswith("-----BEGIN PRIVATE KEY-----") or not privat.strip().endswith("-----END PRIVATE KEY-----"):
        raise SystemExit("Der App-Store-Connect-Schlüssel fehlt oder ist unvollständig.")
    key = kennung("ASC_KEY_ID", r"[A-Z0-9]{10}")
    issuer = kennung("ASC_ISSUER_ID", r"[a-fA-F0-9]{8}(?:-[a-fA-F0-9]{4}){3}-[a-fA-F0-9]{12}")
    pfad = ordner / f"AuthKey_{key}.p8"
    with open(os.open(pfad, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), "w") as datei:
        datei.write(privat.strip() + "\n")
    return ["-allowProvisioningUpdates", "-authenticationKeyPath", str(pfad),
            "-authenticationKeyID", key, "-authenticationKeyIssuerID", issuer]


def starten(hochladen):
    with tempfile.TemporaryDirectory(prefix="mitte-iphone-") as temp:
        ordner = Path(temp)
        archiv = ordner / "Mitte.xcarchive"
        if hochladen:
            team = kennung("APPLE_TEAM_ID", r"[A-Z0-9]{10}")
            bundle = kennung("APPLE_BUNDLE_ID", r"[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+")
            apple = zugang(ordner)
            signatur = [f"DEVELOPMENT_TEAM={team}", "CODE_SIGN_STYLE=Automatic", *apple]
        else:
            os.environ.pop("ASC_PRIVATE_KEY", None)
            bundle = "de.mitte.os.iphone"
            signatur = ["CODE_SIGNING_ALLOWED=NO"]

        subprocess.run(["xcodebuild", "-quiet", "-project", str(PROJEKT / "Mitte.xcodeproj"),
                        "-scheme", "Mitte", "-configuration", "Release", "-destination", "generic/platform=iOS",
                        "-archivePath", str(archiv), f"MITTE_APP_KENNUNG={bundle}",
                        "MITTE_NETZ=NEIN", f"MITTE_DIENST={TESTHOST}", *signatur, "archive"], check=True)
        pruefen(archiv, bundle)
        if not hochladen:
            return

        export = ordner / "ExportOptions.plist"
        export.write_bytes(plistlib.dumps({
            "method": "app-store-connect", "destination": "upload", "teamID": team,
            "signingStyle": "automatic", "testFlightInternalTestingOnly": True,
            "manageAppVersionAndBuildNumber": True,
        }))
        subprocess.run(["xcodebuild", "-exportArchive", "-archivePath", str(archiv),
                        "-exportOptionsPlist", str(export), "-exportPath", str(ordner / "Export"),
                        *apple], check=True)
        print("Upload abgeschlossen. In TestFlight die Verarbeitung und interne Testergruppe prüfen.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("aktion", choices=["pruefen", "hochladen"])
    try:
        starten(parser.parse_args().aktion == "hochladen")
    except subprocess.CalledProcessError as fehler:
        raise SystemExit(f"Xcode ist mit Code {fehler.returncode} abgebrochen.") from None
