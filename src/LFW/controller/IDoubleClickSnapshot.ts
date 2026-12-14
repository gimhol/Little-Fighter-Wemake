export interface IDoubleClickSnapshot<D> {
  data1: D | undefined;
  data2: D | undefined;
  time: number;
  used: number;
  fired: number;
  name: string;
}
