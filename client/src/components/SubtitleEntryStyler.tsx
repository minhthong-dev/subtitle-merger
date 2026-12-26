import { SubtitleEntry } from '@/hooks/useSubtitleParser';
import { useState } from 'react';

interface SubtitleEntryStylerProps {
  entries: SubtitleEntry[];
  onEntryStyleChange: (index: number, style: SubtitleEntry['customStyle']) => void;
  onClose: () => void;
  primaryDefaultSize?: number;
  secondaryDefaultSize?: number;
  primaryDefaultColor?: string;
  secondaryDefaultColor?: string;
}

const FONT_FAMILIES = [
  'sans-serif',
  'serif',
  'monospace',
  'Tahoma',
  'Arial',
  'Georgia',
  'Courier New',
  'Times New Roman',
];

const COLOR_PRESETS = [
  '#ffffff',
  '#ffff00',
  '#00ffff',
  '#00ff00',
  '#ff8000',
  '#ff0000',
  '#ff00ff',
  '#c0c0c0',
];

export default function SubtitleEntryStyler({
  entries,
  onEntryStyleChange,
  onClose,
  primaryDefaultSize = 24,
  secondaryDefaultSize = 18,
  primaryDefaultColor = '#ffffff',
  secondaryDefaultColor = '#ffff00',
}: SubtitleEntryStylerProps) {
  const [selectedIndex, setSelectedIndex] = useState<number>(0);

  const entry = entries[selectedIndex];
  const style = entry?.customStyle || {};
  const isPrimary = entry?.language === 'primary';
  const defaultSize = isPrimary ? primaryDefaultSize : secondaryDefaultSize;
  const defaultColor = isPrimary ? primaryDefaultColor : secondaryDefaultColor;

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4">
      <div className="w2k-window w-full max-w-2xl">
        <div className="w2k-titlebar">
          <span>Line Style Properties</span>
          <button type="button" onClick={onClose} className="w2k-win-btn">
            X
          </button>
        </div>

        <div className="flex h-[390px] p-2 gap-2">
          <div className="w2k-sunken w-52 overflow-y-auto shrink-0">
            <table className="w2k-table">
              <thead>
                <tr>
                  <th>#</th>
                  <th>Line</th>
                </tr>
              </thead>
              <tbody>
                {entries.map((item, idx) => (
                  <tr
                    key={idx}
                    onClick={() => setSelectedIndex(idx)}
                    className={`cursor-pointer ${selectedIndex === idx ? 'w2k-row-active' : ''}`}
                  >
                    <td className="font-mono whitespace-nowrap">
                      {item.index} {item.language === 'primary' ? 'P' : 'S'}
                    </td>
                    <td className="truncate max-w-[120px]">{item.text.split('\n')[0]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex-1 flex flex-col gap-2 min-w-0">
            {entry && (
              <>
                <fieldset className="w2k-group">
                  <legend>Preview (#{entry.index} - {entry.language})</legend>
                  <div className="w2k-sunken bg-black p-4 text-center min-h-[76px] flex items-center justify-center">
                    <span
                      className="whitespace-pre-wrap"
                      style={{
                        fontSize: `${style.fontSize || defaultSize}px`,
                        fontFamily: style.fontFamily || 'sans-serif',
                        color: style.textColor || defaultColor,
                        lineHeight: style.lineHeight || 1.35,
                        fontWeight: isPrimary ? 700 : 400,
                      }}
                    >
                      {entry.text}
                    </span>
                  </div>
                </fieldset>

                <fieldset className="w2k-group space-y-2.5 flex-1">
                  <legend>Attributes</legend>
                  <div className="flex items-center gap-3 text-[11px]">
                    <label className="w-20 font-bold">Font Size:</label>
                    <input
                      type="range"
                      min={12}
                      max={64}
                      step={1}
                      value={style.fontSize || defaultSize}
                      onChange={(e) =>
                        onEntryStyleChange(selectedIndex, {
                          ...style,
                          fontSize: Number(e.target.value),
                        })
                      }
                      className="w2k-range flex-1"
                    />
                    <span className="font-mono w-10 text-right">{style.fontSize || defaultSize}px</span>
                  </div>

                  <div className="flex items-center gap-3 text-[11px]">
                    <label className="w-20 font-bold">Font:</label>
                    <select
                      value={style.fontFamily || 'sans-serif'}
                      onChange={(e) =>
                        onEntryStyleChange(selectedIndex, { ...style, fontFamily: e.target.value })
                      }
                      className="w2k-select flex-1"
                    >
                      {FONT_FAMILIES.map((f) => (
                        <option key={f} value={f}>{f}</option>
                      ))}
                    </select>
                  </div>

                  <div className="flex items-center gap-3 text-[11px]">
                    <label className="w-20 font-bold">Color:</label>
                    <div className="flex items-center gap-1.5 flex-wrap flex-1">
                      <input
                        type="color"
                        value={style.textColor || defaultColor}
                        onChange={(e) =>
                          onEntryStyleChange(selectedIndex, { ...style, textColor: e.target.value })
                        }
                        className="w-7 h-5 border border-[#808080] bg-white p-0 cursor-pointer"
                      />
                      <input
                        type="text"
                        value={style.textColor || defaultColor}
                        onChange={(e) =>
                          onEntryStyleChange(selectedIndex, { ...style, textColor: e.target.value })
                        }
                        className="w2k-input w-20 font-mono"
                      />
                      {COLOR_PRESETS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() =>
                            onEntryStyleChange(selectedIndex, { ...style, textColor: c })
                          }
                          className="w-4 h-4 border border-[#404040]"
                          style={{ backgroundColor: c }}
                          title={c}
                        />
                      ))}
                    </div>
                  </div>
                </fieldset>

                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={() => onEntryStyleChange(selectedIndex, {})}
                    className="w2k-btn"
                  >
                    Reset Line
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="w2k-btn w2k-btn-default px-5"
                  >
                    OK
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
