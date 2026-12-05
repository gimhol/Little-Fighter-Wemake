import type * as T from "../_t";

export const INDICATORS_INFO: {
  [x in string]?: T.LineMaterialParameters;
} = {
  bdy: {
    color: 0x00ff00, // #00FF00
    linewidth: 1,
  },
  itr: {
    color: 0xff0000, // #FF0000
    linewidth: 1,
  },
  frame: {
    color: 0xffff00, // #FFFF00
    linewidth: 1,
  },
  ft: {
    color: 0x2288FF, // #2288FF
    linewidth: 3,
  },
  ft_l: {
    color: 0x2288FF, // #2288FF
    linewidth: 2,
  },
  opoint: {
    color: 0xFF2288, // #8822FF
    linewidth: 3,
  },
  wpoint: {
    color: 0xFF2288, // #22FF88
    linewidth: 3,
  },
  cpoint: {
    color: 0xFF2288, // #FF8822
    linewidth: 3,
  },
  bpoint: {
    color: 0xFF2288, // #FF2288
    linewidth: 3,
  },
};
