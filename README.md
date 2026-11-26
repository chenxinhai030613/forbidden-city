# 紫禁城 · 三维复原 / The Forbidden City · 3D Restoration

> 中英双语说明 / Bilingual documentation: Chinese first, followed by English.

## 中文

纯程序化生成的紫禁城三维场景（Three.js r149 / WebGL），**不依赖任何外部模型、贴图或字体文件**。
所有建筑、纹样、树木、陈设均由代码实时生成，最终打包为单个 HTML 文件，双击即可在浏览器中运行。

### 打开方式

直接双击 **`forbidden-city.html`**（约 845 KB，已内联 Three.js 与全部模块），无需服务器、无需联网。
建议使用 Chrome / Edge / Firefox 最新版，独立显卡或较新的集成显卡。

> 开发版：`index.html`（需要同目录的 `vendor/`、`src/`，通过本地服务器或直接打开亦可）。
> 重新构建单文件：`node build.mjs`。

### 操作

| 操作 | 说明 |
|---|---|
| 左键拖拽 | 环绕旋转 |
| 滚轮 / 双指捏合 | 缩放远近 |
| 右键拖拽 / Shift+左键 | 平移 |
| 底部视角条 | 中轴全景 / 太和殿 / 角楼 / 鸟瞰紫禁 / 御花园 / 午门 |
| 键盘 1–6 / R | 快速切换视角 / 复位 |
| 时辰滑块 | 子夜 → 黎明 → 日出 → 正午 → 黄昏 → 日落 → 夜晚，光照、天色、窗火随之时变 |
| 自动巡游 | 六个机位自动巡游 + 缓慢环绕 |
| 建筑标注 | 显示 26 处建筑热点，点击弹出简介 |
| 云影 | 开关地面云影 |

### 场景内容

- **中轴**：午门（U 形城台 · 三券门 · 五凤楼 · 雁翅楼）→ 内金水河五座金水桥 → 太和门 → 三台 → 太和殿（重檐庑殿）→ 中和殿（四角攒尖）→ 保和殿（重檐歇山）→ 乾清门 → 乾清宫（重檐庑殿·月台三出陛）→ 交泰殿 → 坤宁宫 → 坤宁门 → 御花园 → 神武门
- **城防**：753 × 961 m 城墙（梯形截面、1300 余垛口、马道）、四座十字歇山三重檐角楼、东华门 / 西华门、护城河与驳岸
- **院落**：东西六宫 12 组、御花园（万春亭 / 千秋亭 / 浮碧亭 / 澄瑞亭 / 堆秀山与御景亭 / 延晖阁）、慈宁宫、寿康宫、奉先殿、斋宫、文华殿、武英殿、南三所、内务府、体仁阁、弘义阁
- **陈设**：华表、铜狮、铜龟铜鹤、日晷、嘉量、香炉、十八铜鼎、太平缸、匾额
- **植物**：御花园古柏、庭院树、护城河外岸林带，共 230 棵
- **环境**：程序化天空（日轮 / 霞光 / 云 / 星空）、日光阴影、PMREM 环境反射、护城河与内金水河水面、云影、电影感暗角，时辰可调

### 技术要点

- **程序化纹理**：琉璃瓦（含凹凸）、和玺彩画、三交六椀菱花隔扇门、汉白玉、金砖地面、御路云龙石雕、椽头彩画、斗拱剪影（透明镂空）、山花、脊筒、门钉、城砖…… 全部用 Canvas 2D 绘制，约 30 种。
- **参数化古建构件**：庑殿 / 歇山 / 攒尖 / 硬山 / 重檐屋顶统一由"举折曲线 + 翼角起翘 + 出翘"参数化生成，含正脊、垂脊、戗脊、鸱吻、脊兽、鎏金宝顶、勾头滴水、檐口板、椽头、斗拱层、和玺彩画额枋。
- **合批渲染**：所有静态几何按材质合并（`FC.Batch`），全城约 330 万三角形 / 约 226 个 draw call。
- **色彩管理**：sRGB 纹理 + 线性工作空间 + ACES Filmic 色调映射。

### 目录

```text
forbidden-city/
├─ forbidden-city.html   ← 交付成品（单文件）
├─ index.html            ← 开发入口
├─ build.mjs             ← 单文件构建脚本
├─ vendor/three.min.js
├─ src/
│  ├─ core.js            纹理 / 材质 / 合批 / 布局常量
│  ├─ arch.js            古建构件库（屋顶 / 台基 / 栏杆 / 殿宇 / 廊庑 / 宫墙）
│  ├─ env.js             天空 / 光照 / 水面 / 地面 / 云影
│  ├─ outercourt.js      外朝（金水桥 / 太和门 / 三台三大殿 / 两翼院落）
│  ├─ innercourt.js      内廷（后三宫 / 东西六宫 / 御花园 / 慈宁宫等）
│  ├─ citadel.js         城防（城墙 / 角楼 / 午门 / 神武门 / 东西华门 / 驳岸）
│  ├─ props.js           陈设与植物
│  ├─ ui.js              交互（相机 / 视角 / 时辰 / 标注 / 巡游）
│  ├─ main.js            启动与渲染循环
│  └─ KIT.md             构件库协作规范
├─ dev/                  开发自检页
├─ tools/shot.cjs        无头 Chrome 截图工具
└─ shots/                截图
```

### 说明

紫禁城为木构建筑群，本模型按公开资料的比例与形制做**写意复原**：中轴布局、开间进深、屋顶等级（庑殿 > 歇山 > 攒尖 > 硬山）、色彩制度（黄瓦红墙、汉白玉台基、青绿彩画）均遵循实物规制；细部尺寸与纹样为程序化近似，非测绘级复原。

---

## English

A fully procedural 3D reconstruction of the Forbidden City, built with Three.js r149 / WebGL. **It depends on no external models, textures, or font files.** All architecture, ornamentation, trees, and furnishings are generated in code at runtime, then bundled into a single HTML file that runs in the browser by double-clicking it.

### How to run

Double-click **`forbidden-city.html`** (about 845 KB, with Three.js and all modules inlined). No local server and no internet connection are required. A recent Chrome, Edge, or Firefox build with a discrete GPU or reasonably modern integrated GPU is recommended.

> Development entry: `index.html` (requires `vendor/` and `src/` alongside it; works from a local server or directly from disk).
> Rebuild the single-file bundle with `node build.mjs`.

### Controls

| Action | Description |
|---|---|
| Left-drag | Orbit around the scene |
| Scroll / pinch | Zoom in and out |
| Right-drag / Shift + left-drag | Pan |
| Bottom view bar | Central axis / Hall of Supreme Harmony / corner tower / aerial view / Imperial Garden / Meridian Gate |
| Keys 1–6 / R | Switch views / reset |
| Time-of-day slider | Midnight → dawn → sunrise → noon → dusk → sunset → night; lighting, sky color, and window lights change accordingly |
| Auto tour | Six camera stops with a slow orbit |
| Building labels | 26 architectural hotspots with pop-up descriptions |
| Cloud shadows | Toggle ground cloud shadows |

### Scene content

- **Central axis**: Meridian Gate (U-shaped terrace, three arched gates, Five-Phoenix Tower, wing towers) → five Golden Water Bridges → Gate of Supreme Harmony → three terraces → Hall of Supreme Harmony (double-eave hip roof) → Hall of Central Harmony (pyramidal roof) → Hall of Preserving Harmony (double-eave gable-and-hip roof) → Gate of Heavenly Purity → Palace of Heavenly Purity → Hall of Earthly Tranquility → Palace of Earthly Tranquility → Gate of Earthly Tranquility → Imperial Garden → Gate of Divine Might.
- **Citadel**: 753 × 961 m walls with trapezoidal cross-section, over 1,300 crenellations and ramps; four triple-eave corner towers; East Glorious Gate and West Glorious Gate; moat and embankments.
- **Courtyards**: 12 compounds of the East and West Six Palaces; Imperial Garden (Wanchun Pavilion, Qianqiu Pavilion, Fubi Pavilion, Chengrui Pavilion, Duxiu Hill and Yujing Pavilion, Yanhui Pavilion); Palace of Compassion and Tranquility, Palace of Longevity and Health, Hall of Ancestral Worship, Hall of Fasting, Hall of Literary Glory, Hall of Martial Valor, Southern Three Palaces, Imperial Household Department, Tiren Pavilion, and Hongyi Pavilion.
- **Furnishings**: ornamental columns, bronze lions, bronze turtles and cranes, sundial, grain measure, incense burners, eighteen bronze tripods, fire vats, and plaques.
- **Vegetation**: 230 trees in total, including ancient cypresses in the Imperial Garden, courtyard trees, and a belt of trees on the outer moat bank.
- **Environment**: procedural sky (solar disc, glow, clouds, starfield), sun shadows, PMREM environment reflections, moat and Inner Golden Water River surfaces, cloud shadows, cinematic vignette, and adjustable time of day.

### Technical highlights

- **Procedural textures**: glazed tiles with bump detail, He Xi painted decoration, triple-lattice doors, white marble, gold-brick flooring, imperial cloud-and-dragon carvings, painted rafter ends, transparent bracket sets, gables, ridge tubes, door studs, and wall bricks are all drawn with Canvas 2D — about 30 texture families in total.
- **Parametric architecture**: hip, gable-and-hip, pyramidal, gable, and double-eave roofs are all generated from the same parameters (roof curve, upturned eaves, corner sweep), including ridges, chiwen ornaments, roof beasts, gilded finials, eave tiles, rafters, bracket layers, and painted beams.
- **Batched rendering**: all static geometry is batched by material through `FC.Batch`; the whole scene has about 3.3 million triangles in roughly 226 draw calls.
- **Color management**: sRGB textures, linear working space, and ACES Filmic tone mapping.

### Directory

```text
forbidden-city/
├─ forbidden-city.html   ← final single-file build
├─ index.html            ← development entry
├─ build.mjs             ← single-file build script
├─ vendor/three.min.js
├─ src/
│  ├─ core.js            textures / materials / batching / layout constants
│  ├─ arch.js            architectural component library
│  ├─ env.js             sky / lighting / water / ground / cloud shadows
│  ├─ outercourt.js      Outer Court
│  ├─ innercourt.js      Inner Court
│  ├─ citadel.js         walls and gates
│  ├─ props.js           furnishings and vegetation
│  ├─ ui.js              camera / views / time / labels / tour
│  ├─ main.js            bootstrap and render loop
│  └─ KIT.md             component library conventions
├─ dev/                  development self-check pages
├─ tools/shot.cjs        headless Chrome screenshot tool
└─ shots/                screenshots
```

### Note

The Forbidden City is a timber-frame complex. This model is an **interpretive restoration** based on publicly available proportions and forms: the central-axis layout, bay depths, roof hierarchy (hip > gable-and-hip > pyramidal > gable), and color system (yellow tiles, red walls, white marble terraces, blue-green painting) follow the historical conventions. Fine dimensions and patterns are procedural approximations, not survey-grade reconstruction.
