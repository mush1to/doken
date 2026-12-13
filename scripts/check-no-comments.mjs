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
const ALLOWED_COMMENT_PREFIXES = ['@ts-', '@tsx-', 'oxlint-'];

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

      comments.push({ pos: index, body: text.slice(index + 2, lineEnd).trim() });
      index = lineEnd;

      continue;
    }

    if (text.startsWith('/*', index)) {
      const close = text.indexOf('*/', index + 2);
      const closed = close !== -1 && close + 2 <= end;
      const stop = closed ? close + 2 : end;
      const bodyEnd = closed ? close : end;

      comments.push({ pos: index, body: text.slice(index + 2, bodyEnd).trim() });
      index = stop;

      continue;
    }

    index += 1;
  }

  return comments;
}

function collectComments(text, sourceFile) {
  const comments = [];
  const tokens = [];

  collectTokens(sourceFile, tokens);
  tokens.sort((left, right) => left.getStart(sourceFile) - right.getStart(sourceFile));

  let cursor = 0;

  for (const token of tokens) {
    const start = token.getStart(sourceFile);

    if (start > cursor) {
      comments.push(...scanTrivia(text, cursor, start));
    }

    cursor = Math.max(cursor, token.end);
  }

  if (cursor < text.length) {
    comments.push(...scanTrivia(text, cursor, text.length));
  }

  return comments;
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
    const allowed = ALLOWED_COMMENT_PREFIXES.some((prefix) => comment.body.startsWith(prefix));

    if (allowed) {
      continue;
    }

    const position = sourceFile.getLineAndCharacterOfPosition(comment.pos);

    violations.push({
      file: relativePath,
      line: position.line + 1,
      body: comment.body.length === 0 ? '(empty comment)' : comment.body.split('\n')[0],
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
