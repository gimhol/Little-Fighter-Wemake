import type { IZip } from "@/LFW/ditto/zip/IZip";
import { Button, type IButtonProps } from "../../Component/Buttons/Button";
export interface IAudioButtonProps extends IButtonProps {
  zip?: IZip;
  path?: string;
}
export function AudioButton(props: IAudioButtonProps) {
  const { zip, path } = props;
  
  const on_toggle_play = () => {
    if (!path || !zip) return;
    zip.file(path)?.blob_url().then((url) => {
      const audio = new Audio(url);
      audio.play()
    }).catch(() => {
    })
  }
  return (
    <Button onClick={on_toggle_play}>
      Play
    </Button>
  );
}
