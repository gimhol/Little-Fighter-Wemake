import ModelOutline from './model_outline.frag'
import ModelOutlineVert from './model_outline.vert'
import Normal from './normal.vert'
import Outline from './outline.frag'
import SpriteBatchFrag from './sprite_batch.frag'
import SpriteBatchVert from './sprite_batch.vert'
import Text from './text.frag'
export const Shaders = {
  Fragment: {
    ModelOutline,
    Outline,
    SpriteBatch: SpriteBatchFrag,
    Text
  },
  Vertex: {
    ModelOutline: ModelOutlineVert,
    Normal,
    SpriteBatch: SpriteBatchVert
  }
} as const;