import { format_reason } from "@/LFW/utils/format_reason";
import { ImportError } from "@/LFW/ditto/importer/ImportError";

describe("format_reason", () => {
  test("Event 输出类型和资源地址，而不是 [object Event]", () => {
    const event = { type: "error", target: { src: "sprite/gim/0.png" } };
    expect(format_reason(event)).toBe("Event(type=error, src=sprite/gim/0.png)");
    expect(format_reason(event)).not.toContain("[object");
  });

  test("Error 附带请求地址", () => {
    const error = Object.assign(new Error("decode failed"), {
      config: { url: "sprite/gim/0.png" },
    });
    expect(format_reason(error)).toBe("decode failed (sprite/gim/0.png)");
  });

  test("ImportError 按失败列表展开", () => {
    const error = Object.assign(new Error("decode failed"), {
      config: { url: "sprite/gim/0.png" },
    });
    const reason = new ImportError(["sprite/gim/0.png"], [["sprite/gim/0.png", error]]);
    expect(format_reason(reason)).toBe("decode failed (sprite/gim/0.png)");
  });

  test("空值返回 unknown error", () => {
    expect(format_reason(undefined)).toBe("unknown error");
    expect(format_reason(null)).toBe("unknown error");
  });

  test("包装后的图片加载错误仍保留可读信息", () => {
    const cause = { type: "error", target: { src: "blob:test" } };
    const wrapped = new Error(
      `fail to load image: sprite/gim/0.png, reason: ${format_reason(cause)}`,
      { cause },
    );
    expect(format_reason(wrapped)).toBe(
      "fail to load image: sprite/gim/0.png, reason: Event(type=error, src=blob:test)",
    );
    expect(format_reason(wrapped)).not.toContain("[object Event]");
  });
});
