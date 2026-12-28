// 把指纹画像真正落实到某个 webContents：
//  - WebRTC 不泄漏真实 IP
//  - 时区 / 语言 / UA(含 Client Hints) 通过 CDP 在整个渲染进程(含 iframe、Worker)统一覆盖
const { buildAcceptLanguageHeader } = require('./fingerprint.cjs');

function buildUserAgent() {
  const major = String((process.versions && process.versions.chrome) || '130').split('.')[0];
  return `Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${major}.0.0.0 Safari/537.36`;
}

async function applyFingerprintToContents(contents, fp, log = () => {}) {
  if (!contents || contents.isDestroyed() || !fp) return { ok: false, reason: 'no-target' };
  const result = { ok: true, webrtc: null, timezone: null, ua: false };

  // 1) WebRTC：走代理的账号只允许经代理的 UDP；直连/系统代理只暴露公网出口，不暴露局域网 IP
  try {
    const policy = fp.proxyMode === 'fixed_servers' ? 'disable_non_proxied_udp' : 'default_public_interface_only';
    contents.setWebRTCIPHandlingPolicy(policy);
    result.webrtc = policy;
  } catch (e) {
    log('webrtc policy failed', e && e.message);
  }

  // 2) CDP 覆盖
  const dbg = contents.debugger;
  try {
    if (!dbg.isAttached()) dbg.attach('1.3');
  } catch (e) {
    log('debugger attach failed', e && e.message);
    return { ...result, ok: false, reason: 'debugger-attach-failed' };
  }

  const send = async (method, params) => {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        return await Promise.race([
          dbg.sendCommand(method, params),
          new Promise((_, rej) => setTimeout(() => rej(new Error('CDP timeout')), 8000))
        ]);
      } catch (e) {
        log(`${method} failed`, e && e.message);
        // 导航切换瞬间目标会短暂失效，稍后重试
        if (contents.isDestroyed() || !/target|closed/i.test(String(e && e.message))) return null;
        await new Promise((r) => setTimeout(r, 400));
      }
    }
    return null;
  };

  if (fp.timezone) {
    await send('Emulation.setTimezoneOverride', { timezoneId: fp.timezone });
    result.timezone = fp.timezone;
  } else {
    await send('Emulation.setTimezoneOverride', { timezoneId: '' });
  }
  await send('Emulation.setLocaleOverride', { locale: fp.lang });

  let ua = contents.getUserAgent() || '';
  if (!ua || /Electron|aihub|qianjige/i.test(ua)) {
    ua = buildUserAgent();
  }
  const params = { userAgent: ua, acceptLanguage: buildAcceptLanguageHeader(fp) };
  if (/Windows NT/.test(ua)) {
    const major = fp.uaMajor;
    params.userAgentMetadata = {
      brands: [
        { brand: 'Chromium', version: major },
        { brand: 'Google Chrome', version: major },
        { brand: 'Not_A Brand', version: '24' }
      ],
      fullVersionList: [
        { brand: 'Chromium', version: fp.uaFullVersion },
        { brand: 'Google Chrome', version: fp.uaFullVersion },
        { brand: 'Not_A Brand', version: '24.0.0.0' }
      ],
      fullVersion: fp.uaFullVersion,
      platform: 'Windows',
      platformVersion: '10.0.0',
      architecture: 'x86',
      model: '',
      mobile: false,
      bitness: '64',
      wow64: false
    };
  }
  await send('Emulation.setUserAgentOverride', params);
  result.ua = true;
  return result;
}

// 等页面首次加载稳定后再覆盖（首次导航期间发 CDP 命令会让目标失效，甚至导致页面加载失败）。
// 覆盖生效后，如果需要伪装时区且当前是真实页面，则重载一次，保证用户看到的第一个页面就是正确指纹。
async function applyFingerprintWhenReady(contents, fp, log = () => {}, { reload = true, timeoutMs = 15000 } = {}) {
  if (!contents || contents.isDestroyed()) return { ok: false, reason: 'destroyed' };
  const stable = () => !contents.isLoadingMainFrame() && !contents.isLoading() && !!contents.getURL();
  if (!stable()) {
    await new Promise((resolve) => {
      let done = false;
      const fin = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        contents.removeListener('dom-ready', fin);
        contents.removeListener('did-finish-load', fin);
        contents.removeListener('did-stop-loading', fin);
        contents.removeListener('did-fail-load', fin);
        contents.removeListener('destroyed', fin);
        resolve();
      };
      const timer = setTimeout(fin, timeoutMs);
      contents.once('dom-ready', fin);
      contents.once('did-finish-load', fin);
      contents.once('did-stop-loading', fin);
      contents.once('did-fail-load', fin);
      contents.once('destroyed', fin);
    });
  }
  if (contents.isDestroyed()) return { ok: false, reason: 'destroyed' };
  const res = await applyFingerprintToContents(contents, fp, log);
  const url = contents.getURL() || '';
  if (reload && res.ok && fp.timezone && url && !/^about:blank/i.test(url)) {
    await new Promise((resolve) => {
      let done = false;
      const fin = () => {
        if (done) return;
        done = true;
        clearTimeout(timer);
        contents.removeListener('did-finish-load', fin);
        contents.removeListener('did-stop-loading', fin);
        contents.removeListener('did-fail-load', fin);
        contents.removeListener('destroyed', fin);
        resolve();
      };
      const timer = setTimeout(fin, timeoutMs);
      contents.once('did-finish-load', fin);
      contents.once('did-stop-loading', fin);
      contents.once('did-fail-load', fin);
      contents.once('destroyed', fin);
      try { contents.reload(); } catch { fin(); }
    });
    res.reloaded = true;
  }
  return res;
}

module.exports = { applyFingerprintToContents, applyFingerprintWhenReady, buildUserAgent };



