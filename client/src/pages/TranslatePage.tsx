import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { toast } from 'sonner';
import { useLocation } from 'wouter';
import StudioHeader from '@/components/StudioHeader';
import {
  parseSubtitle,
  mergeSubtitles,
  convertToSRT,
  entriesToPlainSRT,
} from '@/hooks/useSubtitleParser';
import { useSubtitleContext } from '@/contexts/SubtitleContext';

declare global {
  interface Window {
    googleTranslateElementInit?: () => void;
    google?: any;
  }
}

export interface SrtItem {
  id: number;
  startTime: string;
  endTime: string;
  text: string;
}

type FilterMode = 'all' | 'translated' | 'pending';
type BilingualOrder = 'original-top' | 'translated-top';

const LANGUAGES = [
  { code: 'vi', name: 'Vietnamese (Tieng Viet)' },
  { code: 'en', name: 'English' },
  { code: 'ko', name: 'Korean' },
  { code: 'zh-CN', name: 'Chinese Simplified' },
  { code: 'ja', name: 'Japanese' },
  { code: 'fr', name: 'French' },
  { code: 'es', name: 'Spanish' },
  { code: 'de', name: 'German' },
  { code: 'th', name: 'Thai' },
  { code: 'ru', name: 'Russian' },
  { code: 'pt', name: 'Portuguese' },
  { code: 'it', name: 'Italian' },
  { code: 'id', name: 'Indonesian' },
  { code: 'hi', name: 'Hindi' },
  { code: 'ar', name: 'Arabic' },
];

const ENTITIES: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&nbsp;': ' ',
};

function purgeLegacyStorage() {
  try {
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (k && (k.startsWith('srt_cache_') || k.startsWith('googtrans'))) keys.push(k);
    }
    keys.forEach((k) => localStorage.removeItem(k));
  } catch {
    return;
  }
}

function cleanHtml(html: string): string {
  if (!html) return '';
  return html
    .replace(/<br\s*[\/]?>/gi, '\n')
    .replace(/<\/div>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&(amp|lt|gt|quot|#39|apos|nbsp);/g, (m) => ENTITIES[m] || m)
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .trim();
}

function clearTranslateCookies() {
  const host = window.location.hostname;
  [host, `.${host}`, ''].forEach((d) => {
    document.cookie = `googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;${
      d ? ` domain=${d};` : ''
    }`;
  });
}

function saveTextFile(content: string, filename: string) {
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export default function TranslatePage() {
  const [, setLocation] = useLocation();
  const { stylePrefs, sendPairToMerger, consumeTranslatorSource } = useSubtitleContext();

  const [items, setItems] = useState<SrtItem[]>([]);
  const [fileName, setFileName] = useState('');
  const [sourceExt, setSourceExt] = useState('srt');
  const [rawContent, setRawContent] = useState('');
  const [sessionKey, setSessionKey] = useState(0);
  const [isTranslating, setIsTranslating] = useState(false);
  const [progress, setProgress] = useState(0);
  const [targetLang, setTargetLang] = useState('vi');
  const [translatedCount, setTranslatedCount] = useState(0);
  const [revision, setRevision] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [order, setOrder] = useState<BilingualOrder>('original-top');

  const containerRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const stopRef = useRef(false);
  const resultsRef = useRef<Record<number, string>>({});
  const timerRef = useRef<number | null>(null);
  const initConsumedRef = useRef(false);

  const loadContent = useCallback((content: string, name: string, notify = true) => {
    try {
      const parsed = parseSubtitle(content);
      if (parsed.entries.length === 0) throw new Error('No valid subtitle timestamps found.');

      const extMatch = name.match(/\.([^/.]+)$/);
      const ext = extMatch ? extMatch[1].toLowerCase() : parsed.format;
      const base = name.replace(/\.[^/.]+$/, '');

      resultsRef.current = {};
      setItems(
        parsed.entries.map((e, i) => ({
          id: i + 1,
          startTime: e.startTime,
          endTime: e.endTime,
          text: e.text,
        }))
      );
      setFileName(base);
      setSourceExt(ext);
      setRawContent(content);
      setSessionKey((k) => k + 1);
      setProgress(0);
      setTranslatedCount(0);
      setRevision((r) => r + 1);
      setIsTranslating(false);
      setFilterMode('all');
      setSearchQuery('');

      if (notify) toast.success(`Loaded ${parsed.entries.length} lines from ${name}`);
    } catch (err: any) {
      toast.error(err?.message || 'Error reading subtitle file.');
    }
  }, []);

  useEffect(() => {
    if (initConsumedRef.current) return;
    initConsumedRef.current = true;
    const incoming = consumeTranslatorSource();
    if (incoming) {
      loadContent(incoming.content, incoming.name, false);
      toast.success(`Loaded "${incoming.name}" from Merger.`);
    }
  }, [consumeTranslatorSource, loadContent]);

  useEffect(() => {
    purgeLegacyStorage();

    const initWidget = () => {
      if (window.google?.translate?.TranslateElement) {
        const el = document.getElementById('google_translate_element');
        if (el && el.children.length === 0) {
          try {
            new window.google.translate.TranslateElement(
              { pageLanguage: 'auto', autoDisplay: false },
              'google_translate_element'
            );
          } catch (e) {
            console.warn(e);
          }
        }
      }
    };

    window.googleTranslateElementInit = initWidget;
    if (!document.getElementById('google-translate-script')) {
      const s = document.createElement('script');
      s.id = 'google-translate-script';
      s.src = 'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
      s.async = true;
      document.body.appendChild(s);
    } else {
      initWidget();
    }

    const hideBanners = () => {
      if (document.body.style.top && document.body.style.top !== '0px') {
        document.body.style.top = '0px';
      }
      document
        .querySelectorAll(
          '.goog-te-banner-frame, iframe[class*="goog-te-banner-frame"], .VIpgJd-ZVi9od-aZ2wEe-wOHMyf, .VIpgJd-ZVi9od-aZ2wEe-OVi9nf'
        )
        .forEach((node) => {
          const el = node as HTMLElement;
          el.style.display = 'none';
          el.style.visibility = 'hidden';
          el.style.height = '0px';
        });
    };

    const obs = new MutationObserver(hideBanners);
    obs.observe(document.body, { attributes: true, attributeFilter: ['style'], childList: true });
    const id = setInterval(hideBanners, 400);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      obs.disconnect();
      clearInterval(id);
      clearTranslateCookies();
      resultsRef.current = {};
    };
  }, []);

  useEffect(() => {
    if (!containerRef.current || items.length === 0) return;
    const obs = new MutationObserver(() => {
      const nodes = containerRef.current?.querySelectorAll<HTMLElement>('[data-srt-id]');
      if (!nodes) return;
      let changed = false;
      nodes.forEach((el) => {
        const id = parseInt(el.getAttribute('data-srt-id') || '0', 10);
        if (id > 0 && el.querySelector('font') !== null) {
          const cleaned = cleanHtml(el.innerHTML);
          if (cleaned && resultsRef.current[id] !== cleaned) {
            resultsRef.current[id] = cleaned;
            changed = true;
          }
        }
      });
      if (changed) {
        const total = Object.keys(resultsRef.current).length;
        setTranslatedCount(total);
        setRevision((r) => r + 1);
        setProgress(Math.min(100, Math.round((total / items.length) * 100)));
      }
    });
    obs.observe(containerRef.current, { childList: true, subtree: true, characterData: true });
    return () => obs.disconnect();
  }, [items, sessionKey]);

  const readFile = (file: File) => {
    const lower = file.name.toLowerCase();
    if (!lower.endsWith('.srt') && !lower.endsWith('.vtt')) {
      toast.error('Please select a .srt or .vtt file.');
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => loadContent((ev.target?.result as string) || '', file.name);
    reader.readAsText(file, 'utf-8');
  };

  const stopLoop = useCallback((silent = false) => {
    stopRef.current = true;
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    setIsTranslating(false);
    if (!silent) toast.info('Translation paused.');
  }, []);

  const handleLangChange = (code: string) => {
    if (code === targetLang) return;
    setTargetLang(code);
    if (translatedCount > 0) {
      stopLoop(true);
      resultsRef.current = {};
      setTranslatedCount(0);
      setProgress(0);
      setRevision((r) => r + 1);
    }
    const combo = document.querySelector<HTMLSelectElement>('.goog-te-combo');
    if (combo) {
      combo.value = code;
      combo.dispatchEvent(new Event('change'));
    }
  };

  const startTranslate = () => {
    if (!containerRef.current || items.length === 0) return;
    if (filterMode !== 'all' || searchQuery.trim()) {
      setFilterMode('all');
      setSearchQuery('');
    }
    const existing = Object.keys(resultsRef.current).length;
    if (existing >= items.length) {
      setProgress(100);
      toast.success('All lines are already translated.');
      return;
    }
    if (timerRef.current) clearInterval(timerRef.current);
    stopRef.current = false;
    setIsTranslating(true);

    const combo = document.querySelector<HTMLSelectElement>('.goog-te-combo');
    if (combo) {
      combo.value = targetLang;
      combo.dispatchEvent(new Event('change'));
    }

    const el = containerRef.current;
    el.scrollTop = 0;
    const step = Math.max(700, Math.floor(el.clientHeight * 1.25));
    let lastCount = existing;
    let idleTicks = 0;
    let atBottom = false;
    let retried = false;

    timerRef.current = window.setInterval(() => {
      if (stopRef.current) {
        stopLoop(true);
        return;
      }
      const count = Object.keys(resultsRef.current).length;
      setProgress(Math.min(100, Math.round((count / items.length) * 100)));

      if (count >= items.length) {
        setProgress(100);
        stopLoop(true);
        toast.success('Translation complete. Ready to merge.');
        return;
      }
      if (count > lastCount) {
        lastCount = count;
        idleTicks = 0;
      } else {
        idleTicks++;
      }

      const maxScroll = Math.max(0, el.scrollHeight - el.clientHeight);
      if (maxScroll === 0 || el.scrollTop >= maxScroll - 2) atBottom = true;
      else if (!retried) atBottom = false;

      if (!atBottom) {
        el.scrollTop = Math.min(maxScroll, el.scrollTop + step);
        return;
      }

      if (!retried && idleTicks >= 30) {
        const missing = items.find((it) => !resultsRef.current[it.id]);
        if (missing) {
          el.querySelector<HTMLElement>(`[data-srt-id="${missing.id}"]`)?.scrollIntoView({
            block: 'center',
          });
        }
        retried = true;
        idleTicks = 0;
        return;
      }

      if (idleTicks >= 60) {
        stopLoop(true);
        if (count > 0) toast.success(`Translated ${count}/${items.length} lines.`);
        else toast.error('Translator did not respond. Try again.');
      }
    }, 60);
  };

  const buildTranslatedSrt = useCallback(() => {
    const domMap = new Map<number, string>();
    containerRef.current?.querySelectorAll<HTMLElement>('[data-srt-id]').forEach((el) => {
      const id = parseInt(el.getAttribute('data-srt-id') || '0', 10);
      if (id > 0 && el.querySelector('font') !== null) domMap.set(id, cleanHtml(el.innerHTML));
    });
    return entriesToPlainSRT(
      items.map((item) => ({
        startTime: item.startTime,
        endTime: item.endTime,
        text: resultsRef.current[item.id] || domMap.get(item.id) || item.text || '',
      }))
    );
  }, [items]);

  const buildPair = useCallback(() => {
    const base = fileName || 'subtitles';
    const orig = { content: rawContent || entriesToPlainSRT(items), name: `${base}.${sourceExt}` };
    const trans = { content: buildTranslatedSrt(), name: `${base}_${targetLang}.srt` };
    if (order === 'original-top') {
      return {
        primary: orig,
        secondary: trans,
        primaryLabel: base,
        secondaryLabel: `${base} (${targetLang.toUpperCase()})`,
      };
    }
    return {
      primary: trans,
      secondary: orig,
      primaryLabel: `${base} (${targetLang.toUpperCase()})`,
      secondaryLabel: base,
    };
  }, [fileName, rawContent, items, sourceExt, targetLang, order, buildTranslatedSrt]);

  const handleMergeInStudio = () => {
    if (!items.length || !translatedCount) {
      toast.error('Translate subtitles first.');
      return;
    }
    stopLoop(true);
    sendPairToMerger({ ...buildPair(), fromTranslator: true });
    clearTranslateCookies();
    setLocation('/');
  };

  const handleQuickMerge = () => {
    if (!items.length || !translatedCount) {
      toast.error('Translate subtitles first.');
      return;
    }
    try {
      const pair = buildPair();
      const s1 = parseSubtitle(pair.primary.content, pair.primaryLabel);
      const s2 = parseSubtitle(pair.secondary.content, pair.secondaryLabel);
      const { entries } = mergeSubtitles(s1, s2, 'srt', 0, 0);
      const out = convertToSRT(
        entries,
        stylePrefs.primaryFontSize,
        stylePrefs.secondaryFontSize,
        stylePrefs.primaryColor,
        stylePrefs.secondaryColor
      );
      saveTextFile(out, `${fileName || 'subtitles'}_bilingual_${targetLang}.srt`);
      toast.success('Saved merged bilingual SRT.');
    } catch {
      toast.error('Failed to merge subtitles.');
    }
  };

  const handleSaveTranslatedOnly = () => {
    if (!items.length) return;
    saveTextFile(buildTranslatedSrt(), `${fileName || 'subtitles'}_${targetLang}.srt`);
    toast.success('Saved translated SRT (kept in memory).');
  };

  const handleClear = () => {
    stopLoop(true);
    resultsRef.current = {};
    setItems([]);
    setFileName('');
    setRawContent('');
    setProgress(0);
    setTranslatedCount(0);
    setRevision((r) => r + 1);
    setSearchQuery('');
    setFilterMode('all');
    setSessionKey((k) => k + 1);
  };

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      const trans = resultsRef.current[item.id];
      if (filterMode === 'translated' && !trans) return false;
      if (filterMode === 'pending' && trans) return false;
      if (!q) return true;
      return (
        item.text.toLowerCase().includes(q) ||
        (trans && trans.toLowerCase().includes(q)) ||
        String(item.id).includes(q)
      );
    });
  }, [items, searchQuery, filterMode, revision]);

  const canMerge = items.length > 0 && translatedCount > 0;
  const isComplete = items.length > 0 && translatedCount >= items.length;
  const pendingCount = Math.max(0, items.length - translatedCount);

  const headerLang = (
    <div className="flex items-center gap-1.5 text-[11px]">
      <span className="font-bold">Target:</span>
      <select
        value={targetLang}
        onChange={(e) => handleLangChange(e.target.value)}
        className="w2k-select"
      >
        {LANGUAGES.map((l) => (
          <option key={l.code} value={l.code}>{l.name}</option>
        ))}
      </select>
      <div id="google_translate_element" className="opacity-0 w-0 h-0 overflow-hidden" />
    </div>
  );

  return (
    <div className="w2k-desktop">
      <div className="w2k-window">
        <StudioHeader
          activeTab="translator"
          rightContent={headerLang}
          onBeforeNavigate={() => clearTranslateCookies()}
        />

        <div className="p-2.5 space-y-2.5">
          <fieldset className="w2k-group notranslate" translate="no">
            <legend>Translator Controls</legend>
            <div className="flex flex-col lg:flex-row lg:items-center gap-2">
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  const f = e.dataTransfer.files?.[0];
                  if (f) readFile(f);
                }}
                className="flex items-center gap-1.5 lg:w-[320px] shrink-0"
              >
                <input
                  type="text"
                  readOnly
                  value={fileName ? `${fileName}.${sourceExt} (${items.length})` : '(drop .srt/.vtt here)'}
                  onClick={() => fileInputRef.current?.click()}
                  className="w2k-input flex-1 min-w-0 cursor-pointer"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w2k-btn shrink-0"
                >
                  Open...
                </button>
                {items.length > 0 && (
                  <button type="button" onClick={handleClear} className="w2k-btn shrink-0">
                    Clear
                  </button>
                )}
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".srt,.vtt"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) readFile(f);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </div>

              <div className="flex items-center gap-2 flex-1 min-w-0">
                {isTranslating ? (
                  <button
                    type="button"
                    onClick={() => stopLoop(false)}
                    className="w2k-btn w2k-btn-default min-w-[78px]"
                  >
                    Pause
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={items.length === 0}
                    onClick={startTranslate}
                    className="w2k-btn w2k-btn-navy min-w-[78px]"
                  >
                    {isComplete ? 'Done' : translatedCount > 0 ? 'Continue' : 'Translate'}
                  </button>
                )}
                <div className="w2k-progress-track flex-1 min-w-[100px]">
                  <div className="w2k-progress-fill" style={{ width: `${progress}%` }} />
                </div>
                <span className="font-mono text-[11px] font-bold w-9 text-right">{progress}%</span>
              </div>

              <div className="flex flex-wrap items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setOrder((p) => (p === 'original-top' ? 'translated-top' : 'original-top'))
                  }
                  className="w2k-btn"
                >
                  {order === 'original-top' ? 'Orig / Trans' : 'Trans / Orig'}
                </button>
                <button
                  type="button"
                  disabled={!canMerge}
                  onClick={handleSaveTranslatedOnly}
                  className="w2k-btn"
                >
                  Save SRT
                </button>
                <button
                  type="button"
                  disabled={!canMerge}
                  onClick={handleQuickMerge}
                  className="w2k-btn w2k-btn-teal"
                >
                  Quick Merge
                </button>
                <button
                  type="button"
                  disabled={!canMerge}
                  onClick={handleMergeInStudio}
                  className="w2k-btn w2k-btn-default"
                >
                  Merge in Studio &gt;&gt;
                </button>
              </div>
            </div>
          </fieldset>

          <fieldset className="w2k-group space-y-2">
            <legend>Subtitle Lines ({items.length})</legend>

            <div
              className="notranslate flex flex-wrap items-center justify-between gap-2"
              translate="no"
            >
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setFilterMode('all')}
                  className={`w2k-btn ${filterMode === 'all' ? 'w2k-btn-default' : ''}`}
                >
                  All ({items.length})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterMode('translated')}
                  className={`w2k-btn ${filterMode === 'translated' ? 'w2k-btn-default' : ''}`}
                >
                  Done ({translatedCount})
                </button>
                <button
                  type="button"
                  onClick={() => setFilterMode('pending')}
                  className={`w2k-btn ${filterMode === 'pending' ? 'w2k-btn-default' : ''}`}
                >
                  Pending ({pendingCount})
                </button>
              </div>

              <div className="flex items-center gap-1.5 text-[11px]">
                <label htmlFor="findBox">Find:</label>
                <input
                  id="findBox"
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w2k-input w-48"
                  placeholder="keyword or line #"
                />
              </div>
            </div>

            <div ref={containerRef} className="w2k-sunken h-[calc(100vh-250px)] min-h-[340px] overflow-y-auto">
              {items.length === 0 ? (
                <div
                  className="notranslate h-full flex flex-col items-center justify-center p-8 text-center text-[#404040]"
                  translate="no"
                >
                  <div className="font-bold text-[12px] mb-1">No Subtitle File Loaded</div>
                  <div className="text-[11px]">
                    Click Open... or drag an .SRT / .VTT file into the control bar above.
                  </div>
                </div>
              ) : filteredItems.length === 0 ? (
                <div
                  className="notranslate h-full flex items-center justify-center p-8 text-[#404040] text-[11px]"
                  translate="no"
                >
                  No matching lines.
                </div>
              ) : (
                <table className="w2k-table">
                  <thead>
                    <tr>
                      <th style={{ width: 42 }}>#</th>
                      <th style={{ width: 46 }}>Stat</th>
                      <th style={{ width: 120 }}>Time</th>
                      <th style={{ width: '40%' }}>Original</th>
                      <th>Translated</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredItems.map((item, idx) => {
                      const itemId = item?.id ?? idx + 1;
                      const itemText = String(item?.text || '');
                      const done = Boolean(resultsRef.current[itemId]);

                      return (
                        <tr key={`${sessionKey}-${itemId}`}>
                          <td className="notranslate font-mono" translate="no">
                            {itemId}
                          </td>
                          <td
                            className="notranslate font-mono text-[10px]"
                            translate="no"
                            style={{ color: done ? '#006600' : '#808080', fontWeight: done ? 700 : 400 }}
                          >
                            {done ? 'OK' : '...'}
                          </td>
                          <td className="notranslate font-mono text-[10px] whitespace-nowrap" translate="no">
                            {item.startTime.slice(0, -4)} - {item.endTime.slice(0, -4)}
                          </td>
                          <td
                            className="notranslate whitespace-pre-wrap break-words text-[#404040]"
                            translate="no"
                          >
                            {itemText}
                          </td>
                          <td data-srt-id={itemId} className="translate break-words font-medium">
                            {itemText.split('\n').map((line, lIdx, arr) => (
                              <span key={lIdx}>
                                {line}
                                {lIdx < arr.length - 1 && <br />}
                              </span>
                            ))}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>
          </fieldset>
        </div>

        <div className="w2k-statusbar notranslate" translate="no">
          <div className="w2k-status-pane flex-1">
            {isTranslating
              ? `Translating (${translatedCount}/${items.length})...`
              : isComplete
                ? 'Translation complete - click Merge in Studio >>'
                : canMerge
                  ? `Ready to merge (${translatedCount}/${items.length})`
                  : 'Ready'}
          </div>
          <div className="w2k-status-pane font-mono">
            Done: {translatedCount}/{items.length}
          </div>
          <div className="w2k-status-pane font-mono">
            Order: {order === 'original-top' ? 'Orig/Trans' : 'Trans/Orig'}
          </div>
          {canMerge && (
            <button
              type="button"
              onClick={handleMergeInStudio}
              className="w2k-btn w2k-btn-default"
            >
              Merge in Studio &gt;&gt;
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
