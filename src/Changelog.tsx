import type { LFW } from "@/LFW";
import { useEffect, useMemo, useState } from "react";
import CHANGELOG_EN from "../CHANGELOG.EN.MD?raw";
import CHANGELOG_ZH from "../CHANGELOG.MD?raw";
import { ChangelogMarkdown } from "./ChangelogMarkdown";
import csses from "./Changelog.module.scss";

type ChangelogLang = "zh" | "en";

export interface IChangelogProps {
  lfw?: LFW;
  on_close(): void;
}

export function Changelog({ lfw, on_close }: IChangelogProps) {
  const [lang, set_lang] = useState<ChangelogLang>(() => {
    const code = lfw?.canonical_lang() ?? navigator.language ?? "";
    return code.toLowerCase().startsWith("zh") ? "zh" : "en";
  });
  const zh = lang === "zh";

  useEffect(() => {
    const on_key_down = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      e.stopImmediatePropagation();
      on_close();
    };
    window.addEventListener("keydown", on_key_down, true);
    return () => window.removeEventListener("keydown", on_key_down, true);
  }, [on_close]);

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = previous; };
  }, []);

  const source = useMemo(
    () => (zh ? CHANGELOG_ZH : CHANGELOG_EN).replace(/^#\s+Changelog\s*\n+/, ""),
    [zh],
  );

  return (
    <div className={csses.mask} onMouseDown={(e) => { if (e.target === e.currentTarget) on_close(); }}>
      <section
        className={csses.panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby="changelog_title"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <header className={csses.header}>
          <div className={csses.heading}>
            <h2 id="changelog_title" className={csses.title}>{zh ? "更新日志" : "Changelog"}</h2>
            <div className={csses.version}>{VERSION_NAME}</div>
          </div>
          <div className={csses.actions}>
            <button type="button" onClick={() => set_lang(zh ? "en" : "zh")}>
              {zh ? "English" : "中文"}
            </button>
            <button type="button" className={csses.close} aria-label={zh ? "关闭" : "Close"} onClick={on_close}>
              ×
            </button>
          </div>
        </header>
        <div className={csses.body}>
          <ChangelogMarkdown source={source} />
        </div>
      </section>
    </div>
  );
}
