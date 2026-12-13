#!/usr/bin/env bash
set -uo pipefail

ARTIFACT_DIR=e2e-artifacts
BUNDLE_ID=com.doken
BOOT_TIMEOUT_SECONDS="${BOOT_TIMEOUT_SECONDS:-240}"
UDID=""
FLOW_STATUS=0
SEED_STATUS=0
SETUP_STATUS=0
APP_ZIP=$(find artifacts -maxdepth 1 -type f -name '*.zip' -print -quit)

mkdir -p "$ARTIFACT_DIR/debug"

if [ -z "$APP_ZIP" ]; then
  echo "No simulator app archive was found under artifacts/." >&2
  exit 1
fi

collect_logs() {
  echo "::group::e2e-ios: collect simulator log"
  if [ -n "$UDID" ]; then
    xcrun simctl spawn "$UDID" log show --last 10m --predicate 'process == "doken"' > "$ARTIFACT_DIR/log-simulator.txt" 2>/dev/null || true
  fi
  echo "::endgroup::"
}

finish() {
  collect_logs
  if [ "$SETUP_STATUS" -ne 0 ]; then
    exit "$SETUP_STATUS"
  fi
  if [ "$SEED_STATUS" -ne 0 ]; then
    exit "$SEED_STATUS"
  fi
  exit "$FLOW_STATUS"
}

echo "::group::e2e-ios: resolve simulator"
UDID=$(xcrun simctl list -j devices available | python3 -c '
import json
import re
import sys

devices = json.load(sys.stdin)["devices"]


def runtime_version(runtime):
    match = re.search(r"iOS-(\d+)(?:-(\d+))?", runtime)
    if match is None:
        return (0, 0)
    return (int(match.group(1)), int(match.group(2) or 0))


runtimes = [r for r in devices if "iOS" in r]
runtimes.sort(key=runtime_version, reverse=True)
for runtime in runtimes:
    for device in devices[runtime]:
        if device.get("isAvailable") and device["name"].startswith("iPhone"):
            print(device["udid"])
            sys.exit(0)
sys.exit(1)
' 2> "$ARTIFACT_DIR/device-list.txt")

if [ -z "$UDID" ]; then
  echo "No available iPhone simulator was found." >&2
  SETUP_STATUS=1
  finish
fi

DEVICE_NAME=$(xcrun simctl list -j devices | python3 -c '
import json
import sys

target = sys.argv[1]
devices = json.load(sys.stdin)["devices"]
for runtime, items in devices.items():
    for device in items:
        if device["udid"] == target:
            print(device["name"] + " (" + runtime + ")")
            sys.exit(0)
' "$UDID" 2>/dev/null)
echo "simulator=${DEVICE_NAME:-unknown} udid=$UDID"
echo "::endgroup::"

echo "::group::e2e-ios: boot simulator"
xcrun simctl boot "$UDID" 2> "$ARTIFACT_DIR/boot-error.txt"
BOOT_STATUS=$?
echo "boot status: $BOOT_STATUS"

BOOT_DEADLINE=$(( $(date +%s) + BOOT_TIMEOUT_SECONDS ))
BOOTED=false
while [ "$(date +%s)" -lt "$BOOT_DEADLINE" ]; do
  STATE=$(xcrun simctl list -j devices | python3 -c '
import json
import sys

target = sys.argv[1]
devices = json.load(sys.stdin)["devices"]
for items in devices.values():
    for device in items:
        if device["udid"] == target:
            print(device.get("state", ""))
            sys.exit(0)
print("")
' "$UDID" 2>/dev/null)
  if [ "$STATE" = "Booted" ]; then
    BOOTED=true
    break
  fi
  sleep 3
done

if [ "$BOOTED" != "true" ]; then
  echo "The simulator did not boot within ${BOOT_TIMEOUT_SECONDS}s." >&2
  SETUP_STATUS=1
  echo "::endgroup::"
  finish
fi

xcrun simctl bootstatus "$UDID" -b > /dev/null 2>&1 || true
echo "::endgroup::"

echo "::group::e2e-ios: install app"
mkdir -p "$ARTIFACT_DIR/app"
unzip -q -o "$APP_ZIP" -d "$ARTIFACT_DIR/app"
APP_PATH="$ARTIFACT_DIR/app/doken.app"
if [ ! -d "$APP_PATH" ]; then
  echo "doken.app was not found in the archive." >&2
  SETUP_STATUS=1
  echo "::endgroup::"
  finish
fi

xcrun simctl install "$UDID" "$APP_PATH" 2> "$ARTIFACT_DIR/install-error.txt"
INSTALL_STATUS=$?
if [ "$INSTALL_STATUS" -ne 0 ]; then
  echo "The simulator app could not be installed (status $INSTALL_STATUS)." >&2
  SETUP_STATUS=$INSTALL_STATUS
  echo "::endgroup::"
  finish
fi
echo "::endgroup::"

echo "::group::e2e-ios: seed fixture"
xcrun simctl launch "$UDID" "$BUNDLE_ID" > /dev/null 2> "$ARTIFACT_DIR/launch-error.txt"
LAUNCH_STATUS=$?
echo "launch status: $LAUNCH_STATUS"

if [ "$LAUNCH_STATUS" -ne 0 ]; then
  echo "The app could not be launched on the simulator (status $LAUNCH_STATUS)." >&2
  SEED_STATUS=1
fi

DB_PATH=""
for _ in $(seq 1 30); do
  CONTAINER=$(xcrun simctl get_app_container "$UDID" "$BUNDLE_ID" data 2>/dev/null || true)
  if [ -n "$CONTAINER" ]; then
    DB_PATH=$(find "$CONTAINER" -name doken.db -type f -print -quit 2>/dev/null || true)
  fi
  if [ -n "$DB_PATH" ]; then
    break
  fi
  sleep 1
done

xcrun simctl terminate "$UDID" "$BUNDLE_ID" > /dev/null 2>> "$ARTIFACT_DIR/launch-error.txt"
TERMINATE_STATUS=$?
echo "terminate status: $TERMINATE_STATUS"

DAY_ID=$(date +%F)
HOUR=$(date +%H)
NOW_SECONDS=$(date +%s)

if [ -z "$DB_PATH" ]; then
  echo "doken.db was not created by the app."
  SEED_STATUS=1
elif [ "$SEED_STATUS" -eq 0 ]; then
  python3 .github/scripts/insert-e2e-recording.py "$DB_PATH" "$DAY_ID" "$HOUR" "$NOW_SECONDS" rec_e2e_seed recordings/e2e-seed.mp4
  SEED_STATUS=$?
fi

printf 'install=%s\nlaunch=%s\nterminate=%s\nseed=%s\n' "$INSTALL_STATUS" "$LAUNCH_STATUS" "$TERMINATE_STATUS" "$SEED_STATUS" > "$ARTIFACT_DIR/ios-status.txt"
echo "::endgroup::"

run_flow() {
  key=$1
  flow=$2
  mkdir -p "$ARTIFACT_DIR/debug/$key"
  echo "::group::e2e-ios: run $key flow"
  maestro test "$flow" \
    --udid "$UDID" \
    --no-ansi \
    --format JUNIT \
    --output "$ARTIFACT_DIR/$key.xml" \
    --debug-output "$ARTIFACT_DIR/debug/$key" \
    --flatten-debug-output
  status=$?
  echo "::endgroup::"
  if [ "$status" -ne 0 ] && [ "$FLOW_STATUS" -eq 0 ]; then
    FLOW_STATUS=$status
  fi
}

run_flow launch .maestro-ios/launch.yaml
run_flow settings .maestro-ios/settings.yaml

if [ "$SEED_STATUS" -eq 0 ]; then
  run_flow export .maestro-ios/export.yaml
else
  echo "Skipped the export flow: the fixture was not created (seed status $SEED_STATUS)."
fi

finish
