// 星钻圣诞树 · 慢节奏星海绽开 + 外圈薄纱 + 碎钻北极星 + 360° 照片定位主引擎
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import {
  THEMES, TREE_BASE_Y, TREE_HEIGHT, TREE_BASE_R,
  buildTreeSandPositions, buildGalaxySea,
} from './config.js?v=17';
import {
  TREE_SAND_VERT, TREE_SAND_FRAG, SEA_VERT, SEA_FRAG,
  createNeedleStarTexture, buildSpiralRibbonGeometry,
} from './shaders.js?v=17';
import {
  createGossamerVeil, createDiamondPolaris, createFallingDiamonds,
} from './veil.js?v=17';
import { createStarEffects } from './effects.js?v=17';
import { createSantaSystem } from './santa.js?v=17';

let TREE_COUNT = 36000;
let SEA_COUNT = 38000;
const PHOTO_SIZES = [0.64, 0.38, 0.54, 0.42, 0.60, 0.36, 0.48, 0.58, 0.40, 0.46];

// 开场三幕舒缓节奏参数（总计约 11 秒）
const SEA_DUR = 3.8;      // 银河从漩涡中心慢慢绽开耗时
const LEAD_START = 1.6;   // 银河绽开近半时，领航星从容起飞
const LEAD_DUR = 7.8;     // 领航星优雅缓慢盘旋上升耗时（比之前慢一倍）
const LEAD_END = LEAD_START + LEAD_DUR; // 9.4s 落定树顶

import { getQuality } from './quality.js?v=17';
export function createStarlightScene(container, onPhotoClick) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#040b1e');
  scene.fog = new THREE.FogExp2('#040b1e', 0.011);
  const camera = new THREE.PerspectiveCamera(44, window.innerWidth / window.innerHeight, 0.1, 220);
  camera.position.set(0, 7.2, 30.2);
  camera.lookAt(0, 2.45, 0);

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'high-performance' });
  renderer.setSize(window.innerWidth, window.innerHeight);
  // 渲染分辨率按显卡档次自适应：强显卡（如 RTX 5060/4090、Apple M 系）跑满高分辨率，弱显卡自动降档保流畅
  const quality = getQuality();
  const Q = quality.conf;
  // 粒子数量同样按档位收敛：弱显卡少一些星点，肉眼几乎看不出差别，但填充率与顶点计算直接减半
  TREE_COUNT = Math.min(TREE_COUNT, Q.tree || TREE_COUNT);
  SEA_COUNT = Math.min(SEA_COUNT, Q.sea || SEA_COUNT);
  function pickPixelRatio() {
    const dpr = window.devicePixelRatio || 1;
    const area = window.innerWidth * window.innerHeight;
    let pr = Math.min(dpr, Q.maxDPR);
    while (pr > 1 && area * pr * pr > Q.maxPixels) pr -= 0.25;
    return Math.max(1, pr);
  }
  renderer.setPixelRatio(pickPixelRatio());
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  container.appendChild(renderer.domElement);

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloomPass = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), Q.bloom[0], Q.bloom[1], Q.bloom[2]);
  composer.addPass(bloomPass);

  const root = new THREE.Group();
  scene.add(root);

  const starTex = createNeedleStarTexture();
  const effects = createStarEffects(root, scene, starTex);
  const veil = createGossamerVeil(root);
  const polaris = createDiamondPolaris(root, starTex);
  const diamondSnow = createFallingDiamonds(scene);
  const santa = createSantaSystem(scene, null);
  const dpr = Math.min(window.devicePixelRatio || 1, Q.maxDPR);

  // 1. 脚下浩瀚螺旋银河涟漪星海（38000 颗细沙，慢慢旋转绽开）
  const seaData = buildGalaxySea(SEA_COUNT);
  const seaGeo = new THREE.BufferGeometry();
  seaGeo.setAttribute('position', new THREE.BufferAttribute(seaData.positions, 3));
  seaGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(SEA_COUNT * 3), 3));
  seaGeo.setAttribute('aRadius', new THREE.BufferAttribute(seaData.radii, 1));
  seaGeo.setAttribute('aCrest', new THREE.BufferAttribute(seaData.crestWeights, 1));
  seaGeo.setAttribute('aPhase', new THREE.BufferAttribute(seaData.phases, 1));
  const seaMat = new THREE.ShaderMaterial({
    vertexShader: SEA_VERT, fragmentShader: SEA_FRAG,
    uniforms: {
      uTime: { value: 0 }, uPixelRatio: { value: dpr },
      uSeaReveal: { value: 0 }, uPulseR: { value: 0 },
      uBass: { value: 0 }, uMid: { value: 0 }, uTreble: { value: 0 },
    },
    transparent: true, depthWrite: false, blending: THREE.NormalBlending, vertexColors: true,
  });
  const seaPoints = new THREE.Points(seaGeo, seaMat);
  root.add(seaPoints);

  // 2. 36000 颗极细碎钻树身
  const shapes = buildTreeSandPositions(TREE_COUNT);
  const curPos = new Float32Array(shapes.tree);
  let targetPos = shapes.tree;
  // 树身 36000 个点只在"开场成形/切换形态"时做插值；稳定后彻底停下，省下每帧 10.8 万次浮点运算 + 400KB 显存上传
  let morphActive = true;
  let morphUntil = 0;
  const treeGeo = new THREE.BufferGeometry();
  treeGeo.setAttribute('position', new THREE.BufferAttribute(curPos, 3));
  treeGeo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(TREE_COUNT * 3), 3));
  const treeSizes = Float32Array.from({ length: TREE_COUNT }, (_, i) =>
    shapes.isAccent[i] > 0.7 ? (4.6 + Math.random() * 4.2) : (1.55 + Math.random() * 1.95)
  );
  const treePhases = Float32Array.from({ length: TREE_COUNT }, () => Math.random() * Math.PI * 2);
  treeGeo.setAttribute('aSize', new THREE.BufferAttribute(treeSizes, 1));
  treeGeo.setAttribute('aPhase', new THREE.BufferAttribute(treePhases, 1));
  treeGeo.setAttribute('aBirth', new THREE.BufferAttribute(shapes.births, 1));
  treeGeo.setAttribute('aHeight', new THREE.BufferAttribute(shapes.heights, 1));
  treeGeo.setAttribute('aAccent', new THREE.BufferAttribute(shapes.isAccent, 1));

  const treeMat = new THREE.ShaderMaterial({
    vertexShader: TREE_SAND_VERT, fragmentShader: TREE_SAND_FRAG,
    uniforms: { uTime: { value: 0 }, uPixelRatio: { value: dpr }, uGrow: { value: 0 }, uSweep: { value: 0 }, uBeat: { value: 0 } },
    transparent: true, depthWrite: false, blending: THREE.NormalBlending, vertexColors: true,
  });
  root.add(new THREE.Points(treeGeo, treeMat));

  // 3. 两条极纤细流光银丝
  const ribbonMat1 = new THREE.LineBasicMaterial({ color: 0xe6f5ff, transparent: true, opacity: 0.3 });
  const ribbonMat2 = new THREE.LineBasicMaterial({ color: 0xb7e4ff, transparent: true, opacity: 0.16 });
  const ribbonGeo1 = buildSpiralRibbonGeometry(5.5, 0, 1.035, 420);
  const ribbonGeo2 = buildSpiralRibbonGeometry(3.8, Math.PI, 1.07, 420);
  const ribbon1 = new THREE.Line(ribbonGeo1, ribbonMat1);
  const ribbon2 = new THREE.Line(ribbonGeo2, ribbonMat2);
  root.add(ribbon1, ribbon2);

  // 4. 动态满钻雪花相框小吊坠（支持 0 张空相册、文件夹自动扫图、网页随时多选追加）
  const photoGroup = new THREE.Group();
  root.add(photoGroup);
  let photoMeshes = [];
  let photos = [];
  const loader = new THREE.TextureLoader();
  // 相框图片的加载队列：最多 4 张并发，失败自动换源重试（弱网/弱显卡上不会集体空白）
  const photoLoadQueue = [];
  let photoLoadsActive = 0;
  function pumpPhotoQueue() {
    while (photoLoadsActive < 4 && photoLoadQueue.length) {
      const job = photoLoadQueue.shift();
      photoLoadsActive++;
      job(() => { photoLoadsActive--; pumpPhotoQueue(); });
    }
  }
  function loadPhotoTexture(ld, urls, onTex, done) {
    let i = 0;
    const next = () => {
      if (i >= urls.length) return done();
      const u = urls[i++];
      ld.load(u, (tex) => { onTex(tex); done(); }, undefined, () => setTimeout(next, 700));
    };
    next();
  }
  const realFrameTex = loader.load('./assets/diamond-frame.webp', (t) => { t.colorSpace = THREE.SRGBColorSpace; });
  let photosVisible = true;
  let hiddenPhotoIdx = -1;

  const FRAME_ASPECT = 622 / 878;
  function rebuildPhotos(newList) {
    photoLoadQueue.length = 0; // 丢弃上一批还没加载完的请求
    // 清理旧挂件释放显存
    while (photoGroup.children.length) {
      const cg = photoGroup.children[0];
      cg.traverse((obj) => {
        if (obj.geometry) obj.geometry.dispose();
        if (obj.material) {
          if (obj.material.map && obj.material.map !== realFrameTex) obj.material.map.dispose();
          obj.material.dispose();
        }
      });
      photoGroup.remove(cg);
    }
    photoMeshes = [];
    photos = Array.isArray(newList) ? newList : [];
    const total = photos.length;
    if (!total) return;

    photos.forEach((item, idx) => {
      const t = total === 1 ? 0.45 : (0.08 + (idx / (total - 1)) * 0.78);
      const y = TREE_BASE_Y + t * TREE_HEIGHT;
      const r = (1 - t) * TREE_BASE_R + 0.44;
      const angle = idx * 2.39996 + 0.5;
      const baseSize = PHOTO_SIZES[idx % PHOTO_SIZES.length] * (1.12 - t * 0.28);

      const fh = baseSize * 1.38;
      const fw = fh * FRAME_ASPECT;
      const pw = fw * 0.765;
      const ph = fh * 0.745;
      const boxAsp = pw / ph;

      const cardGroup = new THREE.Group();
      cardGroup.position.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
      cardGroup.scale.setScalar(introTime >= LEAD_END ? 1.0 : 0.001);

      const rimMat = new THREE.MeshBasicMaterial({ map: realFrameTex, transparent: true, alphaTest: 0.03, depthWrite: false });
      const rimMesh = new THREE.Mesh(new THREE.PlaneGeometry(fw, fh), rimMat);
      rimMesh.position.z = 0.014;

      const picMat = new THREE.MeshBasicMaterial({ color: 0xdddddd });
      const picMesh = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), picMat);
      picMesh.position.set(0, -fh * 0.058, 0.004);
      picMesh.userData = { photoIndex: idx, item };
      rimMesh.userData = { photoIndex: idx, item };
      cardGroup.add(picMesh, rimMesh);

      const applyTex = (srcTex) => {
        let tex = srcTex;
        const img = srcTex.image;
        // 显存安全阀：贴图长边超过当前档位上限都先缩下来（强显卡可到 1600，弱机 768）
        if (img && img.width && img.height) {
          const longest = Math.max(img.width, img.height);
          if (longest > Q.tex) {
            const scale = Q.tex / longest;
            const cv = document.createElement('canvas');
            cv.width = Math.round(img.width * scale);
            cv.height = Math.round(img.height * scale);
            cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
            tex = new THREE.CanvasTexture(cv);
            tex.image = cv;
          }
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        // 让照片在倾斜/远处也保持锐利：各向异性过滤 + 完整 mipmap
        tex.anisotropy = Math.min(Q.aniso, renderer.capabilities.getMaxAnisotropy());
        tex.generateMipmaps = true;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.needsUpdate = true;
        const iw = tex.image?.width, ih = tex.image?.height;
        if (iw && ih) {
          const imgAsp = iw / ih;
          if (imgAsp > boxAsp) {
            tex.repeat.set(boxAsp / imgAsp, 1);
            tex.offset.set((1 - boxAsp / imgAsp) / 2, 0);
          } else {
            tex.repeat.set(1, imgAsp / boxAsp);
            tex.offset.set(0, (1 - imgAsp / boxAsp) / 2);
          }
        }
        picMat.color.setRGB(0.92, 0.92, 0.92);
        if (picMat.map && picMat.map !== tex) picMat.map.dispose();
        picMat.map = tex;
        picMat.needsUpdate = true;
      };
      // 树上的相框优先用轻量缩略图，失败时退回原图，再失败退回占位图；限并发 4，避免弱网把 30 张图全挤出错误
      const urls = [item.thumbUrl, item.url, item.fallbackUrl].filter(Boolean);
      photoLoadQueue.push((finish) => loadPhotoTexture(loader, urls, applyTex, finish));
      pumpPhotoQueue();

      const nebAng = idx * 2.39996, nebR = 6.8 + (idx % 3) * 2.0;
      cardGroup.userData = {
        heightNorm: t,
        tilt: ((idx % 5) - 2) * 0.045,
        treePos: cardGroup.position.clone(),
        nebulaPos: new THREE.Vector3(Math.cos(nebAng) * nebR, -1.5 + t * 9.5, Math.sin(nebAng) * nebR),
      };
      photoGroup.add(cardGroup);
      photoMeshes.push(picMesh, rimMesh);
    });
  }

  // 主题、形态与开场导演状态机
  let activeTheme = 'silver', activeShape = 'tree', introTime = 0, introLandedBurst = false;

  function replayIntro() {
    introTime = 0;
    introLandedBurst = false;
    treeMat.uniforms.uGrow.value = 0;
    treeMat.uniforms.uSweep.value = 0;
    seaMat.uniforms.uSeaReveal.value = 0;
    seaMat.uniforms.uPulseR.value = 0;
    ribbonGeo1.setDrawRange(0, 0);
    ribbonGeo2.setDrawRange(0, 0);
    veil.update(0, 0);
    effects.resetTrail();
    photoGroup.children.forEach((cg) => cg.scale.setScalar(0.001));
    if (activeShape !== 'tree') setShape('tree');
  }

  function setTheme(key) {
    if (!THEMES[key]) return;
    activeTheme = key;
    const th = THEMES[key];
    document.documentElement.style.setProperty('--bg-top', th.bgTop);
    document.documentElement.style.setProperty('--bg-mid', th.bgMid);
    document.documentElement.style.setProperty('--bg-bot', th.bgBot);
    document.documentElement.style.setProperty('--accent', th.accent);
    document.documentElement.style.setProperty('--title-glow', th.titleGlow);
    const arcStop = document.getElementById('arcStopMid');
    if (arcStop) arcStop.setAttribute('stop-color', th.accent);
    scene.background.set(th.sceneBg);
    scene.fog.color.set(th.sceneBg);

    ribbonMat1.color.set(th.ribbonColor);
    ribbonMat2.color.set(th.accent);
    veil.setTheme(th);
    polaris.setTheme(th);
    diamondSnow.setTheme(th);
    santa.setTheme(th);
    effects.setEffectTheme(key, th);

    const tc = new THREE.Color();
    const colAttr = treeGeo.attributes.color;
    for (let i = 0; i < TREE_COUNT; i++) {
      tc.set(th.treeColors[i % th.treeColors.length]);
      colAttr.setXYZ(i, tc.r, tc.g, tc.b);
    }
    colAttr.needsUpdate = true;

    const cDeep = new THREE.Color(th.seaDeep), cMid = new THREE.Color(th.seaMid), cCrest = new THREE.Color(th.seaCrest);
    const seaCol = seaGeo.attributes.color;
    for (let i = 0; i < SEA_COUNT; i++) {
      const w = seaData.crestWeights[i];
      if (w < 0.55) tc.copy(cDeep).lerp(cMid, w / 0.55);
      else tc.copy(cMid).lerp(cCrest, (w - 0.55) / 0.45);
      seaCol.setXYZ(i, tc.r, tc.g, tc.b);
    }
    seaCol.needsUpdate = true;
  }

  function setShape(key) {
    if (!shapes[key]) return;
    activeShape = key;
    targetPos = shapes[key];
    morphActive = true;
    morphUntil = performance.now() + 2400; // 切换形态时只插值 2.4 秒，之后静止
    const isTree = key === 'tree';
    ribbon1.visible = isTree;
    ribbon2.visible = isTree;
    veil.group.visible = isTree;
    polaris.group.visible = isTree;
    if (!isTree && introTime < LEAD_END) {
      introTime = LEAD_END + 1.5;
      treeMat.uniforms.uGrow.value = 1;
      seaMat.uniforms.uSeaReveal.value = 1;
      effects.updateLeadStar(1, false, 0, false);
    }
  }

  function setPhotosVisible(v) { photosVisible = v; photoGroup.visible = v; }
  function setPhotoHiddenIndex(idx) { hiddenPhotoIdx = idx; }

  // 算出树上第 idx 张照片在屏幕中心坐标系下的实时偏移像素（供 360° 旋飞出入使用）
  const projVec = new THREE.Vector3();
  function getPhotoScreenOffset(idx) {
    const cg = photoGroup.children[idx];
    if (!cg) return { dx: 0, dy: 80 };
    root.updateMatrixWorld();
    cg.getWorldPosition(projVec);
    projVec.project(camera);
    return {
      dx: projVec.x * (window.innerWidth * 0.5),
      dy: -projVec.y * (window.innerHeight * 0.5),
    };
  }

  setTheme('silver');
  replayIntro();

  const ctrl = {
    rotY: 0, rotX: 0.02, targetRotY: 0, targetRotX: 0.02,
    zoom: 30.2, targetZoom: 30.2, autoSpin: true,
    beat: 0, bass: 0, mid: 0, treble: 0,
  };
  const raycaster = new THREE.Raycaster(), pointer = new THREE.Vector2();
  function hitTestPhoto(clientX, clientY) {
    if (!photosVisible) return false;
    pointer.x = (clientX / window.innerWidth) * 2 - 1;
    pointer.y = -(clientY / window.innerHeight) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(photoMeshes, false);
    if (hits.length && hits[0].object.userData.photoIndex !== undefined) {
      onPhotoClick(hits[0].object.userData.photoIndex);
      return true;
    }
    return false;
  }

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
    composer.setSize(window.innerWidth, window.innerHeight);
  });

  const invRootQuat = new THREE.Quaternion();
  const clock = new THREE.Clock();

  // 帧率监护：低于 45fps 自动逐级降渲染分辨率 → 关光晕 → 减特效密度，保证弱机也不卡
  // 注意：切到后台、窗口被遮挡时浏览器会把 rAF 限速到 1~2fps，这种"假掉帧"必须忽略，否则一回来就被降到最低画质
  const perf = { fps: 60, level: 0, frames: 0, acc: 0, lastTs: performance.now(), low: 0, high: 0 };
  const basePixelRatio = renderer.getPixelRatio();
  function applyPerfLevel() {
    const pr = perf.level <= 0
      ? basePixelRatio
      : (perf.level === 1 ? Math.max(1, basePixelRatio * 0.8) : Math.max(1, basePixelRatio * 0.62));
    renderer.setPixelRatio(pr);
    composer.setSize(window.innerWidth, window.innerHeight);
    if (bloomPass) bloomPass.enabled = perf.level < 2;
    effects.setFxDensity(perf.level >= 3 ? 0.55 : 1);
  }

  function animate() {
    requestAnimationFrame(animate);
    const nowTs = performance.now();
    perf.acc += nowTs - perf.lastTs;
    perf.lastTs = nowTs;
    perf.frames += 1;
    if (perf.acc >= 1500) {
      perf.fps = (perf.frames * 1000) / perf.acc;
      perf.frames = 0;
      perf.acc = 0;
      const throttle = document.visibilityState !== 'visible' || perf.fps < 8;
      if (!throttle) {
        if (perf.fps < 45) {
          perf.low += 1;
          perf.high = 0;
          if (perf.low >= 2 && perf.level < 3) { perf.level += 1; perf.low = 0; applyPerfLevel(); }
        } else if (perf.fps > 56) {
          perf.high += 1;
          perf.low = 0;
          if (perf.high >= 6 && perf.level > 0) { perf.level -= 1; perf.high = 0; applyPerfLevel(); }
        } else {
          perf.low = 0;
          perf.high = 0;
        }
      } else {
        perf.low = 0;
      }
    }
    const dt = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.elapsedTime;
    introTime += dt;

    treeMat.uniforms.uTime.value = elapsed;
    treeMat.uniforms.uBeat.value = ctrl.beat;
    seaMat.uniforms.uTime.value = elapsed;
    seaMat.uniforms.uBass.value = ctrl.bass;
    seaMat.uniforms.uMid.value = ctrl.mid;
    seaMat.uniforms.uTreble.value = ctrl.treble;

    // 1. 银河星海从容旋转绽开（0 ~ 3.8s）
    const seaRaw = Math.min(1, introTime / SEA_DUR);
    seaMat.uniforms.uSeaReveal.value = seaRaw * seaRaw * (3 - 2 * seaRaw);

    // 2. 领航星优雅缓慢螺旋上升（1.6s ~ 9.4s）→ 落定树顶碎钻北极星绽放
    let grow = 0, starOpacity = 0, starScale = 0.001;
    if (introTime < LEAD_START) {
      const pre = Math.max(0, (introTime - 0.8) / (LEAD_START - 0.8));
      effects.updateLeadStar(0, pre > 0.01, pre, pre > 0.5 && Math.random() < 0.35);
    } else if (introTime < LEAD_END) {
      const p = (introTime - LEAD_START) / LEAD_DUR;
      grow = 0.25 * p + 0.75 * (0.5 - 0.5 * Math.cos(p * Math.PI));
      treeMat.uniforms.uGrow.value = grow;
      ribbonGeo1.setDrawRange(0, Math.floor(grow * 421));
      ribbonGeo2.setDrawRange(0, Math.floor(Math.max(0, grow - 0.06) / 0.94 * 421));
      effects.updateLeadStar(grow, true, 1.0, true);
    } else {
      grow = 1.0;
      treeMat.uniforms.uGrow.value = 1.0;
      ribbonGeo1.setDrawRange(0, 421);
      ribbonGeo2.setDrawRange(0, 421);
      const after = introTime - LEAD_END;
      if (!introLandedBurst && activeShape === 'tree') {
        introLandedBurst = true;
        effects.emitSparkBurst(0, TREE_BASE_Y + TREE_HEIGHT + 0.52, 0, 95, 1.65, 0.3);
      }
      const leadFade = Math.max(0, 1 - after / 0.65);
      effects.updateLeadStar(1.0, leadFade > 0.01, leadFade, false);
      const pop = Math.min(1, after / 0.85);
      const easeOut = 1 - Math.pow(1 - pop, 3);
      starOpacity = easeOut;
      starScale = easeOut * (1.0 + 0.06 * Math.sin(elapsed * 2.5) + ctrl.beat * 0.18);
      treeMat.uniforms.uSweep.value = Math.min(1.2, after * 0.75);
      seaMat.uniforms.uPulseR.value = Math.min(28, after * 14.0);
    }

    veil.update(elapsed, grow);

    // 缓缓优雅自转
    if (ctrl.autoSpin) ctrl.targetRotY += dt * (introTime < LEAD_END ? 0.12 : 0.16);
    ctrl.rotY += (ctrl.targetRotY - ctrl.rotY) * 0.08;
    ctrl.rotX += (ctrl.targetRotX - ctrl.rotX) * 0.08;
    ctrl.zoom += (ctrl.targetZoom - ctrl.zoom) * 0.08;
    root.rotation.set(ctrl.rotX, ctrl.rotY, 0);
    seaPoints.rotation.y = elapsed * 0.045;
    camera.position.z = ctrl.zoom;
    camera.position.y = 7.2 * (ctrl.zoom / 30.2);
    camera.lookAt(0, 2.45, 0);

    invRootQuat.copy(root.quaternion).invert();
    polaris.update(elapsed, starOpacity, starScale, invRootQuat, camera.quaternion);

    const speed = Math.min(1, dt * 3.6);
    if (morphActive) {
      const posArr = treeGeo.attributes.position.array;
      for (let i = 0; i < posArr.length; i++) posArr[i] += (targetPos[i] - posArr[i]) * speed;
      treeGeo.attributes.position.needsUpdate = true;
      if (introTime > LEAD_END + 2.5 && performance.now() > morphUntil) morphActive = false;
    }

    const targetPhotoScale = activeShape === 'tree' ? 1.0 : 2.15;
    photoGroup.children.forEach((cg, idx) => {
      const dst = activeShape === 'tree' ? cg.userData.treePos : cg.userData.nebulaPos;
      cg.position.lerp(dst, speed * 0.9);
      cg.position.y += Math.sin(elapsed * 1.3 + idx) * 0.0016;
      const shouldShow = grow >= cg.userData.heightNorm && idx !== hiddenPhotoIdx;
      const goal = shouldShow ? targetPhotoScale : 0.001;
      cg.scale.setScalar(THREE.MathUtils.lerp(cg.scale.x, goal, Math.min(1, dt * 6.0)));
      cg.quaternion.copy(invRootQuat).multiply(camera.quaternion);
      cg.rotateZ(cg.userData.tilt + Math.sin(elapsed * 1.1 + idx) * 0.03);
    });

    diamondSnow.update(dt, elapsed);
    santa.update(dt, elapsed);
    effects.updateTransients(dt, elapsed);
    composer.render();
  }
  animate();

  // 调试探针：便于排查"是否真的在渲染/是否被降档"，平时不占资源
  try {
    window.__xinzuan = {
      perf, quality: quality.tier, conf: Q,
      intro: () => introTime, morphing: () => morphActive,
      pixelRatio: () => renderer.getPixelRatio(),
      triangles: () => renderer.info.render.triangles,
      calls: () => renderer.info.render.calls,
    };
  } catch { /* 忽略 */ }

  return {
    setTheme, setShape, setPhotosVisible, setPhotoHiddenIndex, getPhotoScreenOffset, replayIntro, rebuildPhotos,
    triggerDiamondRain: () => effects.triggerDiamondRain(8.0),
    triggerSanta: () => santa.launchSanta(),
    spawnFirework: () => effects.spawnFirework(),
    launchWishStar: () => effects.launchWishStar(activeTheme),
    hitTestPhoto, ctrl, perf,
    setFxDensity: (d) => effects.setFxDensity(d),
    get photos() { return photos; },
  };
}
