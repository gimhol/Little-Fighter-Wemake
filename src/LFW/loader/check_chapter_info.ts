import type { IChapterInfo } from "../defines";
import { Schema_IChapterInfo } from "../defines";
import { SchemaValidator } from "../utils/schema/validate_schema";

export function check_chapter_info(info: IChapterInfo, errors?: string[]): boolean {
  const v = new SchemaValidator();
  const result = v.validate(info, Schema_IChapterInfo);
  if (errors) errors.push(...v.errors);
  return result;
}
