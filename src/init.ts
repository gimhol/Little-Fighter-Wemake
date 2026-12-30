import { Err } from "@fimagine/logger";
import "current-device";
import './DittoImpl';
import * as dom from "./DittoImpl";
import { get_ui_snapshot, HeadlessUINodeRenderer } from "./DittoImpl/renderer/HeadlessUINodeRenderer";
import { UINodeRenderer } from "./DittoImpl/renderer/UINodeRenderer";
import { WorldRenderer } from "./DittoImpl/renderer/WorldRenderer";
import { HeadlessUIInputHandle } from "./DittoImpl/ui/HeadlessUIInputHandle";
import { actor, Ditto, LFW, UIActionEnum } from "./LFW";
import { Debug, Log, Warn } from "./Log";
import { is_extension_page } from './Utils/environment';
import { ewents } from './Utils/ewents';
import './debug_weapon_trace';
import './i18n';
import { install_mock_toy_if_requested } from "./mock_toy";
import { Connection } from "./pages/network/Connection";
import { close_browser, enable_immersive_landscape } from "./toy_sdk";
import { ui_test_run } from "./ui_test";

install_mock_toy_if_requested()

actor
  .add(UIActionEnum.Alert, (_, msg) => window.alert(msg))
  .add(UIActionEnum.LinkTo, (_, url) => window.open(url))
  .add(UIActionEnum.Exit, () => {
    if (!window.confirm("确定退出?")) return
    close_browser().then(ok => {
      if (!ok) window.close()
    })
  })

const DEV = window.location.href.includes('DEV=1')
// ?headless_ui=1：把 UI 渲染器换成不画东西的实现，只记录节点树快照（验证模型/渲染分层用）
const HEADLESS_UI = new URLSearchParams(window.location.search).has('headless_ui')
let __Networking: Connection | undefined;

function creator<D extends object, T extends new (...args: any[]) => D>(cls: T) {
  return (...args: ConstructorParameters<typeof cls>) => new cls(...args)
}

Ditto.setup({
  Timeout: dom.__Timeout,
  Interval: dom.__Interval,
  Render: dom.__Render,
  Clock: dom.__Clock,
  Keyboard: creator(dom.__Keyboard),
  Pointings: creator(dom.__Pointings),
  FullScreen: creator(dom.__FullScreen),
  Sounds: creator(dom.__Sounds),
  Cache: dom.__Cache,
  Zip: dom.__Zip,
  MD5: dom.md5,
  JSON5: dom.__JSON5,
  Importer: new dom.__Importer,
  vec3: creator(dom.Vector3),
  vec2: creator(dom.Vector2),
  WorldRender: creator(WorldRenderer),
  UINodeRenderer: creator(HEADLESS_UI ? HeadlessUINodeRenderer : UINodeRenderer),
  Images: creator(dom.ImageMgr),
  UIInputHandle: creator(HEADLESS_UI ? HeadlessUIInputHandle : dom.UIInputHandle),
  warn: Warn.print,
  error: Err.print,
  Log: Log.print,
  debug: Debug.print,
  XML: dom.XML,
  DEV,
  IsDesktop: !!window.runtime,
  alert: (msg) => window.alert(msg),
  print: Log.print,
  get Networking(): Connection {
    return __Networking ?? (__Networking = new Connection())
  },
  NetworkGameAddress: "wss://lfj.gim.ink",
});

Connection.local_player_names = () => {
  const lfw = (window as { lfw?: LFW }).lfw;
  if (!lfw) return [];
  const names: string[] = [];
  for (const player of lfw.players.values()) {
    if (names.length >= 8) break;
    names.push(player.name);
  }
  return names;
};

if (HEADLESS_UI) {
  Object.assign(window, {
    ui_snapshot: () => ({
      frames: HeadlessUINodeRenderer.frames,
      nodes: get_ui_snapshot(),
    }),
    ui_test_run: (steps?: unknown) => {
      const lfw = (window as any).world?.lfw;
      if (!lfw) throw new Error("[ui_test_run] world 未就绪");
      return ui_test_run(lfw, steps as any);
    },
  });
}
ewents.filter = async (type: string, event: object) => {
  if (localStorage.getItem('last_admin') == '255')
    return false
  if (type == 'visit') {
    if (!('uri' in event)) return false;
    const { uri } = event;
    if (typeof uri !== 'string') return false;
  }
  return true
}
if (!is_extension_page()) {
  ewents.mount()
  ewents.submit_visit()
}

let vn = `v${VERSION_NAME}`;
if (GIT_COMMIT_ID) vn += '-' + GIT_COMMIT_ID.substring(0, 7);
if (GIT_COMMIT_DIRTY) vn += '-' + GIT_COMMIT_DIRTY;
if (BUILD_TIME) vn += ' ' + BUILD_TIME
LFW.VERSION_NAME = vn

// 构建期注入的默认数据包地址（见 vite.config.ts）：当前 bilibili-toy 构建注入远端
// https://lf.gim.ink/<package.json 版本>/... ，页面不托管数据包时用于覆盖默认数据包
if (typeof DATA_ZIP_URLS !== 'undefined' && DATA_ZIP_URLS.length) {
  LFW.ZIPS = DATA_ZIP_URLS;
}

// B站 Toy 环境：App 内手机 / 平板进入时自动请求「沉浸横屏」（非 Toy 环境静默跳过）
enable_immersive_landscape().catch(() => { })