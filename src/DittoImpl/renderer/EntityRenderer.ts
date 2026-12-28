import { clamp, FID, is_fighter, OID, SE, StateEnum, type Entity, type IEntityRenderer, type LFW, type World } from "@/LFW";
import { Object3D, Vector3 } from "../_t";
import { EntityCtrlRender } from "./EntityCtrlRender";
import { EntityMainRender } from "./EntityMainRender";
import { EntityNameRender } from "./EntityNameRender";
import { EntityShadowRender } from "./EntityShadowRender";
import { EntityStatRender } from "./EntityStatRender";
import { FrameIndicators } from "./FrameIndicators";
import { ENTITY_INDICATINGS } from "./INDICATINGS";
import { bg_entity_local_position } from "./BgCamera3D";
import type { WorldRenderer } from "./WorldRenderer";

export class EntityRenderer implements IEntityRenderer {
  lfw: LFW;
  world: World;
  entity: Entity;
  main: EntityMainRender;
  name: EntityNameRender;
  shad: EntityShadowRender;
  stat: EntityStatRender | null = null;
  indi: FrameIndicators | null = null;
  ctrl: EntityCtrlRender | null = null;
  readonly owner: WorldRenderer;
  protected _indicators: number = 0;
  protected _ctrl_shown: boolean | null = null;
  readonly p0 = new Vector3()
  readonly p1 = new Vector3()
  readonly position = new Vector3();
  readonly body = new Object3D();
  private readonly _holder_offset = new Vector3();

  get holder(): EntityRenderer | undefined {
    const { entity: { bearer, catcher } } = this;
    return (bearer ?? catcher)?.renderer as EntityRenderer | undefined;
  }

  /** 当前是否已挂载进场景 */
  mounted: boolean = false;
  culled: boolean = false;
  get invisible() {
    const { invisible, frame } = this.entity;
    if (frame.id == FID.Gone) return true
    if (frame.state == SE.Gone) return true
    return invisible;
  }
  /** 当前是否正在显示 3D 模型（用于是否启用逐实体深度隔离渲染） */
  get has_model(): boolean {
    return this.main.model_active;
  }
  constructor(e: Entity) {
    this.owner = e.world.renderer as WorldRenderer;
    this.lfw = e.lfw;
    this.world = e.world;
    this._indicators = this.owner.indicators
    this.entity = e;
    this.main = new EntityMainRender(this);
    this.shad = new EntityShadowRender(this);
    this.name = new EntityNameRender(this);
  }
  ensure_ctrl() {
    const visible = !!(this.entity.ctrl_visible ?? (this._indicators & ENTITY_INDICATINGS.ctrl));
    if (visible === this._ctrl_shown && !!this.ctrl === visible) return;
    this._ctrl_shown = visible;
    if (visible) {
      if (!this.ctrl) {
        this.ctrl = new EntityCtrlRender(this)
        this.ctrl.on_mount();
      }
    } else if (this.ctrl) {
      this.ctrl.on_unmount();
      this.ctrl = null;
    }
  }
  ensure_stat() {
    // Criminal...?
    if (
      is_fighter(this.entity) ||
      this.entity.data.id === OID.Criminal
    ) {
      if (!this.stat) {
        this.stat = new EntityStatRender(this);
        this.stat.on_mount()
      }
    } else if (this.stat) {
      this.stat.on_unmount();
      this.stat = null
    }
  }
  ensure_indi() {
    if (this._indicators ^ ENTITY_INDICATINGS.ctrl) {
      if (!this.indi) this.indi = new FrameIndicators(this.entity);
      this.indi.flags = this._indicators
    } else if (this.indi) {
      this.indi.on_unmount();
      this.indi = null
    }
  }
  update_position(immediate = false): void {
    const { entity } = this;
    const { facing, state, frame, world } = entity;
    let { x, y, z } = entity;
    const is_3d = this.owner.is_3d_camera;
    if (state === StateEnum.Message && !is_3d) {
      const { centerx, width } = frame;
      const cameraX = this.owner.camera.position.x;
      const screenW = world.camera.w / (world.bg.zoom_x ?? 1);
      const offsetX = facing === 1 ? centerx : width - centerx;
      const left = cameraX + offsetX;
      const right = cameraX + screenW - (width - offsetX);
      x = clamp(x, left, right);
    }

    this.p0.copy(this.p1);
    this.p1.set(...bg_entity_local_position(x, y, z, is_3d, this.owner.entity_world_scale));

    if (immediate) {
      this.p0.copy(this.p1)
      this.position.copy(this.p1)
    }
  }
  render(dt: number, df: number) {
    if (this._indicators !== this.owner.indicators) {
      this._indicators = this.owner.indicators
      this.ensure_indi()
    }
    this.ensure_ctrl()
    this.update_transform(dt, df);

    this.main.render();
    this.shad.render();
    this.name.render();
    this.stat?.render();
    this.indi?.render();
    this.ctrl?.render()

    this.render_attachments(dt, df);
  }
  update_transform(dt: number, df: number): void {
    if (this.owner.dirty)
      this.update_position()
    const { entity, holder } = this
    if (!holder) {
      if (entity.lifetime === 0) df = 1;
      this.position.lerpVectors(this.p0, this.p1, df)
    } else if (this.owner.is_3d_camera) {
      this._holder_offset.copy(this.p1).sub(holder.p1).applyQuaternion(this.owner.scene_camera.quaternion);
      this.position.copy(holder.position).add(this._holder_offset);
    } else {
      this.position.copy(this.p1);
      this.position.x -= holder.p1.x - holder.position.x;
      this.position.y -= holder.p1.y - holder.position.y;
      this.position.z -= holder.p1.z - holder.position.z;
    }
  }
  render_attachments(dt: number, df: number): void {
    const holding = this.entity.holding?.renderer as EntityRenderer | undefined;
    if (holding) {
      holding.culled = !!holding.invisible;
      if (holding.culled) holding.body.visible = false;
      holding.render(dt, df);
    }
    const catching = this.entity.catching?.renderer as EntityRenderer | undefined;
    if (catching) {
      catching.culled = !!catching.invisible;
      if (catching.culled) catching.body.visible = false;
      catching.render(dt, df);
    }
  }
  mount() {
    this.owner.world_node.add(this.body);
    this.main.on_mount();
    this.name.on_mount();
    this.shad.on_mount();
    this.ensure_stat()
    this.ensure_indi()
    this.ensure_ctrl()
    const { x, y, z } = this.entity;
    this.p1.set(x, y, z)
    this.p0.set(x, y, z)
    this.update_position(true)
  }
  unmount() {
    this.main.on_unmount();
    this.name.on_unmount();
    this.shad.on_unmount();
    this.stat?.on_unmount();
    this.indi?.on_unmount();
    this.ctrl?.on_unmount();
    this.stat = null
    this.indi = null
    this.ctrl = null
    this.body.removeFromParent();
  }
}
