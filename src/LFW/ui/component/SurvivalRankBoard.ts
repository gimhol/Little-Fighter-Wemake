import type { ILFWCallback } from "../../ILFWCallback";
import type { SurvivalRankItem, SurvivalRankMy, SurvivalRankPeriod } from "../../LFW";
import { rank_time_text } from "./rank_time";
import { ScrollView } from "./ScrollView";
import { UIComponent } from "./UIComponent";
/** 单次展示的榜单条数（SDK limit 上限约 100） */
const RANK_LIMIT = 100
/** 请求外部(宿主)按当前周期拉取生存排行；外部拉到后经 set_survival_rank_data 下发 */
const BROADCAST_RANK_REQUEST = 'rank_request'
/** 四个周期标签：全榜/月榜/周榜/日榜 */
const RANK_PERIODS: readonly SurvivalRankPeriod[] = ['all', 'month', 'week', 'day']
/** 榜单行高与行间距（列表不使用 Flex，行位置由 SurvivalRankBoard 固定） */
const RANK_ROW_H = 36
const RANK_ROW_GAP = 8
/** 偶数行（排名 2、4、6…）的极淡白色底（斑马纹） */
const RANK_ROW_EVEN_BG = 'rgba(255,255,255,0.04)'
/** 把词条模板里的 %N 依次替换为参数（%1=第 1 个…）；用于带插值的本地化文案 */
const i18n_fmt = (template: string, ...args: (string | number)[]): string =>
  template.replace(/%\d+/g, (m) => {
    const i = Number(m.slice(1)) - 1
    return String(args[i] ?? '')
  })

/**
 * 生存排行准备页右侧的排行榜。
 *
 * 只负责榜单自身的展示与交互：周期标签、刷新请求、排行行/空榜/我的排名渲染。
 * 数据由宿主经 `LFW.set_survival_rank_data` 下发，这里通过 `on_survival_rank_changed` 接收；
 * 刷新/切周期由页面上的 `broadcast(...)` 动作触发，不依赖准备页的其它逻辑。
 */
export class SurvivalRankBoard extends UIComponent {
  static override readonly TAGS: string[] = ["SurvivalRankBoard"];

  protected rank_period: SurvivalRankPeriod = 'all'
  /** 最近一次拉到的榜单/我的成绩与可见状态（语言切换时据此重绘文字，不重新拉取） */
  protected _rank_entries: SurvivalRankItem[] = []
  protected _rank_mine: SurvivalRankMy | null = null
  /** 当前榜单数据对应的周期；与 rank_period 不一致时说明新周期还没拉到，先不显示旧数据 */
  protected _rank_loaded_period: SurvivalRankPeriod | null = null
  protected _rank_board_shown = false

  override on_start(): void {
    super.on_start?.();
    this.lfw.callbacks.add(this._lf2_callbacks)
  }

  override on_resume(): void {
    super.on_resume?.();
    this.refresh_survival_rank()
  }

  override on_stop(): void {
    this.lfw.callbacks.del(this._lf2_callbacks)
  }

  /** 生存排行列表不使用 Flex：把 100 行按固定行距一次性排好（ScrollView 只整体平移列表） */
  protected layout_rank_rows(): void {
    const list = this.node.search_node("survival_rank_list")
    if (!list) return
    let y = 0
    for (const row of list.children) {
      row.move_to(0, y, 0)
      y += RANK_ROW_H + RANK_ROW_GAP
    }
  }

  /** 按当前周期刷新榜单（宿主未提供排行能力时隐藏整块榜单） */
  protected refresh_survival_rank(): void {
    this.layout_rank_rows()
    const title = this.node.search_node("survival_rank_title")
    const tabs = this.node.search_node("rank_period_tabs")
    const refresh = this.node.search_node("survival_rank_refresh")
    const scroll = this.node.search_node("survival_rank_scroll")
    const list = this.node.search_node("survival_rank_list")
    const my_node = this.node.search_node("survival_rank_my")
    if (!title && !scroll && !list) return
    const available = this.lfw.survival_rank_available
    title?.set_visible(available)
    tabs?.set_visible(available)
    refresh?.set_visible(available)
    scroll?.set_visible(available)
    my_node?.set_visible(available)
    this._rank_board_shown = available
    if (!available) {
      this.clear_rank_rows()
      this.node.search_node("rank_sel_underline")?.set_visible(false)
      return
    }
    this.update_rank_period_tabs()
    // 只显示与当前周期匹配的数据；刚切榜时先清空，等新周期数据到达再渲染
    if (this._rank_loaded_period === this.rank_period) this.render_rank_rows_text()
    else this.clear_rank_rows()
    // 请求外部(宿主 App)按当前周期拉取最新数据；数据到达后经 on_survival_rank_changed 更新
    this.lfw.survival_rank_period = this.rank_period
    this.lfw.broadcast(BROADCAST_RANK_REQUEST)
  }

  /**
   * 用最近一次榜单数据 + 当前语言重绘榜单行/空榜文案/我的排名（含偶数行底色）。
   * 语言切换时由 on_lang_changed 调用：不重新拉取、不改滚动。
   */
  protected render_rank_rows_text(): void {
    const list = this.node.search_node("survival_rank_list")
    const my_node = this.node.search_node("survival_rank_my")
    // 数据不是当前周期的（刚切榜 / 旧请求晚到）：不显示，等刷新结果
    if (!list || !this._rank_board_shown || this._rank_loaded_period !== this.rank_period) return
    const rows = [...list.children]
    const entries = this._rank_entries
    const empty = entries.length === 0
    const shown = empty ? 1 : entries.length
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i]
      const visible = i < shown
      row.set_visible(visible)
      // 偶数行（i 为 0 基 → 排名 i+1 为偶数）加极淡白底
      row.color = (i & 1) ? RANK_ROW_EVEN_BG : ''
      if (!visible) continue
      const cells = row.children
      const cell = (idx: number) => cells[idx]
      if (empty) {
        for (let c = 0; c < cells.length; c++) cell(c)?.set_text("")
        cell(1)?.set_text(this.lfw.t('survival.board_empty'))
        continue
      }
      const v = entries[i]!
      cell(0)?.set_text(`${v.rank}.`)
      cell(1)?.set_text([v.nickname, v.player2].filter(Boolean).join(' & '))
      const fighters = [v.fighter, v.fighter2]
        .filter((x): x is string => !!x)
        .map(x => this.lfw.t(x))
        .filter(Boolean)
      cell(2)?.set_text(fighters.join(' & '))
      cell(3)?.set_text(
        i18n_fmt(this.lfw.t('survival.floor_reached'), v.score)
      )
      // 第 5 列：成绩提交时间（B站榜单接口不提供，留空）
      cell(4)?.set_text(rank_time_text(v.date))
    }
    if (my_node) {
      my_node.set_visible(true)
      my_node.set_text(
        this._rank_mine
          ? i18n_fmt(
            this.lfw.t('survival.my_rank_ranked'),
            this._rank_mine.rank,
            i18n_fmt(this.lfw.t('survival.floor_reached'), this._rank_mine.score),
          )
          : this.lfw.t('survival.my_rank_unranked')
      )
    }
  }

  /** 隐藏所有榜单行与“我的排名” */
  protected clear_rank_rows(): void {
    const list = this.node.search_node("survival_rank_list")
    if (list) for (const row of list.children) row.set_visible(false)
    this.node.search_node("survival_rank_my")?.set_visible(false)
  }

  /** 四个周期标签：全榜/月榜/周榜/日榜；选中项高亮，未选中半透明 */
  protected update_rank_period_tabs(): void {
    const under = this.node.search_node("rank_sel_underline")
    let any_selected = false
    for (const p of RANK_PERIODS) {
      const node = this.node.search_node(`survival_rank_period_${p}`)
      if (!node) continue
      const selected = p === this.rank_period
      const style = node.style
      style.fill_style = selected ? '#ffffff' : '#9b9bff'
      // 绑定 i18n key，语言切换时由 set_lang 自动刷新
      node.set_i18n(`survival.rank_period_${p}`)
      node.set_opacity(selected ? 1 : 0.5)
      if (!selected) continue
      any_selected = true
      if (under) {
        const g = node.geo
        const w = Math.max((g.right - g.left) || 8, 8)
        under.size.set(w, 2, 0)
        under.move_to_global((g.left + g.right) / 2 - w / 2, g.bottom + 2, 0)
      }
    }
    under?.set_visible(any_selected)
  }

  /** 直接切换到指定周期标签 */
  protected set_survival_rank_period(p: SurvivalRankPeriod): void {
    if (this.rank_period === p) return
    this.rank_period = p
    this.refresh_survival_rank()
  }

  protected _lf2_callbacks: ILFWCallback = {
    // 语言切换：纯词条节点由 LFW.set_lang 自动刷新；这里补刷拼合的榜单文字
    on_lang_changed: () => this.render_rank_rows_text(),
    on_broadcast: (message) => {
      if (message === 'rank_refresh') return this.refresh_survival_rank();
      if (message.startsWith('rank_period_set_')) {
        const p = message.substring('rank_period_set_'.length) as SurvivalRankPeriod
        if (RANK_PERIODS.includes(p))
          return this.set_survival_rank_period(p)
      }
    },
    on_survival_rank_changed: (data) => {
      if (!data) {
        this._rank_entries = []
        this._rank_mine = null
        this._rank_loaded_period = null
        this.clear_rank_rows()
        return
      }
      // 旧的周期数据晚到：丢弃，避免列表与当前选中的标签不一致
      if (data.period !== this.rank_period) return
      this._rank_entries = data.list.slice(0, RANK_LIMIT)
      this._rank_mine = data.mine
      this._rank_loaded_period = data.period
      this.render_rank_rows_text()
      this.node.search_node("survival_rank_scroll")?.find_component(ScrollView)?.scroll_to_start()
    }
  }
}
