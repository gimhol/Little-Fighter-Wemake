import type { Collision } from "@/LFW/collision/Collision";
import { handle_weapon_picked } from "@/LFW/collision/handle_weapon_picked";

function setup(options: {
  bot?: boolean;
  weapons?: object;
  hp_drinks?: object;
  mp_drinks?: object;
} = {}) {
  const pick = jest.fn();
  const victim = { id: 2 };
  const ctrl = options.bot
    ? {
      __is_bot_ctrl__: true,
      weapons: { get: () => options.weapons },
      hp_drinks: { get: () => options.hp_drinks },
      mp_drinks: { get: () => options.mp_drinks },
    }
    : {};
  const attacker = { ctrl, pick };
  return {
    pick,
    victim,
    collision: { attacker, victim } as unknown as Collision,
  };
}

test("人类角色仍按碰撞结果拾取武器", () => {
  const { collision, victim, pick } = setup();
  handle_weapon_picked(collision);
  expect(pick).toHaveBeenCalledWith(victim);
});

test("Bot 当前要拾取该武器时才真正拾取", () => {
  const { collision, victim, pick } = setup({ bot: true });
  (collision.attacker.ctrl as unknown as { weapons: { get: () => object } })
    .weapons.get = () => victim;

  handle_weapon_picked(collision);
  expect(pick).toHaveBeenCalledWith(victim);
});

test("Bot 要拾取的是饮料时也可以拾取对应的饮料", () => {
  for (const key of ["hp_drinks", "mp_drinks"] as const) {
    const { collision, victim, pick } = setup({ bot: true });
    (collision.attacker.ctrl as unknown as Record<string, { get: () => object }>)
      [key].get = () => victim;

    handle_weapon_picked(collision);
    expect(pick).toHaveBeenCalledWith(victim);
  }
});

test("Bot 没有拾取目标时不拾取碰到的武器", () => {
  const { collision, pick } = setup({ bot: true });
  handle_weapon_picked(collision);
  expect(pick).not.toHaveBeenCalled();
});

test("Bot 要拾取的是另一件武器时不拾取碰到的武器", () => {
  const { collision, pick } = setup({ bot: true, weapons: { id: 3 } });
  handle_weapon_picked(collision);
  expect(pick).not.toHaveBeenCalled();
});
