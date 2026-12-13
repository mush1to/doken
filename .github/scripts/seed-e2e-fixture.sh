#!/usr/bin/env bash
set -euo pipefail

APK_PATH="${1:?apk path is required}"
PACKAGE=com.doken
DB_NAME=doken.db
RECORDING_ID=rec_e2e_seed
RECORDING_FILE=recordings/e2e-seed.mp4
WORK_DIR=$(mktemp -d)

write_env() {
  printf '%s=%s\n' "$1" "$2" >> "${GITHUB_ENV:-/dev/null}"
}

echo "::group::e2e: install APK"
adb install -r "$APK_PATH"
echo "::endgroup::"

echo "::group::e2e: grant notification permission"
adb shell pm grant "$PACKAGE" android.permission.POST_NOTIFICATIONS || true
echo "::endgroup::"

echo "::group::e2e: adb root"
adb root > /dev/null || true
adb wait-for-device
ADB_ID=$(adb shell id | tr -d '\r')
case "$ADB_ID" in
  *uid=0*) ADB_ROOT_OK=true ;;
  *) ADB_ROOT_OK=false ;;
esac
write_env ADB_ROOT_OK "$ADB_ROOT_OK"
echo "adb root available: $ADB_ROOT_OK"
echo "::endgroup::"

if [ "$ADB_ROOT_OK" != "true" ]; then
  echo "Skipped the fixture: adb root is unavailable on this emulator image."
  exit 2
fi

echo "::group::e2e: seed fixture"
adb shell am start -W -n "$PACKAGE/.MainActivity" > /dev/null

DB_PATH=""
for _ in $(seq 1 30); do
  DB_PATH=$(adb shell "find /data/data/$PACKAGE -name $DB_NAME -type f 2>/dev/null | head -n 1" | tr -d '\r')
  if [ -n "$DB_PATH" ]; then
    break
  fi
  sleep 2
done

if [ -z "$DB_PATH" ]; then
  echo "$DB_NAME was not created by the app." >&2
  exit 1
fi

adb shell am force-stop "$PACKAGE"

adb pull "$DB_PATH" "$WORK_DIR/$DB_NAME" > /dev/null
adb pull "$DB_PATH-wal" "$WORK_DIR/$DB_NAME-wal" > /dev/null 2>&1 || true
adb pull "$DB_PATH-shm" "$WORK_DIR/$DB_NAME-shm" > /dev/null 2>&1 || true

DAY_ID=$(adb shell date +%F | tr -d '\r')
HOUR=$(adb shell date +%H | tr -d '\r')
NOW_SECONDS=$(adb shell date +%s | tr -d '\r')

python3 - "$WORK_DIR/$DB_NAME" "$DAY_ID" "$HOUR" "$NOW_SECONDS" "$RECORDING_ID" "$RECORDING_FILE" <<'PY'
import sqlite3
import sys

path, day_id, hour, now_seconds, recording_id, recording_file = sys.argv[1:7]
now_ms = int(now_seconds) * 1000

connection = sqlite3.connect(path)
connection.execute('PRAGMA foreign_keys = ON')
connection.execute('INSERT OR IGNORE INTO days (id, created_at) VALUES (?, ?)', (day_id, now_ms))
connection.execute(
    'INSERT OR REPLACE INTO recordings '
    '(id, day_id, started_at, hour, duration_ms, comment, file_name, is_muted, created_at, updated_at) '
    'VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
    (recording_id, day_id, now_ms, int(hour), 3000, '', recording_file, 0, now_ms, now_ms),
)
connection.commit()

count = connection.execute(
    'SELECT COUNT(*) FROM recordings WHERE id = ?', (recording_id,)
).fetchone()[0]
connection.close()

if count != 1:
    raise SystemExit('The seeded recording row was not written.')

print(f'Seeded {day_id} with 1 recording.')
PY

adb push "$WORK_DIR/$DB_NAME" "$DB_PATH" > /dev/null
adb shell "rm -f $DB_PATH-wal $DB_PATH-shm"
OWNER=$(adb shell "ls -nd /data/data/$PACKAGE" | awk '{ print $3 ":" $4 }' | tr -d '\r')
adb shell "chown $OWNER $DB_PATH && chmod 660 $DB_PATH"
adb shell "restorecon $DB_PATH" > /dev/null 2>&1 || true
adb shell "ls -lZ $DB_PATH" 2>/dev/null | tr -d '\r' || true
adb shell am force-stop "$PACKAGE" || true
adb shell sync || true
echo "::endgroup::"
