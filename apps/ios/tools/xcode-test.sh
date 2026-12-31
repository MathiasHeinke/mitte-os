#!/bin/bash
# Otherwise GitHub only shows the generic error code 65 for xcodebuild.
set -euo pipefail

log=$(mktemp)
xcodebuild -project apps/ios/Mitte.xcodeproj -scheme Mitte \
  -destination "platform=iOS Simulator,id=${IPHONE_ID:?}" \
  -parallel-testing-enabled NO -configuration Debug \
  MITTE_NETWORK=NO "$1" 2>&1 | tee "$log" || {
  status=$?
  python3 - "$log" <<'PY'
import re
import sys
from pathlib import Path

lines = Path(sys.argv[1]).read_text(errors="replace").splitlines()
failures = dict.fromkeys(line.strip() for line in lines if re.search(r"error:|failed \(|Failure:|Testing failed:|timed out|XCTAssert", line, re.I))
if not failures:
    failures = lines[-8:]
for message in list(failures)[:9]:
    print("::error title=Xcode::" + message[:1000].replace("%", "%25"))
PY
  exit "$status"
}
