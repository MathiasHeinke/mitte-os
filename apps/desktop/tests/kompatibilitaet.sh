#!/bin/bash
set -euo pipefail

# Alle Prüfungen treffen einen eigenen lokalen Dienst mit flüchtigen Testkonten.
cd "$(dirname "$0")/.."
ordner="$(mktemp -d /tmp/mitte-mac.XXXXXX)"
export MITTE_TEST_PORT=55892 MITTE_TEST_SOCKET="$ordner" PGDATA="$ordner/datenbank"
initdb -A trust --encoding=UTF8 --locale=C >"$ordner/einrichtung"
pg_ctl -l "$ordner/datenbank.log" -o "-h '' -k $MITTE_TEST_SOCKET -p $MITTE_TEST_PORT" start
aufraeumen() {
  pg_ctl -m fast stop
  rm -rf "$ordner"
}
trap aufraeumen EXIT
npm test
npm run test:app
node tests/passkey.cjs

# Jeweils die damalige App und deren Electron-Version mit dem neuen Web und Dienst.
while IFS= read -r marke; do
  [[ "$marke" =~ ^mac-v[0-9]+\.[0-9]+\.[0-9]+(\.[0-9]+)?$ ]] || continue
  echo "Prüfe $marke"
  ziel="$ordner/$marke"
  mkdir "$ziel"
  git -C ../.. archive "$marke:apps/desktop" | tar -xf - -C "$ziel"
  (
    cd "$ziel"
    npm ci --ignore-scripts
    ./node_modules/.bin/install-electron
  )
  MITTE_TEST_APP="$ziel" npm run test:app
done < <(git tag --list 'mac-v*')
