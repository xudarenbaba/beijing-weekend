import { useState } from "react";

const KEY = "happy-hint-v2";

export function HintBanner() {
  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(KEY) !== "1";
    } catch {
      return true;
    }
  });
  if (!open) return null;
  return (
    <div className="hint" role="status">
      <p>双击景点设为目的地，再双击取消。拖动可把边缘拖到画面中央。</p>
      <button
        type="button"
        onClick={() => {
          try {
            localStorage.setItem(KEY, "1");
          } catch {
            /* 关不掉也只是这次还看得到 */
          }
          setOpen(false);
        }}
      >
        知道了
      </button>
    </div>
  );
}
