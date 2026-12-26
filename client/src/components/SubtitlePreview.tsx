import { SubtitleEntry } from '@/hooks/useSubtitleParser';
import { toast } from 'sonner';
import { useState, useEffect, useRef, useMemo } from 'react';

export interface SubtitleStyle {
  fontFamily?: string;
  fontSize?: number;
  textColor?: string;
  backgroundColor?: string;
  opacity?: number;
  lineHeight?: number;
}

interface SubtitlePreviewProps {
  entries: SubtitleEntry[];
  onDownload: (format: 'srt' | 'vtt') => void;
  isLoading?: boolean;
  style?: SubtitleStyle;
  onEditEntryStyle?: () => void;
  primaryFontSize?: number;
  secondaryFontSize?: number;
  primaryColor?: string;
  secondaryColor?: string;
  marginBottom?: number;
}

interface GroupedRow {
  index: number;
  startTime: string;
  endTime: string;
  startMs: number;
  endMs: number;
  primary?: SubtitleEntry;
  secondary?: SubtitleEntry;
}

function formatTimeMs(ms: number) {
  const totalSeconds = Math.floor(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export default function SubtitlePreview({
  entries,
  onDownload,
  isLoading = false,
  style,
  onEditEntryStyle,
  primaryFontSize = 35,
  secondaryFontSize = 18,
  primaryColor = '#ffffff',
  secondaryColor = '#ffff00',
  marginBottom = 6,
}: SubtitlePreviewProps) {
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTimeMs, setCurrentTimeMs] = useState(0);
  const rafRef = useRef<number>(0);
  const lastTimeRef = useRef<number>(0);

  const maxTimeMs = useMemo(
    () => (entries.length > 0 ? entries[entries.length - 1].endMs + 1000 : 0),
    [entries]
  );

  const groupedRows = useMemo<GroupedRow[]>(() => {
    const rows: GroupedRow[] = [];
    entries.forEach((entry) => {
      const prev = rows[rows.length - 1];
      if (prev && prev.startTime === entry.startTime && prev.endTime === entry.endTime) {
        if (entry.language === 'secondary' && !prev.secondary) {
          prev.secondary = entry;
          return;
        }
        if (entry.language === 'primary' && !prev.primary) {
          prev.primary = entry;
          return;
        }
      }
      rows.push({
        index: rows.length + 1,
        startTime: entry.startTime,
        endTime: entry.endTime,
        startMs: entry.startMs,
        endMs: entry.endMs,
        primary: entry.language === 'secondary' ? undefined : entry,
        secondary: entry.language === 'secondary' ? entry : undefined,
      });
    });
    return rows;
  }, [entries]);

  useEffect(() => {
    if (isPlaying) {
      lastTimeRef.current = performance.now();
      const tick = (now: number) => {
        const delta = now - lastTimeRef.current;
        lastTimeRef.current = now;
        setCurrentTimeMs((prev) => {
          const next = prev + delta;
          if (next >= maxTimeMs) {
            setIsPlaying(false);
            return maxTimeMs;
          }
          return next;
        });
        rafRef.current = requestAnimationFrame(tick);
      };
      rafRef.current = requestAnimationFrame(tick);
    } else if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
    }
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [isPlaying, maxTimeMs]);

  const handleCopy = async () => {
    const text = groupedRows
      .map((row) => {
        const lines = [row.primary?.text, row.secondary?.text].filter(Boolean).join('\n');
        return `${row.index}\n${row.startTime} --> ${row.endTime}\n${lines}`;
      })
      .join('\n\n');
    try {
      await navigator.clipboard.writeText(text);
      toast.success('Copied to clipboard.');
    } catch {
      toast.error('Failed to copy.');
    }
  };

  if (entries.length === 0) {
    return (
      <fieldset className="w2k-group min-h-[380px] flex flex-col">
        <legend>Output Preview</legend>
        <div className="w2k-sunken flex-1 bg-white flex flex-col items-center justify-center p-6 text-center text-[#404040]">
          <div className="font-bold text-[12px] mb-1">No Subtitles Loaded</div>
          <div className="text-[11px]">
            Select Primary and Secondary files above, or use the Translator tab.
          </div>
        </div>
      </fieldset>
    );
  }

  const activeEntries = entries.filter(
    (e) => currentTimeMs >= e.startMs && currentTimeMs <= e.endMs
  );

  return (
    <fieldset className="w2k-group space-y-2">
      <legend>
        Output Preview ({groupedRows.length} blocks, {formatTimeMs(maxTimeMs)})
      </legend>

      <div className="flex flex-wrap items-center justify-between gap-1.5">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setIsPlaying(!isPlaying)}
            className="w2k-btn font-bold min-w-[58px]"
          >
            {isPlaying ? 'Pause' : 'Play'}
          </button>
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setCurrentTimeMs(0);
            }}
            className="w2k-btn"
          >
            Stop
          </button>
          <span className="w2k-status-pane font-mono text-[11px] ml-1">
            {formatTimeMs(currentTimeMs)} / {formatTimeMs(maxTimeMs)}
          </span>
        </div>

        <div className="flex items-center gap-1 flex-wrap">
          {onEditEntryStyle && (
            <button
              type="button"
              onClick={onEditEntryStyle}
              disabled={isLoading}
              className="w2k-btn"
            >
              Tune Lines...
            </button>
          )}
          <button
            type="button"
            onClick={handleCopy}
            disabled={isLoading}
            className="w2k-btn"
          >
            Copy
          </button>
          <button
            type="button"
            onClick={() => onDownload('srt')}
            disabled={isLoading}
            className="w2k-btn w2k-btn-default"
          >
            Save SRT...
          </button>
          <button
            type="button"
            onClick={() => onDownload('vtt')}
            disabled={isLoading}
            className="w2k-btn"
          >
            Save VTT...
          </button>
        </div>
      </div>

      <div className="w2k-sunken bg-black">
        <div
          className="h-[190px] sm:h-[220px] flex flex-col items-center justify-end pb-5 px-4 cursor-pointer overflow-hidden"
          onClick={() => setIsPlaying(!isPlaying)}
        >
          {activeEntries.length > 0 ? (
            (() => {
              const grouped: Record<string, SubtitleEntry[]> = {};
              activeEntries.forEach((e) => {
                const key = `${e.startTime}-${e.endTime}`;
                if (!grouped[key]) grouped[key] = [];
                grouped[key].push(e);
              });

              return Object.values(grouped).map((group, gIdx) => {
                const sorted = [...group].sort((a, b) => {
                  if (a.language === 'primary') return -1;
                  if (b.language === 'primary') return 1;
                  return 0;
                });

                return (
                  <div key={gIdx} className="text-center">
                    {sorted.map((entry, idx) => (
                      <div
                        key={idx}
                        className="whitespace-pre-wrap"
                        style={{
                          fontFamily:
                            entry.customStyle?.fontFamily || style?.fontFamily || 'Tahoma, Arial, sans-serif',
                          fontSize: `${
                            entry.customStyle?.fontSize ||
                            (entry.language === 'primary' ? primaryFontSize : secondaryFontSize)
                          }px`,
                          color:
                            entry.customStyle?.textColor ||
                            (entry.language === 'secondary' ? secondaryColor : primaryColor),
                          lineHeight: entry.customStyle?.lineHeight || style?.lineHeight || 1.35,
                          fontWeight: entry.language === 'primary' ? 700 : 400,
                          marginBottom: idx < sorted.length - 1 ? `${marginBottom}px` : 0,
                        }}
                      >
                        {entry.text}
                      </div>
                    ))}
                  </div>
                );
              });
            })()
          ) : (
            <span className="text-[#808080] font-mono text-[11px]">
              [ Click Play or select a row below ]
            </span>
          )}
        </div>
      </div>

      <input
        type="range"
        min={0}
        max={maxTimeMs || 1}
        value={currentTimeMs}
        onChange={(e) => setCurrentTimeMs(Number(e.target.value))}
        className="w2k-range"
        aria-label="Timeline"
      />

      <div className="w2k-sunken max-h-[290px] overflow-y-auto">
        <table className="w2k-table">
          <thead>
            <tr>
              <th style={{ width: 42 }}>#</th>
              <th style={{ width: 112 }}>Time</th>
              <th>Primary (Top)</th>
              <th>Secondary (Bottom)</th>
            </tr>
          </thead>
          <tbody>
            {groupedRows.map((row) => {
              const isActive = currentTimeMs >= row.startMs && currentTimeMs <= row.endMs;
              return (
                <tr
                  key={row.index}
                  onClick={() => {
                    setCurrentTimeMs(row.startMs);
                    setIsPlaying(false);
                  }}
                  className={`cursor-pointer ${isActive ? 'w2k-row-active' : ''}`}
                >
                  <td className="font-mono whitespace-nowrap">{row.index}</td>
                  <td className="font-mono text-[10px] whitespace-nowrap">
                    {row.startTime.slice(0, -4)} - {row.endTime.slice(0, -4)}
                  </td>
                  <td className="whitespace-pre-wrap break-words">
                    {row.primary ? row.primary.text : '-'}
                  </td>
                  <td className="whitespace-pre-wrap break-words">
                    {row.secondary ? row.secondary.text : '-'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </fieldset>
  );
}
