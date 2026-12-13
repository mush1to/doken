#!/usr/bin/env bash
set -uo pipefail

TIMEOUT_SECONDS="${ADB_WAIT_TIMEOUT_SECONDS:-120}"
INTERVAL_SECONDS="${ADB_WAIT_INTERVAL_SECONDS:-3}"
DEADLINE=$(( $(date +%s) + TIMEOUT_SECONDS ))

first_serial() {
  adb devices | awk 'NR > 1 && NF > 0 { print $1; exit }'
}

device_state() {
  adb devices | awk -v serial="$1" 'NR > 1 && $1 == serial { print $2; exit }'
}

waited=0
while true; do
  SERIAL=$(first_serial)
  if [ -n "$SERIAL" ]; then
    STATE=$(device_state "$SERIAL")
  else
    STATE=""
  fi
  if [ "${STATE:-}" = "device" ]; then
    BOOT=$(adb shell getprop sys.boot_completed 2>/dev/null | tr -d '\r')
    if [ "$BOOT" = "1" ]; then
      echo "waited $waited times for device (state=device, sys.boot_completed=1)"
      exit 0
    fi
    echo "waited $waited times for device (state=device, sys.boot_completed=${BOOT:-unknown})"
  else
    echo "waited $waited times for device (state=${STATE:-none})"
  fi
  if [ "$(date +%s)" -ge "$DEADLINE" ]; then
    echo "device did not come back within ${TIMEOUT_SECONDS}s (serial=${SERIAL:-none}, state=${STATE:-none})" >&2
    adb devices >&2 || true
    exit 1
  fi
  waited=$((waited + 1))
  sleep "$INTERVAL_SECONDS"
done
