interface SubtitleSpacingControlsProps {
  lineHeight: number;
  marginBottom: number;
  onLineHeightChange: (height: number) => void;
  onMarginBottomChange: (margin: number) => void;
}

export default function SubtitleSpacingControls({
  lineHeight,
  marginBottom,
  onLineHeightChange,
  onMarginBottomChange,
}: SubtitleSpacingControlsProps) {
  return (
    <div className="space-y-3">
      <fieldset className="w2k-group space-y-2">
        <legend>Line Height</legend>
        <div className="flex items-center justify-between text-[11px]">
          <label htmlFor="lineH">Value:</label>
          <b>{lineHeight.toFixed(1)}</b>
        </div>
        <input
          id="lineH"
          type="range"
          min={1}
          max={3}
          step={0.1}
          value={lineHeight}
          onChange={(e) => onLineHeightChange(Number(e.target.value))}
          className="w2k-range"
        />
      </fieldset>

      <fieldset className="w2k-group space-y-2">
        <legend>Pair Gap / Margin</legend>
        <div className="flex items-center justify-between text-[11px]">
          <label htmlFor="pairGap">Pixels:</label>
          <b>{marginBottom}px</b>
        </div>
        <input
          id="pairGap"
          type="range"
          min={0}
          max={32}
          step={1}
          value={marginBottom}
          onChange={(e) => onMarginBottomChange(Number(e.target.value))}
          className="w2k-range"
        />
      </fieldset>

      <fieldset className="w2k-group">
        <legend>Spacing Preview</legend>
        <div className="w2k-sunken bg-black p-3 text-center">
          <div style={{ fontSize: 14, color: '#ffffff', lineHeight, marginBottom }}>
            Primary Subtitle Line
          </div>
          <div style={{ fontSize: 12, color: '#ffff00', lineHeight }}>
            Secondary Subtitle Line
          </div>
        </div>
      </fieldset>
    </div>
  );
}
