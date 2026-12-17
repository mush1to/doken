#!/usr/bin/env bash
set -uo pipefail

STATUS=0
ADB_ROOT_OK=false

echo "::group::e2e: adb root"
adb root || true

if bash .github/scripts/wait-for-adb-device.sh; then
  ADB_ID=$(adb shell id 2>/dev/null | tr -d '\r')
  ID_STATUS=$?
  if [ "$ID_STATUS" -ne 0 ] || [ -z "$ADB_ID" ]; then
    STATUS=1
    echo "adb shell id returned nothing (status $ID_STATUS) right after the root restart." >&2
  else
    case "$ADB_ID" in
      *uid=0*) ADB_ROOT_OK=true ;;
      *) STATUS=2 ;;
    esac
  fi
else
  STATUS=1
fi

if ! printf 'ADB_ROOT_OK=%s\n' "$ADB_ROOT_OK" >> "${GITHUB_ENV:-/dev/null}"; then
  echo "Could not write ADB_ROOT_OK to GITHUB_ENV." >&2
  exit 1
fi

echo "adb root available: $ADB_ROOT_OK"
echo "::endgroup::"

exit "$STATUS"
