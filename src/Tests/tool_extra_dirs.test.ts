import fs from "fs/promises";
import os from "os";
import path from "path";
import { read_argv_conf } from "../../tool/src/conf";
import { copy_extra_dirs } from "../../tool/src/utils/copy_extra_dirs";
import { normalize_extra_dirs } from "../../tool/src/utils/extra_dirs";

describe("工具：多个 extra_data 目录", () => {
  test("配置可为单个路径、路径数组，也可由命令行重复指定", () => {
    expect(normalize_extra_dirs(undefined)).toEqual([]);
    expect(normalize_extra_dirs("", [])).toEqual([]);
    expect(normalize_extra_dirs("./lf2s/origin/extra_data")).toEqual(["./lf2s/origin/extra_data"]);
    expect(normalize_extra_dirs([
      "./base_extra_data",
      ["./mod_extra_data", " ./base_extra_data "],
      "./pack_extra_data",
    ])).toEqual(["./base_extra_data", "./mod_extra_data", "./pack_extra_data"]);

    const fromCli = read_argv_conf([
      "node", "tool", "make-data-zip",
      "--IN_EXTRA_DIR", "./base_extra_data",
      "--IN_EXTRA_DIRS", "./mod_extra_data",
      "--IN_EXTRA_DIR", "D:\\packs\\extra_data",
      "-d",
    ]);
    expect(fromCli.IN_EXTRA_DIR).toEqual(["./base_extra_data", "./mod_extra_data", "D:\\packs\\extra_data"]);
    expect(fromCli.DONT_WAIT).toBe("1");
  });

  test("prel_data 支持单路径、路径数组和命令行重复指定", () => {
    expect(normalize_extra_dirs("./lf2s/origin/prel_data")).toEqual(["./lf2s/origin/prel_data"]);
    expect(normalize_extra_dirs([
      "./lf2s/origin/prel_data",
      "./lf2s/origin/prel_data2",
    ])).toEqual(["./lf2s/origin/prel_data", "./lf2s/origin/prel_data2"]);
    const fromCli = read_argv_conf([
      "node", "tool", "make-prel",
      "--IN_PREL_DIR", "./base_prel_data",
      "--IN_PREL_DIRS", "./mod_prel_data",
      "--IN_PREL_DIR", "./pack_prel_data",
      "-d",
    ]);
    expect(fromCli.IN_PREL_DIR).toEqual([
      "./base_prel_data",
      "./mod_prel_data",
      "./pack_prel_data",
    ]);
  });

  test("多个目录按顺序叠加：取并集，后层覆盖同路径文件", async () => {
    const temp = await fs.mkdtemp(path.join(os.tmpdir(), "lfw-extra-dirs-"));
    const base = path.join(temp, "base");
    const mod = path.join(temp, "mod");
    const out = path.join(temp, "out");
    try {
      await fs.mkdir(path.join(base, "bg", "arena"), { recursive: true });
      await fs.mkdir(path.join(mod, "bg", "arena"), { recursive: true });
      await fs.writeFile(path.join(base, "base_only.txt"), "base");
      await fs.writeFile(path.join(base, "shared.txt"), "base-shared");
      await fs.writeFile(path.join(base, "bg", "arena", "arena.txt"), "base-arena");
      await fs.writeFile(path.join(base, "bg", "arena", "keep.txt"), "base-keep");
      await fs.writeFile(path.join(mod, "mod_only.txt"), "mod");
      await fs.writeFile(path.join(mod, "shared.txt"), "mod-shared");
      await fs.writeFile(path.join(mod, "bg", "arena", "arena.txt"), "mod-arena");

      const result = await copy_extra_dirs([base, mod], out);
      expect(result.files).toBe(7);
      expect(result.overrides.sort()).toEqual(["bg/arena/arena.txt", "shared.txt"]);
      expect(result.used_dirs).toEqual([base, mod]);
      expect(result.skipped_dirs).toEqual([]);
      expect(await fs.readFile(path.join(out, "base_only.txt"), "utf8")).toBe("base");
      expect(await fs.readFile(path.join(out, "mod_only.txt"), "utf8")).toBe("mod");
      expect(await fs.readFile(path.join(out, "bg", "arena", "keep.txt"), "utf8")).toBe("base-keep");
      // Later layer wins; directories themselves are merged rather than replaced.
      expect(await fs.readFile(path.join(out, "shared.txt"), "utf8")).toBe("mod-shared");
      expect(await fs.readFile(path.join(out, "bg", "arena", "arena.txt"), "utf8")).toBe("mod-arena");
    } finally {
      await fs.rm(temp, { recursive: true, force: true });
    }
  });

  test("不存在或不是目录的 extra_data 层跳过，不影响其它层", async () => {
    const temp = await fs.mkdtemp(path.join(os.tmpdir(), "lfw-extra-missing-"));
    const base = path.join(temp, "base");
    const missing = path.join(temp, "missing_extra_data");
    const notDir = path.join(temp, "not_a_dir.txt");
    const out = path.join(temp, "out");
    const warn = jest.spyOn(console, "warn").mockImplementation(() => void 0);
    try {
      await fs.mkdir(base, { recursive: true });
      await fs.writeFile(path.join(base, "ok.txt"), "ok");
      await fs.writeFile(notDir, "file");
      const result = await copy_extra_dirs([missing, base, notDir], out);
      expect(result.files).toBe(1);
      expect(result.used_dirs).toEqual([base]);
      expect(result.skipped_dirs).toEqual([missing, notDir]);
      expect(await fs.readFile(path.join(out, "ok.txt"), "utf8")).toBe("ok");
      expect(warn).toHaveBeenCalledTimes(2);
    } finally {
      warn.mockRestore();
      await fs.rm(temp, { recursive: true, force: true });
    }
  });
});
