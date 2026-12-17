#!/usr/bin/env python3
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
