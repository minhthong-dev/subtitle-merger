import { Link } from 'wouter';

interface StudioHeaderProps {
  activeTab: 'merger' | 'translator';
  rightContent?: React.ReactNode;
  onBeforeNavigate?: () => void;
}

export default function StudioHeader({
  activeTab,
  rightContent,
  onBeforeNavigate,
}: StudioHeaderProps) {
  return (
    <div className="notranslate" translate="no">
      <div className="w2k-titlebar">
        <div className="flex items-center gap-1.5 min-w-0">
          <img src="/logo.svg" alt="SubStudio 2000" className="w-4 h-4 shrink-0" />
          <span className="truncate">
            SubStudio 2000 - {activeTab === 'merger' ? 'Bilingual Subtitle Merger' : 'Subtitle Translator'}
          </span>
        </div>
        <div className="flex items-center gap-0.5 shrink-0" aria-hidden="true">
          <span className="w2k-win-btn">_</span>
          <span className="w2k-win-btn">&#9633;</span>
          <span className="w2k-win-btn">X</span>
        </div>
      </div>

      <div className="w2k-menubar">
        <nav className="flex items-end gap-0.5">
          <Link
            href="/"
            onClick={onBeforeNavigate}
            className={`w2k-tab ${activeTab === 'merger' ? 'w2k-tab-active' : ''}`}
          >
            Merger
          </Link>
          <Link
            href="/translate"
            onClick={onBeforeNavigate}
            className={`w2k-tab ${activeTab === 'translator' ? 'w2k-tab-active' : ''}`}
          >
            Translator
          </Link>
        </nav>

        <div className="flex items-center gap-1.5 pb-1">{rightContent}</div>
      </div>
    </div>
  );
}
