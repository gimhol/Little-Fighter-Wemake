import { BdyKind, Defines, HitFlag, type IBdyInfo } from "@/LFW/defines";
import { floor } from "@/LFW/utils";
import { useState } from "react";
import { Button } from "../../Component/Buttons/Button";
import { Flex } from "../../Component/Flex";
import Frame from "../../Component/Frame";
import { Input } from "../../Component/Input";
import Select from "../../Component/Select";
import { TextArea } from "../../Component/TextArea";
import Titled, { type ITitledProps } from "../../Component/Titled";
import { BDY_KIND_SELECT_PROPS } from "../EntityEditorView";
import { HitFlagEditor } from "./HitFlagEditor";
import { make_field_props } from "./make_field_props";
import { set_hit_flag } from "@/LFW/dat_translator/set_hit_flag";
import { set_bdy_kind } from "@/LFW/dat_translator/set_bdy_kind";

const titled_styles: ITitledProps['styles'] = {
  label: {
    width: 60
  }
}
const default_value: IBdyInfo = {
  ...set_hit_flag({}, HitFlag.AllEnemy),
  ...set_bdy_kind({}, BdyKind.Normal),
  z: floor(-Defines.DAFUALT_QUBE_LENGTH / 2),
  l: floor(Defines.DAFUALT_QUBE_LENGTH),
  x: 0, y: 0, w: 0, h: 0,
}
export interface IBdyEditorViewProps {
  label?: string;
  value?: IBdyInfo;
  defaultValue?: IBdyInfo
  onChange?(value?: IBdyInfo): void;
  onRemove?(): void;
}
export function BdyEditor(props: IBdyEditorViewProps) {
  const { label = 'bdy info', onRemove } = props;
  return (
    <Frame key={label} label={label} tabIndex={-1}>
      <Button style={{ position: 'absolute', right: 0, top: 0, border: 'none' }} onClick={onRemove}>
        🗑️
      </Button>
      <Flex direction='column' align='stretch' gap={5}>
        <Titled label='状态' styles={titled_styles}>
          <Select
            {...BDY_KIND_SELECT_PROPS}
            {...make_field_props(props, default_value, 'kind')}
          />
        </Titled>
        <Titled label='判定' styles={titled_styles}>
          <HitFlagEditor {...make_field_props(props, default_value, 'hit_flag')} />
        </Titled>
        <Titled label='包围盒' styles={titled_styles}>
          {/* <QubeEdit
            value={value}
            defaultValue={defaultValue}
            onChange={v => onChange?.({ ...defaultValue, ...value, ...v })} /> */}
        </Titled>
        <Titled label='条件' styles={titled_styles}>
          <TextArea
            style={{ resize: 'vertical' }}
            {...make_field_props(props, default_value, 'test')} />
        </Titled>
        <Titled label='预设' styles={titled_styles}>
          <Input {...make_field_props(props, default_value, 'prefab_id')} />
        </Titled>
      </Flex>
    </Frame>
  )
}
export default function BdyEditorTestView(_props: {}) {
  const [value, set_value] = useState<IBdyInfo | undefined>(default_value)
  return (
    <Flex direction='column' gap={10}>
      <TextArea style={{ resize: 'vertical', height: 500 }} readOnly value={JSON.stringify(value, null, 2)} />
      <BdyEditor value={value} onChange={set_value} />
    </Flex>
  )
};