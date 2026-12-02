import { rank_period_bucket } from './rank_period'

const LOG_TAG = '[toy_sdk]'

export function get_toy(): ToySDK | undefined {
  return window.toy
}

export function is_toy_env(): boolean {
  return !!get_toy()?.isSupport
}

/**
 * 获取当前用户资料（头像/昵称/当前 Toy 内的稳定假名 toyOpenId）。
 * 首次调用需由用户操作触发（平台弹数据确认）；模式未开启或用户拒绝时返回 null，调用方回退即可。
 */
export async function get_user_profile(): Promise<ToyUserProfile | null> {
  const toy = get_toy()
  if (!toy?.getUserProfile) return null
  if (!(await toy_capable('getUserProfile'))) return null
  try {
    const profile = await toy.getUserProfile()
    return profile ?? null
  } catch (e) {
    console.warn(LOG_TAG, 'getUserProfile 失败', e)
    return null
  }
}

export async function toy_capable(ability: string): Promise<boolean> {
  const toy = get_toy()
  if (!toy?.isSupport) return false
  try {
    return await toy.isSupport(ability)
  } catch (e) {
    console.warn(LOG_TAG, `isSupport('${ability}') 失败`, e)
    return false
  }
}

export async function get_container_state(): Promise<ToyContainerState | null> {
  const toy = get_toy()
  if (!toy?.getContainerState) return null
  try {
    return await toy.getContainerState()
  } catch (e) {
    console.warn(LOG_TAG, 'getContainerState 失败', e)
    return null
  }
}

export async function close_browser(): Promise<boolean> {
  const toy = get_toy()
  if (!toy?.closeBrowser) return false
  if (!(await toy_capable('closeBrowser'))) return false
  try {
    await toy.closeBrowser()
    return true
  } catch (e) {
    console.warn(LOG_TAG, 'closeBrowser 失败', e)
    return false
  }
}

export function is_mobile_device(device_type: ToyDeviceType): boolean {
  return device_type === 'phone' || device_type === 'tablet'
}

/** 生存排行使用的榜位（1~3，含义自定；见 docs/dev/Toy JS SDK.md） */
export const SURVIVAL_RANK_BOARD = 1
/** 双人生存排行使用的榜位（与单人榜分开） */
export const SURVIVAL_RANK_BOARD_2P = 2

/** 云存储 key 前缀：已提交过的最高分与各周期提交标记（按榜位区分；key 只允许字母/数字/下划线/短横线） */
const SUBMITTED_RANK_SCORE_KEY = 'rank_submitted_max_'

const submitted_rank_score_key = (board: number) => SUBMITTED_RANK_SCORE_KEY + board

/** 需要按自然窗口滚动的周期（总榜之外） */
const RANK_PERIODS = ['day', 'week', 'month'] as const
type TPeriodName = typeof RANK_PERIODS[number]

/** 某周期最近一次提交的 `[周期桶, 分数]`；桶变了说明进了新周期 */
type TPeriodMarks = Partial<Record<TPeriodName, [string, number]>>

interface ISubmittedBoard {
  /** 已提交过的历史最高分（总榜口径）；-1 表示还没有记录 */
  all: number
  /** 日/周/月各自的提交标记 */
  marks: TPeriodMarks
}

/** 会话内缓存（云存储读一次后复用）；未缓存表示还没读过 */
const submitted_rank_score_cache = new Map<number, ISubmittedBoard | null>()

/** 老版本存的是纯数字（历史最高分），新版本存 JSON */
function parse_submitted_board(raw: unknown): ISubmittedBoard | null {
  if (raw == null) return null
  const legacy = Number(raw)
  if (Number.isFinite(legacy)) return { all: legacy, marks: {} }
  try {
    const parsed = JSON.parse(`${raw}`) as Partial<ISubmittedBoard> | null
    if (!parsed || typeof parsed !== 'object') return null
    const marks: TPeriodMarks = {}
    for (const period of RANK_PERIODS) {
      const mark = parsed.marks?.[period]
      if (Array.isArray(mark) && typeof mark[0] === 'string' && Number.isFinite(Number(mark[1])))
        marks[period] = [mark[0], Number(mark[1])]
    }
    const all = Number(parsed.all)
    return { all: Number.isFinite(all) ? all : -1, marks }
  } catch {
    return null
  }
}

/** 读云存储里记录的上报情况（没记录/读失败返回 null；读失败不缓存，下次重试） */
async function read_submitted_board(board: number): Promise<ISubmittedBoard | null> {
  if (submitted_rank_score_cache.has(board)) return submitted_rank_score_cache.get(board)!
  const toy = get_toy()
  if (!toy?.getCloudStorage) return null
  const key = submitted_rank_score_key(board)
  try {
    const all = await toy.getCloudStorage([key])
    const value = parse_submitted_board(all?.[key])
    submitted_rank_score_cache.set(board, value)
    return value
  } catch (e) {
    console.warn(LOG_TAG, 'getCloudStorage 失败', e)
    return null
  }
}

async function write_submitted_board(board: number, value: ISubmittedBoard): Promise<void> {
  submitted_rank_score_cache.set(board, value)
  const toy = get_toy()
  if (!toy?.setCloudStorage) return
  try {
    await toy.setCloudStorage({ [submitted_rank_score_key(board)]: JSON.stringify(value) })
  } catch (e) {
    console.warn(LOG_TAG, 'setCloudStorage 失败', e)
  }
}

/** 云存储中“我成功提交过的最高分”（没有记录时返回 null） */
export async function get_submitted_rank_score(
  board: number = SURVIVAL_RANK_BOARD,
): Promise<number | null> {
  const value = await read_submitted_board(board)
  return value && value.all >= 0 ? value.all : null
}

/** 该周期的标记是否还属于当前窗口，且分数不低于本次 */
function period_mark_hit(marks: TPeriodMarks, period: TPeriodName, bucket: string, score: number): boolean {
  const mark = marks[period]
  return !!mark && mark[0] === bucket && score <= mark[1]
}

/**
 * 上报分数到排行榜；仅在 Toy 环境 + 能力可用时提交（失败/跳过静默）。
 *
 * 平台按「榜位 + 周期」分别记榜，所以云存储（按「登录用户 + Toy」隔离）里同时记录：
 * - `all`：已提交过的历史最高分——总榜只在破纪录时提交，避免重开一局反复上报低分；
 * - `marks`：日/周/月各自最近一次提交的周期桶与分数——进入新窗口后，即使没破历史最高分
 *   也要提交一次，否则平台侧的日/周/月榜永远刷不出这个玩家。
 * 没有记录（首次运行/换设备）时立刻提交一次。
 */
export async function submit_rank_score(
  score: number,
  board: number = SURVIVAL_RANK_BOARD,
): Promise<boolean> {
  const toy = get_toy()
  if (!toy?.submitScore) return false
  const submitted = await read_submitted_board(board)
  const submitted_marks = submitted?.marks ?? {}
  const now = new Date()
  const buckets = {} as Record<TPeriodName, string>
  for (const period of RANK_PERIODS) buckets[period] = rank_period_bucket(period, now)
  const improves_period = RANK_PERIODS.some(period => !period_mark_hit(submitted_marks, period, buckets[period], score))
  // 0 分只是启动时用来完成平台用户数据确认的占位成绩，不要因为它把「没玩过的玩家」刷进日/周/月榜
  if (submitted && score <= submitted.all && (!improves_period || score <= 0)) return false
  if (!(await toy_capable('submitScore'))) return false
  try {
    const ret: { score?: number } | undefined = await toy.submitScore({ board, score })
    const server_score = ret?.score
    const marks: TPeriodMarks = { ...submitted_marks }
    for (const period of RANK_PERIODS) {
      if (period_mark_hit(marks, period, buckets[period], score)) continue
      marks[period] = [buckets[period], score]
    }
    const best = [
      score,
      submitted?.all ?? -1,
      typeof server_score === 'number' && Number.isFinite(server_score) ? server_score : -1,
    ]
    await write_submitted_board(board, { all: Math.max(...best), marks })
    return true
  } catch (e) {
    console.warn(LOG_TAG, `submitScore(board=${board}, score=${score}) 失败`, e)
    return false
  }
}

/** 读取榜单（游客可读） */
export async function get_rank_list(
  opts: { board?: number; period?: ToyRankPeriod; limit?: number } = {},
): Promise<ToyRankItem[]> {
  const toy = get_toy()
  if (!toy?.getRankList) return []
  if (!(await toy_capable('getRankList'))) return []
  try {
    return await toy.getRankList({ board: SURVIVAL_RANK_BOARD, ...opts })
  } catch (e) {
    console.warn(LOG_TAG, 'getRankList 失败', e)
    return []
  }
}

/** 查询我在榜单的排名（未上榜 ranked=false） */
export async function get_my_rank(
  opts: { board?: number; period?: ToyRankPeriod } = {},
): Promise<ToyMyRank | null> {
  const toy = get_toy()
  if (!toy?.getMyRank) return null
  if (!(await toy_capable('getMyRank'))) return null
  try {
    return await toy.getMyRank({ board: SURVIVAL_RANK_BOARD, ...opts })
  } catch (e) {
    console.warn(LOG_TAG, 'getMyRank 失败', e)
    return null
  }
}

function already_immersive_landscape(state: ToyContainerState): boolean {
  return state.orientation === 'landscape' && !!state.immersive
}

const IMMERSIVE_LANDSCAPE = { orientation: 'landscape', immersive: true } as const

function sync_layout_classes(state: ToyContainerState) {
  const el = document.documentElement
  el.classList.toggle('mobile', state.deviceType === 'phone')
  el.classList.toggle('tablet', state.deviceType === 'tablet')
  el.classList.toggle('portrait', state.orientation === 'portrait')
  el.classList.toggle('landscape', state.orientation === 'landscape')
}

let off_container_change: (() => void) | null = null
let retry_timer: ReturnType<typeof setTimeout> | undefined = undefined

function stop_listening() {
  off_container_change?.()
  off_container_change = null
}

function cancel_retry() {
  if (retry_timer !== undefined) {
    clearTimeout(retry_timer)
    retry_timer = undefined
  }
}

function handle_state_change(state: ToyContainerState) {
  if (!state) return
  sync_layout_classes(state)
  if (already_immersive_landscape(state)) {
    stop_listening()
    cancel_retry()
  }
}

async function apply_immersive_landscape() {
  const toy = get_toy()
  if (!toy?.setContainerMode) return
  try {
    await toy.setContainerMode(IMMERSIVE_LANDSCAPE)
  } catch (e) {
    console.warn(LOG_TAG, 'setContainerMode 失败', e)
  }
}

export async function enable_immersive_landscape(): Promise<boolean> {
  const toy = get_toy()
  if (!toy?.isSupport) return false

  const [ok_state, ok_mode, ok_listen] = await Promise.all([
    toy_capable('getContainerState'),
    toy_capable('setContainerMode'),
    toy_capable('onContainerChange'),
  ])
  if (!ok_state || !ok_mode) return false

  const state = await get_container_state()
  if (!state) return false
  if (!is_mobile_device(state.deviceType)) return false

  sync_layout_classes(state)
  if (already_immersive_landscape(state)) return true

  if (ok_listen && toy.onContainerChange) {
    stop_listening()
    off_container_change = toy.onContainerChange(handle_state_change)
  }

  await apply_immersive_landscape()

  cancel_retry()
  retry_timer = setTimeout(async () => {
    const latest = await get_container_state()
    if (latest && is_mobile_device(latest.deviceType) && !already_immersive_landscape(latest)) {
      sync_layout_classes(latest)
      await apply_immersive_landscape()
    }
  }, 2000)

  return true
}
