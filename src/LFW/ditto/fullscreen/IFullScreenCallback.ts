export interface IFullScreenCallback<T = any> {
  onChange?(target: T | null): void;
}
