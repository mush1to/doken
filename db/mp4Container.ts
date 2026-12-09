export type ContainerReferenceVerdict =
  | "self-contained"
  | "external-reference"
  | "unreadable";

type BoxHeader = {
  type: string;
  size: number;
  headerSize: number;
};

export type ChunkReader = (offset: number, length: number) => Promise<Uint8Array | null>;

const MAX_LARGE_SIZE_HIGH = 0x1fffff;
const MAX_MOOV_BYTES = 16 * 1024 * 1024;
const BOX_HEADER_MAX_BYTES = 16;
const MAX_TOP_LEVEL_BOXES = 4096;
const URL_FLAGS_BYTES = 4;
const URL_SELF_CONTAINED_FLAG = 1;

function readUint32(bytes: Uint8Array, offset: number): number {
  return (
    bytes[offset] * 0x1000000 +
    (bytes[offset + 1] << 16) +
    (bytes[offset + 2] << 8) +
    bytes[offset + 3]
  );
}

function readBoxHeader(
  bytes: Uint8Array,
  offset: number,
  remaining: number = bytes.length - offset,
): BoxHeader | null {
  if (remaining < 8 || bytes.length - offset < 8) {
    return null;
  }

  const size32 = readUint32(bytes, offset);
  const type = String.fromCharCode(
    bytes[offset + 4],
    bytes[offset + 5],
    bytes[offset + 6],
    bytes[offset + 7],
  );

  if (size32 === 1) {
    if (remaining < 16 || bytes.length - offset < 16) {
      return null;
    }

    const high = readUint32(bytes, offset + 8);

    if (high > MAX_LARGE_SIZE_HIGH) {
      return null;
    }

    const size = high * 0x100000000 + readUint32(bytes, offset + 12);

    return size < 16 ? null : { type, size, headerSize: 16 };
  }

  if (size32 === 0) {
    return { type, size: remaining, headerSize: 8 };
  }

  return size32 < 8 ? null : { type, size: size32, headerSize: 8 };
}

type Box = {
  type: string;
  contentStart: number;
  end: number;
};

function readBox(bytes: Uint8Array, offset: number, limit: number): Box | null {
  const header = readBoxHeader(bytes, offset, limit - offset);

  if (header === null || header.size > limit - offset) {
    return null;
  }

  return {
    type: header.type,
    contentStart: offset + header.headerSize,
    end: offset + header.size,
  };
}

function findBox(bytes: Uint8Array, start: number, end: number, type: string): Box | null {
  let offset = start;

  while (offset < end) {
    const box = readBox(bytes, offset, end);

    if (box === null) {
      return null;
    }

    if (box.type === type) {
      return box;
    }

    offset = box.end;
  }

  return null;
}

function findBoxes(bytes: Uint8Array, start: number, end: number, type: string): Box[] {
  const boxes: Box[] = [];
  let offset = start;

  while (offset < end) {
    const box = readBox(bytes, offset, end);

    if (box === null) {
      return [];
    }

    if (box.type === type) {
      boxes.push(box);
    }

    offset = box.end;
  }

  return boxes;
}

function descend(bytes: Uint8Array, box: Box, types: readonly string[]): Box | null {
  let current: Box | null = box;

  for (const type of types) {
    if (current === null) {
      return null;
    }

    current = findBox(bytes, current.contentStart, current.end, type);
  }

  return current;
}

function inspectDataReference(bytes: Uint8Array, dref: Box): ContainerReferenceVerdict {
  if (dref.end - dref.contentStart < 8) {
    return "unreadable";
  }

  const entryCount = readUint32(bytes, dref.contentStart + 4);
  let offset = dref.contentStart + 8;

  if (entryCount === 0) {
    return "unreadable";
  }

  for (let index = 0; index < entryCount; index += 1) {
    const entry = readBox(bytes, offset, dref.end);

    if (entry === null) {
      return "unreadable";
    }

    if (entry.type !== "url ") {
      return "external-reference";
    }

    const payloadLength = entry.end - entry.contentStart;

    if (payloadLength < URL_FLAGS_BYTES) {
      return "unreadable";
    }

    const flags =
      bytes[entry.contentStart + 1] * 0x10000 +
      (bytes[entry.contentStart + 2] << 8) +
      bytes[entry.contentStart + 3];

    if ((flags & URL_SELF_CONTAINED_FLAG) !== URL_SELF_CONTAINED_FLAG) {
      return "external-reference";
    }

    if (payloadLength > URL_FLAGS_BYTES) {
      return "external-reference";
    }

    offset = entry.end;
  }

  return "self-contained";
}

function inspectTrack(bytes: Uint8Array, trak: Box): ContainerReferenceVerdict {
  const dinf = descend(bytes, trak, ["mdia", "minf", "dinf"]);

  if (dinf === null) {
    return "unreadable";
  }

  const dref = findBox(bytes, dinf.contentStart, dinf.end, "dref");

  return dref === null ? "unreadable" : inspectDataReference(bytes, dref);
}

function inspectMoovBody(bytes: Uint8Array): ContainerReferenceVerdict {
  const traks = findBoxes(bytes, 0, bytes.length, "trak");

  if (traks.length === 0) {
    return "unreadable";
  }

  for (const trak of traks) {
    const verdict = inspectTrack(bytes, trak);

    if (verdict !== "self-contained") {
      return verdict;
    }
  }

  return "self-contained";
}

async function readMoovBody(
  read: ChunkReader,
  offset: number,
  size: number,
): Promise<ContainerReferenceVerdict> {
  if (size <= 0 || size > MAX_MOOV_BYTES) {
    return "unreadable";
  }

  const body = await read(offset, size);

  return body === null || body.length !== size
    ? "unreadable"
    : inspectMoovBody(body);
}

export async function inspectContainerDataReferencesFrom(
  read: ChunkReader,
  size: number,
): Promise<ContainerReferenceVerdict> {
  let offset = 0;
  let boxCount = 0;

  while (offset < size) {
    boxCount += 1;

    if (boxCount > MAX_TOP_LEVEL_BOXES) {
      return "unreadable";
    }

    const remaining = size - offset;
    const headerBytes = await read(offset, Math.min(BOX_HEADER_MAX_BYTES, remaining));

    if (headerBytes === null) {
      return "unreadable";
    }

    const header = readBoxHeader(headerBytes, 0, remaining);

    if (header === null || header.size > remaining) {
      return "unreadable";
    }

    if (header.type === "moov") {
      return readMoovBody(read, offset + header.headerSize, header.size - header.headerSize);
    }

    offset += header.size;
  }

  return "unreadable";
}
