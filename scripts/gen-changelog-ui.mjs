import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = process.cwd();
const SRC = join(ROOT, "docs", "changelog");
const UI_OUT = join(ROOT, "lf2s", "origin", "prel_data", "ui", "change_log_page.ui.xml");
const STRINGS_OUT = join(ROOT, "lf2s", "origin", "prel_data", "change_log.strings.json5");

function plain(text) {
  return text
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .trim();
}

function parse_version(file) {
  const lines = readFileSync(file, "utf8").replace(/\r\n/g, "\n").split("\n");
  let tagline = "";
  const sections = [];
  let section = null;
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line.startsWith("<!--") || line.startsWith("by ")) continue;
    if (line.startsWith("### ")) {
      section = { name: plain(line.slice(4)), items: [] };
      sections.push(section);
      continue;
    }
    if (line.startsWith("- ")) {
      if (section) section.items.push(plain(line.slice(2)));
      continue;
    }
    if (line.startsWith("# ")) continue;
    if (!section && !tagline) {
      tagline = plain(line);
      continue;
    }
    if (section) section.items.push(plain(line));
  }
  const body = [];
  if (!sections.length && tagline) body.push(tagline);
  for (const s of sections) {
    if (s.name) body.push(s.name);
    for (const item of s.items) body.push("· " + item);
  }
  return { tagline, body: body.join("\n") };
}

function version_key(version) {
  return "change_log." + version.replace(/[^0-9A-Za-z]+/g, "_");
}

function compare_versions(a, b) {
  const pa = a.replace(/^v/, "").split(".").map(Number);
  const pb = b.replace(/^v/, "").split(".").map(Number);
  for (let i = 0; i < 3; i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d) return d;
  }
  return 0;
}

const versions = readdirSync(SRC, { withFileTypes: true })
  .filter((d) => d.isDirectory() && /^v?\d+\.\d+\.\d+$/.test(d.name))
  .map((d) => (d.name.startsWith("v") ? d.name : "v" + d.name))
  .sort((a, b) => compare_versions(b, a));

const strings = {
  "": { change_log: "Changelog", "change_log.close": "Back" },
  "zh-hans": { change_log: "更新日志", "change_log.close": "返回" },
};

const blocks = [];
for (const version of versions) {
  const en = parse_version(join(SRC, version, "en.md"));
  const zh = parse_version(join(SRC, version, "zh.md"));
  const key = version_key(version);
  strings[""][key + ".title"] = en.tagline ? `${version}  ${en.tagline}` : version;
  strings[""][key + ".body"] = en.body;
  strings["zh-hans"][key + ".title"] = zh.tagline ? `${version}  ${zh.tagline}` : version;
  strings["zh-hans"][key + ".body"] = zh.body;
  blocks.push({ key, version });
}

const rows = [];
for (const { key, version } of blocks) {
  rows.push(
    `      <node id="${key.replace(/\./g, "_")}" flex="display:flex; direction:column; align:start; gap:6; fit_h:true; shrink:0">`,
    `        <node i18n="${key}.title">`,
    `          <style wrap="true" wrap_width="720" line_height="1.2" font="bold 17px Arial" fill_style="#ffd24a"/>`,
    `        </node>`,
    `        <node i18n="${key}.body">`,
    `          <style wrap="true" wrap_width="720" line_height="1.45" font="13px Arial" fill_style="#e8ecff"/>`,
    `        </node>`,
    `        <node size="720,1" color="#ffffff1a"/>`,
    `      </node>`,
  );
}

const xml = `<node id="change_log_page" name="change_log_page">
  <ChangeLogLogic/>
  <node template="builtin_data/launch/bg.ui.json" color="#000000cc"/>
  <node id="change_log_frame" alignment="left:left; right:right; top:top; bottom:bottom" flex="display:flex; direction:column; align:stretch; padding:16,20,16,20; gap:8">
    <node id="change_log_top" flex="display:flex; direction:row; justify:space-between; align:center; basis:28">
      <node i18n="change_log" flex="display:flex; direction:row; align:center">
        <style font="bold 18px Arial" fill_style="#ffd24a"/>
      </node>
      <node id="btn_close_change_log" template="builtin_data/launch/main_text_button.ui.json">
        <values>
          <string name="text">change_log.close</string>
        </values>
        <actions>
          <click action="pop_page"/>
          <click action="sound" args="cancel"/>
        </actions>
      </node>
    </node>
    <node id="change_log_body" flex="display:flex; direction:row; align:stretch; gap:6; grow:1">
      <node id="change_log_view" flex="display:flex; direction:column; align:stretch; grow:1">
        <component cls="ScrollView">
          <properties>
            <string name="direction">col</string>
            <string name="content">change_log_list</string>
            <string name="scrollbar_track">change_log_scrollbar</string>
            <number name="step">40</number>
          </properties>
        </component>
        <node id="change_log_list" flex="display:flex; direction:column; align:start; gap:14; fit_h:true; shrink:0">
${rows.join("\n")}
        </node>
      </node>
      <node id="change_log_scrollbar" flex="basis:10" color="#00000055" center="0.5,0.5">
        <node id="scroll_thumb" size="10,287" color="white" center="0.5,0.5"/>
      </node>
    </node>
  </node>
</node>
`;

writeFileSync(UI_OUT, xml, "utf8");
writeFileSync(STRINGS_OUT, JSON.stringify(strings, null, 2) + "\n", "utf8");
console.log(`[changelog-ui] ${versions.length} versions -> ${UI_OUT}`);
