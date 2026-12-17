import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const ANDROID_DIR = path.join(ROOT, 'android');
const DEBUG_KEYSTORE_PATH = path.join(ANDROID_DIR, 'app', 'debug.keystore');
const DEFAULT_ARCHITECTURES = 'arm64-v8a';
const ARCHITECTURES_PATTERN = /^[A-Za-z0-9_-]+(?:,[A-Za-z0-9_-]+)*$/;
const PROPERTY_LINE_PATTERN = /^([^\s=:]+)(?:\s*[=:]\s*|\s+)(.*)$/;
const SIGNING_KEYS = [
  'DOKEN_UPLOAD_STORE_FILE',
  'DOKEN_UPLOAD_STORE_PASSWORD',
  'DOKEN_UPLOAD_KEY_ALIAS',
  'DOKEN_UPLOAD_KEY_PASSWORD',
];

function readProperties(filePath) {
  const properties = new Map();

  if (!fs.existsSync(filePath)) {
    return properties;
  }

  for (const rawLine of fs.readFileSync(filePath, 'utf8').split(/\r?\n/)) {
    const line = rawLine.trim();

    if (line.length === 0 || line.startsWith('#') || line.startsWith('!')) {
      continue;
    }

    const match = line.match(PROPERTY_LINE_PATTERN);

    if (match !== null) {
      properties.set(match[1], match[2].trim());
    }
  }

  return properties;
}

function main() {
  const archArgument = process.argv[2] ?? '';
  const architectures = archArgument.length > 0 ? archArgument : DEFAULT_ARCHITECTURES;

  if (!ARCHITECTURES_PATTERN.test(architectures)) {
    process.stderr.write(
      `build:android のアーキテクチャ指定が不正です: ${architectures}\nカンマ区切りの ABI 名（例: arm64-v8a,armeabi-v7a,x86,x86_64）を指定してください。\n`,
    );
    process.exit(1);
  }

  const gradleUserHome = process.env.GRADLE_USER_HOME ?? path.join(os.homedir(), '.gradle');
  const propertySources = [
    readProperties(path.join(gradleUserHome, 'gradle.properties')),
    readProperties(path.join(ANDROID_DIR, 'gradle.properties')),
  ];
  const signingConfigured = SIGNING_KEYS.some(
    (key) =>
      (process.env[key] ?? '').trim().length > 0 ||
      propertySources.some((properties) => (properties.get(key) ?? '').length > 0),
  );
  const childEnv = { ...process.env };

  if (!signingConfigured) {
    childEnv.DOKEN_UPLOAD_STORE_FILE = DEBUG_KEYSTORE_PATH;
    childEnv.DOKEN_UPLOAD_STORE_PASSWORD = 'android';
    childEnv.DOKEN_UPLOAD_KEY_ALIAS = 'androiddebugkey';
    childEnv.DOKEN_UPLOAD_KEY_PASSWORD = 'android';
  }

  const gradleArgs = ['assembleRelease', `-PreactNativeArchitectures=${architectures}`];
  const isWindows = process.platform === 'win32';
  const result = spawnSync(
    isWindows ? 'cmd.exe' : path.join(ANDROID_DIR, 'gradlew'),
    isWindows ? ['/d', '/c', 'gradlew.bat', ...gradleArgs] : gradleArgs,
    {
      cwd: ANDROID_DIR,
      env: childEnv,
      stdio: 'inherit',
    },
  );

  if (result.error !== undefined) {
    process.stderr.write(`${result.error.message}\n`);
    process.exit(1);
  }

  process.exit(result.status ?? 1);
}

main();
