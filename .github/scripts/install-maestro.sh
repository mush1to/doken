#!/usr/bin/env bash
set -euo pipefail

VERSION="${MAESTRO_VERSION:?MAESTRO_VERSION is required}"
SHA256="${MAESTRO_SHA256:?MAESTRO_SHA256 is required}"
TEMP_DIR="${RUNNER_TEMP:-/tmp}"
ZIP_PATH="$TEMP_DIR/maestro.zip"
DEST_DIR="$TEMP_DIR/maestro-cli"

curl -fsSL -o "$ZIP_PATH" "https://github.com/mobile-dev-inc/maestro/releases/download/$VERSION/maestro.zip"

if command -v sha256sum > /dev/null 2>&1; then
  echo "$SHA256  $ZIP_PATH" | sha256sum -c -
else
  ACTUAL=$(shasum -a 256 "$ZIP_PATH" | awk '{ print $1 }')
  if [ "$ACTUAL" != "$SHA256" ]; then
    echo "Maestro archive checksum mismatch: $ACTUAL" >&2
    exit 1
  fi
fi

unzip -q -o "$ZIP_PATH" -d "$DEST_DIR"
echo "$DEST_DIR/maestro/bin" >> "${GITHUB_PATH:-/dev/null}"
echo "MAESTRO_CLI_NO_ANALYTICS=1" >> "${GITHUB_ENV:-/dev/null}"
