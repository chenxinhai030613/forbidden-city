/* =========================================================================
   紫禁城 · 三维复原  —  main.js
   启动：渲染器 / 场景 / 相机 → 环境 → 分区域建造（带进度）→ UI → 渲染循环
   ========================================================================= */
(function () {
  'use strict';
  const FC = window.FC, T = THREE;
  const q = new URLSearchParams(location.search);

  /* ---------------- 渲染器 ---------------- */
  const renderer = new T.WebGLRenderer({
    antialias: true, powerPreference: 'high-performance', stencil: false,
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setSize(innerWidth, innerHeight);
  renderer.outputEncoding = T.sRGBEncoding;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.95;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.info.autoReset = false;
  document.getElementById('app').appendChild(renderer.domElement);
  FC.maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(parseFloat(q.get('fov') || '38'), innerWidth / innerHeight, 0.8, 9000);
  const clock = new T.Clock();
  FC.renderer = renderer; FC.scene = scene; FC.camera = camera;

  /* ---------------- 环境 ---------------- */
  let env;
  try {
    env = FC.env.create(renderer, scene);
    env.setCamera(camera);
    FC.envObj = env;
  } catch (err) {
    console.error('env init failed', err);
    window.__ERR.push('env: ' + (err.stack || err));
    scene.add(new T.HemisphereLight(0xffffff, 0x333333, 1));
    env = { update() { }, setTimeOfDay() { }, setCloud() { }, setCamera() { }, refreshEnv() { }, state: { t: 0.5 } };
  }

  /* ---------------- 区域建造 ---------------- */
  const AREA_ORDER = ['citadel', 'outercourt', 'innercourt', 'props'];
  const AREA_LABEL = { citadel: '城防 · 城墙角楼', outercourt: '外朝 · 三大殿', innercourt: '内廷 · 后三宫', props: '陈设 · 草木器物' };
  const only = q.get('only');
  const hotspots = [];
  const builtAreas = [];

  const nextFrame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

  async function buildAll() {
    const order = only ? [only] : AREA_ORDER;
    FC.ui.setProgress(0.04, '正在丈量宫城…');
    await nextFrame();
    for (let i = 0; i < order.length; i++) {
      const key = order[i];
      const area = FC.areas && FC.areas[key];
      if (!area) continue;
      FC.ui.setProgress(0.06 + (i / order.length) * 0.86, '正在营建　' + (AREA_LABEL[key] || area.name || key) + '…');
      await nextFrame();
      const t0 = performance.now();
      try {
        const batch = new FC.Batch();
        const list = area.build({
          batch, scene, L: FC.L, P: FC.P, mats: FC.mats, tex: FC.tex,
          arch: FC.arch, util: FC.util, rr: FC.rr, rng: FC.rng,
        }) || [];
        batch.finish(scene);
        for (const h of list) hotspots.push(h);
        builtAreas.push({ key, ms: Math.round(performance.now() - t0) });
        console.log('[build]', key, Math.round(performance.now() - t0) + 'ms', 'tris so far', renderer.info.render.triangles);
      } catch (err) {
        console.error('[build] ' + key + ' failed', err);
        window.__ERR.push('[build] ' + key + ': ' + (err.stack || err));
      }
      FC.ui.setProgress(0.06 + ((i + 1) / order.length) * 0.86, '…');
      await nextFrame();
    }
  }

  /* ---------------- UI ---------------- */
  function initUI() {
    FC.ui.init({ scene, camera, renderer, env, hotspots });
    // 初始视角
    const view = q.get('view');
    if (view && FC.ui.VIEWS[view]) {
      const v = FC.ui.VIEWS[view];
      FC.ui.ctl.target.set(v.target[0], v.target[1], v.target[2]);
      FC.ui.ctl.dTarget.copy(FC.ui.ctl.target);
      camera.position.set(v.pos[0], v.pos[1], v.pos[2]);
      const rel = new T.Vector3().subVectors(camera.position, FC.ui.ctl.target);
      FC.ui.ctl.radius = FC.ui.ctl.dRadius = rel.length();
      FC.ui.ctl.theta = FC.ui.ctl.dTheta = Math.atan2(rel.x, rel.z);
      FC.ui.ctl.phi = FC.ui.ctl.dPhi = Math.acos(M_clamp(rel.y / rel.length(), -1, 1));
      if (v.fov) { camera.fov = v.fov; camera.updateProjectionMatrix(); }
      FC.ui.setActiveView(view);
    }
    const camParam = q.get('cam');
    if (camParam) {
      const cp = camParam.split(',').map(Number);
      const lk = (q.get('look') || '0,0,0').split(',').map(Number);
      FC.ui.ctl.target.set(lk[0], lk[1], lk[2]);
      FC.ui.ctl.dTarget.copy(FC.ui.ctl.target);
      camera.position.set(cp[0], cp[1], cp[2]);
      const rel = new T.Vector3().subVectors(camera.position, FC.ui.ctl.target);
      FC.ui.ctl.radius = FC.ui.ctl.dRadius = rel.length();
      FC.ui.ctl.theta = FC.ui.ctl.dTheta = Math.atan2(rel.x, rel.z);
      FC.ui.ctl.phi = FC.ui.ctl.dPhi = Math.max(M_clamp(Math.acos(rel.y / rel.length()), 0.06, 1.5), 0.06);
    }
    if (q.get('time')) {
      const t = parseFloat(q.get('time'));
      env.setTimeOfDay(t);
      document.getElementById('tod').value = Math.round(t * 1000);
      document.getElementById('todLabel').textContent = '';
    }
    if (q.get('labels') === '0') document.getElementById('labelBtn').click();
    if (q.get('clouds') === '0') document.getElementById('cloudBtn').click();
    if (q.get('ui') === '0') document.getElementById('hud').style.display = 'none';
  }
  function M_clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  /* ---------------- 渲染循环 ---------------- */
  let running = false;
  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(0.06, clock.getDelta());
    env.update(dt);
    if (running && FC.ui.update) FC.ui.update(dt);
    renderer.info.reset();
    renderer.render(scene, camera);
  }

  /* ---------------- 启动 ---------------- */
  (async function boot() {
    try {
      await buildAll();
      if (env.decorate) env.decorate(scene);
      initUI();
      FC.ui.setProgress(1, '宫阙已成');
      await nextFrame();
      env.refreshEnv && env.refreshEnv();
      running = true;
      FC.ui.ready();
      animate();
      // 调试接口（截图/自动化用）
      FC.debug = {
        camera, scene, renderer, env, ui: FC.ui,
        view(name) { if (FC.ui.VIEWS[name]) { FC.ui.flyTo(name, 1); } },
        snap() { renderer.render(scene, camera); },
        stats() {
          return {
            tris: renderer.info.render.triangles, calls: renderer.info.render.calls,
            areas: builtAreas, hotspots: hotspots.length, err: window.__ERR,
          };
        },
      };
      if (only) {
        // 单区域调试模式：一次渲染后输出统计
        renderer.render(scene, camera);
      }
      window.__READY = 1;
    } catch (err) {
      console.error('boot failed', err);
      window.__ERR.push('boot: ' + (err.stack || err));
      const tip = document.getElementById('boottip');
      if (tip) tip.textContent = '启动异常：' + (err.message || err);
    }
  })();

  /* ---------------- 尺寸 ---------------- */
  addEventListener('resize', () => {
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(innerWidth, innerHeight);
  });

  window.__INFO = () => JSON.stringify(FC.debug ? FC.debug.stats() : { err: window.__ERR });
})();



