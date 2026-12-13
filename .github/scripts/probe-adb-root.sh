#!/usr/bin/env bash
set -uo pipefail

STATUS=0
ADB_ROOT_OK=false

echo "::group::e2e: adb root"
adb root || true

if bash .github/scripts/wait-for-adb-device.sh; then
  ADB_ID=$(adb shell id | tr -d '\r')
  case "$ADB_ID" in
    *uid=0*) ADB_ROOT_OK=true ;;
    *) STATUS=2 ;;
  esac
else
  STATUS=1
fi

printf 'ADB_ROOT_OK=%s\n' "$ADB_ROOT_OK" >> "${GITHUB_ENV:-/dev/null}"
echo "adb root available: $ADB_ROOT_OK"
echo "::endgroup::"

exit "$STATUS"
