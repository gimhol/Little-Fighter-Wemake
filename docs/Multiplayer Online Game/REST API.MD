# REST API

联机服务器的 HTTP 接口。接口与 WebSocket 共用同一个端口：

- HTTP 请求（任意路径）由 REST 层处理，未注册的路径返回 404 JSON
- WebSocket 握手与 HTTP 请求由协议区分，客户端连接根路径即可

> 本文档只提供中文版本。

## 概述

- 基地址：`http(s)://<服务器地址>:<端口>`，端口与 WebSocket 相同（默认 HTTP 80 / HTTPS 443）
- 请求体支持 `application/json`，也兼容 `application/x-www-form-urlencoded`；上限 1MB
- 响应一律是 UTF-8 的 JSON
- 已开启 CORS（`Access-Control-Allow-Origin: *`），支持 `OPTIONS` 预检，可直接在网页里调用
- `GET /api` 会返回当前服务器**实际注册**的全部接口清单，可用来确认部署版本

## 管理页面

服务器内置了一个单文件管理页面，浏览器打开 `http(s)://<服务器地址>:<端口>/admin` 即可（页面本身是公开的，但没填管理员 token 时**不显示任何服务器信息**，只保留顶部的服务器地址 / token 输入框）：

- 总览：版本 / 构建 / 运行时长 / 在线客户端 / 房间数 / 内存 / PID / Node 版本
- 房间：列表 + 详情，可关闭房间
- 客户端：列表，可把某个客户端踢出房间
- 连接历史：在线 / 已断开玩家的连接记录（名字、players、玩家 token、来源、UA/RTT、进出过的房间、时长），支持关键字过滤和详情展开
- 玩家 token：列表，可吊销
- 排行榜：按类型查询
- 接口：当前服务器注册的接口清单

管理员 token 可以直接填在页面上（存 localStorage），也可以用 `?token=<管理员token>` 打开；桌面客户端托盘的「打开管理页面」就是这么做的（token 由客户端首次启动时生成，存在数据目录的 `admin.json`）。

> 浏览器直接打开 `/`、`/api/...` 会得到**空 body 的 404**（避免随手翻接口、探测版本）；判断依据只是"是不是浏览器导航"（`Sec-Fetch-Mode: navigate` / `Sec-Fetch-Dest: document`），游戏客户端、页面内 `fetch()`、curl 等程序请求不受影响。唯一例外是 `/admin`，它仍然可以在浏览器里打开。

## 鉴权

接口分四个权限等级：

| 等级 | 含义 |
| - | - |
| `public` | 任何人可访问 |
| `player` | 需要有效的玩家 token |
| `client` | 需要玩家 token，且该 token 已绑定到在线的 WebSocket 客户端 |
| `admin` | 需要管理员 token |

### token 的携带方式

以下三种任选其一（同时存在时按此顺序读取）：

| 方式 | 示例 |
| - | - |
| 请求头 | `Authorization: Bearer <token>` |
| 请求头 | `X-Token: <token>` |
| 查询参数 | `?token=<token>` |

### 管理员 token

按以下顺序合并，任一匹配即为管理员（可用英文逗号分隔配置多个）：

1. 命令行参数 `--admin-token <token>`
2. 环境变量 `ADMIN_TOKEN`
3. 环境变量 `ADMIN_PWD`

WebSocket 连接地址带上管理员 token 时，对应客户端会被标记为管理员（等价于游戏内的管理员身份）。

### 玩家 token

- 调 `POST /api/auth/token` 申请，服务器返回一个随机 token
- 也支持客户端自己生成：WebSocket 连接时带 `?token=<自定义 token>`，未知 token 会被自动登记为玩家 token
- 玩家 token 通过 `?token=` 绑定的在线客户端掉线后会自动解绑（此时 `access: client` 的接口会返回 409）
- 玩家 token 只保存在内存中，服务器重启后失效；管理员 token 来自配置，不受重启影响

> 注意：没有配置 HTTPS 时，token 是明文传输的，请只在可信网络中使用。

## 通用约定

### 成功响应

直接返回数据对象，例如：

``` json
{ "rooms": [] }
```

### 失败响应

``` json
{ "status": 404, "error": "房间不存在：999" }
```

部分接口还会带业务错误码字段 `code`。

| 状态码 | 含义 |
| - | - |
| 400 | 参数缺失或格式错误 |
| 401 | 未携带 token，或 token 无效 |
| 403 | token 有效但权限不足 |
| 404 | 接口或对象不存在 |
| 405 | 方法不被支持（响应头 `Allow` 会列出可用方法） |
| 409 | 当前状态不允许该操作（例如玩家 token 未绑定在线客户端） |
| 413 | 请求体超过大小上限 |
| 500 | 服务器内部错误 |

### 布尔参数

`?key=1`、`?key=true`、`?key=yes`、`?key=on` 或直接写 `?key` 都表示 true；`0`、`false`、`no`、`off` 表示 false。

## 接口一览

| 方法 | 路径 | 权限 | 说明 |
| - | - | - | - |
| GET | `/` | public | 服务器基本信息 |
| GET | `/api` | public | 接口清单 |
| GET | `/api/stats` | public | 服务器统计 |
| GET | `/api/system` | admin | 进程与系统信息 |
| GET | `/api/rooms` | public | 房间列表 |
| GET | `/api/rooms/:key` | public | 房间详情 |
| POST | `/api/rooms/:key/close` | admin | 关闭房间 |
| POST | `/api/rooms/:key/kick` | admin | 踢出房间内的客户端 |
| GET | `/api/clients` | admin | 客户端列表 |
| GET | `/api/clients/history` | admin | 连接历史（含当前在线） |
| POST | `/api/auth/token` | public | 申请玩家 token |
| GET | `/api/auth/tokens` | admin | 玩家 token 列表 |
| DELETE | `/api/auth/tokens/:token` | admin | 删除玩家 token |
| GET | `/api/me` | player | 当前 token 的身份信息 |
| POST | `/api/me/chat` | client | 以绑定客户端身份发言 |
| POST | `/api/ranks` | player | 提交排行分数（需 `x-token`） |
| GET | `/api/ranks` | public | 排行类型清单（含条数，管理页下拉用） |
| GET | `/api/ranks/:type` | public | 查询排行 |
| GET | `/api/ranks/bans` | admin | 封禁名单 |
| POST | `/api/ranks/bans` | admin | 封禁 uid / token |
| DELETE | `/api/ranks/bans/:uid` | admin | 解除封禁 |
| DELETE | `/api/ranks/:type/:uid` | admin | 删除某个提交者的成绩（`?family=1` 连同日/周/月/全榜） |
| DELETE | `/api/ranks/:type` | admin | 按名字（可带分组）删除成绩 |
| POST | `/api/suggestions` | public | 提交玩家建议 |
| GET | `/api/suggestions` | admin | 查看玩家建议 |
| DELETE | `/api/suggestions/:id` | admin | 删除单条建议 |

## 接口详情

### GET /

服务器基本信息，可用于探活。

``` bash
curl http://localhost/api
```

``` json
{ "name": "lfj-node-server", "version": "1.0.1", "commit": "a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4", "commit_short": "a1b2c3d", "dirty": false, "built_at": "2026-09-25T12:22:29.198Z", "api": "/api" }
```

### GET /api

接口清单。`access` 即该接口所需权限等级。

``` json
{
  "version": "1.0.1",
  "commit": "a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4",
  "commit_short": "a1b2c3d",
  "dirty": false,
  "built_at": "2026-09-25T12:22:29.198Z",
  "uptime_ms": 44397,
  "routes": [
    { "method": "GET", "path": "/api/rooms", "access": "public" },
    { "method": "POST", "path": "/api/rooms/:key/kick", "access": "admin" }
  ]
}
```

`commit` / `commit_short` / `dirty` / `built_at` 是**构建时**注入的（打包时读取构建机上的 git 状态），部署后可以直接用它确认线上跑的是哪次提交。启动日志也会带上：`Legacy Flame War Multiplayer Server v1.0.1 (a1b2c3d)`（工作区有未提交改动时会多一个 `dirty`）。

### GET /api/stats

| 字段 | 类型 | 说明 |
| - | - | - |
| `version` | string | 服务器版本 |
| `commit` / `commit_short` | string | 构建时的 git 提交（完整 / 前 7 位） |
| `dirty` | boolean | 构建时工作区是否有未提交改动 |
| `built_at` | string | 构建时间（ISO） |
| `started_at` | number | 启动时间戳（毫秒） |
| `uptime_ms` | number | 已运行毫秒数 |
| `clients` | number | 在线客户端总数 |
| `players` | number | 已加入房间的客户端数 |
| `admins` | number | 管理员客户端数 |
| `rooms` | number | 房间总数 |
| `playing_rooms` | number | 已开始的房间数 |
| `ssl` | boolean | 是否启用 HTTPS/WSS |
| `port` / `http_port` / `https_port` | number | 端口配置 |

``` json
{
  "version": "1.0.1",
  "commit": "a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4",
  "commit_short": "a1b2c3d",
  "dirty": false,
  "built_at": "2026-09-25T12:22:29.198Z",
  "started_at": 1789304745001,
  "uptime_ms": 44418,
  "clients": 1,
  "players": 1,
  "admins": 0,
  "rooms": 1,
  "playing_rooms": 0,
  "ssl": false,
  "port": 80,
  "http_port": 80,
  "https_port": 443
}
```

### GET /api/system

需要 admin。

``` json
{
  "pid": 1234,
  "node": "v22.15.0",
  "platform": "linux",
  "arch": "x64",
  "uptime_ms": 123456,
  "memory": { "rss": 52428800, "heapTotal": 12345678, "heapUsed": 7654321, "external": 1234567, "arrayBuffers": 12345 },
  "cwd": "/root/backends/lfj"
}
```

### GET /api/rooms

| 参数 | 类型 | 默认 | 说明 |
| - | - | - | - |
| `show_all` | bool | false | 是否返回同步模式为 `delay` 的房间 |

``` json
{
  "rooms": [
    {
      "title": "gim的房间",
      "code": "HTPJWFOX",
      "id": "1",
      "owner": { "id": "client_1", "name": "gim", "players": ["davis"] },
      "clients": [{ "id": "client_1", "name": "gim", "players": ["davis"], "ready": false }],
      "min_players": 2,
      "max_players": 4,
      "started": false,
      "sync_mode": "auto",
      "need_pwd": false,
      "lfw_version": "",
      "data_infos": []
    }
  ]
}
```

### GET /api/rooms/:key

`:key` 可以是房间 `id`，也可以是房间 `code`（入房码）。房间不存在返回 404。

``` bash
curl http://localhost/api/rooms/HTPJWFOX
```

``` json
{ "room": { "id": "1", "code": "HTPJWFOX" } }
```

### POST /api/rooms/:key/close

需要 admin。以房主身份关闭房间：向房内所有客户端广播 `CloseRoom`，并清空房间。

返回关闭前的房间快照。

``` bash
curl -X POST -H "Authorization: Bearer <admin token>" http://localhost/api/rooms/1/close
```

### POST /api/rooms/:key/kick

需要 admin。把指定客户端移出房间（房主被踢时房主自动转给下一位成员）。

| 字段 | 类型 | 必填 | 说明 |
| - | - | - | - |
| `client_id` | string | 是 | 要踢出的客户端 id，见 `GET /api/rooms/:key` 的 `clients[].id` |

``` bash
curl -X POST -H "Authorization: Bearer <admin token>" -H "Content-Type: application/json" \
  -d '{"client_id":"client_3"}' http://localhost/api/rooms/1/kick
```

房间内没有该客户端时返回 404。

### GET /api/clients

需要 admin。

| 参数 | 类型 | 默认 | 说明 |
| - | - | - | - |
| `detail` | bool | false | 是否附带 socket 信息等运行时细节 |

不传 `detail` 时返回该客户端最近一次上报的基础信息：

``` json
{ "clients": [{ "id": "client_1", "name": "gim", "players": ["davis"] }] }
```

传 `detail=1` 时额外包含 `admin`、`ready`、`room`、`rtt`、`r_address`、`r_port`、`r_family`、`l_address`、`l_port`、`l_family`：

``` json
{
  "clients": [
    {
      "id": "client_1",
      "name": "gim",
      "players": ["davis"],
      "admin": false,
      "ready": false,
      "room": "1",
      "rtt": 42,
      "r_address": "::ffff:127.0.0.1",
      "r_port": 50429,
      "r_family": "IPv6",
      "l_address": "::ffff:127.0.0.1",
      "l_port": 80,
      "l_family": "IPv6"
    }
  ]
}
```

### GET /api/clients/history

需要 admin。返回玩家连接历史：仍在线的连接实时取当前名字 / 房间 / 时长，已断开的连接记录完整信息。记录按连接时间从新到旧排列。

| 参数 | 类型 | 默认 | 说明 |
| - | - | - | - |
| `limit` | number | 100 | 返回条数，范围 1 到 1000 |
| `q` | string | - | 关键字过滤：名字、players、客户端 id、来源地址、房间代码/标题 |
| `online` | bool | false | 只看当前仍在线的连接 |

``` bash
curl -H "Authorization: Bearer <admin token>" \
  'http://localhost/api/clients/history?limit=50&q=gim'
```

``` json
{
  "total": 1,
  "online": 1,
  "entries": [
    {
      "rid": "c_mwkcoi5s_04c718",
      "client_id": "client_1",
      "name": "gim",
      "players": ["davis"],
      "admin": false,
      "token": "74d8924d6b175fbdea435a7a6a54f9d33a11863feb0099d0",
      "token_kind": "player",
      "user_agent": "Mozilla/5.0 ...",
      "address": "::ffff:127.0.0.1",
      "port": 50429,
      "rtt": 42,
      "connected_at": 1794899267056,
      "duration_ms": 83000,
      "room": "HTPJWFOX",
      "room_title": "gim的房间",
      "rooms": [
        {
          "room": "HTPJWFOX",
          "room_title": "gim的房间",
          "role": "owner",
          "action": "create",
          "joined_at": 1794899267100
        }
      ],
      "online": true
    },
    {
      "rid": "c_mwkcny1p_1f2a9b",
      "client_id": "client_7",
      "name": "guest",
      "players": ["woody"],
      "admin": false,
      "token": "guest_token_example",
      "token_kind": "player",
      "user_agent": "Mozilla/5.0 ...",
      "address": "::ffff:192.168.1.5",
      "port": 51320,
      "rtt": 88,
      "connected_at": 1794895500000,
      "disconnected_at": 1794896100000,
      "duration_ms": 600000,
      "room": "HTPJWFOX",
      "room_title": "gim的房间",
      "rooms": [
        {
          "room": "HTPJWFOX",
          "room_title": "gim的房间",
          "role": "member",
          "action": "join",
          "joined_at": 1794895510000,
          "left_at": 1794896090000,
          "leave_reason": "exit",
          "duration_ms": 580000
        }
      ],
      "close_code": 1000,
      "close_reason": "bye",
      "online": false
    }
  ]
}
```

- `total` 是当前保留且匹配关键字的记录数（不受 `limit` 影响），`online` 是其中仍在线（或按 `online=1` 过滤后）的条数
- `rid` 是历史记录 id（跨重启唯一）；`client_id` 是 WebSocket 连接 id，服务器重启后会重新计数
- 在线记录没有 `disconnected_at` / `close_code` / `close_reason`；`duration_ms` 按查询时刻实时计算
- **玩家 token 会记录**，方便和 `GET /api/auth/tokens` / 封禁记录对照；**管理员 token 绝不记录**，只用 `token_kind: "admin"` 标记
- `user_agent` 来自 WebSocket 握手，`rtt` 是客户端最近一次上报的延迟
- `rooms` 是本次连接内的完整房间访问记录：`action` 为 `create` / `join` / `rejoin`，`leave_reason` 为 `exit` / `kick` / `close` / `disconnect`
- 建立连接、收到 ClientInfo、进出房间时都会追加一份快照（同一 `rid` 以最后一行为准）；服务端异常重启时，未正常断开的连接会以最后一份快照还原并标记 `interrupted: true`
- 记录由 `history.store` 选择存储后端（JSONL / SQLite / MySQL，见「配置文件」），启动时读回最近 `history.max_entries` 条；写入累计超过上限两倍时整体重写一次做压缩/裁剪

### POST /api/auth/token

申请一个玩家 token。请求体可省略或留空。

| 字段 | 类型 | 必填 | 说明 |
| - | - | - | - |
| `name` | string | 否 | 玩家名，缺省时由服务器生成 |
| `players` | string[] | 否 | 玩家使用的角色名列表 |

``` bash
curl -X POST -H "Content-Type: application/json" \
  -d '{"name":"gim","players":["davis"]}' http://localhost/api/auth/token
```

``` json
{
  "token": "74d8924d6b175fbdea435a7a6a54f9d33a11863feb0099d0",
  "name": "gim",
  "players": ["davis"],
  "created_at": 1789304800136
}
```

### GET /api/auth/tokens

需要 admin。返回全部玩家 token 及其在线状态。

``` json
{
  "tokens": [
    {
      "token": "74d8924d6b175fbdea435a7a6a54f9d33a11863feb0099d0",
      "name": "gim",
      "players": ["davis"],
      "created_at": 1789304800136,
      "last_seen": 1789304840112,
      "online": true,
      "client_id": "client_1"
    }
  ]
}
```

### DELETE /api/auth/tokens/:token

需要 admin。删除玩家 token 并解绑。

``` json
{ "ok": true }
```

### GET /api/me

需要 player。返回该 token 的身份信息；若 token 已绑定在线客户端，还会带上客户端与房间的完整信息。

``` json
{
  "token": "74d8924d6b175fbdea435a7a6a54f9d33a11863feb0099d0",
  "name": "gim",
  "players": ["davis"],
  "created_at": 1789304800136,
  "last_seen": 1789304840112,
  "online": true,
  "client": {
    "id": "client_1",
    "name": "gim",
    "players": ["davis"],
    "admin": false,
    "ready": false,
    "room": "1",
    "rtt": 42,
    "r_address": "::ffff:127.0.0.1",
    "r_port": 50429,
    "r_family": "IPv6",
    "l_address": "::ffff:127.0.0.1",
    "l_port": 80,
    "l_family": "IPv6"
  },
  "room": { "id": "1", "code": "HTPJWFOX", "started": false }
}
```

### POST /api/me/chat

需要 client（玩家 token 且已绑定在线客户端）。走与游戏内聊天完全相同的通道，按 `target` 投递；发送者自己的客户端也会收到一条推送。

| 字段 | 类型 | 必填 | 说明 |
| - | - | - | - |
| `text` | string | 是 | 消息内容 |
| `target` | string | 否 | `room`（默认）、`global` 或 `private`（私聊，需同时传 `to`） |
| `to` | string | 否 | 私聊目标客户端 id，`target=private` 时必填 |

``` bash
curl -X POST -H "Authorization: Bearer <player token>" -H "Content-Type: application/json" \
  -d '{"text":"gg","target":"room"}' http://localhost/api/me/chat
```

``` json
{
  "sender": { "id": "client_1", "name": "gim", "players": ["davis"] },
  "date": 1789304999904,
  "text": "gg",
  "target": "room",
  "seq": 1789304994338
}
```

`seq` 与游戏内聊天共用同一个自增序号，可直接用于消息排序与去重。

> `target=private` 时，`to` 必须是当前在线且已上报 ClientInfo 的客户端 id；目标不存在返回 404，响应会回传 `to`。私聊消息会分别推送给目标客户端和发送者。

### POST /api/ranks

提交一条排行分数。**需要玩家 token**（先 `POST /api/auth/token` 申请，然后放在 `x-token` 头或 `?token=` 里）。

| 字段 | 类型 | 必填 | 说明 |
| - | - | - | - |
| `type` | string | 是 | 排行类型，最长 64 字符，只能包含字母、数字、`_`、`.`、`-`（例如 `story`、`survival_week`） |
| `name` | string | 是 | 玩家名，最长 32 字符；提交时会做 NFC 归一化、剔除控制符/零宽/方向控制字符并折叠空白 |
| `score` | number | 是 | 分数，必须是 **0 ~ `ranks.max_score`（默认 10000）之间的整数**（数字字符串也接受） |
| `uid` | string | 否 | 提交者标识，4~64 位字母/数字/`_`/`-`（如客户端本地生成的匿名 id）；不合法或未提供时按 `name` 去重 |
| `group` | string | 否 | 分组标识，最长 64 字符；同一 `uid` 下不同 `group` 各占一条记录（如生存榜单人榜传角色名，同一客户端的多个角色各占一行）；缺省或没有 `uid` 时不影响去重 |
| `extra` | object | 否 | 只保留 `fighter` / `player` / `fighter2` / `player2` / `open_id` 这几个字段，其余键会被丢弃（单项最长 64 字符） |

服务器会自动记录提交时间 `date`、提交者地址 `address`，以及（若已绑定在线客户端）客户端 id `client_id`；但**这几个内部字段不会出现在任何公开响应里**（不暴露 `uid`，避免被拿去顶掉别人的记录）。

同一 `type` + 同一提交者（`uid`，缺省时退回 `name`）+ 同一 `group`（缺省视为空）只保留最高分：再次提交时只有分数更高才会覆盖原记录（名次、时间随新记录更新），低于或等于现有最高分的提交不会写入，响应里返回的是现有最高分记录。重名玩家只要 `uid` 不同就会各占一行，同一 `uid` 传入多个 `group` 时也会各占一行。

``` bash
TOKEN=$(curl -s -X POST -H "Content-Type: application/json" -d '{"name":"gim"}' http://localhost/api/auth/token | sed -E 's/.*"token":"([^"]+)".*/\1/')
curl -X POST -H "Content-Type: application/json" -H "x-token: $TOKEN" \
  -d '{"type":"story","name":"gim","score":250,"uid":"0f8c1d92","extra":{"fighter":"Davis"}}' http://localhost/api/ranks
```

``` json
{
  "rank": 1,
  "total": 3,
  "kept": true,
  "type": "story",
  "name": "gim",
  "score": 250,
  "extra": { "fighter": "Davis" },
  "date": 1789305323519
}
```

| 字段 | 说明 |
| - | - |
| `rank` | 该提交者当前记录在当前类型下的名次（从 1 开始） |
| `total` | 该类型当前保留的条目数（每个提交者每个分组一条） |
| `kept` | 是否进入服务器保留的名单（保留上限见下） |

规则与限制：

- 排序按 `score` 从高到低，分数相同则更早达到的记录在前
- **准入**：必须带有效玩家 token，否则返回 401
- **分数上限**：`score` 必须是 0 ~ `ranks.max_score` 的整数（`RANKS_MAX_SCORE` 或配置文件 `ranks.max_score`，默认 10000），非整数/负数/超限返回 400
- **频率限制**：同一 token 每个窗口（默认 60 秒）最多 60 次提交，同一 IP 最多 240 次，超出返回 429；申请 token 也按 IP 限流（默认 30 次/分钟）
- **审计**：每次提交都会追加一行 JSONL（时间、类型、名字、分数、uid、token 哈希、IP、UA、名次），默认写在排行数据同目录的 `ranks_audit.jsonl`（超过 32MB 轮转为 `.1`），可用 `RANKS_AUDIT_PATH` / `ranks.audit_path` 指定
- **封禁**：被封禁的 uid / token 提交会返回 403，名单持久化在 `ranks_bans.json`（`RANKS_BANS_PATH` / `ranks.bans_path`）
- 每个提交者在每个类型下只有一条记录（最高分），但如果提交时带了 `group`（如角色名），则每个 `group` 各占一条；反复提交不会在榜单里产生重复行；没有 `uid` 的旧数据先按名字收敛，加载旧数据文件时也同样处理，旧文件会在下次落盘时变干净
- 周期类型（以 `_all` / `_month` / `_week` / `_day` 结尾，例如 `survival_all`）视为同一族：提交其中任意一个，会自动把这条记录同步写入同族的其它类型，所以客户端每次提交只需发一个请求，四个榜也会同时更新（各类型仍按 `uid` + `group` 去重、只留最高分；被 `RANKS_ALLOWED_TYPES` 排除的类型会跳过）
- **日/周/月榜按自然窗口自动滚动**：`_day` / `_week` / `_month` 结尾的类型只统计窗口内的记录（`date` 晚于窗口起点），窗口外的旧记录不上榜、并在下次提交或加载时清掉。
  - 日榜：当天 00:00 起；周榜：本周一 00:00 起；月榜：当月 1 号 00:00 起；`_all` 及其它类型不受限制。
  - 换天换周换月按 `ranks.timezone` / `RANKS_TIMEZONE` 指定的时区计算，缺省 `Asia/Shanghai`；周一律从周一开始。
  - 同一 `uid` + `group` 在窗口内仍只保留最高分；**窗口外的旧记录不会挡住新成绩**——玩家当天成绩低于自己的历史最高分时，日/周/月榜照样会被更新，只有全榜保持历史最高。
  - 不需要再人工换 `survival_week.json` 之类的文件来重置周期榜；手工替换数据文件仍然有效（等于立刻重置该榜）。
- 每个排行类型默认最多保留 10000 条（可用 `RANKS_MAX_PER_TYPE` 或配置文件 `ranks.max_per_type` 调整），超出后名次靠后的记录会被丢弃，此时 `kept` 为 false；设为 `0` 或负数表示不限制条数
- 可以用 `RANKS_ALLOWED_TYPES` 或配置文件 `ranks.allowed_types` 限定允许的排行类型；限制后提交未允许的类型会返回 400
- 数据落盘有两种方式：默认全部类型写在一个 JSON 文件（`ranks.path` / `RANKS_FILE_PATH`，默认 `<运行目录>/ranks.json`）；配置了目录（`ranks.dir` / `RANKS_DIR`）时，每个类型单独一个文件 `<目录>/<type>.json`，方便单独维护。服务器重启后自动加载；落盘有约 0.5 秒防抖

### GET /api/ranks

返回可查询的排行类型清单：先按 `ranks.allowed_types` 的配置顺序，再补上数据里出现的其它类型（还没人提交的类型也能查，只是空榜）。管理页的「排行榜」标签用它做下拉选择，不必手输类型名。

``` json
{
  "types": [
    { "type": "survival_all", "total": 3 },
    { "type": "survival_week", "total": 2 }
  ]
}
```

`total` 是该类型当前保留的条数（见 `ranks.max_per_type`）。

### GET /api/ranks/:type

查询某个排行类型的榜单。

| 参数 | 类型 | 默认 | 说明 |
| - | - | - | - |
| `limit` | number | 50 | 返回条数，范围 1 到 500 |
| `name` | string | 无 | 只返回指定玩家名的成绩（重名时返回多行） |
| `uid` | string | 无 | 只返回该提交者的成绩；与 `name` 同时给出时优先 `uid` |

`total` 是当前保留的条数；每个提交者每个分组只有一条记录（其最高分），所以不使用 `group` 时同一个 `uid` 不会出现两次（重名玩家各占一行）。传了 `name` 或 `uid` 时会额外返回 `best`（该提交者在榜上的最好成绩与名次，使用 `group` 时取所有分组里最好的一条；没有记录时为 null）。周期类型（`_day` / `_week` / `_month`）只统计当前自然窗口内的记录，往期成绩不会出现在 `scores` / `total` / `best` 里。

**管理员请求**（带管理员 token）会在每条成绩里额外带上 `uid`，管理页据此精确删除指定条目；**公开请求不含 `uid`**，避免被用来顶掉别人的记录。

``` json
{
  "type": "survival_week",
  "limit": 50,
  "total": 2,
  "scores": [
    { "type": "survival_week", "name": "gim", "score": 7, "date": 1789307723535 },
    { "type": "survival_week", "name": "bob", "score": 3, "date": 1789307723527 }
  ],
  "best": { "rank": 1, "score": { "type": "survival_week", "name": "gim", "score": 7, "date": 1789307723535 } }
}
```

``` bash
curl "http://localhost/api/ranks/story?limit=3"
```

``` json
{
  "type": "story",
  "limit": 3,
  "total": 3,
  "scores": [
    { "type": "story", "name": "gim", "score": 250, "date": 1789305323528 },
    { "type": "story", "name": "bob", "score": 180, "date": 1789305323530 },
    { "type": "story", "name": "ann", "score": 100, "extra": { "stage": 3 }, "date": 1789305323519 }
  ]
}
```

类型未在允许列表内时返回 400；类型不存在（从未有过提交）时返回空的 `scores`，不报错。

### DELETE /api/ranks/:type/:uid

删除某个提交者在某类型下的成绩（清理作弊成绩用），需要管理员 token。

| 参数 | 类型 | 默认 | 说明 |
| - | - | - | - |
| `family` | 0/1 | 0 | `1` 时连同**同族**的类型一起删（周期榜的 `_all` / `_month` / `_week` / `_day` 由同一条成绩同步写入，避免只在某一个榜删掉）；被 `RANKS_ALLOWED_TYPES` 排除的类型会跳过 |

``` json
{ "type": "survival_all", "uid": "0f8c1d92", "removed": 4, "removed_by_type": [
  { "type": "survival_all", "removed": 1 },
  { "type": "survival_month", "removed": 1 },
  { "type": "survival_week", "removed": 1 },
  { "type": "survival_day", "removed": 1 }
] }
```

### DELETE /api/ranks/:type

按名字删除成绩，需要管理员 token——用于没有 `uid` 的老记录（管理页列表里看到某条成绩但拿不到 uid 时）。

| 参数 | 类型 | 必填 | 说明 |
| - | - | - | - |
| `name` | string | 是 | 玩家名，最长 32 字符（提交时的清洗规则同样适用） |
| `group` | string | 否 | 只删该分组（如角色名）；**不带该参数**表示删这个昵称的所有分组，传空串表示只删「没有分组」的那条 |
| `family` | 0/1 | 否 | 同 `DELETE /api/ranks/:type/:uid` |

返回结构同上，`uid` 换成 `name` / `group`：

``` json
{ "type": "survival_day", "name": "gim", "group": "Louis", "removed": 4, "removed_by_type": [ ... ] }
```

### GET /api/ranks/bans

查看封禁名单（需要管理员 token）：

``` json
{ "uids": [{ "value": "0f8c1d92", "reason": "手动改分", "at": 1789305323519 }], "tokens": [] }
```

### POST /api/ranks/bans

封禁 uid 和/或玩家 token（需要管理员 token）。token 只以哈希形式保存。

| 字段 | 类型 | 必填 | 说明 |
| - | - | - | - |
| `uid` | string | 否 | 要封禁的提交者 uid |
| `token` | string | 否 | 要封禁的玩家 token（也可直接从 `GET /api/auth/tokens` 取） |
| `reason` | string | 否 | 备注（最长 200 字符） |

``` bash
curl -X POST -H "Content-Type: application/json" -H "x-token: <admin>" \
  -d '{"uid":"0f8c1d92","reason":"手动改分"}' http://localhost/api/ranks/bans
```

### DELETE /api/ranks/bans/:uid

解除对某个 uid 的封禁，返回 `{ "ok": true }`。

> 封禁名单持久化在 `ranks_bans.json`，重启后仍然生效（token 哈希同理）。注意玩家 token 本身保存在服务器内存里，重启后旧 token 失效，客户端会重新申请。

### POST /api/suggestions

提交一条玩家建议。**公开接口**，不需要玩家 token（入口页在连服务器之前也能提建议），按来源 IP 限流。

| 字段 | 类型 | 必填 | 说明 |
| - | - | - | - |
| `text` | string | 是 | 建议内容，最长 2000 字符；会做 NFC 归一化并剔除控制符/零宽字符，保留换行 |
| `name` | string | 否 | 称呼，最长 32 字符 |
| `contact` | string | 否 | 联系方式，最长 128 字符 |
| `version` | string | 否 | 客户端版本（建议带上，方便定位） |
| `lang` | string | 否 | 客户端语言 |
| `page` | string | 否 | 提交时所在页面（如 `entry` / `main_page`） |
| `website` | string | 否 | 蜜罐字段；正常客户端不会填，填了会返回成功但不落盘 |

``` bash
curl -X POST -H "Content-Type: application/json" \
  -d '{"text":"希望增加练习模式","name":"玩家","contact":"a@b.c","version":"v0.1.66","page":"entry"}' \
  http://localhost/api/suggestions
```

``` json
{ "ok": true, "id": "s_mwkcoi5s_04c718", "date": 1794899267056 }
```

- 默认每个 IP 每 60 秒最多 5 条，超出返回 429（`code: suggestion_rate_limited`）
- 服务端会额外记录来源地址 `address`、User-Agent `agent`，但不会出现在公开响应里
- 数据追加到 JSONL 文件（默认 `<运行目录>/suggestions.jsonl`），一行一条，方便直接用文本工具查看或轮转

### GET /api/suggestions

查看最近提交的建议，需要管理员 token。

| 参数 | 类型 | 默认 | 说明 |
| - | - | - | - |
| `limit` | number | 50 | 返回条数，范围 1 到 500 |

``` json
{
  "total": 1,
  "suggestions": [
    {
      "id": "s_mwkcoi5s_04c718",
      "date": 1794899267056,
      "text": "希望增加练习模式",
      "name": "玩家",
      "contact": "a@b.c",
      "version": "v0.1.66",
      "lang": "zh-hans",
      "page": "entry",
      "agent": "Mozilla/5.0 ...",
      "address": "::ffff:127.0.0.1"
    }
  ]
}
```

按时间从新到旧返回；`total` 是文件里当前保留的总条数（不受 `limit` 影响）。管理页的「建议」标签页用的就是这个接口。

### DELETE /api/suggestions/:id

删除单条建议，需要管理员 token（管理页「建议」标签页每行的「删除」按钮）。`id` 用列表里返回的 `suggestions[].id`：

``` json
{ "id": "s_mwkcoi5s_04c718", "removed": 1 }
```

- 存储是 JSONL，删除时会整份重写；**解析失败的行原样保留**，不会因为一次删除丢掉手工编辑/半行写入的数据
- `id` 不存在时返回 `removed: 0`（不报错，便于重复点击）

## 数据结构

### RoomInfo

| 字段 | 类型 | 说明 |
| - | - | - |
| `id` | string | 房间 id |
| `code` | string | 入房码 |
| `title` | string | 房间标题 |
| `owner` | ClientInfo | 房主 |
| `clients` | RoomClientInfo[] | 房间内客户端（含 `ready`） |
| `min_players` / `max_players` | number | 最少/最多玩家数 |
| `started` | boolean | 是否已开始 |
| `sync_mode` | string | 房主选择的同步模式（`auto` / `lockstep` / `delay`） |
| `need_pwd` | boolean | 是否需要密码 |
| `lfw_version` | string | 房主创建房间时的游戏版本 |
| `data_infos` | IDataInfo[] | 房主创建房间时的数据包信息（含 md5） |

### ClientInfo

| 字段 | 类型 | 说明 |
| - | - | - |
| `id` | string | 客户端 id |
| `name` | string | 客户端名称 |
| `players` | string[] | 使用的角色名列表 |

`detail` / `full_info` 形式还会附加：`admin`、`ready`、`room`、`rtt`、`r_address`、`r_port`、`r_family`、`l_address`、`l_port`、`l_family`。

### ConnectionRecord

`GET /api/clients/history` 返回的连接记录。

| 字段 | 类型 | 说明 |
| - | - | - |
| `rid` | string | 历史记录 id，跨服务器重启唯一 |
| `client_id` | string | WebSocket 连接 id（服务器重启后重新计数） |
| `name` | string | 客户端名称（从未上报过 ClientInfo 时没有） |
| `players` | string[] | 使用的角色名列表 |
| `admin` | boolean | 连接时是否使用管理员 token |
| `token` | string | 玩家 token；管理员连接不记录 |
| `token_kind` | string | `player` / `admin` / `guest` |
| `user_agent` | string | WebSocket 握手的 User-Agent |
| `address` / `port` | string / number | 来源地址与端口 |
| `rtt` | number | 客户端最近上报的 RTT（毫秒） |
| `connected_at` | number | 连接建立时间戳（毫秒） |
| `disconnected_at` | number | 断开时间戳；在线时没有 |
| `duration_ms` | number | 在线时长；在线记录按查询时刻实时计算 |
| `room` / `room_title` | string | 最近所在房间的代码与标题 |
| `rooms` | IRoomVisit[] | 本次连接内的完整房间访问记录 |
| `close_code` | number | WebSocket 关闭码（如 1000、1006） |
| `close_reason` | string | WebSocket 关闭原因（最长 200 字符） |
| `online` | boolean | 仅响应里出现：该连接当前是否仍在线 |
| `interrupted` | boolean | 服务端重启时仍未断开（由最后一份快照还原） |

### IRoomVisit

| 字段 | 类型 | 说明 |
| - | - | - |
| `room` / `room_title` | string | 房间代码与标题 |
| `role` | string | `owner` / `member` |
| `action` | string | `create` / `join` / `rejoin` |
| `joined_at` | number | 进入房间时间戳（毫秒） |
| `left_at` | number | 离开时间；仍在该房间时没有 |
| `leave_reason` | string | `exit` / `kick` / `close` / `disconnect` |
| `duration_ms` | number | 本次在房间内的时长 |

### RankScore

存储里还有 `uid`，但**公开响应一律不返回 `uid` / `client_id` / `address`**（避免被用来顶掉别人的记录），只有 `extra` 里的 `open_id` 也会被剔除。

| 字段 | 类型 | 说明 |
| - | - | - |
| `type` | string | 排行类型 |
| `name` | string | 玩家名 |
| `score` | number | 分数 |
| `group` | string | 分组标识（提交时带了才有） |
| `extra` | any | 提交时附带的额外信息（仅白名单字段） |
| `date` | number | 服务器记录的时间戳（毫秒） |

## 配置文件

配置有多个来源，优先级从高到低：

1. 命令行参数（`--port`、`--admin-token`、`--config` 等）
2. 环境变量（含 `.env`）
3. 配置文件
4. 内置默认值

### 结构化配置文件

支持 JSON5（可写注释、键名可省略引号、允许尾逗号），默认从**运行目录**读取 `server.config.json5`（没有时再试 `server.config.json`），也可以用 `--config <路径>` 或环境变量 `CONFIG_FILE_PATH` 指定其它位置。

- 文件不存在时静默跳过（用默认值启动）
- 显式指定的路径不存在、或文件解析失败时会直接退出，并打印原因
- 启动时会打印 `[Config] 已加载 <路径>`，`GET /api/stats` 的 `config_file` 字段也会带上实际使用的配置文件路径

``` json5
{
  http_port: 80,
  https_port: 443,
  ssl_key_file_path: 'SSL的密钥文件（不需要SSL的话留空）',
  ssl_cert_file_path: 'SSL的证书文件（不需要SSL的话留空）',
  admin_tokens: ['token1', 'token2'],

  rest: {
    log: true,
    max_body_size: 1048576,
  },

  ranks: {
    path: '/root/data/lfj/ranks.json',
    allowed_types: ['story', 'versus'],
    max_per_type: 0, // 0 或负数 = 不限条数
  },

  suggestions: {
    path: '/root/data/lfj/suggestions.jsonl',
    rate_window_ms: 60000,
    rate_per_ip: 5,
  },

  history: {
    max_entries: 2000,
    store: {
      type: 'jsonl', // jsonl | sqlite | mysql
      path: '/root/data/lfj/connections.jsonl',
      // SQLite：
      // type: 'sqlite',
      // path: '/root/data/lfj/connections.sqlite',
      // MySQL：
      // type: 'mysql',
      // url: 'mysql://lfj:password@127.0.0.1:3306/lfj',
      // table: 'lfj_connection_history',
      // connection_limit: 4,
    },
  },
}
```

| 配置项 | 类型 | 说明 |
| - | - | - |
| `http_port` / `https_port` | number | 监听端口，默认 80 / 443 |
| `ssl_key_file_path` / `ssl_cert_file_path` | string | SSL 密钥与证书文件路径，两者都有效时才启用 HTTPS |
| `admin_tokens` | string 或 string[] | 管理员 token |
| `rest.log` | boolean | 是否打印每个请求的日志，默认 true |
| `rest.max_body_size` | number | 请求体大小上限（字节），默认 1048576 |
| `ranks.path` | string | 排行数据文件路径（所有类型集中在一个文件） |
| `ranks.dir` | string | 排行数据目录，每个排行类型一个 `<type>.json`；配置后优先于 `ranks.path` |
| `ranks.db` | string | SQLite 数据库路径；配置后优先使用 SQLite，不可用时自动回退到文件存储（见下方“排行存储”） |
| `ranks.allowed_types` | string 或 string[] | 允许的排行类型，缺省不限制 |
| `ranks.max_per_type` | number | 每个排行类型保留的条数上限，默认 10000；`0` 或负数表示不限制 |
| `ranks.timezone` | string | 日/周/月榜换天换周换月用的时区，默认 `Asia/Shanghai`；周从周一开始 |
| `ranks.max_score` | number | 允许提交的分数上限（含），默认 10000；超出直接返回 400 |
| `ranks.audit_path` | string | 提交审计日志（JSONL），缺省为排行数据同目录的 `ranks_audit.jsonl` |
| `ranks.bans_path` | string | 封禁名单文件，缺省为排行数据同目录的 `ranks_bans.json` |
| `ranks.rate_window_ms` | number | 限流窗口，默认 60000 毫秒 |
| `ranks.rate_per_token` | number | 每个 token 每窗口允许的提交次数，默认 60 |
| `ranks.rate_per_ip` | number | 每个 IP 每窗口允许的提交次数，默认 240 |
| `ranks.rate_token_per_ip` | number | 每个 IP 每窗口允许申请的 token 数，默认 30 |
| `suggestions.path` | string | 玩家建议的 JSONL 文件路径，缺省为 `<运行目录>/suggestions.jsonl` |
| `suggestions.rate_window_ms` | number | 建议提交限流窗口，默认 60000 毫秒 |
| `suggestions.rate_per_ip` | number | 每个 IP 每窗口允许提交的建议数，默认 5 |
| `history.path` | string | 旧版连接历史 JSONL 路径（等价于 `history.store.type=jsonl` + `history.store.path`） |
| `history.max_entries` | number | 连接历史保留条数上限，默认 2000 |
| `history.store.type` | string | 存储后端：`jsonl`（默认）/ `sqlite` / `mysql`（`mariadb` 同义） |
| `history.store.path` | string | JSONL 文件或 SQLite 数据库路径；缺省 `<运行目录>/connections.jsonl` / `connections.sqlite` |
| `history.store.url` | string | MySQL 连接串，如 `mysql://user:pass@host:3306/db` |
| `history.store.host` / `port` / `user` / `password` / `database` | - | 不用连接串时拆分配置 MySQL |
| `history.store.table` | string | 表名，默认 `lfj_connection_history`（只允许字母/数字/下划线） |
| `history.store.connection_limit` | number | MySQL 连接池大小，默认 4，范围 1~32 |

### 环境变量

`.env` 同样会被读取（注意等号两侧不需要空格）：

``` plaintext
HTTP_PORT=80
HTTPS_PORT=443
SSL_KEY_FILE_PATH=SSL的密钥文件（不需要SSL的话留空）
SSL_CER_FILE_PATH=SSL的证书文件（不需要SSL的话留空）
ADMIN_TOKEN=管理员token（与 ADMIN_PWD 等价，可用英文逗号分隔多个）
ADMIN_PWD=同上
CONFIG_FILE_PATH=配置文件路径
RANKS_FILE_PATH=/root/data/lfj/ranks.json
RANKS_DIR=/root/data/lfj/ranks
RANKS_DB=/root/data/lfj/ranks.sqlite
RANKS_ALLOWED_TYPES=story,versus
RANKS_MAX_PER_TYPE=10000
RANKS_MAX_SCORE=10000
RANKS_TIMEZONE=Asia/Shanghai
RANKS_AUDIT_PATH=/root/data/lfj/ranks_audit.jsonl
RANKS_BANS_PATH=/root/data/lfj/ranks_bans.json
RANKS_RATE_WINDOW_MS=60000
RANKS_RATE_PER_TOKEN=60
RANKS_RATE_PER_IP=240
RANKS_RATE_TOKEN_PER_IP=30
SUGGESTIONS_FILE_PATH=/root/data/lfj/suggestions.jsonl
SUGGESTIONS_RATE_WINDOW_MS=60000
SUGGESTIONS_RATE_PER_IP=5
HISTORY_FILE_PATH=/root/data/lfj/connections.jsonl
HISTORY_MAX_ENTRIES=2000
HISTORY_STORE=jsonl
# SQLite：
# HISTORY_STORE=sqlite
# HISTORY_DB_PATH=/root/data/lfj/connections.sqlite
# MySQL：
# HISTORY_STORE=mysql
# HISTORY_MYSQL_URL=mysql://lfj:password@127.0.0.1:3306/lfj
# HISTORY_TABLE=lfj_connection_history
# HISTORY_MYSQL_CONNECTION_LIMIT=4
```

| 配置 | 说明 |
| - | - |
| `ADMIN_TOKEN` / `ADMIN_PWD` | 管理员 token，两者等价，可用英文逗号配置多个；也可用启动参数 `--admin-token` 指定 |
| `CONFIG_FILE_PATH` | 配置文件路径，等价于 `--config` |
| `RANKS_FILE_PATH` | 排行数据文件路径，缺省为 `<运行目录>/ranks.json`。部署时建议指到部署目录之外，避免更新被覆盖 |
| `RANKS_DIR` | 排行数据目录（每个类型一个文件），配置后优先于 `RANKS_FILE_PATH` |
| `RANKS_DB` | SQLite 数据库路径；配置且可用时优先，否则回退到文件存储 |
| `RANKS_ALLOWED_TYPES` | 允许的排行类型，逗号分隔，缺省不限制 |
| `RANKS_MAX_PER_TYPE` | 每个排行类型保留的条数上限，缺省 10000；`0` 或负数表示不限制 |
| `RANKS_MAX_SCORE` | 允许提交的分数上限（含），缺省 10000 |
| `RANKS_TIMEZONE` | 日/周/月榜的换天换周换月时区，缺省 `Asia/Shanghai`；周从周一开始 |
| `RANKS_AUDIT_PATH` | 提交审计日志路径，缺省为排行数据同目录的 `ranks_audit.jsonl` |
| `RANKS_BANS_PATH` | 封禁名单路径，缺省为排行数据同目录的 `ranks_bans.json` |
| `RANKS_RATE_WINDOW_MS` / `RANKS_RATE_PER_TOKEN` / `RANKS_RATE_PER_IP` / `RANKS_RATE_TOKEN_PER_IP` | 限流窗口与配额，缺省 60000ms / 60 次 / 240 次 / 30 次 |
| `SUGGESTIONS_FILE_PATH` | 玩家建议 JSONL 路径，缺省 `<运行目录>/suggestions.jsonl` |
| `SUGGESTIONS_RATE_WINDOW_MS` / `SUGGESTIONS_RATE_PER_IP` | 建议提交限流窗口与配额，缺省 60000ms / 5 次 |
| `HISTORY_FILE_PATH` | 连接历史 JSONL 路径，缺省 `<运行目录>/connections.jsonl`。部署时建议指到部署目录之外，避免更新被覆盖 |
| `HISTORY_MAX_ENTRIES` | 连接历史保留条数上限，缺省 2000 |
| `HISTORY_STORE` | 存储后端：`jsonl`（默认）/ `sqlite` / `mysql` |
| `HISTORY_DB_PATH` | SQLite 数据库文件路径，缺省 `<运行目录>/connections.sqlite` |
| `HISTORY_TABLE` | SQLite / MySQL 表名，缺省 `lfj_connection_history` |
| `HISTORY_MYSQL_URL` | MySQL 连接串；也可用 `HISTORY_MYSQL_HOST` / `PORT` / `USER` / `PASSWORD` / `DATABASE` 分开配置 |
| `HISTORY_MYSQL_CONNECTION_LIMIT` | MySQL 连接池大小，缺省 4 |

### 连接历史存储

连接历史支持三种持久层，由 `history.store.type` / `HISTORY_STORE` 选择：

| 后端 | 开启方式 | 说明 |
| - | - | - |
| JSONL（默认） | `type: 'jsonl'` | 单文件追加，零依赖；`store.path` / `HISTORY_FILE_PATH` 指定路径 |
| SQLite | `type: 'sqlite'` | 使用 Node 内置 `node:sqlite`（需要 Node 22.5+）；`store.path` / `HISTORY_DB_PATH` 指定数据库文件 |
| MySQL / MariaDB | `type: 'mysql'` | 使用 `mysql2`；`url` 或 host / port / user / password / database 配置，连接池大小 `connection_limit` |

- 表名默认 `lfj_connection_history`，可用 `store.table` / `HISTORY_TABLE` 修改（只允许字母 / 数字 / 下划线）
- SQLite / MySQL 表按字段拆分（`rid`、`client_id`、`name`、`players`、`token`、`connected_at`、`rooms` 等），`players` / `rooms` 存 JSON 文本，方便直接写 SQL 统计
- 初始化失败（`node:sqlite` 不可用、MySQL 连不上等）会打印原因并自动回退 JSONL，服务不会因此起不来
- MySQL 驱动随发布包以 `mysql2.bundle.cjs` 分发，运行机不需要 `node_modules`
- 切换后端不会自动迁移旧数据；JSONL 每行一条记录，可按 `rid` 去重后导入新库
- 玩家 token 会明文写进持久层（管理员 token 永不记录），请限制数据库 / 文件权限

### 排行存储

排行数据有两种后端，按配置选择：

| 后端 | 开启方式 | 特点 |
| - | - | - |
| SQLite | `ranks.db` / `RANKS_DB` 指定数据库文件路径 | 增量写入，不会因为条数变多而每次重写整份文件；适合配合 `max_per_type: 0`（不限条数）使用 |
| 文件（默认） | `ranks.dir` / `RANKS_DIR`（每类型一个 `<type>.json`）或 `ranks.path` / `RANKS_FILE_PATH`（全部类型一个文件） | 纯 JSON，写入为 500ms 防抖 + tmp+rename 原子替换（整份重写） |

- SQLite 用的是 Node 内置的 `node:sqlite`，**需要 Node 22.5 及以上**；启动时会打印一条 `ExperimentalWarning: SQLite is an experimental feature`（可忽略，或用 `--no-warnings` 关掉）。
- 配置了 `ranks.db` 但打不开（Node 版本过低、路径不可写、文件损坏等）时，会打印 `[RankMgr] SQLite 不可用，回退到文件存储: ...` 并自动改用文件后端，服务不会因此启动失败。
- 两种后端的数据**不互通**：切换后端不会自动迁移旧数据，旧榜单需要自己导入（SQLite 表结构：`scores(type, owner, name, score, date, uid, extra, client_id, address)`，其中 `owner` 为 `uid:xxx` 或 `name:xxx`）。

## 新增接口

接口代码在 `server/src/rest/`：

- `Router.ts`：路由注册与匹配，支持 `:name` 路径参数
- `AuthMgr.ts`：token 与权限
- `routes/`：具体接口，新增文件后在 `routes/index.ts` 里注册

处理器返回非 `undefined` 的值会以 200 返回 JSON；需要其它状态码时抛 `RestError`，或直接用 `c.res`：

``` ts
rest.router.get('/api/rooms/:key/clients', { access: 'admin' }, (c) => ({
  clients: Array.from(require_room(c.ctx, c.req.params.key).clients).map(v => v.info ?? {}),
}));

rest.router.post('/api/xxx', { access: 'client' }, (c) => {
  const text = str_of(body_of(c.req.body)?.text);
  if (!text) throw RestError.bad_request('缺少 text');
  const client = require_client(c);
  return { ok: true, name: client.client_info?.name };
});
```
