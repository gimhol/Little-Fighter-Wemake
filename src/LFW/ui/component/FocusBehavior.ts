import type { IPropsMeta } from "../../defines/ISchema";
import { UIComponent } from './UIComponent';

export interface IFocusBehaviorProps {
  behavior?: string;
}
export class FocusBehavior extends UIComponent<IFocusBehaviorProps> {
  static override readonly TAGS: string[] = ["FocusBehavior"];
  static override readonly PROPS: IPropsMeta<IFocusBehaviorProps> = {
    behavior: String
  };
  static BehaviorMap = new Map<string, [(owner: FocusBehavior) => void, (owner: FocusBehavior) => void]>([
    ['default', [
      (owner: FocusBehavior) => {
        owner.node.color = '#FFFFFF11';
      },
      (owner: FocusBehavior) => {
        owner.node.color = '#FFFFFF00';
      },
    ]]
  ]);
  get behavior(): string { return this.props.behavior?.trim().toLowerCase() || 'default' }
  protected _focused: boolean | null = null;
  override update(): void {
    const focused = this.node.focus_within;
    if (focused === this._focused) return;
    this._focused = focused;
    FocusBehavior.BehaviorMap.get(this.behavior)?.[focused ? 0 : 1](this);
  }
}
