import type { BlobUrl, HitUrl, IImporter } from "./IImporter";

export class BaseImporter implements IImporter {
  async import_as_array_buffer(paths: string[]): Promise<[ArrayBuffer, string]> {
    void paths;
    throw new Error("Method not implemented.");
  }
  async import_as_json<T = unknown>(urls: string[]): Promise<[T, HitUrl]> {
    void urls;
    throw new Error("BaseImporter import_as_json not implemented.");
  }
  async import_as_blob_url(urls: string[]): Promise<[BlobUrl, HitUrl]> {
    void urls;
    throw new Error("BaseImporter import_as_blob_url not implemented.");
  }
  async import_as_image_bitmap(urls: string[]): Promise<[ImageBitmap, HitUrl]> {
    void urls;
    throw new Error("BaseImporter import_as_image_bitmap not implemented.");
  }
  async import_as_text(urls: string[]): Promise<[string, HitUrl]> {
    void urls;
    throw new Error("BaseImporter import_as_text not implemented.");
  }
}
