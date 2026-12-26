// 根据出口国家/地区代码生成一致的浏览器防关联指纹画像（时区、语言、硬件特征与 Canvas 确定性噪点）

const REGION_PROFILES = {
  US: { timezone: 'America/Los_Angeles', tzOffset: 480, lang: 'en-US', languages: ['en-US', 'en'] },
  CA: { timezone: 'America/Toronto', tzOffset: 300, lang: 'en-CA', languages: ['en-CA', 'en'] },
  UK: { timezone: 'Europe/London', tzOffset: 0, lang: 'en-GB', languages: ['en-GB', 'en'] },
  GB: { timezone: 'Europe/London', tzOffset: 0, lang: 'en-GB', languages: ['en-GB', 'en'] },
  DE: { timezone: 'Europe/Berlin', tzOffset: -60, lang: 'de-DE', languages: ['de-DE', 'de', 'en'] },
  NL: { timezone: 'Europe/Amsterdam', tzOffset: -60, lang: 'nl-NL', languages: ['nl-NL', 'en'] },
  JP: { timezone: 'Asia/Tokyo', tzOffset: -540, lang: 'ja-JP', languages: ['ja-JP', 'ja', 'en'] },
  KR: { timezone: 'Asia/Seoul', tzOffset: -540, lang: 'ko-KR', languages: ['ko-KR', 'ko', 'en'] },
  SG: { timezone: 'Asia/Singapore', tzOffset: -480, lang: 'en-SG', languages: ['en-SG', 'zh-SG', 'en'] },
  HK: { timezone: 'Asia/Hong_Kong', tzOffset: -480, lang: 'zh-HK', languages: ['zh-HK', 'zh-TW', 'en'] },
  TW: { timezone: 'Asia/Taipei', tzOffset: -480, lang: 'zh-TW', languages: ['zh-TW', 'zh', 'en'] },
  CN: { timezone: 'Asia/Shanghai', tzOffset: -480, lang: 'zh-CN', languages: ['zh-CN', 'zh', 'en'] }
};

function stableHash(input) {
  let h = 2166136261;
  const s = String(input || 'default');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function buildFingerprintForPartition(partition, countryCode = 'SYS') {
  const code = (countryCode || 'SYS').toUpperCase();
  const profile = REGION_PROFILES[code] || REGION_PROFILES.US;
  const hash = stableHash(partition);
  const coresPool = [4, 6, 8, 12, 16];
  const memPool = [8, 16, 32];

  return {
    partition,
    countryCode: code,
    timezone: profile.timezone,
    tzOffset: profile.tzOffset,
    lang: profile.lang,
    languages: profile.languages,
    acceptLanguage: `${profile.languages[0]},${profile.languages[1] || 'en'};q=0.9`,
    hardwareConcurrency: coresPool[hash % coresPool.length],
    deviceMemory: memPool[hash % memPool.length],
    canvasNoiseSeed: (hash % 7) + 1,
    webrtcProtected: true
  };
}

module.exports = { buildFingerprintForPartition, REGION_PROFILES };
