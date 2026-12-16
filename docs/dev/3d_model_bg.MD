# 用 3D 模型做地图（背景层）

背景数据（`*.bg.xml`）的 `<layer>` 现在支持 glTF / GLB 模型。模型层可以和 2D 图片层混用，也可以设置 `depth` 与角色按深度交错渲染。

## 最简写法

两种写法等价：

```xml
<!-- 显式 model 属性 -->
<layer model="bg/demo_3d/scene.glb" x="0" y="0" z="0" scale="0.5,0.5,0.5"/>

<!-- 或者把 glb / gltf 路径直接写在 file 里（扩展名自动识别） -->
<layer file="bg/demo_3d/scene.glb" x="0" y="0" z="0" scale="0.5,0.5,0.5"/>
```

`model` 与 `file` 二选一即可。路径支持与角色模型相同的 `!`（精确匹配）和 `?`（模糊匹配）前缀。

## 完整示例

```xml
<background id="demo_3d">
  <base name="3D Demo" bound="0,2000,-200,0" height="600"
        shadow="bg/sys/bc/s.png" shadowsize="37,9" group="regular"/>

  <!-- 场景主体：不设 depth，作为普通背景渲染在角色后面 -->
  <layer model="bg/demo_3d/scene.glb"
         x="0" y="0" z="0"
         scale="0.5,0.5,0.5"
         anim="Idle" anim_loop="1" anim_speed="1"/>

  <!-- 中景柱子：depth=0，角色 z<0 时会盖住它，z>0 时会走到它前面 -->
  <layer model="bg/demo_3d/pillar.glb"
         x="900" y="0" z="0"
         scale="1,1,1" depth="0"/>

  <!-- 前景遮挡物：depth=20，永远盖在 z<20 的角色前面 -->
  <layer model="bg/demo_3d/fence.glb"
         x="600" y="0" z="0" depth="20"/>

  <terrain type="0" name="ground" x1="0" x2="2000" z1="-200" z2="0" h1="0" h2="0"/>
</background>
```

## 属性说明

| 属性 | 说明 |
| --- | --- |
| `model` | 模型资源路径（`.glb` / `.gltf`）。也可以用「`file` 指向模型」的写法。 |
| `x` / `y` / `z` | 模型在**游戏世界坐标**中的位置，y 向上。与角色/地形的坐标同一套。 |
| `depth` | 与角色进行深度交错的排序值，与角色渲染器的 z 比较。不设时模型只作为普通背景/前景。 |
| `z` > 0（无 `depth` 时） | 与 2D 图层一致：放在角色之后渲染（前景）。 |
| `absolute` | 非 0 时模型固定在镜头前（不随相机滚动），与 2D 的 `absolute` 一致。 |
| `scale` | 缩放 `x,y,z`（缺省 1,1,1）。glTF 通常以米为单位，而地图坐标是像素，通常需要显式缩放。 |
| `rotation` | 欧拉角 `x,y,z`（弧度，缺省 0,0,0；three.js XYZ 顺序）。 |
| `anim` | 要播放的 glTF 动画片段名。缺省不播放；写 `*` 播放第一个片段。 |
| `anim_loop` | 非 0 循环播放（缺省 1）；0 时只播一次并停在最后一帧。 |
| `anim_speed` | 动画速度倍率（缺省 1）。 |
| `anim_reverse` | 非 0 倒放（缺省 0）。 |
| `opacity` | 0~1。模型层同样生效；为 0 时隐藏，可用于预览器逐层开关。 |
| `loop` | 沿用 2D 图层的横向循环布置；每个副本会独立克隆一份模型。 |

未列出的 2D 图层属性（`file`、`dw`、`dh`、`uv_loop`、`color`、`offsetAnim*` 等）在模型层上不生效。

## 坐标与相对关系

- 模型层和角色共用游戏世界坐标：角色的渲染位置是 `(x, y - z/2, z)`，模型层直接是 `(x, y, z)`。如果模型需要和某个 z 上的角色对齐，按这个公式调 `y` 即可。
- 模型层和角色一样跟随世界变换（包括背景的 `zoom_x/y/z`），但**不参与** 2D 图层的视差公式，便于和角色、地形对齐。
- 设置了 `depth` 的模型层会进入地图深度混合 pass：世界先按 `depth` 与实体 z 排序，再逐层渲染并清深度。因此角色可以走到模型后面，也可以被模型挡住。
- 未设置 `depth` 的层仍按背景 / 前景处理：`z <= 0` 在角色之前渲染，`z > 0` 在角色之后渲染。

## 说明与限制

- 模型只是视觉层：碰撞、地形、行动范围仍由 `<terrain>`、`<base bound>`、`<dataset>` 等原有字段决定。
- 模型不会自动生成/对齐碰撞体；需要自行根据模型调整地形数据。
- 由于渲染相机是正交相机，模型使用 PBR 材质时会自动套用与角色/武器 3D 模型一致的场景光。
- 模型层暂不支持绘制“图层框”调试指示器（2D 图层仍支持）。

## 示例地图：Crystal Sanctum

仓库里带了一张可直接运行的 3D 示例地图 **Crystal Sanctum（水晶圣所）**：

- 数据与模型：[lf2s/origin/extra_data/bg/crystal_sanctum](../../lf2s/origin/extra_data/bg/crystal_sanctum/)
  - `crystal_sanctum.glb`：整张地图就是这一个模型（带透视的 Z 轴地板、传送门、石柱、回廊、星空、近景石柱/吊灯；带 `Idle` 动画）
  - `crystal_sanctum.bg.xml`：背景定义（地形先按一块平地占位，地面高度 130，可走深度 −120 ~ 40）
- 生成脚本：[scripts/gen-crystal-sanctum.mjs](../../scripts/gen-crystal-sanctum.mjs)
  - 修改场景后重新运行 `node scripts/gen-crystal-sanctum.mjs` 即可重新生成两个 glb
  - 需要先重新打数据包（`npm run build:data`）才能在游戏里看到更新
- 示例地图和 `ash_forest` / `moon` 等其他隐藏地图一样归在 `hidden` 组，**不会出现在普通 VS 模式的背景切换里**；
  联机（`LF2_NET`）时才会按隐藏图规则出现，也可以直接作为其他关卡的 `bg` 或通过 `change_bg crystal_sanctum`
  使用（不需要额外 stage 数据）
- 示例只用了**一个 `model` 图层**，没有设 `depth` 也没有拆成主体/前景多个 glb；需要和角色做深度交错的地图
  才需要额外加带 `depth` 的图层

地板不是一块贴在画面下面的图，也不是许多小方块拼的：它是一整张连续网格，按引擎的 Z 投影关系
（`画面 y = 地面高 - z/2`）建成，顶点色从近处向远处渐变，中央通道和金属边线向传送门方向收拢。
角色在不同 z 位置时脚底正好落在地板上，截图里远处角色（Sera，z=-95）明显比近处角色（Rin，z=25）更靠上。

无头浏览器里用 LFW 实际开一局 VS 的截图：

![Crystal Sanctum 3D 地图实机截图](../image/crystal_sanctum_3d_game.png)

相机 X 平移（viewport 800×450 时相机 X 可从 0 移到 1004）也验证过：地图是单个世界坐标模型，
平移只改变观察位置，不会露出空白或边缘；地板两侧的浅色嵌线会随透视向远端收拢，左右两翼回廊各自
有彩色窗、石柱和拱门。近景石柱放在地图最左/最右（x≈40 / 1760），避免相机移到两侧时柱子挡住玩法区。

![相机 X = 0 / 505 / 1004 三个位置的对比](../image/crystal_sanctum_pan_compare.png)
