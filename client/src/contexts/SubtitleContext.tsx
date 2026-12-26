import React, { createContext, useContext, useState, useCallback } from 'react';

export interface SubtitleFileData {
  content: string;
  name: string;
}

export interface SubtitleStylePrefs {
  primaryFontSize: number;
  secondaryFontSize: number;
  primaryColor: string;
  secondaryColor: string;
  lineHeight: number;
  marginBottom: number;
}

interface PendingMergePayload {
  primary: SubtitleFileData;
  secondary: SubtitleFileData;
  primaryLabel: string;
  secondaryLabel: string;
  fromTranslator?: boolean;
}

interface SubtitleContextValue {
  file1: SubtitleFileData | null;
  file2: SubtitleFileData | null;
  file1Name: string;
  file2Name: string;
  stylePrefs: SubtitleStylePrefs;
  autoMergePending: boolean;
  cameFromTranslator: boolean;
  translatorSource: SubtitleFileData | null;
  setFile1: (file: SubtitleFileData | null, label?: string) => void;
  setFile2: (file: SubtitleFileData | null, label?: string) => void;
  setFile1Name: (name: string) => void;
  setFile2Name: (name: string) => void;
  updateStylePrefs: (patch: Partial<SubtitleStylePrefs>) => void;
  swapFiles: () => void;
  clearAllFiles: () => void;
  sendPairToMerger: (payload: PendingMergePayload) => void;
  consumeAutoMerge: () => boolean;
  sendToTranslator: (file: SubtitleFileData) => void;
  consumeTranslatorSource: () => SubtitleFileData | null;
}

const DEFAULT_STYLE_PREFS: SubtitleStylePrefs = {
  primaryFontSize: 35,
  secondaryFontSize: 18,
  primaryColor: '#ffffff',
  secondaryColor: '#ffff00',
  lineHeight: 1.5,
  marginBottom: 10,
};

const SubtitleContext = createContext<SubtitleContextValue | null>(null);

export function SubtitleProvider({ children }: { children: React.ReactNode }) {
  const [file1, setFile1State] = useState<SubtitleFileData | null>(null);
  const [file2, setFile2State] = useState<SubtitleFileData | null>(null);
  const [file1Name, setFile1Name] = useState<string>('Language 1');
  const [file2Name, setFile2Name] = useState<string>('Language 2');
  const [stylePrefs, setStylePrefs] = useState<SubtitleStylePrefs>(DEFAULT_STYLE_PREFS);
  const [autoMergePending, setAutoMergePending] = useState<boolean>(false);
  const [cameFromTranslator, setCameFromTranslator] = useState<boolean>(false);
  const [translatorSource, setTranslatorSource] = useState<SubtitleFileData | null>(null);

  const setFile1 = useCallback((file: SubtitleFileData | null, label?: string) => {
    setFile1State(file);
    if (label !== undefined) {
      setFile1Name(label);
    } else if (!file) {
      setFile1Name('Language 1');
    }
    setCameFromTranslator(false);
  }, []);

  const setFile2 = useCallback((file: SubtitleFileData | null, label?: string) => {
    setFile2State(file);
    if (label !== undefined) {
      setFile2Name(label);
    } else if (!file) {
      setFile2Name('Language 2');
    }
    setCameFromTranslator(false);
  }, []);

  const updateStylePrefs = useCallback((patch: Partial<SubtitleStylePrefs>) => {
    setStylePrefs((prev) => ({ ...prev, ...patch }));
  }, []);

  const swapFiles = useCallback(() => {
    const nextFile1 = file2;
    const nextFile2 = file1;
    const nextName1 = file2Name;
    const nextName2 = file1Name;
    setFile1State(nextFile1);
    setFile2State(nextFile2);
    setFile1Name(nextName1);
    setFile2Name(nextName2);
  }, [file1, file2, file1Name, file2Name]);

  const clearAllFiles = useCallback(() => {
    setFile1State(null);
    setFile2State(null);
    setFile1Name('Language 1');
    setFile2Name('Language 2');
    setAutoMergePending(false);
    setCameFromTranslator(false);
  }, []);

  const sendPairToMerger = useCallback((payload: PendingMergePayload) => {
    setFile1State(payload.primary);
    setFile2State(payload.secondary);
    setFile1Name(payload.primaryLabel);
    setFile2Name(payload.secondaryLabel);
    setAutoMergePending(true);
    setCameFromTranslator(Boolean(payload.fromTranslator));
  }, []);

  const consumeAutoMerge = useCallback(() => {
    if (!autoMergePending) return false;
    setAutoMergePending(false);
    return true;
  }, [autoMergePending]);

  const sendToTranslator = useCallback((file: SubtitleFileData) => {
    setTranslatorSource(file);
  }, []);

  const consumeTranslatorSource = useCallback(() => {
    const src = translatorSource;
    if (src) {
      setTranslatorSource(null);
    }
    return src;
  }, [translatorSource]);

  return (
    <SubtitleContext.Provider
      value={{
        file1,
        file2,
        file1Name,
        file2Name,
        stylePrefs,
        autoMergePending,
        cameFromTranslator,
        translatorSource,
        setFile1,
        setFile2,
        setFile1Name,
        setFile2Name,
        updateStylePrefs,
        swapFiles,
        clearAllFiles,
        sendPairToMerger,
        consumeAutoMerge,
        sendToTranslator,
        consumeTranslatorSource,
      }}
    >
      {children}
    </SubtitleContext.Provider>
  );
}

export function useSubtitleContext() {
  const ctx = useContext(SubtitleContext);
  if (!ctx) {
    throw new Error('useSubtitleContext must be used inside SubtitleProvider');
  }
  return ctx;
}
