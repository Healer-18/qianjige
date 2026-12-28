// 根据出口国家/地区代码生成一致的浏览器防关联指纹画像，并生成注入页面的防检测脚本。
// 原则：同一账号(partition)指纹永远稳定；不同账号之间互不相同；所有值与出口国家自洽。

const REGION_PROFILES = {
  US: { timezone: 'America/Los_Angeles', lang: 'en-US', languages: ['en-US', 'en'] },
  CA: { timezone: 'America/Toronto', lang: 'en-CA', languages: ['en-CA', 'en'] },
  UK: { timezone: 'Europe/London', lang: 'en-GB', languages: ['en-GB', 'en'] },
  GB: { timezone: 'Europe/London', lang: 'en-GB', languages: ['en-GB', 'en'] },
  AU: { timezone: 'Australia/Sydney', lang: 'en-AU', languages: ['en-AU', 'en'] },
  DE: { timezone: 'Europe/Berlin', lang: 'de-DE', languages: ['de-DE', 'de', 'en'] },
  FR: { timezone: 'Europe/Paris', lang: 'fr-FR', languages: ['fr-FR', 'fr', 'en'] },
  IT: { timezone: 'Europe/Rome', lang: 'it-IT', languages: ['it-IT', 'it', 'en'] },
  ES: { timezone: 'Europe/Madrid', lang: 'es-ES', languages: ['es-ES', 'es', 'en'] },
  NL: { timezone: 'Europe/Amsterdam', lang: 'nl-NL', languages: ['nl-NL', 'nl', 'en'] },
  RU: { timezone: 'Europe/Moscow', lang: 'ru-RU', languages: ['ru-RU', 'ru', 'en'] },
  TR: { timezone: 'Europe/Istanbul', lang: 'tr-TR', languages: ['tr-TR', 'tr', 'en'] },
  BR: { timezone: 'America/Sao_Paulo', lang: 'pt-BR', languages: ['pt-BR', 'pt', 'en'] },
  MX: { timezone: 'America/Mexico_City', lang: 'es-MX', languages: ['es-MX', 'es', 'en'] },
  CO: { timezone: 'America/Bogota', lang: 'es-CO', languages: ['es-CO', 'es', 'en'] },
  IN: { timezone: 'Asia/Kolkata', lang: 'en-IN', languages: ['en-IN', 'en', 'hi'] },
  JP: { timezone: 'Asia/Tokyo', lang: 'ja-JP', languages: ['ja-JP', 'ja', 'en'] },
  KR: { timezone: 'Asia/Seoul', lang: 'ko-KR', languages: ['ko-KR', 'ko', 'en'] },
  SG: { timezone: 'Asia/Singapore', lang: 'en-SG', languages: ['en-SG', 'en'] },
  MY: { timezone: 'Asia/Kuala_Lumpur', lang: 'en-MY', languages: ['en-MY', 'en', 'ms'] },
  TH: { timezone: 'Asia/Bangkok', lang: 'th-TH', languages: ['th-TH', 'th', 'en'] },
  VN: { timezone: 'Asia/Ho_Chi_Minh', lang: 'vi-VN', languages: ['vi-VN', 'vi', 'en'] },
  ID: { timezone: 'Asia/Jakarta', lang: 'id-ID', languages: ['id-ID', 'id', 'en'] },
  PH: { timezone: 'Asia/Manila', lang: 'en-PH', languages: ['en-PH', 'en'] },
  AE: { timezone: 'Asia/Dubai', lang: 'en-AE', languages: ['en-AE', 'en', 'ar'] },
  HK: { timezone: 'Asia/Hong_Kong', lang: 'zh-HK', languages: ['zh-HK', 'zh', 'en'] },
  TW: { timezone: 'Asia/Taipei', lang: 'zh-TW', languages: ['zh-TW', 'zh', 'en'] },
  CN: { timezone: 'Asia/Shanghai', lang: 'zh-CN', languages: ['zh-CN', 'zh', 'en'] }
};

// 国内直连 / 未知出口：保持中文界面，不伪装时区（不知道真实出口国家时，伪装反而会和 IP 对不上）
const NEUTRAL_PROFILE = { timezone: null, lang: 'zh-CN', languages: ['zh-CN', 'zh', 'en'] };

// 常见真实显卡组合（ANGLE/D3D11，Windows Chrome 的真实格式）
const GPU_POOL = [
  ['Google Inc. (NVIDIA)', 'ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 SUPER Direct3D11 vs_5_0 ps_5_0, D3D11)'],
  ['Google Inc. (NVIDIA)', 'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 Direct3D11 vs_5_0 ps_5_0, D3D11)'],
  ['Google Inc. (NVIDIA)', 'ANGLE (NVIDIA, NVIDIA GeForce RTX 4060 Direct3D11 vs_5_0 ps_5_0, D3D11)'],
  ['Google Inc. (Intel)', 'ANGLE (Intel, Intel(R) UHD Graphics 630 Direct3D11 vs_5_0 ps_5_0, D3D11)'],
  ['Google Inc. (Intel)', 'ANGLE (Intel, Intel(R) Iris(R) Xe Graphics Direct3D11 vs_5_0 ps_5_0, D3D11)'],
  ['Google Inc. (AMD)', 'ANGLE (AMD, AMD Radeon RX 580 Series Direct3D11 vs_5_0 ps_5_0, D3D11)']
];

function stableHash(input) {
  let h = 2166136261;
  const s = String(input || 'default');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function chromeMajor() {
  return String((process.versions && process.versions.chrome) || '130.0.0.0').split('.')[0];
}

// 标准 Accept-Language 头：en-US,en;q=0.9 / de-DE,de;q=0.9,en;q=0.8
function buildAcceptLanguageHeader(fp) {
  const langs = (fp && fp.languages && fp.languages.length ? fp.languages : ['zh-CN', 'zh', 'en']).slice(0, 3);
  return langs.map((l, i) => (i === 0 ? l : `${l};q=${Math.max(0.5, 1 - i * 0.1).toFixed(1)}`)).join(',');
}

function buildFingerprintForPartition(partition, countryCode = 'SYS', opts = {}) {
  const code = String(countryCode || 'SYS').toUpperCase();
  const profile = REGION_PROFILES[code] || NEUTRAL_PROFILE;
  const hash = stableHash(partition);
  const hash2 = stableHash(`gpu:${partition}`);
  const coresPool = [4, 6, 8, 12, 16];
  const memPool = [4, 8, 8]; // Chrome 对外最多报告 8
  const major = chromeMajor();
  const gpu = GPU_POOL[hash2 % GPU_POOL.length];
  // 完整版本号的 build/patch 部分按账号区分（UA 字符串本身按 Chrome 规范是缩减过的，所有人一致才正常）
  const patchPool = [58, 69, 92, 116, 117, 191];
  const fullVersion = `${major}.0.6723.${patchPool[hash % patchPool.length]}`;

  return {
    partition,
    countryCode: code,
    timezone: profile.timezone, // null = 不伪装
    lang: profile.lang,
    languages: profile.languages,
    acceptLanguage: buildAcceptLanguageHeader(profile),
    hardwareConcurrency: coresPool[hash % coresPool.length],
    deviceMemory: memPool[hash % memPool.length],
    canvasNoiseSeed: (hash % 7) + 1,
    noiseKey: (hash ^ 0x9e3779b9) >>> 0,
    webglVendor: gpu[0],
    webglRenderer: gpu[1],
    uaMajor: major,
    uaFullVersion: fullVersion,
    webrtcProtected: true,
    proxyMode: opts.proxyMode || 'unknown'
  };
}

// 生成注入到页面主世界的脚本（字符串）。在 document 任何脚本执行之前运行。
function buildInjectionScript(fp) {
  const cfg = JSON.stringify({
    lang: fp.lang,
    languages: fp.languages,
    cores: fp.hardwareConcurrency,
    mem: fp.deviceMemory,
    key: fp.noiseKey,
    vendor: fp.webglVendor,
    renderer: fp.webglRenderer
  });
  return `(function(C){
  'use strict';
  if (window.__qjgFp) return; 
  try { Object.defineProperty(window, '__qjgFp', { value: 1, enumerable: false }); } catch (e) {}

  // ---------- 让被改写的函数看起来仍是原生函数 ----------
  var nativeToString = Function.prototype.toString;
  var fakeNames = new WeakMap();
  function mask(fn, name) { fakeNames.set(fn, name); return fn; }
  var patchedToString = function toString() {
    if (fakeNames.has(this)) return 'function ' + fakeNames.get(this) + '() { [native code] }';
    return nativeToString.call(this);
  };
  fakeNames.set(patchedToString, 'toString');
  try { Object.defineProperty(Function.prototype, 'toString', { value: patchedToString, writable: true, configurable: true }); } catch (e) {}

  function defGetter(proto, prop, value) {
    try {
      var getter = mask(function () { return value; }, 'get ' + prop);
      Object.defineProperty(proto, prop, { get: getter, configurable: true, enumerable: true });
    } catch (e) {}
  }

  // ---------- navigator ----------
  var NP = Navigator.prototype;
  defGetter(NP, 'webdriver', false);
  defGetter(NP, 'language', C.lang);
  var langs = Object.freeze(C.languages.slice());
  defGetter(NP, 'languages', langs);
  defGetter(NP, 'hardwareConcurrency', C.cores);
  defGetter(NP, 'deviceMemory', C.mem);

  // ---------- 确定性噪点（同账号稳定，不同账号不同） ----------
  function prng(seed) {
    var s = seed >>> 0;
    return function () { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s; };
  }
  function perturb(data) {
    var rnd = prng(C.key ^ data.length);
    for (var i = 0; i < data.length; i += 4) {
      var r = rnd();
      if ((r & 31) === 0) { data[i + ((r >>> 8) % 3)] ^= 1; }
    }
  }

  // ---------- Canvas ----------
  try {
    var CtxP = CanvasRenderingContext2D.prototype;
    var origGID = CtxP.getImageData;
    CtxP.getImageData = mask(function getImageData() {
      var img = origGID.apply(this, arguments);
      try { perturb(img.data); } catch (e) {}
      return img;
    }, 'getImageData');

    var CanvasP = HTMLCanvasElement.prototype;
    var origToDataURL = CanvasP.toDataURL, origToBlob = CanvasP.toBlob;
    function noisyClone(src) {
      if (!src.width || !src.height || src.width * src.height > 4096 * 4096) return null;
      var t = document.createElement('canvas');
      t.width = src.width; t.height = src.height;
      var c = t.getContext('2d');
      c.drawImage(src, 0, 0);
      var img = origGID.call(c, 0, 0, t.width, t.height);
      perturb(img.data);
      c.putImageData(img, 0, 0);
      return t;
    }
    CanvasP.toDataURL = mask(function toDataURL() {
      try { var t = noisyClone(this); if (t) return origToDataURL.apply(t, arguments); } catch (e) {}
      return origToDataURL.apply(this, arguments);
    }, 'toDataURL');
    CanvasP.toBlob = mask(function toBlob() {
      try { var t = noisyClone(this); if (t) return origToBlob.apply(t, arguments); } catch (e) {}
      return origToBlob.apply(this, arguments);
    }, 'toBlob');
  } catch (e) {}

  // ---------- WebGL ----------
  function patchGL(proto) {
    if (!proto) return;
    var orig = proto.getParameter;
    proto.getParameter = mask(function getParameter(p) {
      if (p === 37445) return C.vendor;
      if (p === 37446) return C.renderer;
      return orig.apply(this, arguments);
    }, 'getParameter');
  }
  try { patchGL(window.WebGLRenderingContext && WebGLRenderingContext.prototype); } catch (e) {}
  try { patchGL(window.WebGL2RenderingContext && WebGL2RenderingContext.prototype); } catch (e) {}

  // ---------- Audio ----------
  try {
    var seen = new WeakSet();
    var origCCD = AudioBuffer.prototype.getChannelData;
    AudioBuffer.prototype.getChannelData = mask(function getChannelData() {
      var arr = origCCD.apply(this, arguments);
      if (!seen.has(arr)) {
        seen.add(arr);
        var rnd = prng(C.key);
        for (var i = 0; i < arr.length; i += 100) { arr[i] += ((rnd() % 1000) - 500) * 1e-9; }
      }
      return arr;
    }, 'getChannelData');
  } catch (e) {}
})(${cfg});`;
}

module.exports = {
  buildFingerprintForPartition,
  buildInjectionScript,
  buildAcceptLanguageHeader,
  REGION_PROFILES
};
