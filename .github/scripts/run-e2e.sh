#!/usr/bin/env bash
set -uo pipefail

MODE="${1:?mode is required}"
ARTIFACT_DIR=e2e-artifacts
SEED_STATUS=0
FLOW_STATUS=0
APK_PATH=$(find artifacts -maxdepth 1 -type f -name '*.apk' -print -quit)

if [ -z "$APK_PATH" ]; then
  echo "No APK was found under artifacts/." >&2
  exit 1
fi

mkdir -p "$ARTIFACT_DIR/debug"

run_flow() {
  key=$1
  flow=$2
  mkdir -p "$ARTIFACT_DIR/debug/$key"
  echo "::group::e2e: run $key flow"
  maestro test "$flow" \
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

echo "::group::e2e: seed fixture"
bash .github/scripts/seed-e2e-fixture.sh "$APK_PATH"
SEED_STATUS=$?
echo "::endgroup::"

case "$MODE" in
  launch-settings)
    run_flow launch .maestro/launch.yaml
    run_flow settings .maestro/settings.yaml
    ;;
  export)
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
