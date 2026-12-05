import { Ditto, type IGameZipInfo, type IZip } from "@/LFW";
import json5 from "json5";

function error<T>(msg: string, code: string, details: T) {
  return Object.assign(new Error(msg), { code, details });
}
export async function read_file_as_full_game_zip(file: File): Promise<[IGameZipInfo, IZip[]]> {
  const zip = await Ditto.Zip.read_file(file).catch(e => {
    console.warn(`[read_as_full_game_zip]`, e)
    return null;
  });
  if (!zip) {
    throw error(`[ZIP_READ_001] Failed to read file as zip archive: ${file.name}`, 'ZIP_READ_001', { fileName: file.name, fileSize: file.size })
  }
  return read_as_full_game_zip(zip)
}

export async function read_as_full_game_zip(zip: IZip): Promise<[IGameZipInfo, IZip[]]> {
  const index_obj = zip.file('index.json') || zip.file('index.json5')
  if (!index_obj) {
    throw error(`[ZIP_READ_002] index.json or index.json5 not found in zip: ${zip.name}`, 'ZIP_READ_002', { fileName: zip.name });
  }

  const index_json = await index_obj.text().then(str => json5.parse(str))
  if (!index_json) {
    throw error(`[ZIP_READ_003] Failed to parse index file in zip: ${zip.name}`, 'ZIP_READ_003', { fileName: zip.name });
  }

  const info: IGameZipInfo = {
    type: "FULL",
    title: zip.name,
    version: 0,
    description: zip.name,
    author: "",
    paths: [],
  }

  if (Array.isArray(index_json)) { // old
    info.paths = index_json;
  } else if (typeof index_json == 'object') {
    const { type, version, title, description, author, paths } = index_json

    if (type != 'FULL') {
      throw error(`[ZIP_READ_004] Index type mismatch, expected 'FULL' but got '${type}' in: ${zip.name}`, 'ZIP_READ_004', { fileName: zip.name, actualType: type });
    }

    if (typeof version != 'number') {
      throw error(`[ZIP_READ_005] Index version must be number, got ${typeof version} in: ${zip.name}`, 'ZIP_READ_005', { fileName: zip.name, versionType: typeof version });
    }
    info.version = version
    if (typeof title == 'string') info.title = title
    if (typeof description == 'string') info.description = description
    if (typeof author == 'string') info.author = author
    if (Array.isArray(paths)) info.paths = paths
  }

  const { paths } = info;

  if (!Array.isArray(paths)) {
    throw error(`[ZIP_READ_006] Index paths must be an array in: ${zip.name}`, 'ZIP_READ_006', { fileName: zip.name, pathsType: typeof paths });
  }

  if (paths.length < 2) {
    throw error(`[ZIP_READ_007] Index paths must have at least 2 entries, got ${paths.length} in: ${zip.name}`, 'ZIP_READ_007', { fileName: zip.name, pathCount: paths.length });
  }

  if (paths.some(path => typeof path !== 'string')) {
    throw error(`[ZIP_READ_008] All index paths must be strings in: ${zip.name}`, 'ZIP_READ_008', { fileName: zip.name });
  }

  const zips: IZip[] = []
  for (const path of paths) {
    const fileEntry = zip.file(path)
    if (!fileEntry) {
      throw error(`[ZIP_READ_009] Referenced path not found in zip: '${path}' in: ${zip.name}`, 'ZIP_READ_009', { fileName: zip.name, missingPath: path });
    }
    const buf = await fileEntry.uint8_array();
    const z = await Ditto.Zip.read_buf(path, buf)
    zips.push(z);
  }

  if (zips.length < 2) {
    throw error(`[ZIP_READ_010] Expected at least 2 zip files but got ${zips.length} in: ${zip.name}`, 'ZIP_READ_010', { fileName: zip.name, zipCount: zips.length });
  }

  return [info, zips] as const
}
