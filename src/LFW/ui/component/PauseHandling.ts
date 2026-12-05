import type { IPropsMeta } from "../../defines/ISchema";
import { UIComponent } from './UIComponent';
export interface IPauseHandlingProps {
  reverse?: boolean;
}
export class PauseHandling extends UIComponent<IPauseHandlingProps> {
  static override readonly TAGS: string[] = ["PauseHandling"];
  static override readonly PROPS: IPropsMeta<IPauseHandlingProps> = {
    reverse: Boolean
  }
  override update(dt: number): void {
    void dt;
    const { paused } = this.world;
    this.node.visible = this.props?.reverse ? !paused : paused
  }
}