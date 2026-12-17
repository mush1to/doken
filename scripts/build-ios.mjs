import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DERIVED_DATA_PATH = path.join(ROOT, 'ios', 'build');
const WORKSPACE_PATH = path.join(ROOT, 'ios', 'doken.xcworkspace');
const ARCHS = process.arch === 'arm64' ? 'arm64' : 'x86_64';
const XCODEBUILD_ARGS = [
  '-workspace',
  'ios/doken.xcworkspace',
  '-scheme',
  'doken',
  '-configuration',
  'Release',
  '-sdk',
  'iphonesimulator',
  '-destination',
  'generic/platform=iOS Simulator',
  '-derivedDataPath',
  DERIVED_DATA_PATH,
  'CODE_SIGNING_ALLOWED=NO',
  'ONLY_ACTIVE_ARCH=YES',
  `ARCHS=${ARCHS}`,
  'build',
];

function main() {
  if (process.platform !== 'darwin') {
    process.stderr.write('build:ios は macOS でしか実行できません。\n');
    process.exit(1);
  }

  if (!fs.existsSync(WORKSPACE_PATH)) {
    process.stderr.write(
      'ios/doken.xcworkspace が見つかりません。先に bundle install と bundle exec pod install --project-directory=ios を実行してください。\n',
    );
    process.exit(1);
  }

  const result = spawnSync('xcodebuild', XCODEBUILD_ARGS, {
    cwd: ROOT,
    stdio: 'inherit',
  });

  if (result.error !== undefined) {
    process.stderr.write(`${result.error.message}\n`);
    process.exit(1);
  }

  process.exit(result.status ?? 1);
}

main();
