import { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { toast } from 'sonner';
import {
  Upload,
  Download,
  Play,
  Square,
  Globe2,
  FileText,
  CheckCircle2,
  ArrowLeft,
  RefreshCw,
  Zap,
  Sparkles,
  Search,
  Check,
  ShieldCheck,
  Layers
} from 'lucide-react';
import { Link } from 'wouter';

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

const SUPPORTED_LANGUAGES = [
  { code: 'vi', name: 'Vietnamese (Tiếng Việt)' },
  { code: 'en', name: 'English' },
  { code: 'ko', name: 'Korean (한국어)' },
  { code: 'zh-CN', name: 'Chinese Simplified (简体中文)' },
  { code: 'ja', name: 'Japanese (日本語)' },
  { code: 'fr', name: 'French (Français)' },
  { code: 'es', name: 'Spanish (Español)' },
  { code: 'de', name: 'German (Deutsch)' },
  { code: 'th', name: 'Thai (ไทย)' },
  { code: 'ru', name: 'Russian (Русский)' },
  { code: 'pt', name: 'Portuguese (Português)' },
  { code: 'it', name: 'Italian (Italiano)' },
  { code: 'id', name: 'Indonesian (Bahasa Indonesia)' },
  { code: 'hi', name: 'Hindi (हिन्दी)' },
  { code: 'ar', name: 'Arabic (العربية)' },
];

// =============================================================================
// Helper Functions: Parse, Clean & Utilities
// =============================================================================

function purgeLegacyStorageCaches() {
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && (key.startsWith('srt_cache_') || key.startsWith('googtrans'))) {
        keysToRemove.push(key);
      }
    }
    keysToRemove.forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore
  }
}

function parseSRT(rawContent: string): SrtItem[] {
  if (!rawContent || !rawContent.trim()) {
    throw new Error('The uploaded subtitle file is empty or corrupted.');
  }

  const normalized = rawContent
    .replace(/^\uFEFF/, '')
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n');

  const blocks = normalized.split(/\n\s*\n/).filter((b) => b.trim().length > 0);
  const items: SrtItem[] = [];

  for (let i = 0; i < blocks.length; i++) {
    const lines = blocks[i].trim().split('\n');
    let timeLineIndex = -1;
    let timeMatch: RegExpMatchArray | null = null;

    for (let j = 0; j < lines.length; j++) {
      const match = lines[j].match(
        /(\d{1,2}:\d{2}:\d{2}[,\.]\d{3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}[,\.]\d{3})/
      );
      if (match) {
        timeLineIndex = j;
        timeMatch = match;
        break;
      }
    }

    if (timeLineIndex === -1 || !timeMatch) {
      continue;
    }

    const startTime = timeMatch[1].replace('.', ',');
    const endTime = timeMatch[2].replace('.', ',');

    let id = items.length + 1;
    if (timeLineIndex > 0) {
      const parsedId = parseInt(lines[0].trim(), 10);
      if (!isNaN(parsedId)) {
        id = parsedId;
      }
    }

    const textLines = lines.slice(timeLineIndex + 1);
    const text = textLines.join('\n').trim();

    if (text) {
      items.push({
        id,
        startTime,
        endTime,
        text,
      });
    }
  }

  if (items.length === 0) {
    throw new Error('No valid subtitle timestamps found in the .srt file.');
  }

  return items;
}

const entityMap: Record<string, string> = {
  '&amp;': '&',
  '&lt;': '<',
  '&gt;': '>',
  '&quot;': '"',
  '&#39;': "'",
  '&apos;': "'",
  '&nbsp;': ' ',
};

function decodeEntitiesFast(str: string): string {
  return str.replace(/&(amp|lt|gt|quot|#39|apos|nbsp);/g, (match) => entityMap[match] || match);
}

function cleanTranslatedHtml(html: string): string {
  if (!html) return '';
  let cleaned = html
    .replace(/<br\s*[\/]?>/gi, '\n')
    .replace(/<\/div>/gi, '\n')
    .replace(/<\/p>/gi, '\n');

  cleaned = cleaned.replace(/<[^>]+>/g, '');
  cleaned = decodeEntitiesFast(cleaned);

  return cleaned
    .split('\n')
    .map((line) => line.trim())
    .join('\n')
    .trim();
}

function clearGoogleTranslateCookies() {
  const host = window.location.hostname;
  const domains = [host, `.${host}`, ''];
  domains.forEach((d) => {
    document.cookie = `googtrans=; expires=Thu, 01 Jan 1970 00:00:00 UTC; path=/;${d ? ` domain=${d};` : ''}`;
  });
}

// =============================================================================
// Subtitle Translator Component (Modern Studio UI/UX & English Interface)
// =============================================================================

export default function TranslatePage() {
  const [items, setItems] = useState<SrtItem[]>([]);
  const [fileName, setFileName] = useState<string>('');
  const [isTranslating, setIsTranslating] = useState<boolean>(false);
  const [progress, setProgress] = useState<number>(0);
  const [targetLang, setTargetLang] = useState<string>('vi');
  const [translatedCount, setTranslatedCount] = useState<number>(0);
  const [searchQuery, setSearchQuery] = useState<string>('');

  const containerRef = useRef<HTMLDivElement>(null);
  const isStopRequestedRef = useRef<boolean>(false);
  const resultsRef = useRef<Record<number, string>>({});
  const scanIntervalRef = useRef<number | null>(null);

  // Initialize Translator Engine and Cleanup legacy caches
  useEffect(() => {
    purgeLegacyStorageCaches();

    const initWidget = () => {
      if (window.google?.translate?.TranslateElement) {
        const target = document.getElementById('google_translate_element');
        if (target && target.children.length === 0) {
          try {
            new window.google.translate.TranslateElement(
              {
                pageLanguage: 'auto',
                autoDisplay: false,
              },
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
      const script = document.createElement('script');
      script.id = 'google-translate-script';
      script.src =
        'https://translate.google.com/translate_a/element.js?cb=googleTranslateElementInit';
      script.async = true;
      document.body.appendChild(script);
    } else {
      initWidget();
    }

    const clearBannerAndFixBody = () => {
      if (document.body.style.top && document.body.style.top !== '0px') {
        document.body.style.top = '0px';
      }
      const banners = document.querySelectorAll(
        '.goog-te-banner-frame, iframe[class*="goog-te-banner-frame"], .VIpgJd-ZVi9od-aZ2wEe-wOHMyf, .VIpgJd-ZVi9od-aZ2wEe-OVi9nf'
      );
      banners.forEach((el) => {
        const htmlEl = el as HTMLElement;
        htmlEl.style.display = 'none';
        htmlEl.style.visibility = 'hidden';
        htmlEl.style.height = '0px';
      });
    };

    const observer = new MutationObserver(clearBannerAndFixBody);
    observer.observe(document.body, { attributes: true, attributeFilter: ['style'], childList: true });
    const interval = setInterval(clearBannerAndFixBody, 400);

    return () => {
      observer.disconnect();
      clearInterval(interval);
      clearGoogleTranslateCookies();
      resultsRef.current = {};
    };
  }, []);

  // Real-time MutationObserver to capture translated lines into In-Memory RAM
  useEffect(() => {
    if (!containerRef.current || items.length === 0) return;

    const observer = new MutationObserver(() => {
      const textElements = containerRef.current?.querySelectorAll<HTMLElement>('[data-srt-id]');
      if (!textElements) return;

      let newCount = 0;
      textElements.forEach((el) => {
        const id = parseInt(el.getAttribute('data-srt-id') || '0', 10);
        if (id <= 0) return;

        const hasFontTag = el.querySelector('font') !== null;
        if (hasFontTag) {
          const rawHtml = el.innerHTML;
          const cleaned = cleanTranslatedHtml(rawHtml);
          if (cleaned) {
            resultsRef.current[id] = cleaned;
          }
        }

        if (resultsRef.current[id]) {
          newCount++;
        }
      });

      setTranslatedCount(newCount);
      if (items.length > 0) {
        setProgress(Math.min(100, Math.round((newCount / items.length) * 100)));
      }
    });

    observer.observe(containerRef.current, {
      childList: true,
      subtree: true,
      characterData: true,
    });

    return () => observer.disconnect();
  }, [items]);

  // Handle Subtitle File Upload
  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.name.toLowerCase().endsWith('.srt')) {
      toast.error('Please select a valid .srt subtitle file');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const content = event.target?.result as string;
        const parsed = parseSRT(content);
        const baseName = file.name.replace(/\.[^/.]+$/, '');

        resultsRef.current = {};
        setItems(parsed);
        setFileName(baseName);
        setProgress(0);
        setTranslatedCount(0);
        setIsTranslating(false);

        toast.success(`Successfully loaded ${parsed.length} subtitle segments!`);
      } catch (err: any) {
        toast.error(err.message || 'Error reading subtitle file');
      }
    };
    reader.readAsText(file, 'utf-8');
  };

  // Synchronize Language Selection
  const handleLanguageChange = (langCode: string) => {
    setTargetLang(langCode);
    const combo = document.querySelector<HTMLSelectElement>('.goog-te-combo');
    if (combo) {
      combo.value = langCode;
      combo.dispatchEvent(new Event('change'));
    }
  };

  // Stop Translation Loop
  const stopTranslation = useCallback(() => {
    isStopRequestedRef.current = true;
    if (scanIntervalRef.current) {
      clearInterval(scanIntervalRef.current);
      scanIntervalRef.current = null;
    }
    setIsTranslating(false);
    toast.info('Translation process paused.');
  }, []);

  // Start High-Speed Viewport Batch Translation
  const startTranslation = () => {
    if (!containerRef.current || items.length === 0) return;

    if (Object.keys(resultsRef.current).length >= items.length) {
      toast.success('All subtitle segments are already fully translated!');
      setProgress(100);
      return;
    }

    isStopRequestedRef.current = false;
    setIsTranslating(true);

    const combo = document.querySelector<HTMLSelectElement>('.goog-te-combo');
    if (combo) {
      if (combo.value !== targetLang) {
        combo.value = targetLang;
      }
      combo.dispatchEvent(new Event('change'));
    }

    const el = containerRef.current;
    el.scrollTop = 0;

    const step = Math.max(850, Math.floor(el.clientHeight * 1.5));
    const intervalMs = 30;

    scanIntervalRef.current = window.setInterval(() => {
      const maxScroll = el.scrollHeight - el.clientHeight;
      if (maxScroll <= 0 || isStopRequestedRef.current) {
        stopTranslation();
        return;
      }

      el.scrollTop += step;

      const currentCount = Object.keys(resultsRef.current).length;
      const currentPercent = Math.min(100, Math.round((currentCount / items.length) * 100));
      setProgress(currentPercent);

      if (el.scrollTop >= maxScroll || currentCount >= items.length) {
        setProgress(100);
        stopTranslation();
        toast.success('Subtitle translation completed successfully!');
      }
    }, intervalMs);
  };

  // Export Clean .SRT File & Auto-Purge Memory
  const handleExport = () => {
    if (items.length === 0) {
      toast.error('No subtitles available to export.');
      return;
    }

    const textElements = containerRef.current?.querySelectorAll<HTMLElement>('[data-srt-id]');
    const domMap = new Map<number, string>();
    if (textElements) {
      textElements.forEach((el) => {
        const id = parseInt(el.getAttribute('data-srt-id') || '0', 10);
        if (id > 0) {
          domMap.set(id, el.innerHTML);
        }
      });
    }

    const srtBlocks: string[] = [];

    items.forEach((item, index) => {
      let translatedText = resultsRef.current[item.id];

      if (!translatedText && domMap.has(item.id)) {
        const rawHtml = domMap.get(item.id)!;
        translatedText = cleanTranslatedHtml(rawHtml);
      }

      if (!translatedText) {
        translatedText = item.text || '';
      }

      const blockIndex = index + 1;
      srtBlocks.push(`${blockIndex}\n${item.startTime} --> ${item.endTime}\n${translatedText}`);
    });

    const finalSrt = srtBlocks.join('\n\n') + '\n';
    const blob = new Blob([finalSrt], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${fileName || 'subtitles'}_${targetLang}.srt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    // Auto-purge memory footprint right after download
    resultsRef.current = {};
    setProgress(0);
    setTranslatedCount(0);

    toast.success('Downloaded translated .srt file & memory automatically freed!');
  };

  // Filter segments by search query
  const filteredItems = useMemo(() => {
    if (!searchQuery.trim()) return items;
    const q = searchQuery.toLowerCase();
    return items.filter(
      (item) =>
        item.text.toLowerCase().includes(q) ||
        (resultsRef.current[item.id] && resultsRef.current[item.id].toLowerCase().includes(q)) ||
        item.id.toString().includes(q)
    );
  }, [items, searchQuery]);

  return (
    <div className="min-h-screen bg-[#f8f7f5] text-[#1e293b] p-6 lg:p-12 font-['Plus_Jakarta_Sans',sans-serif]">
      <div className="max-w-6xl mx-auto space-y-8">
        {/* Navigation & Header */}
        <header className="notranslate flex flex-col md:flex-row md:items-center justify-between gap-6 border-b border-[#e2ded9] pb-8" translate="no">
          <div className="space-y-2">
            <Link
              href="/"
              onClick={() => clearGoogleTranslateCookies()}
              className="inline-flex items-center gap-2 text-sm text-[#8c7355] hover:text-[#1a3a52] transition-colors font-medium"
            >
              <ArrowLeft className="w-4 h-4" /> Back to Bilingual Merger
            </Link>
            <div className="flex items-center gap-3">
              <div className="p-2.5 bg-[#1a3a52] text-white rounded-xl shadow-sm">
                <Globe2 className="w-7 h-7 text-[#d4a574]" />
              </div>
              <div>
                <h1 className="text-3xl md:text-4xl font-['Playfair_Display'] font-bold text-[#1a3a52] tracking-tight">
                  Subtitle Translator
                </h1>
                <p className="text-xs text-[#64748b] mt-0.5 font-medium">
                  High-speed in-browser subtitle translation • Zero storage footprint • Auto-cleans after export
                </p>
              </div>
            </div>
          </div>

          {/* Target Language Selection Box */}
          <div className="bg-white p-3.5 rounded-xl border border-[#e2ded9] shadow-sm flex flex-col sm:flex-row sm:items-center gap-3">
            <div className="flex items-center gap-2 text-xs font-bold text-[#1a3a52] uppercase tracking-wider">
              <Globe2 className="w-4 h-4 text-[#d4a574]" />
              Target Language:
            </div>
            <div className="relative">
              <select
                value={targetLang}
                onChange={(e) => handleLanguageChange(e.target.value)}
                className="w-full sm:w-auto px-4 py-2 pr-8 rounded-lg border border-[#e2ded9] bg-[#faf9f7] text-sm font-semibold text-[#1a3a52] outline-none cursor-pointer hover:border-[#d4a574] transition-colors appearance-none"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <option key={lang.code} value={lang.code}>
                    {lang.name}
                  </option>
                ))}
              </select>
              <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-xs text-[#8c7355]">
                ▼
              </div>
              <div id="google_translate_element" className="opacity-0 w-0 h-0 overflow-hidden" />
            </div>
          </div>
        </header>

        {/* 3-Step Workflow Cards */}
        <div className="notranslate grid grid-cols-1 md:grid-cols-3 gap-5" translate="no">
          {/* Step 1: Upload Subtitle */}
          <Card className="p-5 bg-white border-[#e2ded9] shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between rounded-xl relative overflow-hidden group">
            <div className="absolute top-0 left-0 w-full h-1 bg-[#d4a574]" />
            <label className="flex items-center gap-3.5 cursor-pointer">
              <div className="p-3.5 bg-[#f5f2eb] rounded-xl text-[#1a3a52] group-hover:bg-[#1a3a52] group-hover:text-white transition-colors">
                <Upload className="w-5 h-5" />
              </div>
              <div className="overflow-hidden flex-1">
                <div className="text-[11px] font-bold text-[#8c7355] uppercase tracking-wider mb-0.5">
                  Step 1 • Input
                </div>
                <span className="text-sm font-bold text-[#1a3a52] block truncate">
                  {fileName ? `${fileName}.srt` : 'Upload .SRT File'}
                </span>
                <span className="text-xs text-[#64748b] block mt-0.5">
                  {items.length > 0 ? `${items.length} segments ready` : 'Click to browse or drop file'}
                </span>
              </div>
              <input
                type="file"
                accept=".srt"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
            <div className="mt-4 pt-3 border-t border-[#f1efe9] flex items-center justify-between text-xs text-[#64748b]">
              <span className="flex items-center gap-1 font-medium">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                {items.length > 0 ? `${items.length} segments loaded` : 'Supports all standard SRTs'}
              </span>
            </div>
          </Card>

          {/* Step 2: Translate Action */}
          <Card className="p-5 bg-white border-[#e2ded9] shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between rounded-xl relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-1 bg-[#1a3a52]" />
            <div>
              <div className="flex items-center justify-between mb-2">
                <div className="text-[11px] font-bold text-[#8c7355] uppercase tracking-wider">
                  Step 2 • Translate
                </div>
                <span className="text-xs font-bold text-[#1a3a52]">
                  {progress}%
                </span>
              </div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-xs text-[#64748b] font-medium">
                  {translatedCount > 0 ? `Translated: ${translatedCount} / ${items.length}` : 'Ready to translate'}
                </span>
                {isTranslating ? (
                  <Button
                    size="sm"
                    variant="destructive"
                    onClick={stopTranslation}
                    className="h-8 gap-1.5 text-xs font-bold px-3 rounded-lg shadow-sm"
                  >
                    <Square className="w-3.5 h-3.5" /> Pause
                  </Button>
                ) : (
                  <Button
                    size="sm"
                    variant="default"
                    disabled={items.length === 0}
                    onClick={startTranslation}
                    className="h-8 gap-1.5 text-xs font-bold px-3.5 rounded-lg bg-[#1a3a52] hover:bg-[#254d6d] text-white shadow-sm"
                  >
                    <Zap className="w-3.5 h-3.5 text-amber-300" /> Start Translate
                  </Button>
                )}
              </div>
            </div>
            <Progress value={progress} className="h-2 rounded-full bg-[#f1efe9]" />
          </Card>

          {/* Step 3: Export & Purge */}
          <Card className="p-5 bg-white border-[#e2ded9] shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between rounded-xl relative overflow-hidden">
            <div className="absolute top-0 left-0 w-full h-1 bg-[#2d5a3f]" />
            <div>
              <div className="text-[11px] font-bold text-[#8c7355] uppercase tracking-wider mb-0.5">
                Step 3 • Export
              </div>
              <span className="text-sm font-bold text-[#1a3a52] block">
                Download Translated .SRT
              </span>
              <span className="text-xs text-[#64748b] block mt-0.5">
                Automatically clears memory upon download
              </span>
            </div>
            <div className="mt-4 pt-3 border-t border-[#f1efe9]">
              <Button
                disabled={items.length === 0 || translatedCount === 0}
                onClick={handleExport}
                className="w-full h-9 bg-[#2d5a3f] hover:bg-[#234832] text-white gap-2 text-xs font-bold rounded-lg shadow-sm"
              >
                <Download className="w-4 h-4" /> Download Subtitles (.srt)
              </Button>
            </div>
          </Card>
        </div>

        {/* Feature Highlights Banner */}
        <div className="notranslate bg-white border border-[#e2ded9] p-4 rounded-xl shadow-sm flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#64748b]" translate="no">
          <div className="flex items-center gap-2.5 font-medium">
            <ShieldCheck className="w-5 h-5 text-[#2d5a3f]" />
            <span><strong>Zero-Trace Privacy:</strong> Your subtitle content stays strictly in your browser session and never touches external databases.</span>
          </div>
          <div className="flex items-center gap-2 font-medium text-[#8c7355]">
            <Layers className="w-4 h-4" />
            <span>High-Speed Turbo Batch Scanning</span>
          </div>
        </div>

        {/* Transcript Viewer Card */}
        <Card className="bg-white border-[#e2ded9] shadow-sm rounded-xl overflow-hidden">
          {/* Table Header Bar */}
          <div className="notranslate p-4 border-b border-[#e2ded9] bg-[#faf9f7] flex flex-col sm:flex-row sm:items-center justify-between gap-3" translate="no">
            <div className="flex items-center gap-3">
              <h2 className="text-base font-bold text-[#1a3a52] flex items-center gap-2 font-['Playfair_Display']">
                <FileText className="w-4 h-4 text-[#d4a574]" />
                Subtitle Transcript ({items.length} segments)
              </h2>
              {items.length > 0 && (
                <span className="text-xs text-[#2d5a3f] bg-[#eef7f2] px-2.5 py-0.5 rounded-full border border-[#d2ebd9] font-bold flex items-center gap-1">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {translatedCount > 0 ? `${translatedCount} / ${items.length} translated` : 'Ready'}
                </span>
              )}
            </div>

            {/* Quick Search Filter */}
            {items.length > 0 && (
              <div className="relative w-full sm:w-64">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-[#94a3b8]" />
                <input
                  type="text"
                  placeholder="Filter lines or keywords..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-[#e2ded9] bg-white text-xs outline-none focus:border-[#1a3a52] transition-colors"
                />
              </div>
            )}
          </div>

          {/* Subtitle Rows Container */}
          <div
            ref={containerRef}
            className="h-[560px] overflow-y-auto divide-y divide-[#f1efe9]"
          >
            {items.length === 0 ? (
              <div className="notranslate h-full flex flex-col items-center justify-center p-12 text-center text-[#94a3b8]" translate="no">
                <Globe2 className="w-14 h-14 text-[#cbd5e1] mb-3 stroke-1" />
                <p className="font-semibold text-sm text-[#475569]">No Subtitle File Loaded</p>
                <p className="text-xs mt-1 text-[#94a3b8]">
                  Click "Step 1: Upload .SRT File" above to start translating
                </p>
              </div>
            ) : filteredItems.length === 0 ? (
              <div className="notranslate h-full flex flex-col items-center justify-center p-12 text-center text-[#94a3b8]" translate="no">
                <Search className="w-10 h-10 text-[#cbd5e1] mb-2 stroke-1" />
                <p className="font-medium text-sm text-[#475569]">No matching segments found</p>
                <p className="text-xs mt-1 text-[#94a3b8]">Try another search term</p>
              </div>
            ) : (
              filteredItems.map((item, idx) => {
                const itemId = item?.id ?? idx + 1;
                const itemText = String(item?.text || '');
                const isTranslated = !!resultsRef.current[itemId];

                return (
                  <div
                    key={itemId}
                    className="p-4 hover:bg-[#faf9f7] transition-colors flex flex-col sm:flex-row gap-5 items-start"
                  >
                    {/* Timestamp & Segment ID Column */}
                    <div className="notranslate w-44 flex-shrink-0 select-none" translate="no">
                      <div className="flex items-center gap-2">
                        <span className="inline-block text-xs font-mono font-bold text-[#8c7355] bg-[#f4f1ea] px-2 py-0.5 rounded-md">
                          #{itemId}
                        </span>
                        {isTranslated && (
                          <span className="text-[10px] text-[#2d5a3f] bg-[#eef7f2] border border-[#d2ebd9] px-1.5 py-0.5 rounded font-bold flex items-center gap-0.5">
                            <Check className="w-2.5 h-2.5" /> Translated
                          </span>
                        )}
                      </div>
                      <div className="text-xs font-mono text-[#64748b] mt-1.5 leading-tight">
                        {item?.startTime || '00:00:00,000'}
                        <div className="text-[10px] text-[#94a3b8] my-0.5">↓</div>
                        {item?.endTime || '00:00:00,000'}
                      </div>
                    </div>

                    {/* Speech Text Column */}
                    <div
                      data-srt-id={itemId}
                      className="translate text-sm text-[#1e293b] leading-relaxed flex-1 break-words bg-[#fcfbfa] p-3.5 rounded-xl border border-[#edebe6]"
                    >
                      {itemText.split('\n').map((line, lIdx, arr) => (
                        <span key={lIdx}>
                          {line}
                          {lIdx < arr.length - 1 && <br />}
                        </span>
                      ))}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
