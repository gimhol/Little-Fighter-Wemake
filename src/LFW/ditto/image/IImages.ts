import type { ILegacyPictureInfo } from "../../defines/ILegacyPictureInfo";
import type { IPictureInfo } from "../../defines/IPictureInfo";
import type { IStyle } from "../../defines/IStyle";
import type { IImageOp_Color } from "./IImageOp_Color";
import type { IImageOp_Crop } from "./IImageOp_Crop";
import type { IImageOp_Flip } from "./IImageOp_Flip";
import type { IImageOp_Resize } from "./IImageOp_Resize";
import type { ImageInfo } from "./ImageInfo";
import type { TextInfo } from "./TextInfo";
export type ImageOperation = IImageOp_Crop | IImageOp_Resize | IImageOp_Flip | IImageOp_Color;

export interface IImages {
  find(key: string): ImageInfo | undefined;
  del(key: string): void;
  measure_text(text: string, style?: IStyle | null): TextInfo;
  load_img(key: string, src: string, operations?: ImageOperation[]): Promise<ImageInfo>;
  load_by_pic_info(f: IPictureInfo | ILegacyPictureInfo): Promise<ImageInfo>;
  find_by_pic_info(f: IPictureInfo | ILegacyPictureInfo): ImageInfo | undefined;
  pin(key: string): void;
  unpin(key: string): void;
  retain(key: string, src?: string): Promise<ImageInfo | undefined>;
  retain_by_pic_info(f: IPictureInfo | ILegacyPictureInfo): Promise<ImageInfo | undefined>;
  readonly bytes: number;
  max_bytes: number;
}
