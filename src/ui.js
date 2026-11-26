/* =========================================================================
   紫禁城 · 三维复原  —  ui.js
   交互：轨道相机、视角预设、自动巡游、时辰滑块、建筑标注、启动进度、FPS。
   ========================================================================= */
(function () {
  'use strict';
  const T = THREE, FC = window.FC, M = FC.math;

  const UI = (FC.ui = {});
  const $ = (id) => document.getElementById(id);
  const 阶段名 = (t) => {
    if (t < 0.13) return '子夜';
    if (t < 0.22) return '黎明';
    if (t < 0.30) return '日出';
    if (t < 0.40) return '清晨';
    if (t < 0.58) return '正午';
    if (t < 0.68) return '午后';
    if (t < 0.78) return '黄昏';
    if (t < 0.84) return '日落';
    if (t < 0.92) return '暮色';
    return '夜晚';
  };

  /* ---------------- 启动进度（须在 init 之前可用） ---------------- */
  UI.setProgress = (p, text) => {
    const bar = bootbar, tip = boottip;
    if (bar) bar.style.width = (p * 100).toFixed(1) + '%';
    if (tip && text) tip.textContent = text;
  };
  UI.ready = () => {
    const boot = boot;
    if (!boot) return;
    boot.classList.add('hide');
    hud.classList.add('on');
    setTimeout(() => { boot.style.display = 'none'; }, 1100);
    setTimeout(() => {
      const tb = tipbar;
      if (!tb) return;
      tb.textContent = '拖拽环视 · 滚轮远近 · 点击标注阅读';
      tb.classList.add('on');
      setTimeout(() => tb.classList.remove('on'), 5200);
    }, 1800);
  };

  const VIEWS = {
    axis: { name: '中轴全景', pos: [0, 205, 855], target: [0, 12, 150], fov: 30 },
    taihe: { name: '太和殿', pos: [-158, 72, 232], target: [0, 26, 70], fov: 36 },
    jiao: { name: '角楼', pos: [318, 62, 690], target: [374, 14, 488], fov: 34 },
    aerial: { name: '鸟瞰紫禁', pos: [430, 560, 830], target: [0, 0, 20], fov: 38 },
    garden: { name: '御花园', pos: [96, 62, -168], target: [0, 9, -292], fov: 42 },
    wumen: { name: '午门', pos: [0, 58, 742], target: [0, 26, 468], fov: 32 },
  };
  const TOUR = ['aerial', 'axis', 'taihe', 'wumen', 'jiao', 'garden'];

  UI.init = function (opts) {
    const { scene, camera, renderer, env, hotspots } = opts;
    UI.scene = scene; UI.camera = camera; UI.renderer = renderer; UI.env = env;
    UI.hotspots = hotspots || [];

    /* ---------------- 轨道相机 ---------------- */
    const ctl = (UI.ctl = {
      target: new T.Vector3(0, 12, 120),
      theta: 0, phi: M.deg(72), radius: 900,
      dTarget: new T.Vector3(0, 12, 120), dTheta: 0, dPhi: M.deg(72), dRadius: 900,
      flying: null, enabled: true,
    });
    let cam0 = VIEWS.axis;
    ctl.target.set(cam0.target[0], cam0.target[1], cam0.target[2]);
    ctl.dTarget.copy(ctl.target);
    const p0 = new T.Vector3(cam0.pos[0], cam0.pos[1], cam0.pos[2]);
    const rel = new T.Vector3().subVectors(p0, ctl.target);
    ctl.radius = rel.length();
    ctl.theta = Math.atan2(rel.x, rel.z);
    ctl.phi = Math.acos(M.clamp(rel.y / ctl.radius, -1, 1));
    ctl.dRadius = ctl.radius; ctl.dTheta = ctl.theta; ctl.dPhi = ctl.phi;

    const dom = renderer.domElement;
    let mode = 0, lastX = 0, lastY = 0, pid = null;
    dom.style.cursor = 'grab';
    dom.addEventListener('contextmenu', (e) => e.preventDefault());
    dom.addEventListener('pointerdown', (e) => {
      mode = e.button === 2 || e.shiftKey ? 2 : 1;
      lastX = e.clientX; lastY = e.clientY; pid = e.pointerId;
      dom.setPointerCapture(pid);
      dom.style.cursor = mode === 2 ? 'move' : 'grabbing';
      ctl.flying = null;
    });
    dom.addEventListener('pointerup', (e) => {
      mode = 0; dom.style.cursor = 'grab';
      try { dom.releasePointerCapture(pid); } catch (_) { }
    });
    dom.addEventListener('pointermove', (e) => {
      if (!mode) return;
      const dx = e.clientX - lastX, dy = e.clientY - lastY;
      lastX = e.clientX; lastY = e.clientY;
      if (mode === 1) {
        ctl.dTheta -= dx * 0.0042;
        ctl.dPhi -= dy * 0.0038;
        ctl.dPhi = M.clamp(ctl.dPhi, M.deg(5), M.deg(88));
      } else {
        const scale = ctl.dRadius * 0.0016;
        const right = new T.Vector3().setFromMatrixColumn(camera.matrix, 0);
        const up = new T.Vector3().setFromMatrixColumn(camera.matrix, 1);
        ctl.dTarget.addScaledVector(right, -dx * scale);
        ctl.dTarget.addScaledVector(up, dy * scale);
        ctl.dTarget.x = M.clamp(ctl.dTarget.x, -700, 700);
        ctl.dTarget.z = M.clamp(ctl.dTarget.z, -800, 800);
        ctl.dTarget.y = M.clamp(ctl.dTarget.y, 0, 140);
      }
    });
    dom.addEventListener('wheel', (e) => {
      e.preventDefault();
      ctl.dRadius *= Math.exp(M.clamp(e.deltaY, -220, 220) * 0.0012);
      ctl.dRadius = M.clamp(ctl.dRadius, 26, 2900);
      ctl.flying = null;
    }, { passive: false });

    // 双指触控
    let touchDist = 0;
    dom.addEventListener('touchmove', (e) => {
      if (e.touches.length === 2) {
        const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
        if (touchDist) {
          ctl.dRadius *= touchDist / d;
          ctl.dRadius = M.clamp(ctl.dRadius, 26, 2900);
        }
        touchDist = d;
      }
    }, { passive: true });
    dom.addEventListener('touchend', () => { touchDist = 0; });

    /* ---------------- 视角切换 ---------------- */
    function flyTo(view, dur) {
      const v = typeof view === 'string' ? VIEWS[view] : view;
      if (!v) return;
      const endPos = new T.Vector3(v.pos[0], v.pos[1], v.pos[2]);
      const endTarget = new T.Vector3(v.target[0], v.target[1], v.target[2]);
      ctl.flying = {
        p0: camera.position.clone(), t0: ctl.target.clone(),
        p1: endPos, t1: endTarget,
        f0: camera.fov, f1: v.fov || 38,
        start: performance.now(), dur: dur || 2100,
      };
      UI.setActiveView(v.key || null);
    }
    UI.flyTo = flyTo;
    UI.setActiveView = (key) => {
      document.querySelectorAll('#views button').forEach((b) => b.classList.toggle('on', b.dataset.view === key));
    };
    document.querySelectorAll('#views button').forEach((btn) => {
      btn.addEventListener('click', () => {
        UI.tour.on = false; $('tourBtn').classList.remove('on'); $('tourBtn').textContent = '开启';
        flyTo(btn.dataset.view);
      });
    });

    /* ---------------- 时辰 ---------------- */
    const tod = $('tod');
    tod.value = Math.round(env.state.t * 1000);
    const syncTod = () => {
      const t = parseFloat(tod.value) / 1000;
      env.setTimeOfDay(t);
      $('todLabel').textContent = 阶段名(t);
    };
    tod.addEventListener('input', syncTod);
    env.setTimeOfDay(parseFloat(tod.value) / 1000);
    $('todLabel').textContent = 阶段名(parseFloat(tod.value) / 1000);

    /* ---------------- 云 / 标注 ---------------- */
    let labelsOn = true;
    $('labelBtn').addEventListener('click', (e) => {
      labelsOn = !labelsOn;
      e.currentTarget.classList.toggle('on', labelsOn);
      e.currentTarget.textContent = labelsOn ? '开启' : '关闭';
      labelEls.forEach((l) => l.classList.toggle('off', !labelsOn));
    });
    $('cloudBtn').addEventListener('click', (e) => {
      const on = !e.currentTarget.classList.contains('on');
      e.currentTarget.classList.toggle('on', on);
      e.currentTarget.textContent = on ? '开启' : '关闭';
      env.setCloud(on);
    });

    /* ---------------- 自动巡游 ---------------- */
    UI.tour = { on: false, idx: 0, next: 0 };
    $('tourBtn').addEventListener('click', (e) => {
      UI.tour.on = !UI.tour.on;
      e.currentTarget.classList.toggle('on', UI.tour.on);
      e.currentTarget.textContent = UI.tour.on ? '关闭' : '开启';
      if (UI.tour.on) {
        UI.tour.idx = 0; UI.tour.next = 0;
      }
    });

    /* ---------------- 热点标注 ---------------- */
    const labels = $('labels');
    const labelEls = UI.hotspots.map((h, i) => {
      const el = document.createElement('div');
      el.className = 'hot';
      el.innerHTML = `<i></i><span>${h.name}</span>`;
      el.addEventListener('click', (ev) => {
        ev.stopPropagation();
        showCard(h);
      });
      labels.appendChild(el);
      return el;
    });
    // 标注位置微调（角楼等在屋顶上方）
    const hotPos = UI.hotspots.map((h) => new T.Vector3(h.pos[0], h.pos[1], h.pos[2]));

    const card = $('card');
    function showCard(h) {
      $('cardName').textContent = h.name;
      $('cardEn').textContent = h.en || '';
      $('cardDesc').textContent = h.desc || '';
      card.classList.add('on');
    }
    $('cardClose').addEventListener('click', () => card.classList.remove('on'));
    UI.showCard = showCard;
    UI.hideCard = () => card.classList.remove('on');

    /* ---------------- 键盘 ---------------- */
    window.addEventListener('keydown', (e) => {
      const keys = { '1': 'axis', '2': 'taihe', '3': 'jiao', '4': 'aerial', '5': 'garden', '6': 'wumen' };
      if (keys[e.key]) { flyTo(keys[e.key]); }
      if (e.key === 'r' || e.key === 'R') { flyTo('axis'); }
      if (e.key === 'Escape') UI.hideCard();
    });

    /* ---------------- 启动进度 ---------------- */
    let fpsAcc = 0, fpsN = 0, fpsT = 0;
    UI.setProgress = (p, text) => {
      $('bootbar').style.width = (p * 100).toFixed(1) + '%';
      if (text) $('boottip').textContent = text;
    };
    UI.ready = () => {
      $('boot').classList.add('hide');
      $('hud').classList.add('on');
      setTimeout(() => { $('boot').style.display = 'none'; }, 1100);
      setTimeout(() => {
        const tb = $('tipbar');
        tb.textContent = '拖拽环视 · 滚轮远近 · 点击标注阅读';
        tb.classList.add('on');
        setTimeout(() => tb.classList.remove('on'), 5200);
      }, 1800);
    };

    UI.update = function (dt) {
      // 自动巡游
      if (UI.tour.on) {
        const now = performance.now();
        if (now > UI.tour.next) {
          const key = TOUR[UI.tour.idx % TOUR.length];
          flyTo(key, 2400);
          UI.tour.idx++;
          UI.tour.next = now + 8200;
        }
        // 巡游时缓慢侧移
        if (!ctl.flying) ctl.dTheta += dt * 0.022;
      }
      // 相机插值
      if (ctl.flying) {
        const f = ctl.flying;
        const k = M.clamp((performance.now() - f.start) / f.dur, 0, 1);
        const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
        camera.position.lerpVectors(f.p0, f.p1, e);
        ctl.target.lerpVectors(f.t0, f.t1, e);
        if (f.f1) { camera.fov = M.lerp(f.f0, f.f1, e); camera.updateProjectionMatrix(); }
        ctl.dTarget.copy(ctl.target);
        camera.lookAt(ctl.target);
        if (k >= 1) {
          ctl.flying = null;
          const rel = new T.Vector3().subVectors(camera.position, ctl.target);
          ctl.radius = ctl.dRadius = rel.length();
          ctl.theta = ctl.dTheta = Math.atan2(rel.x, rel.z);
          ctl.phi = ctl.dPhi = Math.acos(M.clamp(rel.y / ctl.radius, -1, 1));
        }
      } else {
        const damp = 1 - Math.exp(-dt * 9);
        ctl.theta += (ctl.dTheta - ctl.theta) * damp;
        ctl.phi += (ctl.dPhi - ctl.phi) * damp;
        ctl.radius += (ctl.dRadius - ctl.radius) * damp;
        ctl.target.lerp(ctl.dTarget, damp);
        const sp = new T.Vector3(
          Math.sin(ctl.phi) * Math.sin(ctl.theta),
          Math.cos(ctl.phi),
          Math.sin(ctl.phi) * Math.cos(ctl.theta)
        );
        camera.position.copy(ctl.target).addScaledVector(sp, ctl.radius);
        camera.lookAt(ctl.target);
      }
      // 标注投影
      const w = innerWidth, h = innerHeight;
      const camPos = camera.position;
      const placed = [];
      for (let i = 0; i < labelEls.length; i++) {
        const el = labelEls[i], hp = hotPos[i];
        if (!labelsOn) { el.classList.remove('on'); continue; }
        const d = camPos.distanceTo(hp);
        const v = hp.clone().project(camera);
        const visible = v.z < 1 && v.z > -1 && d < 2400 && el.style;
        if (!visible) { el.classList.remove('on'); continue; }
        const sx = (v.x * 0.5 + 0.5) * w, sy = (-v.y * 0.5 + 0.5) * h;
        if (sx < -80 || sx > w + 80 || sy < -40 || sy > h + 40) { el.classList.remove('on'); continue; }
        let clash = false;
        for (const p2 of placed) { if (Math.abs(p2[0] - sx) < 96 && Math.abs(p2[1] - sy) < 26) { clash = true; break; } }
        if (clash) { el.classList.remove('on'); continue; }
        placed.push([sx, sy]);
        el.style.left = sx.toFixed(1) + 'px';
        el.style.top = sy.toFixed(1) + 'px';
        el.style.opacity = M.clamp(1.15 - d / 2200, 0.25, 1).toFixed(2);
        el.classList.add('on');
      }
      // FPS
      fpsAcc += dt; fpsN++;
      if (fpsAcc > 0.5) {
        const fps = Math.round(fpsN / fpsAcc);
        $('fps').textContent = `${fps} FPS · ${(renderer.info.render.triangles / 1000).toFixed(0)}k tris · ${renderer.info.render.calls} calls`;
        fpsAcc = 0; fpsN = 0;
      }
      // 罗盘
      const rot = -(ctl.theta) / Math.PI * 180;
      $('compass').style.transform = `rotate(${rot.toFixed(1)}deg)`;
      // 错误显示
      if (window.__ERR && window.__ERR.length) {
        const el = $('err');
        el.style.display = 'block';
        el.textContent = window.__ERR.slice(0, 3).join('\n\n');
      }
    };

    UI.camera = camera;
    UI.ctl = ctl;
    UI.VIEWS = VIEWS;
  };
})();



