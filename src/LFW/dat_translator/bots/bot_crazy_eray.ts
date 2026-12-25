import { Defines, Difficulty, type IBotRay } from "../../defines";

export function add_crazy_eray(eray: IBotRay[], x_speed: number): IBotRay[] {
  const ray = eray[0];
  if (!ray) return eray;
  const z = Defines.DEFAULT_OPOINT_SPEED_Z / x_speed;
  eray.push(
    { ...ray, z: -z, difficulty: Difficulty.Crazy },
    { ...ray, z, difficulty: Difficulty.Crazy }
  );
  return eray;
}
