#!/usr/bin/env bash
set -uo pipefail

ARTIFACT_DIR=e2e-artifacts
BUNDLE_ID=com.doken
FLOW_STATUS=0
SEED_STATUS=0
APP_ZIP=$(find artifacts -maxdepth 1 -type f -name '*.zip' -print -quit)

if [ -z "$APP_ZIP" ]; then
  echo "No simulator app archive was found under artifacts/." >&2
  exit 1
fi

mkdir -p "$ARTIFACT_DIR/debug"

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
')

if [ -z "$UDID" ]; then
  echo "No available iPhone simulator was found." >&2
  exit 1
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
' "$UDID")
echo "simulator=${DEVICE_NAME:-unknown} udid=$UDID"
echo "::endgroup::"

echo "::group::e2e-ios: boot simulator"
xcrun simctl boot "$UDID" > /dev/null 2>&1 || true
xcrun simctl bootstatus "$UDID" -b
echo "::endgroup::"

echo "::group::e2e-ios: install app"
mkdir -p "$ARTIFACT_DIR/app"
unzip -q -o "$APP_ZIP" -d "$ARTIFACT_DIR/app"
APP_PATH="$ARTIFACT_DIR/app/doken.app"
if [ ! -d "$APP_PATH" ]; then
  echo "doken.app was not found in the archive." >&2
  exit 1
fi
xcrun simctl install "$UDID" "$APP_PATH"
echo "::endgroup::"

echo "::group::e2e-ios: seed fixture"
xcrun simctl launch "$UDID" "$BUNDLE_ID" > /dev/null 2>&1 || true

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

xcrun simctl terminate "$UDID" "$BUNDLE_ID" > /dev/null 2>&1 || true

DAY_ID=$(date +%F)
HOUR=$(date +%H)
NOW_SECONDS=$(date +%s)

if [ -z "$DB_PATH" ]; then
  echo "doken.db was not created by the app."
  SEED_STATUS=1
else
  python3 - "$DB_PATH" "$DAY_ID" "$HOUR" "$NOW_SECONDS" <<'PY'
import sqlite3
import sys

path, day_id, hour, now_seconds = sys.argv[1:5]
now_ms = int(now_seconds) * 1000

connection = sqlite3.connect(path)
connection.execute('PRAGMA foreign_keys = ON')
connection.execute('INSERT OR IGNORE INTO days (id, created_at) VALUES (?, ?)', (day_id, now_ms))
connection.execute(
    'INSERT OR REPLACE INTO recordings '
    '(id, day_id, started_at, hour, duration_ms, comment, file_name, is_muted, created_at, updated_at) '
    'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    ('rec_e2e_seed', day_id, now_ms, int(hour), 3000, '', 'recordings/e2e-seed.mp4', 0, now_ms, now_ms),
)
connection.commit()

count = connection.execute(
    'SELECT COUNT(*) FROM recordings WHERE id = ?', ('rec_e2e_seed',)
).fetchone()[0]
connection.close()

if count != 1:
    raise SystemExit('The seeded recording row was not written.')

print(f'Seeded {day_id} with 1 recording.')
PY
  SEED_STATUS=$?
fi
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

echo "::group::e2e-ios: collect simulator log"
xcrun simctl spawn "$UDID" log show --last 10m --predicate 'process == "doken"' > "$ARTIFACT_DIR/log-simulator.txt" 2>/dev/null || true
echo "::endgroup::"

if [ "$SEED_STATUS" -ne 0 ]; then
  exit "$SEED_STATUS"
fi

exit "$FLOW_STATUS"
