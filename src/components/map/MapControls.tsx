interface MapControlsProps {
  routeEnabled: boolean;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onFit: () => void;
  onRoute: () => void;
  right: number;
  bottom: number;
}

export function MapControls({ routeEnabled, onZoomIn, onZoomOut, onFit, onRoute, right, bottom }: MapControlsProps) {
  return (
    <div className="controls" style={{ right, bottom }}>
      <button type="button" onClick={onZoomIn} aria-label="放大">
        +
      </button>
      <button type="button" onClick={onZoomOut} aria-label="缩小">
        −
      </button>
      <button type="button" onClick={onFit}>
        全图
      </button>
      <button type="button" onClick={onRoute} disabled={!routeEnabled}>
        看路线
      </button>
    </div>
  );
}
