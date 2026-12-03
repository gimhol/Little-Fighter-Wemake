import type { IStoryInfo } from "../defines";
import { Schema_IStoryInfo } from "../defines";
import { SchemaValidator } from "../utils/schema/validate_schema";

export function check_story_info(info: IStoryInfo, errors?: string[]): boolean {
  const v = new SchemaValidator();
  const result = v.validate(info, Schema_IStoryInfo);
  if (errors) errors.push(...v.errors);
  return result;
}
