import { useEffect, useMemo, useRef, useState } from "react";
import { Button, ButtonGroup, InlineStack, Text } from "@shopify/polaris";
// The storefront's own files, so the preview always matches the live popup.
import popupCss from "../../extensions/convert-spin-extension/assets/convert-spin.css?raw";
import popupJs from "../../extensions/convert-spin-extension/assets/convert-spin.js?raw";

const SIZES = {
  desktop: { width: 960, height: 640 },
  phone: { width: 375, height: 700 },
};

export default function PopupPreview({ type, theme, segments }) {
  const [device, setDevice] = useState("desktop");
  const [available, setAvailable] = useState(0);
  const box = useRef(null);
  const frame = useRef(null);

  const campaign = useMemo(
    () => ({
      id: "preview",
      type,
      themeSettings: theme,
      segments: segments.map(({ label, hexColor }) => ({ label, hexColor })),
    }),
    [type, theme, segments],
  );

  // Built once; later edits are posted to the frame so it never reloads while typing.
  const [srcDoc] = useState(() => {
    const data = JSON.stringify(campaign).replace(/</g, "\\u003c");
    return `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><style>body{margin:0;background:#fff;color:#111;font-family:"Helvetica Neue",Helvetica,Arial,sans-serif}</style><style>${popupCss}</style><body><div id="convert-spin-root"></div><script>window.__CS_PREVIEW__=${data}</script><script>${popupJs}</script>`;
  });

  const post = () => frame.current?.contentWindow?.postMessage({ csCampaign: campaign }, "*");
  useEffect(post, [campaign]);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setAvailable(entry.contentRect.width));
    observer.observe(box.current);
    return () => observer.disconnect();
  }, []);

  const { width, height } = SIZES[device];
  const scale = Math.min(1, available / width);

  return (
    <>
      <InlineStack align="space-between" blockAlign="center">
        <Text variant="headingMd" as="h2">Preview</Text>
        <ButtonGroup variant="segmented">
          <Button pressed={device === "desktop"} onClick={() => setDevice("desktop")}>Desktop</Button>
          <Button pressed={device === "phone"} onClick={() => setDevice("phone")}>Phone</Button>
        </ButtonGroup>
      </InlineStack>
      <div ref={box} style={{ marginTop: "16px", height: `${height * scale}px`, overflow: "hidden" }}>
        {available > 0 && (
          <iframe
            ref={frame}
            title="Popup preview"
            srcDoc={srcDoc}
            onLoad={post}
            sandbox="allow-scripts allow-forms"
            style={{
              display: "block",
              width: `${width}px`,
              height: `${height}px`,
              marginLeft: `${Math.max(0, (available - width * scale) / 2)}px`,
              border: "none",
              transform: `scale(${scale})`,
              transformOrigin: "0 0",
            }}
          />
        )}
      </div>
    </>
  );
}
