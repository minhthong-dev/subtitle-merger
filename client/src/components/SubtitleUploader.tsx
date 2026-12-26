import { useRef, useState } from 'react';
import { toast } from 'sonner';

interface SubtitleUploaderProps {
  onFileSelect: (file: File | null) => void;
  selectedFile: File | null;
  language?: string;
  disabled?: boolean;
  compact?: boolean;
  badge?: string;
}

export default function SubtitleUploader({
  onFileSelect,
  selectedFile,
  language = 'File',
  disabled = false,
}: SubtitleUploaderProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragActive, setIsDragActive] = useState(false);

  const handleDrag = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(e.type === 'dragenter' || e.type === 'dragover');
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);

    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    const lower = file.name.toLowerCase();
    if (lower.endsWith('.srt') || lower.endsWith('.vtt')) {
      onFileSelect(file);
    } else {
      toast.error('Unsupported file type. Use .srt or .vtt');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.currentTarget.files?.[0];
    if (file) onFileSelect(file);
    e.currentTarget.value = '';
  };

  return (
    <div
      onDragEnter={handleDrag}
      onDragLeave={handleDrag}
      onDragOver={handleDrag}
      onDrop={handleDrop}
      className={`flex-1 min-w-0 flex items-center gap-1.5 ${
        isDragActive ? 'outline-1 outline-dotted outline-[#0a246a]' : ''
      }`}
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".srt,.vtt"
        onChange={handleFileChange}
        className="hidden"
        disabled={disabled}
      />
      <span className="text-[11px] font-bold whitespace-nowrap shrink-0">{language}:</span>
      <input
        type="text"
        readOnly
        value={selectedFile ? `${selectedFile.name} (${(selectedFile.size / 1024).toFixed(1)} KB)` : '(none selected - drop .srt/.vtt)'}
        onClick={() => !disabled && fileInputRef.current?.click()}
        className="w2k-input flex-1 min-w-0 cursor-pointer"
        style={{ backgroundColor: isDragActive ? '#e8eef7' : '#ffffff' }}
      />
      <button
        type="button"
        disabled={disabled}
        onClick={() => fileInputRef.current?.click()}
        className="w2k-btn shrink-0"
      >
        Browse...
      </button>
      {selectedFile && (
        <button
          type="button"
          onClick={() => onFileSelect(null)}
          className="w2k-btn shrink-0"
          title="Remove file"
        >
          Clear
        </button>
      )}
    </div>
  );
}
