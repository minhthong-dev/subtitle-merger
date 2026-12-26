import { useState, useCallback, useEffect, useRef } from 'react';
import { useSubtitleParser, SubtitleEntry } from '@/hooks/useSubtitleParser';
import { useSubtitleContext } from '@/contexts/SubtitleContext';
import StudioHeader from '@/components/StudioHeader';
import SubtitleUploader from '@/components/SubtitleUploader';
import SubtitlePreview from '@/components/SubtitlePreview';
import LanguageFontSizeControls from '@/components/LanguageFontSizeControls';
import SubtitleSpacingControls from '@/components/SubtitleSpacingControls';
import SubtitleEntryStyler from '@/components/SubtitleEntryStyler';
import { Link, useLocation } from 'wouter';
import { toast } from 'sonner';

type InspectorTab = 'styles' | 'timing' | 'spacing';

export default function Home() {
  const [, setLocation] = useLocation();
  const { mergeSubtitles, parseSubtitle, convertToSRT, convertToVTT } = useSubtitleParser();
  const {
    file1,
    file2,
    file1Name,
    file2Name,
    stylePrefs,
    cameFromTranslator,
    setFile1,
    setFile2,
    updateStylePrefs,
    swapFiles,
    clearAllFiles,
    consumeAutoMerge,
    sendToTranslator,
  } = useSubtitleContext();

  const [entries, setEntries] = useState<SubtitleEntry[]>([]);
  const [, setOutputContent] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [showStyler, setShowStyler] = useState(false);
  const [activeTab, setActiveTab] = useState<InspectorTab>('styles');
  const [offsetMs, setOffsetMs] = useState(0);
  const [globalOffsetMs, setGlobalOffsetMs] = useState(0);

  const entriesRef = useRef<SubtitleEntry[]>([]);
  entriesRef.current = entries;

  const {
    primaryFontSize,
    secondaryFontSize,
    primaryColor,
    secondaryColor,
    lineHeight,
    marginBottom,
  } = stylePrefs;

  const handleMerge = useCallback(
    (silent = false, customToast?: string) => {
      if (!file1 || !file2) return;
      setIsLoading(true);
      try {
        const styleMap = new Map<string, SubtitleEntry['customStyle']>();
        entriesRef.current.forEach((e) => {
          if (e.customStyle && Object.keys(e.customStyle).length > 0) {
            styleMap.set(`${e.language}-${e.text}`, e.customStyle);
          }
        });

        const sub1 = parseSubtitle(file1.content, file1Name);
        const sub2 = parseSubtitle(file2.content, file2Name);
        const result = mergeSubtitles(sub1, sub2, 'srt', offsetMs, globalOffsetMs);

        const nextEntries = result.entries.map((e) => {
          const saved = styleMap.get(`${e.language}-${e.text}`);
          return saved ? { ...e, customStyle: saved } : e;
        });

        setEntries(nextEntries);
        setOutputContent(
          convertToSRT(nextEntries, primaryFontSize, secondaryFontSize, primaryColor, secondaryColor)
        );

        if (customToast) toast.success(customToast);
        else if (!silent) toast.success('Subtitles merged.');
      } catch (err) {
        console.error(err);
        toast.error('Failed to merge subtitles.');
      } finally {
        setIsLoading(false);
      }
    },
    [
      file1,
      file2,
      file1Name,
      file2Name,
      offsetMs,
      globalOffsetMs,
      primaryFontSize,
      secondaryFontSize,
      primaryColor,
      secondaryColor,
      mergeSubtitles,
      parseSubtitle,
      convertToSRT,
    ]
  );

  useEffect(() => {
    if (file1 && file2) {
      const fromTranslate = consumeAutoMerge();
      handleMerge(
        !fromTranslate,
        fromTranslate ? 'Merged directly from Translator.' : undefined
      );
    } else {
      setEntries([]);
      setOutputContent('');
    }
  }, [file1, file2, offsetMs, globalOffsetMs]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (entries.length > 0) {
      setOutputContent(
        convertToSRT(entries, primaryFontSize, secondaryFontSize, primaryColor, secondaryColor)
      );
    }
  }, [primaryFontSize, secondaryFontSize, primaryColor, secondaryColor]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleFileSelect = async (file: File | null, index: number) => {
    if (!file) {
      if (index === 1) setFile1(null);
      else setFile2(null);
      setEntries([]);
      setOutputContent('');
      return;
    }
    const content = await file.text();
    const label = file.name.replace(/\.[^/.]+$/, '');
    if (index === 1) setFile1({ content, name: file.name }, label);
    else setFile2({ content, name: file.name }, label);
  };

  const handleDownload = (format: 'srt' | 'vtt') => {
    if (entries.length === 0) return;
    const content =
      format === 'srt'
        ? convertToSRT(entries, primaryFontSize, secondaryFontSize, primaryColor, secondaryColor)
        : convertToVTT(entries, primaryFontSize, secondaryFontSize, primaryColor, secondaryColor);
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const base =
      file1Name && file1Name !== 'Language 1' ? `${file1Name}_bilingual` : 'merged_subtitles';
    a.href = url;
    a.download = `${base}.${format}`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success(`Saved ${base}.${format}`);
  };

  const handleEntryStyleChange = (index: number, style: SubtitleEntry['customStyle']) => {
    const next = [...entries];
    next[index] = { ...next[index], customStyle: style };
    setEntries(next);
    setOutputContent(
      convertToSRT(next, primaryFontSize, secondaryFontSize, primaryColor, secondaryColor)
    );
  };

  const handleClearAll = () => {
    clearAllFiles();
    setEntries([]);
    setOutputContent('');
    setOffsetMs(0);
    setGlobalOffsetMs(0);
    toast.success('Cleared files.');
  };

  const handleTranslatePrimary = () => {
    if (!file1) return;
    sendToTranslator(file1);
    setLocation('/translate');
  };

  const headerActions = (
    <>
      {(file1 || file2) && (
        <button type="button" onClick={handleClearAll} className="w2k-btn">
          Clear All
        </button>
      )}
      <button
        type="button"
        onClick={() => handleMerge(false)}
        disabled={!file1 || !file2 || isLoading}
        className="w2k-btn w2k-btn-default"
      >
        {isLoading ? 'Merging...' : 'Merge Now'}
      </button>
    </>
  );

  return (
    <div className="w2k-desktop notranslate" translate="no">
      <div className="w2k-window">
        <StudioHeader activeTab="merger" rightContent={headerActions} />

        <div className="p-2.5 space-y-2.5">
          <fieldset className="w2k-group">
            <legend>Input Subtitle Files</legend>
            <div className="flex flex-col md:flex-row items-stretch md:items-center gap-2">
              <SubtitleUploader
                language="Primary (Top)"
                selectedFile={file1 ? new File([file1.content], file1.name) : null}
                onFileSelect={(f) => handleFileSelect(f, 1)}
              />
              <button
                type="button"
                onClick={swapFiles}
                disabled={!file1 || !file2}
                className="w2k-btn shrink-0"
                title="Swap Top and Bottom"
              >
                &lt;-&gt; Swap
              </button>
              <SubtitleUploader
                language="Secondary (Bottom)"
                selectedFile={file2 ? new File([file2.content], file2.name) : null}
                onFileSelect={(f) => handleFileSelect(f, 2)}
              />
              {file1 && !file2 && (
                <button
                  type="button"
                  onClick={handleTranslatePrimary}
                  className="w2k-btn w2k-btn-navy shrink-0"
                >
                  Auto-Translate &gt;&gt;
                </button>
              )}
            </div>
          </fieldset>

          {cameFromTranslator && entries.length > 0 && (
            <div className="bg-[#ffffe1] border border-[#808080] px-2.5 py-1 text-[11px] flex flex-wrap items-center justify-between gap-2">
              <span>
                <b>Info:</b> Merged directly from Translator. Adjust settings on the right, then click Save SRT/VTT.
              </span>
              <Link href="/translate" className="underline text-[#0000ff] font-bold">
                Translate another
              </Link>
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 items-start">
            <div className="lg:col-span-8 min-w-0">
              <SubtitlePreview
                entries={entries}
                onDownload={handleDownload}
                isLoading={isLoading}
                primaryFontSize={primaryFontSize}
                secondaryFontSize={secondaryFontSize}
                primaryColor={primaryColor}
                secondaryColor={secondaryColor}
                marginBottom={marginBottom}
                style={{ fontSize: primaryFontSize, lineHeight }}
                onEditEntryStyle={() => setShowStyler(true)}
              />
            </div>

            <div className="lg:col-span-4">
              <div className="flex items-end gap-0.5 px-0.5">
                {(['styles', 'timing', 'spacing'] as InspectorTab[]).map((tab) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setActiveTab(tab)}
                    className={`w2k-tab capitalize ${activeTab === tab ? 'w2k-tab-active' : ''}`}
                  >
                    {tab}
                  </button>
                ))}
              </div>

              <div className="bg-[#d4d0c8] border-t border-l border-white border-r border-b border-r-[#404040] border-b-[#404040] shadow-[inset_-1px_-1px_0_#808080] p-2.5">
                {activeTab === 'styles' && (
                  <LanguageFontSizeControls
                    primaryFontSize={primaryFontSize}
                    secondaryFontSize={secondaryFontSize}
                    primaryColor={primaryColor}
                    secondaryColor={secondaryColor}
                    onPrimaryFontSizeChange={(v) => updateStylePrefs({ primaryFontSize: v })}
                    onSecondaryFontSizeChange={(v) => updateStylePrefs({ secondaryFontSize: v })}
                    onPrimaryColorChange={(v) => updateStylePrefs({ primaryColor: v })}
                    onSecondaryColorChange={(v) => updateStylePrefs({ secondaryColor: v })}
                  />
                )}

                {activeTab === 'timing' && (
                  <div className="space-y-3">
                    <fieldset className="w2k-group space-y-2">
                      <legend>Secondary Sync Offset (ms)</legend>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          value={offsetMs}
                          onChange={(e) => setOffsetMs(parseInt(e.target.value, 10) || 0)}
                          className="w2k-input flex-1 font-mono"
                        />
                        <button type="button" onClick={() => setOffsetMs(0)} className="w2k-btn">
                          Reset
                        </button>
                      </div>
                      <div className="grid grid-cols-4 gap-1">
                        {[-500, -100, 100, 500].map((val) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => setOffsetMs((prev) => prev + val)}
                            className="w2k-btn font-mono"
                          >
                            {val > 0 ? `+${val}` : val}
                          </button>
                        ))}
                      </div>
                    </fieldset>

                    <fieldset className="w2k-group space-y-2">
                      <legend>Global Delay (ms)</legend>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          value={globalOffsetMs}
                          onChange={(e) => setGlobalOffsetMs(parseInt(e.target.value, 10) || 0)}
                          className="w2k-input flex-1 font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => setGlobalOffsetMs(0)}
                          className="w2k-btn"
                        >
                          Reset
                        </button>
                      </div>
                      <div className="grid grid-cols-4 gap-1">
                        {[-500, -100, 100, 500].map((val) => (
                          <button
                            key={val}
                            type="button"
                            onClick={() => setGlobalOffsetMs((prev) => prev + val)}
                            className="w2k-btn font-mono"
                          >
                            {val > 0 ? `+${val}` : val}
                          </button>
                        ))}
                      </div>
                    </fieldset>
                  </div>
                )}

                {activeTab === 'spacing' && (
                  <SubtitleSpacingControls
                    lineHeight={lineHeight}
                    marginBottom={marginBottom}
                    onLineHeightChange={(v) => updateStylePrefs({ lineHeight: v })}
                    onMarginBottomChange={(v) => updateStylePrefs({ marginBottom: v })}
                  />
                )}

                {entries.length > 0 && (
                  <div className="mt-3 pt-2 border-t border-[#808080] flex justify-end">
                    <button
                      type="button"
                      onClick={() => setShowStyler(true)}
                      className="w2k-btn"
                    >
                      Tune Individual Lines...
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="w2k-statusbar">
          <div className="w2k-status-pane flex-1">
            {isLoading ? 'Merging...' : entries.length > 0 ? 'Ready' : 'Waiting for input files'}
          </div>
          <div className="w2k-status-pane font-mono">Lines: {entries.length}</div>
          <div className="w2k-status-pane font-mono">
            Offset: {offsetMs >= 0 ? `+${offsetMs}` : offsetMs}ms
          </div>
          <div className="w2k-status-pane hidden sm:block">Local Browser Mode</div>
        </div>
      </div>

      {showStyler && (
        <SubtitleEntryStyler
          entries={entries}
          onEntryStyleChange={handleEntryStyleChange}
          onClose={() => setShowStyler(false)}
          primaryDefaultSize={primaryFontSize}
          secondaryDefaultSize={secondaryFontSize}
          primaryDefaultColor={primaryColor}
          secondaryDefaultColor={secondaryColor}
        />
      )}
    </div>
  );
}
