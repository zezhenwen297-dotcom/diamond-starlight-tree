// 画质自适应：按显卡能力分三档。想强制某一档可在网址后加 ?q=high / ?q=balanced / ?q=low
// high 档专为 RTX 40/50 系、Apple M 系、RX 7000 等独显/强核显准备：更高渲染分辨率、更细腻光晕、更锐利相框
const STORE_KEY = 'xinzuan_quality_v1';

export const TIERS = {
  high: {
    key: 'high',
    name: '高清',
    maxPixels: 8000000, // 约 4K 级别的渲染像素总量
    maxDPR: 2.5,
    aniso: 16,
    tex: 1200,
    tree: 36000,
    sea: 38000,
    thumb: 'thumb-hi',
    bloom: [0.52, 0.46, 0.72],
  },
  balanced: {
    key: 'balanced',
    name: '均衡',
    maxPixels: 3600000,
    maxDPR: 2,
    aniso: 8,
    tex: 900,
    tree: 24000,
    sea: 26000,
    thumb: 'thumb',
    bloom: [0.42, 0.38, 0.78],
  },
  low: {
    key: 'low',
    name: '流畅',
    maxPixels: 1600000,
    maxDPR: 1.5,
    aniso: 4,
    tex: 640,
    tree: 14000,
    sea: 15000,
    thumb: 'thumb',
    bloom: [0.34, 0.32, 0.82],
  },
};

function readGpu() {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return { name: '无 WebGL', strong: false, weak: true };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const name = (ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) || '';
    const r = gl.getParameter(gl.RENDERER) || '';
    try { gl.getExtension('WEBGL_lose_context')?.loseContext(); } catch { /* 忽略 */ }
    const s = `${name} ${r}`.toLowerCase();
    const software = /swiftshader|llvmpipe|software|basic render|microsoft basic|angle \(software/i.test(s);
    const strong = !software && /rtx\s*(20|30|40|50)\d0|nvidia.*\b(gtx|rtx)\b|apple m[1-9]|radeon rx\s*[67]\d{3}|radeon pro|intel arc|uhd 7[5-9]0|iris xe max/i.test(s);
    const weak = software || /intel.*(hd graphics (3|4|5|6)\d{0,2}|uhd graphics 6[0-3]0)|mali|adreno 5\d\d|powervr/i.test(s);
    return { name: name || r || '未知显卡', strong, weak, software };
  } catch {
    return { name: '未知显卡', strong: false, weak: false, software: false };
  }
}

let cached = null;

export function getQuality() {
  if (cached) return cached;
  const gpu = readGpu();
  let key = null;
  try {
    const fromUrl = new URLSearchParams(location.search).get('q');
    if (fromUrl && TIERS[fromUrl]) {
      key = fromUrl;
      localStorage.setItem(STORE_KEY, key);
    } else {
      const saved = localStorage.getItem(STORE_KEY);
      if (saved && TIERS[saved]) key = saved;
    }
  } catch { /* 隐私模式下忽略 */ }

  let auto = 'balanced';
  if (gpu.weak) auto = 'low';
  else if (gpu.strong) auto = 'high';

  const tierKey = key || auto;
  cached = { tier: tierKey, conf: TIERS[tierKey], gpu: gpu.name, auto, forced: !!key, software: !!gpu.software };
  return cached;
}
