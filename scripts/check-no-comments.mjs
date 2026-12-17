import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import ts from 'typescript';

const ROOT = process.cwd();
const FILE_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.mjs']);
const SKIPPED_DIRECTORIES = new Set([
  'node_modules',
  'Pods',
  '.gradle',
  '.git',
  '.cxx',
  'build',
  'coverage',
  'DerivedData',
  'vendor',
]);
const ALLOWED_DIRECTIVES = [
  '@ts-expect-error',
  '@ts-ignore',
  '@ts-nocheck',
  '@ts-check',
  'oxlint-disable',
  'oxlint-disable-next-line',
  'oxlint-disable-line',
  'oxlint-enable',
];
const REFERENCE_DIRECTIVE = /^\/\s*<reference(?:\s|\/|>)/;
const DIRECTIVE_BOUNDARY = /[A-Za-z0-9_-]/;

function listSourceFiles(directory) {
  const files = [];

  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      if (!SKIPPED_DIRECTORIES.has(entry.name)) {
        files.push(...listSourceFiles(fullPath));
      }

      continue;
    }

    if (entry.isFile() && FILE_EXTENSIONS.has(path.extname(entry.name))) {
      files.push(fullPath);
    }
  }

  return files;
}

function scriptKindFor(filePath) {
  switch (path.extname(filePath)) {
    case '.tsx':
      return ts.ScriptKind.TSX;
    case '.ts':
      return ts.ScriptKind.TS;
    default:
      return ts.ScriptKind.JS;
  }
}

function collectTokens(node, tokens) {
  const children = node.getChildren();

  if (children.length === 0) {
    if (node.kind !== ts.SyntaxKind.EndOfFileToken) {
      tokens.push(node);
    }

    return;
  }

  for (const child of children) {
    collectTokens(child, tokens);
  }
}

function scanTrivia(text, start, end) {
  const comments = [];
  let index = start;

  while (index < end) {
    if (text.startsWith('//', index)) {
      const lineBreak = text.indexOf('\n', index);
      const lineEnd = lineBreak === -1 || lineBreak > end ? end : lineBreak;

      comments.push({ pos: index, end: lineEnd });
      index = lineEnd;

      continue;
    }

    if (text.startsWith('/*', index)) {
      const close = text.indexOf('*/', index + 2);
      const closed = close !== -1 && close + 2 <= end;
      const stop = closed ? close + 2 : end;

      comments.push({ pos: index, end: stop });
      index = stop;

      continue;
    }

    index += 1;
  }

  return comments;
}

function collectComments(text, sourceFile) {
  const found = new Map();
  const record = (pos, end) => {
    if (pos >= 0 && end > pos && !found.has(pos)) {
      found.set(pos, { pos, end });
    }
  };
  const visit = (node) => {
    for (const doc of node.jsDoc ?? []) {
      record(doc.pos, doc.end);
    }

    ts.forEachChild(node, visit);
  };

  visit(sourceFile);

  const tokens = [];

  collectTokens(sourceFile, tokens);
  tokens.sort((left, right) => left.getStart(sourceFile) - right.getStart(sourceFile));

  let cursor = 0;

  for (const token of tokens) {
    const start = token.getStart(sourceFile);

    if (start > cursor) {
      for (const comment of scanTrivia(text, cursor, start)) {
        record(comment.pos, comment.end);
      }
    }

    cursor = Math.max(cursor, token.end);
  }

  if (cursor < text.length) {
    for (const comment of scanTrivia(text, cursor, text.length)) {
      record(comment.pos, comment.end);
    }
  }

  return [...found.values()].toSorted((left, right) => left.pos - right.pos);
}

function commentBody(text, range) {
  const raw = text.slice(range.pos, range.end);
  const inner = raw.startsWith('//')
    ? raw.slice(2)
    : raw.slice(2, raw.length >= 4 ? raw.length - 2 : raw.length);

  return inner
    .split('\n')
    .map((line) => line.trim().replace(/^\*+\s*/, ''))
    .filter((line) => line.length > 0)
    .join(' ')
    .trim();
}

function isAllowedComment(body) {
  if (REFERENCE_DIRECTIVE.test(body)) {
    return true;
  }

  return ALLOWED_DIRECTIVES.some((directive) => {
    if (!body.startsWith(directive)) {
      return false;
    }

    const next = body.charAt(directive.length);

    return next.length === 0 || !DIRECTIVE_BOUNDARY.test(next);
  });
}

const violations = [];
const files = listSourceFiles(ROOT);

for (const filePath of files) {
  const text = readFileSync(filePath, 'utf8');
  const sourceFile = ts.createSourceFile(
    filePath,
    text,
    ts.ScriptTarget.Latest,
    true,
    scriptKindFor(filePath),
  );
  const relativePath = path.relative(ROOT, filePath).split(path.sep).join('/');

  for (const comment of collectComments(text, sourceFile)) {
    const body = commentBody(text, comment);

    if (isAllowedComment(body)) {
      continue;
    }

    const position = sourceFile.getLineAndCharacterOfPosition(comment.pos);

    violations.push({
      file: relativePath,
      line: position.line + 1,
      body: body.length === 0 ? '(empty comment)' : body.split('\n')[0],
    });
  }
}

if (violations.length === 0) {
  process.stdout.write(`No comments found in ${files.length} files.\n`);
  process.exit(0);
}

for (const violation of violations) {
  process.stdout.write(`${violation.file}:${violation.line}: ${violation.body}\n`);
}

process.stderr.write(`Found ${violations.length} comments in ${files.length} files.\n`);
process.exit(1);
