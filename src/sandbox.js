'use strict';
// 用户提交的程序只在无同源权限的沙箱页里创建的独立 Worker 中运行。
// 主页面逐次检查动作字段，不接受对速度、计时器、分数或物理状态的写入。
function extractCode(raw) {
  const s = raw.trim();
  const blocks = [...s.matchAll(/```[^\n]*\n([\s\S]*?)```/g)];
  if (blocks.length) {
    const match = blocks.find((b) => /\bdecide\b/.test(b[1]));
    if (match) return match[1].trim();
  }
  if (!/^(?:function\b|(?:var|let|const)\b|\/[/*])/.test(s)) {
    const first = s.search(/(?:function\s+decide\s*\(|(?:var|let|const)\s+decide\s*=)/);
    if (first >= 0 && s.lastIndexOf('}') > first) {
      const header = s.slice(0, first).match(/^\s*\/\/\s*(?:@?BOT|代号)\s*[:：][^\r\n]*/im);
      return (header ? header[0].trim() + '\n' : '') + s.slice(first, s.lastIndexOf('}') + 1);
    }
  }
  return s;
}
function runPlayer(factory, seed) {
  'use strict';
  const send = self.postMessage.bind(self);
  for (const k of [
    'postMessage',
    'fetch',
    'XMLHttpRequest',
    'WebSocket',
    'Worker',
    'SharedWorker',
    'importScripts',
    'BroadcastChannel',
    'EventSource',
    'indexedDB',
    'caches',
    'setTimeout',
    'setInterval',
    'navigator',
  ]) {
    try {
      Object.defineProperty(self, k, { value: undefined, writable: false, configurable: false });
    } catch {}
  }
  const random = () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let z = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    z ^= z + Math.imul(z ^ (z >>> 7), z | 61);
    return ((z ^ (z >>> 14)) >>> 0) / 4294967296;
  };
  Math.random = random;
  const memory = {};
  function shorten(error) {
    return String((error && error.message) || error).slice(0, 260);
  }
  function xy(p) {
    if (p == null) return null;
    if (!Number.isFinite(p.x) || !Number.isFinite(p.y))
      throw Error('move / aim 必须是包含数字 x、y 的对象，或 null。');
    return { x: p.x, y: p.y };
  }
  try {
    const decide = factory();
    if (typeof decide !== 'function')
      throw Error('未找到 function decide(s)。请让模型按提示词返回完整函数。');
    self.onmessage = (event) => {
      try {
        const actions = [];
        for (const s of event.data) {
          s.memory = memory;
          s.random = random;
          const a = decide(s);
          if (!a || typeof a !== 'object' || Array.isArray(a) || typeof a.then === 'function')
            throw Error('decide 必须同步返回动作对象。');
          if (!['move', 'aim', 'fire'].some((k) => k in a))
            throw Error('返回值缺少动作字段，请返回 {move, aim, fire}。');
          if (typeof a.move === 'string')
            throw Error('这是旧版动作。请按新提示词返回 move:{x,y} 的连续方向向量。');
          const move = xy(a.move) || { x: 0, y: 0 };
          if (a.fire != null && typeof a.fire !== 'boolean')
            throw Error('fire 必须是 true 或 false，可用 Boolean(表达式)。');
          actions.push({ move, aim: xy(a.aim), fire: !!a.fire });
        }
        send({ actions });
      } catch (e) {
        send({ error: shorten(e) });
      }
    };
    send({ ready: true });
  } catch (e) {
    send({ error: shorten(e) });
  }
}
function hostWorkers() {
  'use strict';
  const workers = new Map();
  window.addEventListener('message', function init(ev) {
    if (ev.source !== parent || !ev.ports[0]) return;
    window.removeEventListener('message', init);
    const port = ev.ports[0];
    const stop = (k) => {
      const w = workers.get(k);
      if (w) {
        w.worker.terminate();
        URL.revokeObjectURL(w.url);
        workers.delete(k);
      }
    };
    port.onmessage = (evt) => {
      const { kind, key, job, text, states } = evt.data;
      try {
        if (kind === 'stop') {
          stop(key);
          return;
        }
        if (kind === 'start') {
          stop(key);
          const url = URL.createObjectURL(new Blob([text], { type: 'text/javascript' }));
          const worker = new Worker(url);
          const slot = { worker, url, job };
          workers.set(key, slot);
          worker.onmessage = (e) => {
            if (workers.get(key) !== slot) return;
            port.postMessage({ job: slot.job, ...e.data });
          };
          worker.onerror = (e) => {
            e.preventDefault();
            port.postMessage({
              job: slot.job,
              error: e.message || '代码语法错误，请检查括号和代码是否完整。',
            });
            stop(key);
          };
        } else {
          const w = workers.get(key);
          if (!w) throw Error('策略已停止。');
          w.job = job;
          w.worker.postMessage(states);
        }
      } catch (e) {
        port.postMessage({ job, error: String(e.message) });
      }
    };
    port.postMessage({ online: true });
  });
}
class BotPool {
  constructor() {
    this.jobs = new Map();
    this.seq = 0;
    this.group = 0;
    this.ready = new Promise((resolve) => {
      const { port1, port2 } = new MessageChannel();
      this.port = port1;
      port1.onmessage = (ev) => {
        const reply = ev.data;
        if (reply.online) {
          resolve();
          return;
        }
        const pending = this.jobs.get(reply.job);
        if (!pending) return;
        clearTimeout(pending.timer);
        this.jobs.delete(reply.job);
        if (reply.error) pending.reject(new Error(String(reply.error).slice(0, 300)));
        else pending.resolve(reply);
      };
      const box = document.createElement('iframe');
      box.hidden = true;
      box.setAttribute('sandbox', 'allow-scripts');
      box.title = '选手代码运行区';
      box.srcdoc =
        "<!doctype html><meta http-equiv=\"Content-Security-Policy\" content=\"default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob:; connect-src 'none'; base-uri 'none'\"><script>(" +
        hostWorkers.toString() +
        ')();<\/script>';
      box.onload = () => box.contentWindow.postMessage({ init: true }, '*', [port2]);
      document.body.append(box);
    });
  }
  async request(key, kind, data, ms) {
    await this.ready;
    const job = ++this.seq;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.jobs.delete(job);
        this.stop(key);
        reject(Error('策略超时。请去掉死循环或缩减每次计算量。'));
      }, ms);
      this.jobs.set(job, { resolve, reject, timer });
      this.port.postMessage({ key, job, kind, ...data });
    });
  }
  async start(key, code, seed) {
    if (!code || code.length > 100000) throw Error('代码为空或超过 10 万字符。');
    const text =
      '(' +
      runPlayer.toString() +
      ')(() => {\n"use strict";\n' +
      code +
      '\n;return typeof decide==="function"?decide:undefined;\n},' +
      (seed | 0) +
      ');';
    const result = await this.request(key, 'start', { text }, 4000);
    if (!result.ready) throw Error('初始化失败，请重新检查策略。');
  }
  async run(key, states) {
    const reply = await this.request(key, 'step', { states }, states.length > 1 ? 1500 : 350);
    if (!Array.isArray(reply.actions) || reply.actions.length !== states.length)
      throw Error('未返回有效的动作。');
    return reply.actions;
  }
  stop(key) {
    this.port.postMessage({ key, kind: 'stop' });
  }
}
