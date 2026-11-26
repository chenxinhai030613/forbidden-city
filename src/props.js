/* =========================================================================
   陈设与植物 - props   (模块作者：陈设)
   范围：华表 / 铜狮 / 铜龟铜鹤 / 日晷嘉量 / 香炉 / 十八铜鼎 / 太平缸 /
        御花园古柏 / 内廷庭院树 / 护城河外岸树 / 花坛盆景
   规范见 src/KIT.md。坐标系：+x 东，+z 南，y 上，单位米。
   所有静态几何写入 ctx.batch（按材质合并）；不向 scene 添加 Mesh。
   ========================================================================= */
(function () {
  'use strict';
  const FC = window.FC, T = THREE, A = FC.arch, L = FC.L, M = FC.math;
  FC.areas = FC.areas || {};

  /* =========================================================================
     一、新纹理 / 新材质
     ========================================================================= */

  /* ---- 树皮：纵向沟裂 + 横向皮孔 + 苔藓 ---- */
  FC.tex.define('bark', 128, 256, (g, W, H) => {
    const rnd = M.rng(9137);
    g.fillStyle = '#5f4a33'; g.fillRect(0, 0, W, H);
    // 纵向明暗条纹
    for (let i = 0; i < 52; i++) {
      const x = rnd() * W, w = 1.5 + rnd() * 7;
      g.fillStyle = `rgba(${(74 + rnd() * 52) | 0},${(56 + rnd() * 42) | 0},${(35 + rnd() * 26) | 0},${0.16 + rnd() * 0.26})`;
      g.fillRect(x, 0, w, H);
    }
    // 深裂纹（折线）
    for (let i = 0; i < 34; i++) {
      const x = rnd() * W;
      g.strokeStyle = `rgba(${(24 + rnd() * 18) | 0},${(17 + rnd() * 13) | 0},${(11 + rnd() * 9) | 0},${0.3 + rnd() * 0.42})`;
      g.lineWidth = 1 + rnd() * 2.6;
      g.beginPath();
      let px = x, py = -10;
      g.moveTo(px, py);
      while (py < H + 10) {
        px += (rnd() - 0.5) * 11;
        py += 12 + rnd() * 26;
        g.lineTo(px, py);
      }
      g.stroke();
    }
    // 横向皮孔
    for (let i = 0; i < 26; i++) {
      g.fillStyle = `rgba(${(30 + rnd() * 22) | 0},${(22 + rnd() * 16) | 0},${(14 + rnd() * 10) | 0},${0.24 + rnd() * 0.32})`;
      g.fillRect(rnd() * W, rnd() * H, 4 + rnd() * 22, 1 + rnd() * 2.6);
    }
    // 苔藓
    for (let i = 0; i < 70; i++) {
      g.fillStyle = `rgba(${(66 + rnd() * 50) | 0},${(88 + rnd() * 50) | 0},${(46 + rnd() * 34) | 0},${0.05 + rnd() * 0.14})`;
      g.beginPath(); g.arc(rnd() * W, rnd() * H, 2 + rnd() * 9, 0, 7); g.fill();
    }
  }, 1.05, 1.7, true);

  // 树皮（带贴图）
  FC.mats.define('treeBark', () => new T.MeshStandardMaterial({
    map: FC.tex.bark.map, roughness: 0.95, metalness: 0.0,
  }));
  // 松柏深绿（比 treeLeaf/treeLeaf2 更沉，用于御花园古柏）
  FC.mats.define('leafPine', () => new T.MeshStandardMaterial({ color: 0x2b4022, roughness: 0.95 }));
  FC.mats.define('leafPine2', () => new T.MeshStandardMaterial({ color: 0x3d5730, roughness: 0.95 }));

  /* =========================================================================
     二、几何小工具（全部直接进 batch）
     ========================================================================= */
  const V = (x, y, z) => new T.Vector3(x, y, z);
  const UP = V(0, 1, 0);
  const SPH = new T.SphereGeometry(1, 9, 6);       // 通用球（用于球体/椭球）
  const CONE = new T.ConeGeometry(1, 1, 7);       // 锥（角、喙、尖顶）
  const TOR = new T.TorusGeometry(1, 0.3, 5, 10); // 环（兽耳、项圈）

  function mat4(x, y, z, rx, ry, rz, sx, sy, sz) {
    return new T.Matrix4().compose(
      V(x, y, z),
      new T.Quaternion().setFromEuler(new T.Euler(rx || 0, ry || 0, rz || 0, 'YXZ')),
      V(sx === undefined ? 1 : sx, sy === undefined ? 1 : sy, sz === undefined ? 1 : sz));
  }
  function geoAt(b, key, geo, m) { geo.applyMatrix4(m); b.add(key, geo); return geo; }

  // 球 / 椭球
  function ball(b, key, x, y, z, sx, sy, sz, ry, rx) {
    geoAt(b, key, SPH.clone(), mat4(x, y, z, rx || 0, ry || 0, 0, sx, sy, sz));
  }
  // 锥（默认尖朝 +y；rx=PI/2 朝 +z，rx=-PI/2 朝 -z）
  function coneAt(b, key, x, y, z, r, h, rx, ry, rz) {
    geoAt(b, key, CONE.clone(), mat4(x, y, z, rx || 0, ry || 0, rz || 0, r, h, r));
  }
  // 环（默认环面在 XY 平面、法线 +z；rx=PI/2 → 水平）
  function ringAt(b, key, x, y, z, r, rx, ry) {
    geoAt(b, key, TOR.clone(), mat4(x, y, z, rx || 0, ry || 0, 0, r, r, r));
  }
  // 两点之间的锥形圆柱（枝条 / 龟颈 / 尾）
  function limb(b, key, p0, p1, r0, r1, seg) {
    const d = new T.Vector3().subVectors(p1, p0);
    const len = d.length();
    if (len < 1e-4) return;
    const g = FC.util.cylGeo(r1, r0, len, seg || 6);
    const q = new T.Quaternion().setFromUnitVectors(UP, d.normalize());
    g.applyMatrix4(new T.Matrix4().compose(
      new T.Vector3().addVectors(p0, p1).multiplyScalar(0.5), q, V(1, 1, 1)));
    b.add(key, g);
  }

  /* =========================================================================
     三、陈设构件
     ========================================================================= */

  /* ---------------------------------------------------------------
     1) 华表：汉白玉须弥座 + 八棱柱身 11m + 云板 + 承露盘 + 蹲兽 0.9m
     --------------------------------------------------------------- */
  function huabiao(b, x, z, y0, seed) {
    const rnd = M.rng(seed || 1);
    /* ---- 须弥座（叠盒：下枋 / 圭脚 / 束腰 / 上枋 / 台面） ---- */
    b.box('marble', 3.05, 0.34, 3.05, x, y0 + 0.17, z);
    b.box('stone', 2.82, 0.24, 2.82, x, y0 + 0.34 + 0.12, z);
    b.box('marble', 2.46, 0.6, 2.46, x, y0 + 0.58 + 0.3, z);
    b.box('marble', 2.84, 0.18, 2.84, x, y0 + 1.18 + 0.09, z);
    b.box('marble', 2.66, 0.14, 2.66, x, y0 + 1.43, z);
    const py = y0 + 1.5;

    /* ---- 柱脚圭角 + 八棱柱身（上收分） ---- */
    b.cyl('marble', 0.83, 0.93, 0.3, 8, x, py + 0.15, z);
    const H = 8.8;                                   // 柱身高（总高约 11.8m）
    b.cyl('marble', 0.5, 0.66, H, 8, x, py + 0.3 + H / 2, z);

    /* ---- 云龙浮雕带（细窄凸棱 + 螺旋小浮雕块） ---- */
    for (let i = 0; i < 3; i++) {
      const t = 0.3 + i * 0.24;
      const r = 0.66 - (0.66 - 0.5) * t;
      b.cyl('marble', r + 0.035, r + 0.045, 0.2, 8, x, py + 0.3 + H * t, z);
    }
    for (let i = 0; i < 18; i++) {
      const t = i / 18;
      const a = t * Math.PI * 4.6;
      const r = 0.645 - 0.15 * t;
      b.box('marble', 0.17, 0.11, 0.13, x + Math.cos(a) * r, py + 0.8 + t * (H - 1.2), z + Math.sin(a) * r, -a);
    }

    /* ---- 云板：横向扁盒 3 片拼出卷云（主板 + 两端上翘端板） ---- */
    const cy = py + H * 0.73;
    b.box('marble', 2.6, 0.34, 0.56, x, cy, z);                                    // 主板
    for (const s of [-1, 1]) {
      b.box('marble', 0.86, 0.28, 0.5, x + s * 1.56, cy + 0.2, z, 0, 0, s * 0.3);  // 上翘端板
      // 卷云头（三团递收，拼出如意卷云）
      ball(b, 'marble', x + s * 1.84, cy + 0.44, z, 0.26, 0.2, 0.28);
      ball(b, 'marble', x + s * 1.74, cy + 0.66, z, 0.17, 0.15, 0.2);
      ball(b, 'marble', x + s * 1.56, cy + 0.8, z, 0.11, 0.1, 0.14);
      // 板下小云托
      ball(b, 'marble', x + s * 1.28, cy - 0.2, z, 0.2, 0.11, 0.24);
    }

    /* ---- 承露盘 ---- */
    const topY = py + 0.3 + H;
    b.cyl('marble', 1.02, 1.16, 0.28, 16, x, topY + 0.14, z);
    b.cyl('marble', 1.18, 1.18, 0.09, 16, x, topY + 0.32, z);
    b.cyl('marble', 0.62, 0.8, 0.2, 8, x, topY + 0.03, z);

    /* ---- 蹲兽（球 + 尖角，高约 0.9~1.0） ---- */
    const by = topY + 0.4;
    ball(b, 'marble', x, by + 0.26, z, 0.4, 0.32, 0.46);                 // 身
    ball(b, 'marble', x, by + 0.5, z + 0.32, 0.25, 0.22, 0.27);          // 头
    ball(b, 'marble', x, by + 0.44, z + 0.5, 0.14, 0.11, 0.11);          // 吻
    coneAt(b, 'marble', x - 0.14, by + 0.7, z + 0.34, 0.07, 0.24, 0.3, 0, 0.32);
    coneAt(b, 'marble', x + 0.14, by + 0.7, z + 0.34, 0.07, 0.24, 0.3, 0, -0.32);
    // 前爪
    for (const s of [-1, 1]) b.box('marble', 0.12, 0.12, 0.24, x + s * 0.18, by + 0.06, z + 0.28);
    // 卷尾
    limb(b, 'marble', V(x, by + 0.3, z - 0.36), V(x + 0.12, by + 0.66, z - 0.48), 0.08, 0.035, 5);
    void rnd;
  }

  /* ---------------------------------------------------------------
     2) 铜狮：须弥座 1.6×1.6×1.2 + 坐姿身体 + 头 + 前爪 + 卷尾，总高约 2.6，朝南
     --------------------------------------------------------------- */
  function lion(b, x, z, y0, seed) {
    /* ---- 须弥座（汉白玉） ---- */
    b.box('marble', 2.02, 0.28, 2.02, x, y0 + 0.14, z);
    b.box('stone', 1.6, 0.62, 1.6, x, y0 + 0.28 + 0.31, z);
    b.box('marble', 1.78, 0.16, 1.78, x, y0 + 0.9 + 0.08, z);
    b.box('marble', 1.64, 0.14, 1.64, x, y0 + 1.06 + 0.07, z);
    const py = y0 + 1.2;                       // 座上沿

    /* ---- 坐姿身体：臀 — 腰背 — 胸（朝南 +z） ---- */
    ball(b, 'bronze', x, py + 0.33, z - 0.34, 0.44, 0.34, 0.34);       // 臀
    ball(b, 'bronze', x, py + 0.5, z - 0.08, 0.48, 0.42, 0.44);        // 腰背
    ball(b, 'bronze', x, py + 0.68, z + 0.2, 0.36, 0.38, 0.28);        // 胸

    /* ---- 前腿（直立圆腿） + 爪 ---- */
    for (const s of [-1, 1]) {
      limb(b, 'bronze', V(x + s * 0.27, py + 0.02, z + 0.5), V(x + s * 0.25, py + 0.72, z + 0.42),
        0.115, 0.085, 7);
      ball(b, 'bronze', x + s * 0.26, py + 0.09, z + 0.58, 0.17, 0.1, 0.22);
      for (let k = -1; k <= 1; k++) {
        ball(b, 'bronzeDark', x + s * 0.26 + k * 0.06, py + 0.06, z + 0.7, 0.035, 0.045, 0.05);
      }
    }
    /* ---- 后腿（蹲坐折叠） ---- */
    for (const s of [-1, 1]) {
      b.box('bronze', 0.26, 0.32, 0.46, x + s * 0.36, py + 0.16, z - 0.18);
      ball(b, 'bronze', x + s * 0.4, py + 0.08, z + 0.02, 0.13, 0.07, 0.2);
    }
    /* ---- 头 + 鬃（鬃毛环围面，脸露于环心） ---- */
    ball(b, 'bronze', x, py + 1.06, z + 0.44, 0.29, 0.28, 0.28);       // 头
    ball(b, 'bronze', x, py + 1.0, z + 0.64, 0.18, 0.15, 0.15);        // 吻
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ball(b, 'bronze', x + Math.cos(a) * 0.35, py + 1.06 + Math.sin(a) * 0.34, z + 0.14,
        0.12, 0.12, 0.12);
    }
    // 耳
    for (const s of [-1, 1]) coneAt(b, 'bronze', x + s * 0.24, py + 1.38, z + 0.36, 0.07, 0.15, 0.25, 0, -s * 0.45);
    // 眼 / 鼻 / 口
    for (const s of [-1, 1]) ball(b, 'gold', x + s * 0.11, py + 1.14, z + 0.68, 0.05, 0.045, 0.03);
    ball(b, 'bronzeDark', x, py + 1.04, z + 0.76, 0.075, 0.05, 0.05);
    b.box('bronzeDark', 0.19, 0.035, 0.06, x, py + 0.95, z + 0.75);
    // 项圈（鎏金环）
    ringAt(b, 'gold', x, py + 0.9, z + 0.34, 0.32, Math.PI / 2, 0);

    /* ---- 卷尾（自臀部翻卷向上） ---- */
    limb(b, 'bronze', V(x + 0.32, py + 0.26, z - 0.42), V(x + 0.36, py + 0.66, z - 0.52), 0.1, 0.06, 6);
    ball(b, 'bronze', x + 0.34, py + 0.72, z - 0.58, 0.14, 0.16, 0.12);
    ball(b, 'bronze', x + 0.22, py + 0.5, z - 0.64, 0.1, 0.11, 0.1);

    /* ---- 东侧雄狮足下绣球 ---- */
    if (seed > 21.5) {
      ball(b, 'bronze', x + 0.25, py + 0.26, z + 0.64, 0.22, 0.22, 0.22);
    } else {
      // 西侧雌狮足下幼狮（简化）
      ball(b, 'bronze', x - 0.28, py + 0.2, z + 0.6, 0.16, 0.18, 0.17);
      ball(b, 'bronze', x - 0.28, py + 0.4, z + 0.58, 0.1, 0.09, 0.1);
    }
    void seed;
  }

  /* ---------------------------------------------------------------
     3a) 铜龟：小方底座 + 背甲 + 头 + 四足
     --------------------------------------------------------------- */
  function turtle(b, x, z, y0, s) {
    s = s || 1;
    b.box('stone', 1.6 * s, 0.16 * s, 1.6 * s, x, y0 + 0.08 * s, z);
    b.box('marble', 1.44 * s, 0.14 * s, 1.44 * s, x, y0 + 0.23 * s, z);
    const py = y0 + 0.3 * s;
    // 四足 + 爪
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      b.box('bronzeDark', 0.16 * s, 0.2 * s, 0.22 * s, x + sx * 0.42 * s, py + 0.1 * s, z + sz * 0.26 * s);
      ball(b, 'bronze', x + sx * 0.42 * s, py + 0.05 * s, z + sz * 0.37 * s, 0.14 * s, 0.08 * s, 0.16 * s);
    }
    // 龟甲：穹顶 + 甲裙
    ball(b, 'bronze', x, py + 0.3 * s, z - 0.06 * s, 0.6 * s, 0.3 * s, 0.5 * s);
    ball(b, 'bronze', x, py + 0.42 * s, z - 0.1 * s, 0.42 * s, 0.17 * s, 0.34 * s);
    ball(b, 'bronzeDark', x, py + 0.18 * s, z - 0.06 * s, 0.64 * s, 0.08 * s, 0.54 * s);
    // 甲纹（三道横向隆起）
    for (let i = -1; i <= 1; i++) {
      ball(b, 'bronzeDark', x, py + 0.52 * s, z - 0.1 * s + i * 0.16 * s, 0.2 * s, 0.03 * s, 0.04 * s);
    }
    // 颈 + 昂首（朝南 +z）
    limb(b, 'bronze', V(x, py + 0.26 * s, z + 0.26 * s), V(x, py + 0.42 * s, z + 0.5 * s),
      0.12 * s, 0.09 * s, 6);
    ball(b, 'bronze', x, py + 0.46 * s, z + 0.56 * s, 0.19 * s, 0.15 * s, 0.22 * s);
    ball(b, 'bronzeDark', x, py + 0.42 * s, z + 0.72 * s, 0.1 * s, 0.07 * s, 0.08 * s);
    for (const k of [-1, 1]) ball(b, 'bronzeDark', x + k * 0.09 * s, py + 0.51 * s, z + 0.68 * s, 0.03 * s, 0.03 * s, 0.03 * s);
    // 尾
    limb(b, 'bronze', V(x, py + 0.2 * s, z - 0.52 * s), V(x, py + 0.14 * s, z - 0.7 * s),
      0.06 * s, 0.025 * s, 5);
  }

  /* ---------------------------------------------------------------
     3b) 铜鹤：小方底座 + 身 + 长颈 3 段 + 头 + 细腿，高 1.6
     --------------------------------------------------------------- */
  function crane(b, x, z, y0, s) {
    s = s || 1;
    b.box('stone', 1.2 * s, 0.2 * s, 1.2 * s, x, y0 + 0.1 * s, z);
    b.box('marble', 1.08 * s, 0.12 * s, 1.08 * s, x, y0 + 0.26 * s, z);
    const py = y0 + 0.32 * s;
    // 细腿 + 爪
    for (const sx of [-1, 1]) {
      limb(b, 'bronzeDark', V(x + sx * 0.13 * s, py, z + 0.04 * s),
        V(x + sx * 0.1 * s, py + 0.6 * s, z + 0.02 * s), 0.045 * s, 0.032 * s, 6);
      b.box('bronzeDark', 0.16 * s, 0.04 * s, 0.2 * s, x + sx * 0.1 * s, py + 0.02 * s, z + 0.08 * s);
    }
    // 身体（椭球）
    ball(b, 'bronze', x, py + 0.78 * s, z - 0.05 * s, 0.3 * s, 0.22 * s, 0.4 * s);
    // 尾羽（上翘）
    b.box('bronze', 0.2 * s, 0.07 * s, 0.42 * s, x, py + 0.86 * s, z - 0.4 * s, 0, -0.42, 0);
    ball(b, 'bronzeDark', x, py + 0.94 * s, z - 0.56 * s, 0.12 * s, 0.05 * s, 0.1 * s);
    // 长颈（3 段 S 形）
    const p0 = V(x, py + 0.86 * s, z + 0.28 * s);
    const p1 = V(x, py + 1.0 * s, z + 0.36 * s);
    const p2 = V(x, py + 1.12 * s, z + 0.27 * s);
    const p3 = V(x, py + 1.17 * s, z + 0.14 * s);
    limb(b, 'bronze', p0, p1, 0.095 * s, 0.07 * s, 6);
    limb(b, 'bronze', p1, p2, 0.07 * s, 0.055 * s, 6);
    limb(b, 'bronze', p2, p3, 0.055 * s, 0.048 * s, 6);
    // 头 + 喙 + 冠
    ball(b, 'bronze', x, py + 1.2 * s, z + 0.11 * s, 0.1 * s, 0.09 * s, 0.12 * s);
    coneAt(b, 'bronzeDark', x, py + 1.19 * s, z + 0.25 * s, 0.032 * s, 0.22 * s, Math.PI / 2, 0, 0);
    ball(b, 'bronzeDark', x, py + 1.27 * s, z + 0.07 * s, 0.045 * s, 0.05 * s, 0.05 * s);
  }

  /* ---------------------------------------------------------------
     4a) 日晷：石座 + 斜圆盘（薄 cyl 旋转）+ 晷针
     --------------------------------------------------------------- */
  function sundial(b, x, z, y0) {
    // 石座（两层须弥座）
    b.box('marble', 1.3, 0.22, 1.3, x, y0 + 0.11, z);
    b.box('stone', 1.04, 0.3, 1.04, x, y0 + 0.22 + 0.15, z);
    b.box('marble', 0.9, 0.66, 0.9, x, y0 + 0.52 + 0.33, z);
    b.box('marble', 1.06, 0.14, 1.06, x, y0 + 1.18 + 0.07, z);
    // 斜圆盘：盘面平行赤道面，法线指北天极（朝北、仰角 40°）
    const cy = y0 + 1.5, tilt = -0.873;         // -50°
    b.cyl('marble', 0.6, 0.6, 0.09, 20, x, cy, z, 0, tilt, 0);
    b.cyl('marble', 0.64, 0.64, 0.11, 20, x, cy - 0.005, z, 0, tilt, 0);
    // 盘面内圈（浅浮雕线）
    b.cyl('marble', 0.4, 0.4, 0.02, 20, x + Math.sin(tilt) * -0.055, cy + Math.cos(tilt) * -0.055, z, 0, tilt, 0);
    // 晷针（沿盘法线，指向北天极）
    b.cyl('bronzeDark', 0.022, 0.03, 1.02, 6, x, cy, z, 0, tilt, 0);
    ball(b, 'bronzeDark', x, cy + Math.cos(tilt) * 0.51, z - Math.sin(tilt) * 0.51, 0.03, 0.03, 0.03);
    // 盘下斜撑
    b.box('marble', 0.14, 0.5, 0.14, x, y0 + 1.28, z + 0.12, 0, 0.2, 0);
  }

  /* ---------------------------------------------------------------
     4b) 嘉量：方座 + 小方亭式石构件（四柱 + 亭顶 + 宝顶）+ 铜量器
     --------------------------------------------------------------- */
  function jialiang(b, x, z, y0) {
    b.box('marble', 1.34, 0.22, 1.34, x, y0 + 0.11, z);
    b.box('stone', 1.06, 0.26, 1.06, x, y0 + 0.22 + 0.13, z);
    b.box('marble', 0.94, 0.66, 0.94, x, y0 + 0.48 + 0.33, z);
    b.box('marble', 1.1, 0.14, 1.1, x, y0 + 1.14 + 0.07, z);
    const py = y0 + 1.21;
    // 亭式石构件：四角柱 + 顶板 + 攒尖顶
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      b.box('marble', 0.1, 0.62, 0.1, x + sx * 0.34, py + 0.31, z + sz * 0.34);
    }
    b.box('marble', 0.92, 0.1, 0.92, x, py + 0.66, z);
    b.cyl('marble', 0.03, 0.74, 0.36, 4, x, py + 0.88, z, Math.PI / 4);
    ball(b, 'gold', x, py + 1.1, z, 0.09, 0.11, 0.09);
    // 亭内 嘉量（铜量器）
    b.cyl('bronze', 0.25, 0.21, 0.2, 8, x, py + 0.37, z);
    b.cyl('bronze', 0.28, 0.28, 0.05, 8, x, py + 0.49, z);
    b.box('bronzeDark', 0.18, 0.1, 0.18, x, py + 0.55, z);
  }

  /* ---------------------------------------------------------------
     5a) 香炉 / 铜鼎（月台前缘）：石座 + 三足 + 炉身 + 双耳 + 盖
     --------------------------------------------------------------- */
  function censer(b, x, z, y0, s) {
    s = s || 1;
    // 石座
    b.box('marble', 1.18 * s, 0.24 * s, 1.18 * s, x, y0 + 0.12 * s, z);
    b.box('stone', 0.92 * s, 0.16 * s, 0.92 * s, x, y0 + 0.32 * s, z);
    const py = y0 + 0.4 * s;
    // 三足
    for (let i = 0; i < 3; i++) {
      const a = Math.PI / 2 + (i * Math.PI * 2) / 3;
      limb(b, 'bronzeDark', V(x + Math.cos(a) * 0.3 * s, py, z + Math.sin(a) * 0.3 * s),
        V(x + Math.cos(a) * 0.26 * s, py + 0.3 * s, z + Math.sin(a) * 0.26 * s),
        0.075 * s, 0.055 * s, 6);
    }
    // 炉身
    b.cyl('bronze', 0.4 * s, 0.26 * s, 0.4 * s, 14, x, py + 0.5 * s, z);
    b.cyl('bronze', 0.46 * s, 0.46 * s, 0.09 * s, 14, x, py + 0.72 * s, z);
    // 双耳（立环）
    for (const sx of [-1, 1]) ringAt(b, 'bronzeDark', x + sx * 0.42 * s, py + 0.88 * s, z, 0.13 * s, 0, Math.PI / 2);
    // 盖
    b.cyl('bronze', 0.44 * s, 0.44 * s, 0.05 * s, 14, x, py + 0.79 * s, z);
    b.cyl('bronze', 0.07 * s, 0.4 * s, 0.3 * s, 14, x, py + 0.94 * s, z);
    ball(b, 'gold', x, py + 1.13 * s, z, 0.08 * s, 0.11 * s, 0.08 * s);
    // 盖钮下小台
    b.cyl('bronzeDark', 0.09 * s, 0.05 * s, 0.06 * s, 8, x, py + 1.05 * s, z);
  }

  /* ---------------------------------------------------------------
     6) 太平缸：底座 + 鼓形缸体（brass，直径 1.6 高 1.2）+ 口沿 + 兽耳
     --------------------------------------------------------------- */
  function vat(b, x, z, y0, s) {
    s = s || 1;
    // 石座（方形台 + 圆形座）
    b.box('stone', 1.76 * s, 0.14 * s, 1.76 * s, x, y0 + 0.07 * s, z);
    b.cyl('stoneDark', 0.86 * s, 0.94 * s, 0.16 * s, 16, x, y0 + 0.22 * s, z);
    const py = y0 + 0.3 * s;
    // 缸体：旋转体（底收 — 鼓腹 — 收口 — 外翻唇），直径 1.6、高 1.2
    const prof = [
      [0.5, 0], [0.57, 0.03], [0.67, 0.12], [0.75, 0.26], [0.79, 0.46],
      [0.8, 0.68], [0.79, 0.86], [0.77, 0.99], [0.79, 1.07], [0.82, 1.13],
      [0.83, 1.19], [0.81, 1.23], [0.76, 1.24],
    ];
    const pts = prof.map((p) => new T.Vector2(p[0] * s, p[1] * s));
    const g = new T.LatheGeometry(pts, 18);
    g.translate(x, py, z);
    b.add('brass', g);
    // 缸内暗面（低于缸口，从上方可见）
    b.cyl('darkHole', 0.71 * s, 0.71 * s, 0.05 * s, 16, x, py + 1.03 * s, z);
    // 鎏金箍（腹上一道）
    b.cyl('gold', 0.807 * s, 0.803 * s, 0.08 * s, 18, x, py + 0.66 * s, z);
    // 兽耳（兽首衔环，居腹上部）
    for (const sx of [-1, 1]) {
      ball(b, 'bronzeDark', x + sx * 0.78 * s, py + 0.96 * s, z, 0.16 * s, 0.18 * s, 0.14 * s);
      ringAt(b, 'bronzeDark', x + sx * 0.86 * s, py + 0.76 * s, z, 0.14 * s, 0, Math.PI / 2);
    }
  }

  /* ---------------------------------------------------------------
     8) 花坛 / 盆景：低石台 + 绿色团块（0 灌木 / 1 盆景松 / 2 太湖石）
     --------------------------------------------------------------- */
  function planter(b, x, z, y0, kind, seed) {
    const rnd = M.rng(seed || 7);
    b.box('stone', 2.9, 0.38, 2.9, x, y0 + 0.19, z);
    b.box('marble', 3.14, 0.12, 3.14, x, y0 + 0.44, z);
    const py = y0 + 0.5;
    if (kind === 0) {
      // 花坛：绿色团块（高约 1.6m，收在石台内）
      for (let i = 0; i < 4; i++) {
        const a = i * 1.57 + 0.4;
        ball(b, i % 2 ? 'treeLeaf' : 'treeLeaf2',
          x + Math.cos(a) * 0.62, py + 0.6 + rnd() * 0.18, z + Math.sin(a) * 0.62,
          0.74 + rnd() * 0.18, 0.52, 0.74 + rnd() * 0.18, rnd() * 3);
      }
      ball(b, 'treeLeaf2', x, py + 1.1, z, 0.6, 0.45, 0.6);
    } else if (kind === 1) {
      // 盆景松：石盆 + 短干 + 3 层冠
      b.cyl('marble', 0.52, 0.4, 0.42, 10, x, py + 0.21, z);
      b.cyl('marble', 0.55, 0.55, 0.08, 10, x, py + 0.44, z);
      limb(b, 'treeBark', V(x, py + 0.44, z), V(x + 0.18, py + 2.0, z - 0.14), 0.15, 0.05, 6);
      limb(b, 'treeTrunk', V(x + 0.06, py + 1.2, z - 0.04), V(x - 0.65, py + 1.85, z + 0.14), 0.07, 0.02, 5);
      for (let i = 0; i < 3; i++) {
        const t = i / 2;
        ball(b, i % 2 ? 'leafPine' : 'leafPine2',
          x + 0.1 - t * 0.12, py + 1.78 + t * 0.46, z - 0.12,
          0.9 - t * 0.22, 0.4 - t * 0.06, 0.84 - t * 0.2, rnd() * 3);
      }
      ball(b, 'leafPine', x - 0.62, py + 1.94, z + 0.14, 0.5, 0.24, 0.48);
      ball(b, 'leafPine2', x + 0.06, py + 2.28, z - 0.12, 0.42, 0.3, 0.4);
    } else {
      // 太湖石（高低错落的石峰 + 石根处的草叶）
      for (let i = 0; i < 4; i++) {
        const a = rnd() * 6.28, r = rnd() * 0.6;
        ball(b, 'rock', x + Math.cos(a) * r, py + 0.45 + rnd() * 0.75, z + Math.sin(a) * r,
          0.5 + rnd() * 0.35, 0.6 + rnd() * 0.7, 0.44 + rnd() * 0.3, rnd() * 3);
      }
      for (let i = 0; i < 3; i++) {
        ball(b, 'treeLeaf', x + (rnd() - 0.5) * 1.7, py + 0.42, z + (rnd() - 0.5) * 1.7,
          0.55, 0.36, 0.55);
      }
    }
  }

  /* =========================================================================
     四、树木：树干（微倾锥形圆柱）+ 3~4 斜枝 + 6~7 压扁球冠（松柏 3~4 层扁平椭球）
     每株 ≤ 12 个体块
     ========================================================================= */
  function tree(b, x, z, y, h, kind, seed) {
    const rnd = M.rng(seed);
    const isPine = kind === 'pine';
    const trunkH = h * (isPine ? 0.42 : 0.46);
    const rb = 0.18 + h * 0.0075;              // 胸径约 0.4~0.7m
    const rt = rb * 0.36;
    // 微倾
    const la = rnd() * Math.PI * 2, lm = (0.035 + rnd() * 0.07) * (isPine ? 1.15 : 0.8);
    const x2 = x + Math.cos(la) * lm * trunkH;
    const z2 = z + Math.sin(la) * lm * trunkH;
    // 干（底部入土 0.25m，避免悬空）
    limb(b, 'treeBark', V(x, y - 0.25, z), V(x2, y + trunkH, z2), rb, rt, 7);
    // 根部起鼓
    ball(b, 'treeBark', x, y + 0.13, z, rb * 1.75, 0.2 + rb * 0.3, rb * 1.75, rnd() * 3);
    // 斜枝
    const span = h - trunkH;
    const cR = isPine ? h * 0.235 : h * 0.29;   // 树冠半径 3~5m
    const nBr = isPine ? 2 : 3;
    const canopyY = y + trunkH;
    for (let i = 0; i < nBr; i++) {
      const a = (i / nBr) * Math.PI * 2 + rnd() * 1.2;
      const rr = cR * (0.5 + rnd() * 0.55);
      const py = canopyY - 0.15 - rnd() * trunkH * 0.3;
      limb(b, 'treeTrunk',
        V(x2 + Math.cos(a) * rt, py, z2 + Math.sin(a) * rt),
        V(x2 + Math.cos(a) * rr, py + span * (0.18 + rnd() * 0.26), z2 + Math.sin(a) * rr),
        rt * 0.85, 0.02, 5);
    }
    if (isPine) {
      /* 松柏：5 层压扁椭球层叠 + 2 侧展枝团 + 顶梢 */
      const layers = 5;
      for (let i = 0; i < layers; i++) {
        const t = i / (layers - 1);
        const lr = cR * (1.05 - t * 0.6) * (0.88 + rnd() * 0.26);
        const ly = canopyY + span * (0.02 + t * 0.56);
        const ox = (rnd() - 0.5) * (0.2 + t * 0.8);
        const oz = (rnd() - 0.5) * (0.2 + t * 0.8);
        ball(b, i % 2 ? 'leafPine2' : 'leafPine',
          x2 + ox, ly, z2 + oz,
          lr, lr * (0.46 + rnd() * 0.2), lr * (0.88 + rnd() * 0.24), rnd() * 3);
      }
      // 侧展枝团（层间向外）
      for (let i = 0; i < 2; i++) {
        const a = rnd() * Math.PI * 2;
        const t = 0.22 + i * 0.38;
        const rr = cR * (0.38 + rnd() * 0.22);
        ball(b, i ? 'leafPine' : 'leafPine2',
          x2 + Math.cos(a) * rr, canopyY + span * (0.08 + t * 0.5), z2 + Math.sin(a) * rr,
          cR * (0.42 + rnd() * 0.16), cR * 0.26, cR * (0.42 + rnd() * 0.14), rnd() * 3);
      }
      ball(b, 'leafPine2', x2, canopyY + span * 0.93, z2, cR * 0.3, cR * 0.24, cR * 0.3);
    } else {
      /* 阔叶：5 团 + 顶团（冠幅随树高放大） */
      for (let i = 0; i < 5; i++) {
        const a = rnd() * Math.PI * 2;
        const rr = cR * (0.15 + rnd() * 0.78);
        const cy = canopyY + span * (0.12 + rnd() * 0.6);
        const sc = cR * (0.36 + rnd() * 0.2);
        ball(b, rnd() > 0.5 ? 'treeLeaf2' : 'treeLeaf',
          x2 + Math.cos(a) * rr, cy, z2 + Math.sin(a) * rr,
          sc, sc * (0.62 + rnd() * 0.24), sc, rnd() * 3);
      }
      ball(b, 'treeLeaf2', x2, canopyY + span * 0.9, z2, cR * 0.44, cR * 0.36, cR * 0.44);
    }
  }

  /* =========================================================================
     五、区域入口
     ========================================================================= */
  FC.areas.props = {
    name: '陈设与植物',
    build(ctx) {
      const b = ctx.batch;

      /* ================= 1. 华表 2 对 ================= */
      // 午门内广场（城台北面 z≈447.5，故取 z=438）与太和门南（z=300）
      huabiao(b, -26, 438, 0, 11);
      huabiao(b, 26, 438, 0, 12);
      huabiao(b, -34, 300, 0, 13);
      huabiao(b, 34, 300, 0, 14);

      /* ================= 2. 铜狮 2 对 ================= */
      // 太和门前（z=286）、乾清门前（z=-26），均朝南
      lion(b, -21, 286, 0, 21);
      lion(b, 21, 286, 0, 22);
      lion(b, -15, -26, 0, 23);
      lion(b, 15, -26, 0, 24);

      /* ================= 3. 铜龟 / 铜鹤 各 2 对 ================= */
      // 太和殿月台（顶面 y=9.0，可用 z 106~118，栏杆 x=±24.6）
      // 乾清宫月台（顶面 y=3.0，可用 z -93~-78，栏杆 x=±30.6）
      const tcPos = [
        { x: 11, zt: 114, zh: 108.5, y: 9.0, s: 1.0 },
        { x: 11, zt: -89.5, zh: -81, y: 3.0, s: 0.92 },
      ];
      for (const t of tcPos) {
        for (const sgn of [-1, 1]) {
          turtle(b, sgn * t.x, t.zt, t.y, t.s);
          crane(b, sgn * t.x, t.zh, t.y, t.s);
        }
      }

      /* ================= 4. 日晷 / 嘉量 ================= */
      sundial(b, -17, 112, 9.0);          // 太和殿月台
      jialiang(b, 17, 112, 9.0);
      sundial(b, -14, -91, 3.0);          // 乾清宫月台（避开内廷已置日晷 z=-85）
      jialiang(b, 14, -91, 3.0);

      /* ================= 5. 香炉 / 十八铜鼎 ================= */
      for (const sgn of [-1, 1]) {
        censer(b, sgn * 23, 113.5, 9.0, 1.0);
        censer(b, sgn * 23, 107, 9.0, 1.0);
        censer(b, sgn * 20, -79.5, 3.0, 0.95);
        censer(b, sgn * 20, -90.5, 3.0, 0.95);
      }
      // 18 铜鼎沿三台东西边缘（三台顶 y=8.1；顶层栏杆在 x=±56.05，故内移至 ±54.5）
      const dingRnd = M.rng(0x8f21c);
      for (const sgn of [-1, 1]) {
        for (let i = 0; i < 9; i++) {
          A.ding({
            batch: b, x: sgn * 54.5, y: 8.1, z: 20 + i * 12,
            scale: 0.8 + dingRnd() * 0.3,
          });
        }
      }

      /* ================= 6. 太平缸 ================= */
      // 太和门—太和殿广场（y=0；两侧廊庑 x≈±100、体仁阁 z 172~192，故 x=±91 并错开 z）
      for (const sgn of [-1, 1]) {
        for (const z of [145, 170, 205, 235]) vat(b, sgn * 91, z, 0, 1.0);
      }
      // 三台东西（三台顶 y=8.1；顶层栏杆 x=±56.05，故取 ±50.5）
      for (const sgn of [-1, 1]) {
        for (let i = 0; i < 4; i++) vat(b, sgn * 50.5, 30 + i * 25, 8.1, 0.95);
      }
      // 乾清宫院（y=0）
      for (const sgn of [-1, 1]) {
        for (const z of [-90, -115]) vat(b, sgn * 40, z, 0, 1.0);
      }

      /* ================= 7. 树木 ================= */
      const treeRnd = M.rng(0x51ab7e);
      const trees = [];   // {x,z,y,h,kind,seed}

      // ---- 7.1 御花园古柏 26 棵（园内空地，避开内廷已建亭台/花坛/石径）----
      const planters = [
        [-50, -228, 0], [50, -228, 1], [-56, -272, 2],
        [56, -272, 1], [-12, -336, 0], [12, -336, 2],
      ];
      const gardenBlock = [
        [26, -250, 16], [-26, -250, 16],   // 万春亭 / 千秋亭（20×20 台基 + 踏跺）
        [30, -296, 11], [-30, -296, 11],   // 浮碧亭 / 澄瑞亭
        [30, -330, 16],                    // 堆秀山
        [-32, -336, 14],                   // 延晖阁
        [56, -330, 11], [-56, -330, 11],   // 摛藻堂 / 位育斋
        [55, -318, 9], [-55, -318, 9],     // 后院隔墙
        [0, -238, 6], [0, -272, 6],        // 内廷花坛
        [14, -312, 6], [-14, -312, 6],
        [44, -240, 6], [-44, -240, 6],
        [9, -348, 7], [-9, -348, 7],
        [8, -232, 3], [-8, -232, 3], [8, -344, 3], [-8, -344, 3],   // 铜鼎
      ];
      for (const p of planters) gardenBlock.push([p[0], p[1], 6]);
      let nG = 0, guard = 0;
      while (nG < 26 && guard < 8000) {
        guard++;
        const gx = (treeRnd() * 2 - 1) * 62;
        const gz = -222 - treeRnd() * 128;
        let ok = true;
        // 避让园内石径（中轴 x=0、横径 z=-250/-300、纵径 x=±44、小径 x=±26/±30）
        if (Math.abs(gx) < 5.5) ok = false;
        if (Math.abs(Math.abs(gx) - 44) < 5.5) ok = false;
        if (Math.abs(gz + 250) < 5 || Math.abs(gz + 300) < 5) ok = false;
        if (Math.abs(Math.abs(gx) - 26) < 4 && gz > -294 && gz < -250) ok = false;
        if (Math.abs(Math.abs(gx) - 30) < 4 && gz > -332 && gz < -296) ok = false;
        for (const bx of gardenBlock) {
          if (ok && Math.hypot(gx - bx[0], gz - bx[1]) < bx[2]) { ok = false; break; }
        }
        if (ok) {
          for (const t of trees) {
            if (Math.hypot(gx - t.x, gz - t.z) < 8) { ok = false; break; }
          }
        }
        if (!ok) continue;
        trees.push({ x: gx, z: gz, y: 0, h: 11 + treeRnd() * 5, kind: 'pine', seed: 500 + nG * 37 });
        nG++;
      }

      // ---- 7.2 东西六宫院内各 2 棵（院内地坪 y=0.8，落在配殿之南、宫门之北的空地）----
      for (const cx of [112, 190, 268]) {
        for (const cz of [-80, -175]) {
          for (const s of [-1, 1]) {
            trees.push({
              x: s * cx + s * (13.5 + treeRnd() * 2.2), z: cz + 17 + treeRnd() * 4, y: 0.8,
              h: 9.5 + treeRnd() * 3.5, kind: 'broad',
              seed: 900 + Math.abs(cx) * 7 + (cz + 200) * 3 + s * 11,
            });
          }
        }
      }
      // ---- 7.3 慈宁宫院 6 棵（院内地坪 y=0.8）----
      for (const p of [[-359, -47], [-307, -47], [-358, -41], [-308, -41], [-355, -52], [-311, -52]]) {
        trees.push({
          x: p[0], z: p[1], y: 0.8, h: 9.5 + treeRnd() * 3,
          kind: 'broad', seed: 1400 + Math.round(p[0] * 3 + p[1]),
        });
      }
      // ---- 7.4 文华殿 / 武英殿院各 4 棵 ----（院墙内 x±186, z 164~264，正殿 z≈218）
      for (const sx of [-1, 1]) {
        for (const dx of [-27, 27]) {
          for (const dz of [24, 32]) {
            trees.push({
              x: sx * 186 + dx, z: 214 + dz, y: 0,
              h: 9.5 + treeRnd() * 3, kind: 'broad', seed: 1700 + sx * 13 + dx + dz,
            });
          }
        }
      }
      // ---- 7.5 太和门广场两侧 4 棵 ----（廊庑 x≈±100、体仁阁 z 172~192，故 x=±86）
      for (const sx of [-1, 1]) {
        for (const z of [145, 245]) {
          trees.push({
            x: sx * 86, z, y: 0, h: 9 + treeRnd() * 2.5,
            kind: 'broad', seed: 1900 + sx * 17 + z,
          });
        }
      }

      // ---- 7.6 护城河外岸林带：环线每 22m 一棵，四角 45m 内跳过（约 180 棵）----
      const RX = 472, RZ = 576;
      const segs = [
        [-RX, RZ, RX, RZ], [RX, RZ, RX, -RZ], [RX, -RZ, -RX, -RZ], [-RX, -RZ, -RX, RZ],
      ];
      let beltN = 0;
      for (const sg of segs) {
        const len = Math.hypot(sg[2] - sg[0], sg[3] - sg[1]);
        const n = Math.round(len / 22);
        for (let i = 0; i < n; i++) {
          const t = (i + 0.5) / n;
          const px = sg[0] + (sg[2] - sg[0]) * t;
          const pz = sg[1] + (sg[3] - sg[1]) * t;
          if (Math.abs(px) > RX - 45 && Math.abs(pz) > RZ - 45) continue;  // 四角留空
          const pine = treeRnd() < 0.38;
          trees.push({
            x: px + (treeRnd() - 0.5) * 9, z: pz + (treeRnd() - 0.5) * 9, y: -0.05,
            h: (pine ? 9.5 : 8.5) + treeRnd() * 3,
            kind: pine ? 'pine' : 'broad', seed: 2000 + beltN * 71,
          });
          beltN++;
        }
      }

      // ---- 建造所有树 ----
      for (const t of trees) tree(b, t.x, t.z, t.y, t.h, t.kind, t.seed);
      console.log('[props] trees=' + trees.length + ' vertices/batch ok');

      /* ================= 8. 御花园花坛 / 盆景 ================= */
      for (const p of planters) planter(b, p[0], p[1], 0, p[2], 3000 + p[0] * 7 + p[1]);

      /* ================= 9. 热点 ================= */
      return [
        {
          name: '华表', pos: [34, 14.5, 300],
          desc: '汉白玉华表：须弥座上八棱柱身高十一米，云板横出、承露盘承天，顶蹲神兽，立于午门内广场与太和门南，共两对。',
        },
        {
          name: '铜狮', pos: [21, 3.0, 286],
          desc: '太和门前铜狮一对，须弥座上蹲踞回望，卷尾鬃鬣，为宫门镇物；乾清门前另有一对，体量稍小。',
        },
        {
          name: '御花园古柏', pos: [0, 14, -286],
          desc: '御花园古柏成林，虬枝层叠，与万春亭、千秋亭、浮碧亭、堆秀山相掩映，是紫禁城内最古的树群。',
        },
      ];
    },
  };
})();
