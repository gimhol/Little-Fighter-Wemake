# [v0.1.75](https://lf.gim.ink/0.1.75)

by [**Gim**](https://gim.ink)

<!-- git-range: 2dfdbf166..1a28a49b8 -->

Bot 优势判断与细节修正

### 新增

- Bot 新增按区段统计的敌我优势（当前 / 相邻 / 前方区段），动作欲望可据此修正
- Bot 动作支持 `wait`（本帧不按键并优先于其他动作）与 `eray_id` 共享射线组
- 新增 GitHub Actions：推送 main 或手动触发时自动构建并部署 demo 到 lf.gim.ink/demo

### 调整

- Bot：Easy 难度每三帧只响应两帧，Normal 难度不再拉距；demo 中 Bot 固定为 Crazy
- Bot 角色数据调整：Davis / Dennis / Firen 按 MP 分档选择招式，Bat、Firzen、Julian、LouisEX、Woody 等角色的欲望条件调整
- 设置与视口尺寸从 World 移至 LFW，由 Viewport 统一维护；UI 与渲染器不再直接依赖 World 的尺寸与设置
- 字段定义支持对象初始化，并补充对象读取与校验逻辑
- 清理废弃的回调与过时定义

### 修复

- 修复 demo 模式切换时 Go! 提示不消失的问题
- 修复原版关卡对象的缺省 x、`x: -1000` 与朝向转换不正确的问题，并调整缺省生成范围
