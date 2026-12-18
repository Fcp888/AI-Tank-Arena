'use strict';
// The desktop host and browser implement the same transactional, revision-checked key store.
// A save references immutable finished rounds and a checkpoint for the in-progress round.
const SLOT_COUNT = 10,
  CHUNK = 600,
  FILE_FORMAT = 'arena-archive-2';
const desktop = location.origin === 'https://arena.invalid' && !!window.chrome?.webview;
const conflictMessage = '这个存档已在另一个窗口更新。已停止写入，避免覆盖。请回到存档大厅重新读取。';
const nonce = () =>
  Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => n.toString(16).padStart(8, '0')).join(
    ''
  );
const delayPaint = () => new Promise((r) => setTimeout(r, 0));
let dbPromise,
  messageId = 0;
const replies = new Map();
if (desktop)
  chrome.webview.addEventListener('message', (ev) => {
    const d = ev.data;
    if (d.close) {
      closeDesktop();
      return;
    }
    const pending = replies.get(d.id);
    if (!pending) return;
    clearTimeout(pending.timer);
    replies.delete(d.id);
    if (d.error) pending.reject(Error(d.error === 'conflict' ? conflictMessage : d.error));
    else pending.resolve(d.result);
  });
function bridge(op, params) {
  return new Promise((resolve, reject) => {
    const id = ++messageId;
    const timer =
      op === 'export'
        ? null
        : setTimeout(() => {
            replies.delete(id);
            reject(Error('本地存储未响应，请检查磁盘。'));
          }, 30000);
    replies.set(id, { resolve, reject, timer });
    chrome.webview.postMessage({ op, id, ...params });
  });
}
function openBrowserDB() {
  return (dbPromise ||= new Promise((resolve, reject) => {
    const req = indexedDB.open('AI-Tank-Arena-Archive', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('parts');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
    req.onblocked = () => reject(Error('请关闭其他游戏标签再试。'));
  }));
}
async function dbCall(op, params = {}) {
  if (desktop) return bridge(op, params);
  const db = await openBrowserDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('parts', op === 'commit' ? 'readwrite' : 'readonly', {
      durability: 'strict',
    });
    const parts = tx.objectStore('parts');
    let result = null,
      problem;
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(problem || tx.error || Error('存档事务未完成。'));
    if (op === 'heads' || op === 'read') {
      const keys =
        op === 'heads'
          ? Array.from({ length: SLOT_COUNT }, (_, i) => i + 1 + '/head')
          : params.keys.map((k) => params.slot + '/' + k);
      result = new Array(keys.length);
      keys.forEach((key, i) => {
        const req = parts.get(key);
        req.onsuccess = () => {
          result[i] = req.result ?? null;
        };
      });
      return;
    }
    const prefix = params.slot + '/',
      check = parts.get(prefix + 'head');
    check.onsuccess = () => {
      try {
        const rev = check.result ? JSON.parse(check.result).revision : '';
        if (rev !== params.expected) {
          problem = Error(conflictMessage);
          tx.abort();
          return;
        }
        if (params.purge != null) {
          const root = prefix + params.purge;
          parts.delete(IDBKeyRange.bound(root, root + '\uffff'));
        }
        if (params.head !== null) {
          for (const [key, s] of Object.entries(params.writes)) parts.put(s, prefix + key);
          parts.put(params.head, prefix + 'head');
        }
      } catch (e) {
        problem = e;
        tx.abort();
      }
    };
  });
}
function toBase64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 24576)
    s += String.fromCharCode(...bytes.subarray(i, i + 24576));
  return btoa(s);
}
function fromBase64(s) {
  const raw = atob(s),
    out = new Uint8Array(raw.length);
  for (let i = 0; i < out.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}
async function zipBytes(bytes) {
  const out = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'));
  return toBase64(new Uint8Array(await new Response(out).arrayBuffer()));
}
async function unzipBytes(s, max = 128 * 1024 * 1024) {
  if (typeof s !== 'string' || !s) throw Error('保存的数据不完整。');
  const reader = new Blob([fromBase64(s)])
    .stream()
    .pipeThrough(new DecompressionStream('gzip'))
    .getReader();
  const blocks = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.length;
    if (size > max) {
      await reader.cancel();
      throw Error('单段数据过大。');
    }
    blocks.push(value);
  }
  const bytes = new Uint8Array(size);
  let pos = 0;
  for (const part of blocks) {
    bytes.set(part, pos);
    pos += part.length;
  }
  return bytes;
}
const zipJSON = (v) => zipBytes(new TextEncoder().encode(JSON.stringify(v)));
const unzipJSON = async (s) => JSON.parse(new TextDecoder().decode(await unzipBytes(s)));
// Three Float64s keep exactly the numbers used by the engine, including signed zero.
// An omitted id is dead or frozen. A frame ends with byte 255.
function encodeTape(rows, start, end) {
  const buf = new Uint8Array((end - start) * (1 + 25 * MAX_BOTS));
  const view = new DataView(buf.buffer);
  let pos = 0;
  for (let frame = start; frame < end; frame++) {
    const row = rows[frame];
    for (let id = 0; id < row.length; id++) {
      const a = row[id];
      if (!a) continue;
      buf[pos++] = id | (a.fire ? 64 : 0);
      view.setFloat64(pos, a.x, true);
      view.setFloat64(pos + 8, a.y, true);
      view.setFloat64(pos + 16, a.desired, true);
      pos += 24;
    }
    buf[pos++] = 255;
  }
  return buf.subarray(0, pos);
}
async function decodeTape(data, frames, count) {
  const buf = await unzipBytes(data, frames * (1 + 25 * count)),
    view = new DataView(buf.buffer);
  const rows = [];
  let pos = 0;
  for (let frame = 0; frame < frames; frame++) {
    const row = [];
    while (pos < buf.length && buf[pos] !== 255) {
      const k = buf[pos++],
        id = k & 63;
      if (k >= 128 || id >= count || row[id]) throw Error('回放编号无效。');
      const x = view.getFloat64(pos, true),
        y = view.getFloat64(pos + 8, true),
        desired = view.getFloat64(pos + 16, true);
      pos += 24;
      if (!(Math.hypot(x, y) <= 1.000000001 && Math.abs(desired) <= Math.PI))
        throw Error('回放动作无效。');
      const old = rows.at(-1)?.[id],
        fire = !!(k & 64);
      row[id] =
        old &&
        Object.is(old.x, x) &&
        Object.is(old.y, y) &&
        Object.is(old.desired, desired) &&
        old.fire === fire
          ? old
          : { x, y, desired, fire };
    }
    if (buf[pos++] !== 255) throw Error('回放帧不完整。');
    const prior = rows.at(-1);
    let repeat = prior?.length === row.length;
    for (let i = 0; repeat && i < row.length; i++) if (prior[i] !== row[i]) repeat = false;
    rows.push(repeat ? prior : row);
  }
  if (pos !== buf.length) throw Error('回放帧长度有误。');
  return rows;
}
const roundPath = (n) => 'r' + n + '/';
const tapeKey = (n, i) => roundPath(n) + 't' + i;
const logKey = (n) => roundPath(n) + 'log';
const tapeKeys = (n, frames) =>
  Array.from({ length: Math.ceil(frames / CHUNK) }, (_, i) => tapeKey(n, i));
async function fetchParts(slot, keys) {
  const result = [];
  for (let i = 0; i < keys.length; i += 10) {
    const chunk = await dbCall('read', { slot, keys: keys.slice(i, i + 10) });
    if (chunk.some((s) => typeof s !== 'string')) throw Error('缺少存档数据，请重新读取或导入备份。');
    result.push(...chunk);
  }
  return result;
}
async function readTape(slot, n, frames, count) {
  const chunks = await fetchParts(slot, tapeKeys(n, frames)),
    tape = [];
  for (let i = 0; i < chunks.length; i++)
    tape.push(...(await decodeTape(chunks[i], Math.min(CHUNK, frames - i * CHUNK), count)));
  return tape;
}
async function readRound(n, slot = current.slot) {
  if (slot === current?.slot && latestRecord?.round === n && latestRecord.roster) return latestRecord;
  const [payload] = await fetchParts(slot, [logKey(n)]);
  const { record, roster } = await unzipJSON(payload);
  return { ...record, roster };
}
async function readRecord(n, slot = current.slot) {
  if (slot === current?.slot && latestRecord?.round === n) return latestRecord;
  const { roster, ...publicData } = await readRound(n, slot);
  return publicData;
}
async function allHeads() {
  const values = await dbCall('heads');
  return values.map((s, i) => {
    if (!s) return null;
    try {
      const data = JSON.parse(s);
      if (data.version !== 2 || data.slot !== i + 1) throw Error();
      return data;
    } catch {
      return { slot: i + 1, broken: true };
    }
  });
}
async function commitHead(head, expected = '', writes = {}, purge = null) {
  const revision = nonce();
  await dbCall('commit', {
    slot: head.slot,
    expected,
    revision,
    head: JSON.stringify({ ...head, revision }),
    writes,
    purge,
  });
  return revision;
}
async function dropSave(data) {
  await dbCall('commit', {
    slot: data.slot,
    expected: data.revision,
    head: null,
    writes: {},
    purge: '',
  });
  if (!desktop)
    try {
      localStorage.removeItem(draftKey(data.slot));
    } catch {}
}
