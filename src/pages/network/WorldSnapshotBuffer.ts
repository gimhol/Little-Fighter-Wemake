import type { World } from "@/LFW/World";
import { ByteReader } from "@/LFW/utils/ByteReader";
import { ByteWriter } from "@/LFW/utils/ByteWriter";

export class WorldSnapshotBuffer {
  view: DataView;
  off = 0;
  entities = 0;
  buffs = 0;

  constructor(byteLength = 1 << 16) {
    this.view = new DataView(new ArrayBuffer(byteLength));
  }

  write(world: World, frame: number): void {
    for (;;) {
      try {
        const writer = new ByteWriter(this.view, 0, this.view.byteLength);
        world.write(writer, frame);
        this.off = writer.off;
        break;
      } catch (e) {
        if (!(e instanceof RangeError) || !e.message.startsWith("[ByteWriter] overflow"))
          throw e;
        this.view = new DataView(new ArrayBuffer(this.view.byteLength * 2));
      }
    }
    this.entities = world.entities.length + world.ghosts.length;
    this.buffs = world.buffs.size;
  }

  read(world: World): boolean {
    return world.read(new ByteReader(this.view, 0, this.off));
  }
}
