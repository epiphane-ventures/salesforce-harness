'use strict';
// Minimal read-only ZIP reader (stored + deflate). Enough for static resource archives.
const fs = require('fs');
const zlib = require('zlib');

const cache = new Map(); // path -> { mtime, entries: Map(name -> entry) }

function readCentralDirectory(buf) {
  // Find End Of Central Directory record (scan backwards, comment can be up to 64KB).
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('not a zip file');
  let count = buf.readUInt16LE(eocd + 10);
  let cdOffset = buf.readUInt32LE(eocd + 16);
  // ZIP64 locator
  if (cdOffset === 0xffffffff || count === 0xffff) {
    const loc = eocd - 20;
    if (loc >= 0 && buf.readUInt32LE(loc) === 0x07064b50) {
      const z64 = Number(buf.readBigUInt64LE(loc + 8));
      count = Number(buf.readBigUInt64LE(z64 + 32));
      cdOffset = Number(buf.readBigUInt64LE(z64 + 48));
    }
  }
  const entries = new Map();
  let p = cdOffset;
  for (let i = 0; i < count && p + 46 <= buf.length; i++) {
    if (buf.readUInt32LE(p) !== 0x02014b50) break;
    const method = buf.readUInt16LE(p + 10);
    let compSize = buf.readUInt32LE(p + 20);
    let size = buf.readUInt32LE(p + 24);
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const commentLen = buf.readUInt16LE(p + 32);
    let localOffset = buf.readUInt32LE(p + 42);
    const name = buf.toString('utf8', p + 46, p + 46 + nameLen).replace(/\\/g, '/');
    // ZIP64 extra field
    let x = p + 46 + nameLen;
    const xEnd = x + extraLen;
    while (x + 4 <= xEnd) {
      const id = buf.readUInt16LE(x), len = buf.readUInt16LE(x + 2);
      if (id === 0x0001) {
        let q = x + 4;
        if (size === 0xffffffff) { size = Number(buf.readBigUInt64LE(q)); q += 8; }
        if (compSize === 0xffffffff) { compSize = Number(buf.readBigUInt64LE(q)); q += 8; }
        if (localOffset === 0xffffffff) { localOffset = Number(buf.readBigUInt64LE(q)); }
      }
      x += 4 + len;
    }
    if (!name.endsWith('/')) entries.set(name, { name, method, compSize, size, localOffset });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

function open(file) {
  const st = fs.statSync(file);
  const hit = cache.get(file);
  if (hit && hit.mtime === st.mtimeMs) return hit;
  const buf = fs.readFileSync(file);
  const entries = readCentralDirectory(buf);
  // Many archives wrap everything in one top folder; Salesforce resolves paths from the root,
  // but we also allow lookup without that prefix as a fallback.
  const z = { mtime: st.mtimeMs, buf, entries };
  cache.set(file, z);
  if (cache.size > 40) cache.delete(cache.keys().next().value);
  return z;
}

function list(file) { return [...open(file).entries.keys()]; }

function read(file, name) {
  const z = open(file);
  let e = z.entries.get(name);
  if (!e) {
    // case-insensitive fallback
    const lower = name.toLowerCase();
    for (const [k, v] of z.entries) if (k.toLowerCase() === lower) { e = v; break; }
  }
  if (!e) return null;
  const b = z.buf;
  const lh = e.localOffset;
  if (b.readUInt32LE(lh) !== 0x04034b50) return null;
  const nameLen = b.readUInt16LE(lh + 26), extraLen = b.readUInt16LE(lh + 28);
  const start = lh + 30 + nameLen + extraLen;
  const data = b.subarray(start, start + e.compSize);
  if (e.method === 0) return Buffer.from(data);
  if (e.method === 8) return zlib.inflateRawSync(data);
  return null;
}

function isZip(file) {
  try {
    const fd = fs.openSync(file, 'r');
    const b = Buffer.alloc(4);
    fs.readSync(fd, b, 0, 4, 0);
    fs.closeSync(fd);
    return b.readUInt32LE(0) === 0x04034b50;
  } catch { return false; }
}

module.exports = { list, read, isZip };
