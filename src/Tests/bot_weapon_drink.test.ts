import { BotController } from "@/LFW/bot/BotController";
import { Defines, WT } from "@/LFW/defines";

test("weapons 不包含饮料", () => {
  const lfw = {
    players: new Map(),
    mt: { mark: "", range: (a: number) => a },
  };
  const world = {
    lfw,
    stage: {
      id: Defines.VOID_STAGE.id,
      player_l: 0, player_r: 100, near: 0, far: 100
    },
    puppets: new Map(),
    dataset: { difficulty: 0 },
  };
  const entity = { lfw, world };
  const ctrl = new BotController("", entity as never);
  (ctrl as unknown as { should_pick: () => boolean }).should_pick = () => true;
  const drink = { base_type: WT.Drink };
  const knife = { base_type: WT.Knife };
  expect(ctrl.should_pick_weapon(drink as never)).toBe(false);
  expect(ctrl.should_pick_weapon(knife as never)).toBe(true);
});
