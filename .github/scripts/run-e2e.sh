#!/usr/bin/env bash
set -uo pipefail

MODE="${1:?mode is required}"
ARTIFACT_DIR=e2e-artifacts
DEVICE_OFFLINE_PATTERN='UNAVAILABLE|device offline|device not found'
SEED_STATUS=0
FLOW_STATUS=0
APK_PATH=$(find artifacts -maxdepth 1 -type f -name '*.apk' -print -quit)

if [ -z "$APK_PATH" ]; then
  echo "No APK was found under artifacts/." >&2
  exit 1
fi

mkdir -p "$ARTIFACT_DIR/debug"

log_device() {
  echo "adb devices: $(adb devices | awk 'NR > 1 && NF > 0 { printf "%s=%s ", $1, $2 }')"
}

run_maestro() {
  key=$1
  flow=$2
  LOG_PATH="$ARTIFACT_DIR/maestro-$key.log"
  maestro test "$flow" \
    --no-ansi \
    --format JUNIT \
    --output "$ARTIFACT_DIR/$key.xml" \
    --debug-output "$ARTIFACT_DIR/debug/$key" \
    --flatten-debug-output > "$LOG_PATH" 2>&1
  status=$?
  cat "$LOG_PATH"
  return "$status"
}

run_flow() {
  key=$1
  flow=$2
  mkdir -p "$ARTIFACT_DIR/debug/$key"
  echo "::group::e2e: run $key flow"
  log_device
  run_maestro "$key" "$flow"
  status=$?
  if [ "$status" -ne 0 ]; then
    if grep -qE "$DEVICE_OFFLINE_PATTERN" "$ARTIFACT_DIR/maestro-$key.log"; then
      echo "retrying $key after device offline"
      if bash .github/scripts/wait-for-adb-device.sh; then
        log_device
        run_maestro "$key" "$flow"
        status=$?
        if [ "$status" -eq 0 ]; then
          echo "$key flow passed after the device reconnect"
        else
          echo "$key flow failed after the retry"
        fi
      else
        echo "device did not come back; skipped the retry of $key"
      fi
    else
      echo "$key flow failed without a device disconnect"
    fi
  fi
  echo "::endgroup::"
  if [ "$status" -ne 0 ] && [ "$FLOW_STATUS" -eq 0 ]; then
    FLOW_STATUS=$status
  fi
}

case "$MODE" in
  launch-settings)
    bash .github/scripts/seed-e2e-fixture.sh "$APK_PATH" install
    SEED_STATUS=$?
    run_flow launch .maestro/launch.yaml
    run_flow settings .maestro/settings.yaml
    PROBE_STATUS=0
    bash .github/scripts/probe-adb-root.sh || PROBE_STATUS=$?
    echo "adb root probe status: $PROBE_STATUS"
    ;;
  export)
    bash .github/scripts/seed-e2e-fixture.sh "$APK_PATH" fixture
    SEED_STATUS=$?
    if [ "$SEED_STATUS" -eq 0 ]; then
      run_flow export .maestro/export.yaml
    else
      echo "Skipped the export flow: the fixture was not created (seed status $SEED_STATUS)."
    fi
    ;;
  *)
    echo "Unknown mode: $MODE" >&2
    exit 1
    ;;
esac

echo "::group::e2e: collect logcat"
adb logcat -d > "$ARTIFACT_DIR/logcat-$MODE.txt" 2>/dev/null
echo "::endgroup::"

if [ "$SEED_STATUS" -ne 0 ] && [ "$SEED_STATUS" -ne 2 ]; then
  exit "$SEED_STATUS"
fi

exit "$FLOW_STATUS"
