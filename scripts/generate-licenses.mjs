import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const NODE_MODULES = path.join(ROOT, 'node_modules');
const REACT_NATIVE_DIR = path.join(NODE_MODULES, 'react-native');
const OUTPUT_PATH = path.join(ROOT, 'src', 'features', 'licenses', 'thirdPartyLicensesData.json');
const APACHE_LICENSE_PATH = path.join(
  ROOT,
  'src',
  'features',
  'licenses',
  'spdx',
  'Apache-2.0.txt',
);
const UPSTREAM_SOURCES_PATH = path.join(
  ROOT,
  'src',
  'features',
  'licenses',
  'upstreamLicenses.json',
);
const RAW_GITHUB_ORIGIN = 'https://raw.githubusercontent.com';
const GRADLE_CACHE = path.join(
  process.env.GRADLE_USER_HOME ?? path.join(os.homedir(), '.gradle'),
  'caches',
  'modules-2',
  'files-2.1',
);
const ANDROID_RUNTIME_CONFIGURATION = 'releaseRuntimeClasspath';
const BUNDLE_PLATFORMS = ['android', 'ios'];
const ALLOW_MISSING = process.argv.includes('--allow-missing');

const LICENSE_FILE_PATTERN = /^(licen[cs]e|copying)([-._].*)?$/i;
const NOTICE_FILE_PATTERN = /^notice([-._].*)?$/i;
const EMBEDDED_LICENSE_PATTERN = /(^|\/)(licen[cs]e|copying|notice)(\.[a-z]+)?$/i;
const APACHE_TEXT_HEAD = /^\s*Apache License\s+Version 2\.0, January 2004/;

const LICENSE_TYPES = [
  {
    id: 'BSL-1.0',
    declared: /boost|bsl/i,
    signature: 'Boost Software License',
  },
  {
    id: 'Apache-2.0',
    declared: /apache/i,
    signature: 'Apache License',
  },
  {
    id: 'MIT',
    declared: /^mit\b|\bmit license\b/i,
    signature: 'Permission is hereby granted',
    classifier: 'Permission is hereby granted, free of charge',
  },
  {
    id: 'ISC',
    declared: /^isc\b/i,
    signature: 'Permission to use, copy, modify, and/or distribute',
  },
  {
    id: 'BSD',
    declared: /bsd/i,
    signature: 'Redistribution and use in source and binary forms',
  },
];
const BSD_THIRD_CLAUSE = /neither the names? of|nor the names of/i;
const BSD_CLAUSE_WINDOW = 1600;

const MAVEN_TEXT_READERS = {
  npm: ({ npmEntries, key, version }) =>
    npmEntries.find((entry) => entry.name === key && entry.version === version)?.text ?? null,
};

const MAVEN_TEXT_SOURCES = {
  'com.facebook.react:react-android': { read: 'npm', key: 'react-native' },
};

const REACT_NATIVE_HELPERS = path.join(REACT_NATIVE_DIR, 'scripts', 'cocoapods', 'helpers.rb');
const THIRD_PARTY_PODSPECS = path.join(REACT_NATIVE_DIR, 'third-party-podspecs');
const HERMES_ENGINE_DIR = path.join(REACT_NATIVE_DIR, 'sdks', 'hermes-engine');

const POD_READERS = {
  podspec: (pod) => {
    const podspec = readPodspec(
      pod.podspec === undefined ? null : path.join(THIRD_PARTY_PODSPECS, pod.podspec),
    );
    const helper =
      pod.helper === undefined ? { version: null, git: null } : readHelperConfig(pod.helper);

    return {
      version: podspec.version ?? helper.version,
      license: podspec.license,
      repository: normalizeRepositoryUrl(helper.git) ?? normalizeRepositoryUrl(podspec.homepage),
    };
  },
  dependency: (pod) => ({
    version: readRubyValue(
      readText(path.join(ROOT, pod.owner)),
      new RegExp('dependency\\s+[\'"]' + pod.name + '[\'"]\\s*,\\s*[\'"]([^\'"]+)[\'"]'),
    ),
    license: null,
    repository: null,
  }),
  hermes: () => readHermesPod(),
};

const IOS_PODS = [
  { name: 'boost', read: 'podspec', podspec: 'boost.podspec', helper: 'boost' },
  {
    name: 'DoubleConversion',
    read: 'podspec',
    podspec: 'DoubleConversion.podspec',
    helper: 'double_conversion',
  },
  { name: 'fast_float', read: 'podspec', podspec: 'fast_float.podspec', helper: 'fast_float' },
  { name: 'fmt', read: 'podspec', podspec: 'fmt.podspec', helper: 'fmt' },
  { name: 'glog', read: 'podspec', podspec: 'glog.podspec', helper: 'glog' },
  { name: 'RCT-Folly', read: 'podspec', podspec: 'RCT-Folly.podspec', helper: 'folly' },
  { name: 'SocketRocket', read: 'podspec', helper: 'socket_rocket' },
  { name: 'hermes-engine', read: 'hermes' },
  {
    name: 'MMKVCore',
    read: 'dependency',
    owner: 'node_modules/react-native-mmkv/NitroMmkv.podspec',
  },
];

function compareStrings(left, right) {
  if (left === right) {
    return 0;
  }

  return left < right ? -1 : 1;
}

function toSortKey(name) {
  return name.replace(/^@/, '').toLowerCase();
}

function readText(filePath) {
  return fs.readFileSync(filePath, 'utf8');
}

function readJson(filePath) {
  return JSON.parse(readText(filePath));
}

function normalizeNewlines(text) {
  return text.replace(/\r\n?/g, '\n').trim();
}

function normalizeRepositoryUrl(value) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    return null;
  }

  let url = value.trim();

  if (/^(github:)?[\w.-]+\/[\w.-]+$/.test(url)) {
    url = 'https://github.com/' + url.replace(/^github:/, '');
  }

  url = url
    .replace(/^scm:git:/, '')
    .replace(/^git\+/, '')
    .replace(/^git@github\.com:/, 'https://github.com/')
    .replace(/^ssh:\/\/git@github\.com\//, 'https://github.com/')
    .replace(/^git:\/\//, 'https://')
    .replace(/^http:\/\//, 'https://')
    .replace(/\.git$/, '')
    .replace(/\/$/, '');

  return url;
}

function listCopyrightLines(text) {
  const lines = text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => /^(copyright\b|©|\(c\)\s*\d)/i.test(line))
    .filter((line) => !/\[yyyy\]|\{yyyy\}|\[name of copyright owner\]/i.test(line))
    .filter((line) => !/^copyright (owner|notice|holder|statement|license|and)/i.test(line))
    .filter((line) => !/^copyright license\b/i.test(line));

  return [...new Set(lines)];
}

function findRequiredSignatures(licenseType) {
  if (licenseType === null) {
    return [];
  }

  return LICENSE_TYPES.filter((entry) => entry.declared.test(licenseType)).map(
    (entry) => entry.signature,
  );
}

function listMissingSignatures(licenseIds, text) {
  return licenseIds
    .flatMap((type) => findRequiredSignatures(type))
    .filter((signature) => !text.includes(signature));
}

function toSpdxId(type) {
  const trimmed = type.trim();

  if (/apache/i.test(trimmed) && /2/.test(trimmed)) {
    return 'Apache-2.0';
  }

  if (/^mit( license)?$/i.test(trimmed)) {
    return 'MIT';
  }

  if (/^isc( license)?$/i.test(trimmed)) {
    return 'ISC';
  }

  if (/^bsd-[23]-clause$/i.test(trimmed)) {
    return 'BSD-' + trimmed.charAt(4) + '-Clause';
  }

  if (/^boost software license/i.test(trimmed)) {
    return 'BSL-1.0';
  }

  return trimmed;
}

function splitLicenseExpression(expression) {
  if (expression === null) {
    return [];
  }

  return expression
    .replace(/[()]/g, '')
    .split(/\s+(?:OR|AND)\s+/)
    .filter((part) => part.trim().length > 0)
    .map(toSpdxId);
}

function readSharedApacheText() {
  return normalizeNewlines(readText(APACHE_LICENSE_PATH));
}

function isPlainApacheText(text) {
  return (
    APACHE_TEXT_HEAD.test(text) &&
    LICENSE_TYPES.filter((entry) => entry.id !== 'Apache-2.0').every(
      (entry) => !text.includes(entry.signature),
    )
  );
}

function resolveLocalText(ownText, licenseIds) {
  const declaresOnlyApache = licenseIds.length > 0 && licenseIds.every((id) => id === 'Apache-2.0');

  if (ownText === null) {
    return declaresOnlyApache ? readSharedApacheText() : null;
  }

  return licenseIds.includes('Apache-2.0') && isPlainApacheText(ownText)
    ? readSharedApacheText()
    : ownText;
}

function readStatedLicense(text) {
  const stated = text.match(/licensed under the (BSD [23]-Clause|MIT|Apache) License/i);

  if (stated === null) {
    return null;
  }

  return toSpdxId(stated[1].replace(/^BSD ([23])-Clause$/i, 'BSD-$1-Clause'));
}

function classifyLicenseText(text) {
  const stated = readStatedLicense(text);

  if (stated !== null) {
    return stated;
  }

  const found = LICENSE_TYPES.map((entry) => ({
    ...entry,
    index: text.indexOf(entry.classifier ?? entry.signature),
  }))
    .filter((entry) => entry.index >= 0)
    .toSorted((left, right) => left.index - right.index)[0];

  if (found === undefined) {
    return null;
  }

  if (found.id !== 'BSD') {
    return found.id;
  }

  const clauses = text.slice(found.index, found.index + BSD_CLAUSE_WINDOW);

  return BSD_THIRD_CLAUSE.test(clauses) ? 'BSD-3-Clause' : 'BSD-2-Clause';
}

function findUpstreamSpec(sources, entry) {
  const key = entry.source + ':' + entry.name;

  if (sources[key] !== undefined) {
    return sources[key];
  }

  const wildcard = Object.keys(sources)
    .filter((candidate) => candidate.endsWith('*') && key.startsWith(candidate.slice(0, -1)))
    .toSorted((left, right) => right.length - left.length)[0];

  return wildcard === undefined ? null : sources[wildcard];
}

function describeUpstreamFiles(spec, version) {
  const repositoryPath = new URL(spec.repository).pathname.replace(/^\/|\/$/g, '');
  const ref = spec.ref.replaceAll('{version}', version);

  return spec.files.map((file) => ({
    rawUrl: [RAW_GITHUB_ORIGIN, repositoryPath, ref, file].join('/'),
    pageUrl: [spec.repository, 'blob', ref, file].join('/'),
  }));
}

async function fetchText(url, cache) {
  if (!cache.has(url)) {
    cache.set(
      url,
      fetch(url).then(async (response) => {
        if (!response.ok) {
          throw new Error('HTTP ' + response.status + ' ' + url);
        }

        return normalizeNewlines(await response.text());
      }),
    );
  }

  return cache.get(url);
}

async function fetchUpstream(spec, version, cache) {
  const files = describeUpstreamFiles(spec, version);

  try {
    const texts = await Promise.all(files.map((file) => fetchText(file.rawUrl, cache)));

    return { text: texts.join('\n\n'), urls: files.map((file) => file.pageUrl), error: null };
  } catch (error) {
    return { text: null, urls: [], error: error instanceof Error ? error.message : String(error) };
  }
}

function resolveLicense(entry, fetchedText) {
  if (entry.source !== 'pod' || fetchedText === null) {
    return { license: entry.license, licenseIds: entry.licenseIds, note: null };
  }

  const classified = classifyLicenseText(fetchedText);

  if (classified === null || entry.licenseIds.includes(classified)) {
    return { license: entry.license ?? classified, licenseIds: entry.licenseIds, note: null };
  }

  return {
    license: classified,
    licenseIds: [classified],
    note:
      entry.license === null
        ? 'license taken from upstream text: ' + classified
        : 'podspec declares "' + entry.license + '", upstream text is ' + classified,
  };
}

async function finalizeEntry(entry, sources, cache) {
  const spec = entry.text === null ? findUpstreamSpec(sources, entry) : null;
  const fetched =
    spec === null || entry.version === null
      ? { text: null, urls: [], error: null }
      : await fetchUpstream(spec, entry.version, cache);
  const { license, licenseIds, note } = resolveLicense(entry, fetched.text);
  const text = entry.text ?? fetched.text;
  const incomplete = text === null || listMissingSignatures(licenseIds, text).length > 0;
  const licenseUrls = [...fetched.urls, ...(incomplete ? entry.declaredLicenseUrls : [])];
  const copyrightLines = text === null ? [] : listCopyrightLines(text);
  const problems = [...entry.problems];

  if (fetched.error !== null) {
    problems.push(fetched.error);
  }

  return {
    source: entry.source,
    name: entry.name,
    version: entry.version,
    license,
    licenseIds,
    copyright:
      copyrightLines.length > 0
        ? copyrightLines.join('\n')
        : entry.holders.length > 0
          ? entry.holders.join(', ')
          : null,
    repository: entry.repository ?? (spec === null ? null : spec.repository),
    licenseText: text,
    licenseUrls,
    substituted: incomplete,
    notes: note === null ? [] : [note],
    problems,
  };
}

function runBundle(platform, outputDir) {
  const bundlePath = path.join(outputDir, platform + '.js');
  const mapPath = path.join(outputDir, platform + '.map');

  execFileSync(
    process.execPath,
    [
      path.join(REACT_NATIVE_DIR, 'cli.js'),
      'bundle',
      '--platform',
      platform,
      '--dev',
      'false',
      '--minify',
      'false',
      '--entry-file',
      'index.js',
      '--bundle-output',
      bundlePath,
      '--sourcemap-output',
      mapPath,
    ],
    { cwd: ROOT, stdio: ['ignore', 'ignore', 'inherit'] },
  );

  const map = readJson(mapPath);
  const sections = map.sections ?? [{ map }];

  return sections.flatMap((section) => section.map.sources ?? []);
}

function packageDirFromSource(source) {
  const marker = '/node_modules/';
  const index = source.lastIndexOf(marker);

  if (index < 0) {
    return null;
  }

  const head = source.slice(0, index + marker.length);
  const parts = source.slice(index + marker.length).split('/');
  const name = parts[0].startsWith('@') ? parts[0] + '/' + parts[1] : parts[0];

  return path.join(head, name);
}

function collectNpmPackageDirs() {
  const dirs = new Set();
  const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), 'doken-licenses-'));

  try {
    for (const platform of BUNDLE_PLATFORMS) {
      for (const source of runBundle(platform, outputDir)) {
        const dir = packageDirFromSource(source);

        if (dir !== null) {
          dirs.add(fs.realpathSync(dir));
        }
      }
    }
  } finally {
    fs.rmSync(outputDir, { recursive: true, force: true });
  }

  const manifest = readJson(path.join(ROOT, 'package.json'));

  for (const [name, spec] of Object.entries(manifest.dependencies ?? {})) {
    if (!String(spec).startsWith('file:')) {
      dirs.add(fs.realpathSync(path.join(NODE_MODULES, name)));
    }
  }

  const ownModules = path.join(fs.realpathSync(ROOT), 'modules') + path.sep;

  return [...dirs].filter((dir) => !dir.startsWith(ownModules)).toSorted(compareStrings);
}

function readPackageLicenseType(manifest) {
  if (typeof manifest.license === 'string') {
    return manifest.license;
  }

  if (manifest.license && typeof manifest.license.type === 'string') {
    return manifest.license.type;
  }

  if (Array.isArray(manifest.licenses)) {
    return manifest.licenses.map((entry) => entry.type ?? entry).join(' OR ');
  }

  return null;
}

function readPackageRepository(manifest) {
  const repository = manifest.repository;
  const raw = typeof repository === 'string' ? repository : repository?.url;

  return normalizeRepositoryUrl(raw) ?? normalizeRepositoryUrl(manifest.homepage);
}

function readPersonName(person) {
  if (typeof person === 'string') {
    return (
      person
        .replace(/\s*<[^>]*>/g, '')
        .replace(/\s*\([^)]*\)/g, '')
        .trim() || null
    );
  }

  if (person && typeof person.name === 'string') {
    return person.name.trim() || null;
  }

  return null;
}

function readPackageHolders(manifest) {
  const people = [manifest.author, ...(manifest.contributors ?? [])];
  const names = people.map(readPersonName).filter((name) => name !== null);

  return [...new Set(names)];
}

function readDirectoryFiles(dir, pattern) {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && pattern.test(entry.name))
    .map((entry) => path.join(dir, entry.name))
    .toSorted(compareStrings);
}

function readJoinedFiles(files) {
  if (files.length === 0) {
    return null;
  }

  return files.map((file) => normalizeNewlines(readText(file))).join('\n\n');
}

function collectNpmEntries() {
  const dirs = collectNpmPackageDirs();
  const packages = dirs.map((dir) => {
    const manifest = readJson(path.join(dir, 'package.json'));

    return {
      dir,
      manifest,
      repository: readPackageRepository(manifest),
      licenseText: readJoinedFiles(readDirectoryFiles(dir, LICENSE_FILE_PATTERN)),
      noticeText: readJoinedFiles(readDirectoryFiles(dir, NOTICE_FILE_PATTERN)),
    };
  });

  return packages.map((item) => {
    const sameRepository =
      item.licenseText === null && item.repository !== null
        ? packages.find(
            (other) =>
              other !== item && other.repository === item.repository && other.licenseText !== null,
          )
        : undefined;
    const ownText = item.licenseText ?? sameRepository?.licenseText ?? null;
    const noticeText = item.noticeText ?? sameRepository?.noticeText ?? null;
    const license = readPackageLicenseType(item.manifest);
    const licenseIds = splitLicenseExpression(license);
    const holders = readPackageHolders(item.manifest);

    return {
      source: 'npm',
      name: item.manifest.name,
      version: item.manifest.version,
      license,
      licenseIds,
      holders,
      repository: item.repository,
      text: resolveLocalText(
        ownText === null
          ? null
          : [ownText, noticeText].filter((text) => text !== null).join('\n\n'),
        licenseIds,
      ),
      declaredLicenseUrls: [],
      problems: [],
    };
  });
}

function runGradleDependencies() {
  const androidDir = path.join(ROOT, 'android');
  const gradlew = path.join(androidDir, process.platform === 'win32' ? 'gradlew.bat' : 'gradlew');

  return execFileSync(
    gradlew,
    [
      ':app:dependencies',
      '--configuration',
      ANDROID_RUNTIME_CONFIGURATION,
      '--console=plain',
      '-q',
    ],
    { cwd: androidDir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] },
  );
}

function parseGradleCoordinates(output) {
  const coordinates = new Set();

  for (const line of output.split('\n')) {
    const match = line.match(/[+\\]--- (.+)$/);

    if (match === null) {
      continue;
    }

    const dependency = match[1].replace(/ \([*cn]\)$/, '').trim();

    if (dependency.startsWith('project ')) {
      continue;
    }

    const [requested, resolved] = dependency.split(' -> ').map((part) => part.trim());
    const requestedParts = requested.split(':');

    if (resolved === undefined) {
      coordinates.add(requestedParts.slice(0, 3).join(':'));
    } else if (resolved.includes(':')) {
      coordinates.add(resolved.split(':').slice(0, 3).join(':'));
    } else {
      coordinates.add([requestedParts[0], requestedParts[1], resolved].join(':'));
    }
  }

  return [...coordinates]
    .filter((coordinate) => coordinate.split(':').length === 3)
    .toSorted(compareStrings);
}

function listCachedFiles(group, artifact, version) {
  const dir = path.join(GRADLE_CACHE, group, artifact, version);

  if (!fs.existsSync(dir)) {
    return [];
  }

  return fs
    .readdirSync(dir)
    .flatMap((hash) =>
      fs.readdirSync(path.join(dir, hash)).map((file) => path.join(dir, hash, file)),
    );
}

function stripPomBlocks(pom) {
  return [
    'parent',
    'licenses',
    'developers',
    'contributors',
    'organization',
    'scm',
    'dependencies',
    'dependencyManagement',
    'build',
    'profiles',
    'distributionManagement',
    'issueManagement',
    'ciManagement',
    'mailingLists',
    'repositories',
    'pluginRepositories',
    'reporting',
  ].reduce(
    (text, tag) => text.replace(new RegExp('<' + tag + '>[\\s\\S]*?</' + tag + '>', 'g'), ''),
    pom,
  );
}

function readTag(text, tag) {
  const match = text.match(new RegExp('<' + tag + '>\\s*([^<]*?)\\s*</' + tag + '>'));

  return match === null ? null : match[1];
}

function readBlock(text, tag) {
  const match = text.match(new RegExp('<' + tag + '>([\\s\\S]*?)</' + tag + '>'));

  return match === null ? null : match[1];
}

function readPomChain(group, artifact, version, problems) {
  const chain = [];
  let current = { group, artifact, version };

  while (current !== null) {
    const pomPath = listCachedFiles(current.group, current.artifact, current.version).find((file) =>
      file.endsWith('.pom'),
    );

    if (pomPath === undefined) {
      problems.push(
        'pom ' + [current.group, current.artifact, current.version].join(':') + ' is not cached',
      );
      break;
    }

    const pom = readText(pomPath);
    chain.push(pom);

    const parent = readBlock(pom, 'parent');

    current =
      parent === null
        ? null
        : {
            group: readTag(parent, 'groupId'),
            artifact: readTag(parent, 'artifactId'),
            version: readTag(parent, 'version'),
          };
  }

  return chain;
}

function firstFromChain(chain, read) {
  for (const pom of chain) {
    const value = read(pom);

    if (value !== null && value !== undefined && (!Array.isArray(value) || value.length > 0)) {
      return value;
    }
  }

  return null;
}

function readPomLicenseElements(pom) {
  const block = readBlock(pom, 'licenses');

  if (block === null) {
    return null;
  }

  return [...block.matchAll(/<license>([\s\S]*?)<\/license>/g)].map((match) => match[1]);
}

function readPomLicenses(pom) {
  const elements = readPomLicenseElements(pom);

  if (elements === null) {
    return null;
  }

  return elements.map((element) => readTag(element, 'name')).filter((name) => name !== null);
}

function readPomLicenseUrls(pom) {
  const elements = readPomLicenseElements(pom);

  if (elements === null) {
    return null;
  }

  return elements
    .map((element) => readTag(element, 'url'))
    .filter((url) => url !== null)
    .map((url) => url.replace(/^http:\/\//, 'https://'));
}

function readPomHolders(pom) {
  const organization = readBlock(pom, 'organization');
  const organizationName = organization === null ? null : readTag(organization, 'name');

  if (organizationName !== null) {
    return [organizationName];
  }

  const developers = readBlock(pom, 'developers');

  if (developers === null) {
    return null;
  }

  const names = [...developers.matchAll(/<developer>([\s\S]*?)<\/developer>/g)]
    .map((match) => readTag(match[1], 'name') ?? readTag(match[1], 'organization'))
    .filter((name) => name !== null);

  return names.length === 0 ? null : [...new Set(names)];
}

function readPomRepository(pom) {
  const scm = readBlock(pom, 'scm');
  const scmUrl = scm === null ? null : readTag(scm, 'url');

  return normalizeRepositoryUrl(scmUrl ?? readTag(stripPomBlocks(pom), 'url'));
}

function readEmbeddedLicenseText(archivePath) {
  const names = execFileSync('unzip', ['-Z1', archivePath], { encoding: 'utf8' })
    .split('\n')
    .filter((name) => name.startsWith('META-INF/') && EMBEDDED_LICENSE_PATTERN.test(name))
    .toSorted(compareStrings);

  if (names.length === 0) {
    return null;
  }

  return names
    .map((name) =>
      normalizeNewlines(execFileSync('unzip', ['-p', archivePath, name], { encoding: 'utf8' })),
    )
    .join('\n\n');
}

function isBinaryArchive(file) {
  return /\.(aar|jar)$/.test(file) && !/-(sources|javadoc)\.jar$/.test(file);
}

function shipsBinary(files, packaging) {
  if (files.some(isBinaryArchive)) {
    return true;
  }

  const moduleFile = files.find((file) => file.endsWith('.module'));

  if (moduleFile === undefined) {
    return packaging !== 'pom';
  }

  return (readJson(moduleFile).variants ?? []).some(
    (variant) =>
      variant['available-at'] === undefined &&
      (variant.files ?? []).some((file) => isBinaryArchive(file.name)),
  );
}

function readMavenOwnText(item, npmEntries) {
  const fallback = MAVEN_TEXT_SOURCES[item.group + ':' + item.artifact];

  if (fallback === undefined || item.embeddedText !== null) {
    return item.embeddedText;
  }

  return MAVEN_TEXT_READERS[fallback.read]({
    npmEntries,
    key: fallback.key,
    version: item.version,
  });
}

function collectMavenEntries(npmEntries) {
  const coordinates = parseGradleCoordinates(runGradleDependencies());
  const artifacts = coordinates.map((coordinate) => {
    const [group, artifact, version] = coordinate.split(':');
    const problems = [];
    const chain = readPomChain(group, artifact, version, problems);
    const files = listCachedFiles(group, artifact, version);
    const packaging = firstFromChain(chain.slice(0, 1), (pom) =>
      readTag(stripPomBlocks(pom), 'packaging'),
    );
    const archive = files.find(isBinaryArchive);

    return {
      group,
      artifact,
      version,
      problems,
      chain,
      shipsBinary: shipsBinary(files, packaging),
      embeddedText: archive === undefined ? null : readEmbeddedLicenseText(archive),
    };
  });

  return artifacts
    .filter((item) => item.shipsBinary)
    .map((item) => {
      const name = item.group + ':' + item.artifact;
      const licenseIds = (firstFromChain(item.chain, readPomLicenses) ?? []).map(toSpdxId);
      const holders = firstFromChain(item.chain, readPomHolders) ?? [];
      const ownText = readMavenOwnText(item, npmEntries);

      return {
        source: 'gradle',
        name,
        version: item.version,
        license: licenseIds.length === 0 ? null : licenseIds.join(', '),
        licenseIds,
        holders,
        repository: firstFromChain(item.chain, readPomRepository),
        text: resolveLocalText(ownText, licenseIds),
        declaredLicenseUrls: firstFromChain(item.chain, readPomLicenseUrls) ?? [],
        problems: item.problems,
      };
    });
}

function readRubyValue(text, pattern) {
  const match = text.match(pattern);

  return match === null ? null : match[1];
}

function readHelperConfig(helperKey) {
  const helpers = readText(REACT_NATIVE_HELPERS);
  const block = readRubyValue(
    helpers,
    new RegExp('@@' + helperKey + '_config = \\{([\\s\\S]*?)\\}'),
  );

  if (block === null) {
    return { version: null, git: null };
  }

  return {
    version: readRubyValue(block, /:version\s*=>\s*['"]([^'"]+)['"]/),
    git: readRubyValue(block, /:git\s*=>\s*['"]([^'"]+)['"]/),
  };
}

function readPodspec(podspecPath) {
  if (podspecPath === null) {
    return { version: null, license: null, homepage: null };
  }

  const podspec = readText(podspecPath);

  return {
    version: readRubyValue(podspec, /\.version\s*=\s*['"]([^'"#{}]+)['"]/),
    license: readRubyValue(podspec, /\.license\s*=\s*\{\s*:type\s*=>\s*['"]([^'"]+)['"]/),
    homepage: readRubyValue(podspec, /\.homepage\s*=\s*['"]([^'"]+)['"]/),
  };
}

function readHermesPod() {
  const properties = readText(path.join(HERMES_ENGINE_DIR, 'version.properties'));
  const utils = readText(path.join(HERMES_ENGINE_DIR, 'hermes-utils.rb'));
  const podspec = readText(path.join(HERMES_ENGINE_DIR, 'hermes-engine.podspec'));
  const manifest = readJson(path.join(REACT_NATIVE_DIR, 'package.json'));

  return {
    version: readRubyValue(properties, /HERMES_VERSION_NAME=(\S+)/),
    license: /spec\.license\s*=\s*package\['license'\]/.test(podspec) ? manifest.license : null,
    repository: normalizeRepositoryUrl(
      readRubyValue(utils, /HERMES_GITHUB_URL\s*=\s*["']([^"']+)["']/),
    ),
  };
}

function collectPodEntries() {
  return IOS_PODS.map((pod) => {
    const source = POD_READERS[pod.read](pod);
    const licenseIds = source.license === null ? [] : [toSpdxId(source.license)];

    return {
      source: 'pod',
      name: pod.name,
      version: source.version,
      license: licenseIds.length === 0 ? null : licenseIds[0],
      licenseIds,
      holders: [],
      repository: source.repository,
      text: null,
      declaredLicenseUrls: [],
      problems: [],
    };
  });
}

function findUncollectedSources(sources, entries) {
  const collected = entries.map((entry) => entry.source + ':' + entry.name);

  return Object.keys(sources)
    .filter((key) => key.startsWith('pod:'))
    .filter((key) =>
      key.endsWith('*')
        ? !collected.some((candidate) => candidate.startsWith(key.slice(0, -1)))
        : !collected.includes(key),
    );
}

function describeProblems(entry) {
  const problems = [...entry.problems];

  for (const field of ['version', 'license', 'repository']) {
    if (entry[field] === null || entry[field] === undefined || entry[field] === '') {
      problems.push(field + ' is missing');
    }
  }

  if (entry.licenseText === null && entry.licenseUrls.length === 0) {
    problems.push('neither license text nor license URL is available');
  }

  return problems;
}

function describeWarnings(entry) {
  const warnings = [...entry.notes];

  if (entry.copyright === null) {
    warnings.push('copyright is missing');
  }

  if (entry.substituted) {
    warnings.push('substituted with license URL: ' + entry.licenseUrls.join(' '));
  }

  return warnings;
}

function formatEntryLog(entry, messages) {
  return '[' + entry.source + '] ' + entry.name + '@' + entry.version + ': ' + messages.join('; ');
}

function compareLicenseNames(left, right) {
  return compareStrings(toSortKey(left), toSortKey(right));
}

function textId(text) {
  return createHash('sha256').update(text).digest('hex').slice(0, 16);
}

function buildOutput(entries) {
  const texts = {};
  const packages = entries
    .map((entry) => {
      const id = entry.licenseText ? textId(entry.licenseText) : null;

      if (id !== null) {
        texts[id] = entry.licenseText;
      }

      return {
        id: entry.source + ':' + entry.name + '@' + entry.version,
        name: entry.name,
        version: entry.version,
        license: entry.license,
        copyright: entry.copyright,
        repository: entry.repository,
        licenseTextId: id,
        licenseUrls: entry.licenseUrls,
      };
    })
    .toSorted(
      (left, right) =>
        compareLicenseNames(left.name, right.name) || compareStrings(left.id, right.id),
    );
  const sortedTexts = Object.fromEntries(
    Object.entries(texts).toSorted(([left], [right]) => compareStrings(left, right)),
  );

  return { packages, texts: sortedTexts };
}

async function main() {
  const npmEntries = collectNpmEntries();
  const collected = [...npmEntries, ...collectMavenEntries(npmEntries), ...collectPodEntries()];
  const sources = readJson(UPSTREAM_SOURCES_PATH);
  const uncollected = findUncollectedSources(sources, collected);
  const cache = new Map();
  const entries = await Promise.all(collected.map((entry) => finalizeEntry(entry, sources, cache)));
  const failures = entries
    .map((entry) => ({ entry, problems: describeProblems(entry) }))
    .filter((item) => item.problems.length > 0);
  const warnings = entries
    .map((entry) => ({ entry, warnings: describeWarnings(entry) }))
    .filter((item) => item.warnings.length > 0);
  const fetchedCount = entries.filter(
    (entry) => entry.licenseUrls.length > 0 && !entry.substituted,
  ).length;
  const substitutedCount = entries.filter((entry) => entry.substituted).length;

  for (const item of warnings) {
    process.stderr.write('warning ' + formatEntryLog(item.entry, item.warnings) + '\n');
  }

  for (const item of failures) {
    process.stderr.write('error ' + formatEntryLog(item.entry, item.problems) + '\n');
  }

  for (const key of uncollected) {
    process.stderr.write('error ' + key + ': source is not collected by any entry\n');
  }

  process.stderr.write(
    'fetched from upstream: ' +
      fetchedCount +
      ', substituted with license URL: ' +
      substitutedCount +
      ', incomplete: ' +
      failures.length +
      '\n',
  );

  if (failures.length > 0) {
    process.stderr.write(failures.length + ' packages are incomplete.\n');
  }

  if (uncollected.length > 0) {
    process.stderr.write(uncollected.length + ' pod sources are not collected.\n');
  }

  if ((failures.length > 0 || uncollected.length > 0) && !ALLOW_MISSING) {
    process.stderr.write('Nothing was written.\n');
    process.exit(1);
  }

  fs.mkdirSync(path.dirname(OUTPUT_PATH), { recursive: true });
  fs.writeFileSync(OUTPUT_PATH, JSON.stringify(buildOutput(entries), null, 2) + '\n');
  execFileSync(path.join(NODE_MODULES, '.bin', 'oxfmt'), [OUTPUT_PATH], {
    cwd: ROOT,
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  process.stdout.write(
    'Wrote ' + entries.length + ' packages to ' + path.relative(ROOT, OUTPUT_PATH) + '\n',
  );
}

await main();
