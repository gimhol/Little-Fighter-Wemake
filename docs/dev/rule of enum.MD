# 枚举的规则

- 单个文件
- 写法如下

``` typescript
export const Kind = {
  Name1: 0,
  Name2: 1
} as const;
export type Kind = (typeof Kind)[keyof typeof Kind];
export const KindNames: Record<Kind, string> = {
  [Kind.Name1]: "Name1",
  [Kind.Name2]: "Name2"
};
export const KindDescs: Record<Kind, string> = {
  [Kind.Name1]: "Desc1",
  [Kind.Name2]: "Desc2"
};
export const AllKinds: Kind[] = [
  Kind.Name1,
  Kind.Name2
]
export function kind_name(v: unknown): string {
  return KindNames[v as Kind] || `unknown_` + v;
}
export function kind_desc(v: unknown): string {
  return KindDescs[v as Kind] || `unknown_` + v;
}
export function kind_full_name(v: unknown): string {
  return `Kind.${kind_name(v)}`
}
```
