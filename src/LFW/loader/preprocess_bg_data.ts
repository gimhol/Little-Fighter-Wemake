import { delete_undefined } from "../dat_translator/xml/delete_undefined";
import { Defines, } from "../defines/defines";
import type { IBgData } from "../defines/IBgData";
import { bg_data_fields } from "../defines/IBgData";
import { bg_info_fields } from "../defines/IBgInfo";
import { bg_layer_info_fields, bg_layer_model_path } from "../defines/IBgLayerInfo";
import { Schema_ITerrainInfo, terrain_info_fields } from "../defines/ITerrainInfo";
import { world_dataset_fields } from "../defines/IWorldDataset";
import { Ditto } from "../ditto/Instance";
import { reorder_fields } from "../fields";
import type { LFW } from "../LFW";
import { SchemaValidator as SV } from "../utils/schema/validate_schema";
import { is_non_blank_str } from "../utils/type_check/is_str";

export interface IBgdataContext {
  lfw: LFW;
  data: IBgData;
}
export async function preprocess_bg_data(ctx: IBgdataContext): Promise<IBgData> {
  const jobs: Promise<unknown>[] = [];
  const { lfw, data } = ctx
  const { layers, base: { shadow }, terrain } = data;

  reorder_fields(data.base, bg_info_fields)
  delete_undefined(data.base);

  if (data.dataset) {
    reorder_fields(data.dataset, world_dataset_fields)
    delete_undefined(data.dataset);
  }

  data.base.height ??= Defines.MODERN_SCREEN_HEIGHT;
  if (is_non_blank_str(shadow)) {
    const job = lfw.images.load_img(shadow, shadow);
    jobs.push(job);
  }

  if (layers?.length) {
    for (const layer of layers) {
      reorder_fields(layer, bg_layer_info_fields)
      delete_undefined(layer);
      const { file } = layer
      if (is_non_blank_str(file) && !bg_layer_model_path(layer)) {
        const job = lfw.images.load_img(file, file);
        jobs.push(job);
      }
    }
  }
  if (terrain?.length) {
    for (const t of terrain) {
      reorder_fields(t, terrain_info_fields)
      delete_undefined(t);
      SV.Default.validate(t, Schema_ITerrainInfo)
      if (SV.Default.warnings.length)
        Ditto.warn(SV.Default.warnings)
      if (SV.Default.errors.length)
        Ditto.error(SV.Default.errors)
      SV.Default.reset();
    }
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { shadowsize, zoom } = data.base as any;
  if (Array.isArray(shadowsize)) {
    const [a, b] = shadowsize
    data.base.shadow_w ??= typeof a == 'number' ? a : 0;
    data.base.shadow_h ??= typeof b == 'number' ? b : 0;
  }

  if (Array.isArray(zoom)) {
    const [a, b, c] = zoom
    data.base.zoom_x ??= typeof a == 'number' ? a : 0;
    data.base.zoom_y ??= typeof b == 'number' ? b : 0;
    data.base.zoom_z ??= typeof c == 'number' ? c : 0;
  }
  reorder_fields(data, bg_data_fields)
  delete_undefined(data);
  return data
}
preprocess_bg_data.TAG = "preprocess_bg_data"
