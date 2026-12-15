export type IValGetterFn<T> = (target: T) => number;

export type IValFunction<T> = (
  args: IValGetterFn<T>[],
  tag: string,
) => IValGetterFn<T> | string;

export interface IValExpressionOptions<T> {
  tag?: string;
  vars?: Record<string, IValGetterFn<T>>;
  functions?: ReadonlyMap<string, IValFunction<T>>;
}
