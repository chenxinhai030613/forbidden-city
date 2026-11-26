# 紫禁城 3D 复原 — 构件库与协作规范 (KIT)

面向并行开发的模块作者。**先读本文件，再读 `src/core.js`、`src/arch.js`。**
目标是「细节到位、画面精细」的紫禁城三维复原，纯程序化生成（无外部贴图/模型），
最终打包成单文件 HTML。单位：米。坐标系：**+x 东，+z 南，-z 北，y 上**，原点 = 太和殿中心投影。

---

## 1. 文件所有权（严禁越界）

| 文件 | 负责人 |
|---|---|
| `src/core.js` 纹理/材质/合批/布局常量 | Lead |
| `src/arch.js` 古建构件库 | Lead |
| `src/env.js` 天空/光照/水面/地面 | Lead |
| `src/ui.js` `src/main.js` `index.html` `build.mjs` | Lead |
| `src/outercourt.js` 外朝（午门内～三大殿） | 外朝作者 |
| `src/innercourt.js` 内廷（乾清门～御花园、东西六宫） | 内廷作者 |
| `src/citadel.js` 城防（城墙/角楼/午门/神武门/东华门/西华门/护城河岸） | 城防作者 |
| `src/props.js` 陈设与植物（华表/石狮/铜器/树木等） | 陈设作者 |

只写自己那一份 `src/<你的模块>.js`；可在 `dev/` 下建自己的测试页。
需要新增材质/纹理时：**优先用 `FC.mats.define()` / `FC.tex.define()` 在你自己模块里注册**，
不要改 `core.js`/`arch.js`。确实是构件库缺陷 → 用 send_message 告知 Lead，不要自行修改。

## 2. 模块契约

每个模块是**经典脚本**（不是 ES module，不能用 import/export），文件末尾注册：

```js
FC.areas = FC.areas || {};
FC.areas.outercourt = {
  name: '外朝',
  build(ctx) {
    // ctx: { batch, scene, L, P, mats, tex, arch, util, rr, rng }
    // 所有静态几何都写入 ctx.batch（按材质合并），不要往 scene 里逐个 add mesh
    // 匾额等必须独立材质的物件：ctx.batch.extra(mesh)
    // 返回热点数组（可选）：
    return [{ name: '太和殿', pos: [0, 30, 88], desc: '…' }];
  },
};
```

`ctx.batch` 是 `FC.Batch`：`box(key,w,h,d,x,y,z,ry,rx,rz)`、`cyl(key,rTop,rBot,h,seg,x,y,z)`、
`add(key, geometry)`、`extra(mesh)`。**同一区域的几何尽量进同一个 batch**，
一个 batch 内每种材质最终合并成 1 个 Mesh（几十个 draw call 封顶）。
所有坐标直接写世界坐标（batch 不额外变换）。

## 3. 可用 API 速查

```js
FC.L        // 中轴/城墙/三台等布局常量（见下）
FC.P        // 调色板
FC.mats.get(key)            // 取材质；已有 key 见 core.js MATDEFS
FC.mats.define(key, fn)     // 注册新材质（fn 返回 THREE.Material）
FC.tex.define(name,w,h,drawFn,periodW,periodH,isColor) // 注册程序化纹理，返回 {map}
FC.arch.hall(o)             // 殿宇（台基+柱网+门窗+额枋+斗拱+屋顶+匾额）
FC.arch.plinth(o)           // 台基
FC.arch.platform / A.stairs(o) // 踏跺（o: x,z,y0,y1,width,dir:'south'|'north'|'east'|'west',steps,run,ramp）
FC.arch.railing(o)          // 汉白玉栏杆（x,z,w,d,y,h,gap）
FC.arch.terrace(o)          // 多层须弥座台基（三台）：x,z,w,d,h,tiers,inset,stairW
FC.arch.corridor(o)         // 廊庑：x,z,len,dir:'x'|'z',depth,h
FC.arch.wall(o)             // 宫墙：x1,z1,x2,z2,h,t
FC.arch.roof(o)             // 屋顶：{batch,style:'hip'|'gableHip'|'pyramid'|'gable'|'band',
                            //  w,d,yEave,yTop,curve,lift,run,tileKey,...}
FC.arch.bayPositions(total,n,taper) // 面阔分间坐标
FC.arch.ding(o)             // 铜鼎
FC.arch.plaque(o)           // 独立匾额 mesh（不要放进 batch，自行 scene.add）
```

`FC.arch.hall` 主要参数：
`{batch,x,z,baseY,plinthH,w,d,bays,depthBays,bodyH,overhang,doubleEave,style:'hip'|'gableHip'|'pyramid'|'gable',roofRise,lowRise,wrapH,upRise,plaque,tileKey,beasts,chishouScale,colR,doorH,gableHalfW,noPlinth,backDoor:true}`

**窗/门/墙都靠同一套材质**，想要侧殿、廊子、院子直接用 `FC.arch.hall` + `corridor` + `wall`。

## 4. 关键布局常量（必须遵守，避免区域重叠）

```js
FC.L.axisZ = {
  wumen: 480, taihemenRiver: 330, taihemen: 270, squareS: 250,
  terraceS: 130, terraceN: 2, taihedian: 88, zhonghedian: 55, baohedian: 24,
  qianqingmen: -40, qianqinggong: -105, jiaotaidian: -140, kunninggong: -176,
  kunningmen: -216, gardenS: -216, gardenN: -356, shenwumen: -480,
}
FC.L.city = { w: 753, d: 961, wallH: 9.9, moatW: 52, moatGap: 18, corner:{x:376.5,z:480.5} }
FC.L.plaza = { halfW: 105 }   // 太和门—太和殿广场半宽
FC.L.terrace = { w:130, d:128, h:8.1, tiers:3 }  // 三台（顶面 y=8.1）
```

三台顶 y=8.1。三大殿 `baseY=8.1`。广场地面 y=0。内金水河水面 y≈-2.2（河道中心 z=330）。
护城河水面 y≈-2.6（河道：城墙外扩 moatGap+moatW）。

## 5. 材质 key 清单（已调好，直接用）

`tile`(黄琉璃瓦) `tile2`(略深) `tileEnd`(勾头滴水/带透明) `ridge`(脊) `wall`(红墙)
`wallCity`(城墙红，已调淡) `column`(朱柱) `marble`(汉白玉) `marbleFloor` `ground`(金砖)
`ramp`(御路云龙) `paint`(和玺彩画) `rafter`(椽头) `dougong`(斗拱带/透明) `door`(菱花隔扇门)
`window`(槛窗) `gable`(山花) `gold`(鎏金) `goldDark` `bronze` `bronzeDark` `iron`
`underEave` `darkHole` `interior` `stone` `stoneDark` `treeLeaf` `treeLeaf2` `treeTrunk`
`rock` `brass` `lantern`
＋ 动态：`FC.mats.plaque('太和殿')`

## 6. 开发/自检流程（必须做）

```powershell
# 单独渲染你的区域（可加相机参数 az 方位角/el 仰角/dist 距离/tx,ty,tz 目标点）
node tools/shot.cjs --url="file:///E:/dsh/forbidden-city/dev/area.html?area=outercourt&az=25&el=14&dist=260&ty=8" `
  --out=shots/area_outercourt.png --wait=3500 --w=1400 --h=800 --eval="JSON.stringify({err:window.__ERR,info:window.__INFO})"
```
然后用 `read_image` 查看 `shots/area_outercourt.png`，**至少迭代 3 轮**（修正穿模、比例、
材质朝向、悬空、闪烁等）。渲染报错先看 `window.__ERR`。

**验收标准**：无 JS 异常；区域从 3 个不同机位（近景/中景/鸟瞰）看过去结构正确、
光影自然、无明显破面/悬空/穿模；三角形 < 45 万；区域 batch 总材质种类 < 30。

## 7. 视觉质量要求（紫禁城辨识度）

- 金黄琉璃瓦屋顶要有**反宇向阳的凹曲线**与**翼角起翘**，屋顶比例宁大勿小。
- 红墙金瓦对比、汉白玉台基栏杆、青绿和玺彩画的额枋、斗拱层要有。
- 建筑必须"落地"：台基→踏跺→台面→柱→额枋→斗拱→屋檐，不能悬空或穿插。
- 中轴线上建筑严格对称，东西配殿对称。
- 广场、庭院里别留大片纯白空台面——加御路石、香炉、铜鼎、树等（陈设模块负责，
  但你可以用 `FC.arch.ding` 快速摆几个）。
- 颜色不要过曝：材质颜色用已有材质，不要自己调亮。

## 8. 汇报格式（send_message 给 lead）

```
模块: outercourt 已提交
文件: src/outercourt.js（未改其他文件）
截图: shots/area_outercourt_1.png / _2.png / _3.png
统计: tris=xxx calls=xx ms=xx
热点: [...]
已知问题: ...
```
