interface LanguageFontSizeControlsProps {
  primaryFontSize: number;
  secondaryFontSize: number;
  primaryColor: string;
  secondaryColor: string;
  onPrimaryFontSizeChange: (size: number) => void;
  onSecondaryFontSizeChange: (size: number) => void;
  onPrimaryColorChange: (color: string) => void;
  onSecondaryColorChange: (color: string) => void;
}

export default function LanguageFontSizeControls({
  primaryFontSize,
  secondaryFontSize,
  primaryColor,
  secondaryColor,
  onPrimaryFontSizeChange,
  onSecondaryFontSizeChange,
  onPrimaryColorChange,
  onSecondaryColorChange,
}: LanguageFontSizeControlsProps) {
  return (
    <div className="space-y-3">
      <fieldset className="w2k-group space-y-2">
        <legend>Primary (Top)</legend>
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <label htmlFor="pSize">Size: <b>{primaryFontSize}px</b></label>
          <div className="flex items-center gap-1.5">
            <span>Color:</span>
            <input
              type="color"
              value={primaryColor}
              onChange={(e) => onPrimaryColorChange(e.target.value)}
              className="w-7 h-5 border border-[#808080] bg-white p-0 cursor-pointer"
            />
          </div>
        </div>
        <input
          id="pSize"
          type="range"
          min={12}
          max={64}
          step={1}
          value={primaryFontSize}
          onChange={(e) => onPrimaryFontSizeChange(Number(e.target.value))}
          className="w2k-range"
        />
      </fieldset>

      <fieldset className="w2k-group space-y-2">
        <legend>Secondary (Bottom)</legend>
        <div className="flex items-center justify-between gap-2 text-[11px]">
          <label htmlFor="sSize">Size: <b>{secondaryFontSize}px</b></label>
          <div className="flex items-center gap-1.5">
            <span>Color:</span>
            <input
              type="color"
              value={secondaryColor}
              onChange={(e) => onSecondaryColorChange(e.target.value)}
              className="w-7 h-5 border border-[#808080] bg-white p-0 cursor-pointer"
            />
          </div>
        </div>
        <input
          id="sSize"
          type="range"
          min={8}
          max={48}
          step={1}
          value={secondaryFontSize}
          onChange={(e) => onSecondaryFontSizeChange(Number(e.target.value))}
          className="w2k-range"
        />
      </fieldset>

      <fieldset className="w2k-group">
        <legend>Preview</legend>
        <div className="w2k-sunken bg-black p-3 text-center">
          <div
            style={{
              fontSize: `${Math.min(primaryFontSize, 26)}px`,
              color: primaryColor,
              fontWeight: 700,
              lineHeight: 1.25,
            }}
          >
            What is essential is invisible.
          </div>
          <div
            style={{
              fontSize: `${Math.min(secondaryFontSize, 20)}px`,
              color: secondaryColor,
              lineHeight: 1.25,
              marginTop: 4,
            }}
          >
            Dieu cot loi thi vo hinh.
          </div>
        </div>
      </fieldset>
    </div>
  );
}
