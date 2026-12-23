/**
 * 纯 ES 环境下的 Web API 类型补充声明
 * 不使用 DOM lib，仅声明代码中实际用到的接口
 */

/** 最小化 ImageBitmap 声明 — 仅包含项目实际使用的成员 */
interface ImageBitmap {
  readonly width: number;
  readonly height: number;
  /** 释放 ImageBitmap 持有的资源 */
  close(): void;
}
/** 实际就是number，只是拿来看的 */
type u8 = number;
/** 实际就是number，只是拿来看的 */
type u16 = number;
/** 实际就是number，只是拿来看的 */
type u32 = number;
/** 实际就是number，只是拿来看的 */
type f64 = number;

/** 实际就是number，只是拿来看的 */
type i8 = number;
/** 实际就是number，只是拿来看的 */
type i16 = number;
/** 实际就是number，只是拿来看的 */
type i32 = number;
