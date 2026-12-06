import { useEffect, useMemo, useRef, useState } from "react";
import { ARABIC_VOICES } from "./data/arabicVoices";
import { ArabicVoiceProfile, GeneratedAudioClip, StudioEffectsState } from "./types/voice";
import {
  createDefaultEffects,
  decodeBase64WavToAudioBuffer,
  getSharedAudioContext,
  renderProcessedAudioBuffer,
} from "./utils/audioEngine";
import { HomeWebsiteView } from "./components/HomeWebsiteView";
import { TtsWorkspaceView } from "./components/TtsWorkspaceView";
import { VoiceLibraryView } from "./components/VoiceLibraryView";
import { VoiceCloningView } from "./components/VoiceCloningView";
import { AudioEditorStudioView } from "./components/AudioEditorStudioView";

type AppTab = "home" | "tts" | "voices" | "clone" | "studio";

const CLONED_STORAGE_KEY = "sada_cloned_voices_v1";

export default function App() {
  const [activeTab, setActiveTab] = useState<AppTab>("home");
  const [siteUrl, setSiteUrl] = useState<string>(() =>
    typeof window !== "undefined" ? window.location.origin : ""
  );
  const [clonedVoices, setClonedVoices] = useState<ArabicVoiceProfile[]>(() => {
    try {
      const saved = localStorage.getItem(CLONED_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as ArabicVoiceProfile[]) : [];
    } catch {
      return [];
    }
  });

  const allVoices = useMemo(
    () => [...clonedVoices, ...ARABIC_VOICES],
    [clonedVoices]
  );

  const [selectedVoiceId, setSelectedVoiceId] = useState<string>(ARABIC_VOICES[6].id);
  const selectedVoice = useMemo(
    () => allVoices.find((v) => v.id === selectedVoiceId) || ARABIC_VOICES[0],
    [allVoices, selectedVoiceId]
  );

  const [clipsHistory, setClipsHistory] = useState<GeneratedAudioClip[]>([]);
  const [activeClipId, setActiveClipId] = useState<string | null>(null);
  const activeClip = useMemo(
    () => clipsHistory.find((c) => c.id === activeClipId) || null,
    [clipsHistory, activeClipId]
  );

  // Voice preview playback state
  const [previewingVoiceId, setPreviewingVoiceId] = useState<string | null>(null);
  const [loadingPreviewId, setLoadingPreviewId] = useState<string | null>(null);
  const [globalError, setGlobalError] = useState<string | null>(null);
  const previewCacheRef = useRef<Map<string, string>>(new Map());
  const previewSourceRef = useRef<AudioBufferSourceNode | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(CLONED_STORAGE_KEY, JSON.stringify(clonedVoices));
    } catch {
      // ignore storage quota errors
    }
  }, [clonedVoices]);

  useEffect(() => {
    const syncHeadUrl = (url: string) => {
      if (!url) return;
      let canonical = document.querySelector('link[rel="canonical"]');
      if (!canonical) {
        canonical = document.createElement("link");
        canonical.setAttribute("rel", "canonical");
        document.head.appendChild(canonical);
      }
      canonical.setAttribute("href", url);

      let ogUrl = document.querySelector('meta[property="og:url"]');
      if (!ogUrl) {
        ogUrl = document.createElement("meta");
        ogUrl.setAttribute("property", "og:url");
        document.head.appendChild(ogUrl);
      }
      ogUrl.setAttribute("content", url);
    };

    const currentOrigin = typeof window !== "undefined" ? window.location.origin : "";
    if (currentOrigin) syncHeadUrl(currentOrigin);

    fetch("/api/health")
      .then((r) => r.json())
      .then((d: { appUrl?: string }) => {
        const resolved = d.appUrl && d.appUrl.startsWith("http") ? d.appUrl : currentOrigin;
        if (resolved) {
          setSiteUrl(resolved);
          syncHeadUrl(resolved);
        }
      })
      .catch(() => {});

    return () => {
      stopPreviewAudio();
    };
  }, []);

  const stopPreviewAudio = () => {
    if (previewSourceRef.current) {
      try {
        previewSourceRef.current.stop();
        previewSourceRef.current.disconnect();
      } catch {
        // ignore
      }
      previewSourceRef.current = null;
    }
    setPreviewingVoiceId(null);
  };

  const handlePreviewVoice = async (voice: ArabicVoiceProfile) => {
    if (previewingVoiceId === voice.id) {
      stopPreviewAudio();
      return;
    }
    stopPreviewAudio();
    setGlobalError(null);
    setLoadingPreviewId(voice.id);

    try {
      let base64 = previewCacheRef.current.get(voice.id);
      if (!base64) {
        const res = await fetch("/api/tts/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: voice.sampleText,
            voiceName: voice.baseVoice,
            stylePrompt: voice.stylePrompt,
            useVoiceDesign: voice.useVoiceDesign,
            dialect: voice.dialect,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "تعذر تشغيل معاينة الصوت.");
        }
        base64 = data.audioBase64 as string;
        previewCacheRef.current.set(voice.id, base64);
      }

      const decoded = await decodeBase64WavToAudioBuffer(base64);
      const rendered = await renderProcessedAudioBuffer(
        decoded,
        createDefaultEffects(voice),
        44100
      );
      const ctx = getSharedAudioContext();
      const source = ctx.createBufferSource();
      source.buffer = rendered;
      source.connect(ctx.destination);
      source.onended = () => {
        setPreviewingVoiceId(null);
      };
      previewSourceRef.current = source;
      source.start(0);
      setPreviewingVoiceId(voice.id);
    } catch (err) {
      setGlobalError(err instanceof Error ? err.message : "فشل تحميل المعاينة الصوتية.");
    } finally {
      setLoadingPreviewId(null);
    }
  };

  const handleSaveClonedVoice = (voice: ArabicVoiceProfile) => {
    setClonedVoices((prev) => [voice, ...prev]);
    setSelectedVoiceId(voice.id);
  };

  const handleDeleteClonedVoice = (voiceId: string) => {
    setClonedVoices((prev) => prev.filter((v) => v.id !== voiceId));
    if (selectedVoiceId === voiceId) {
      setSelectedVoiceId(ARABIC_VOICES[0].id);
    }
  };

  const handleClipGenerated = (clip: GeneratedAudioClip) => {
    setClipsHistory((prev) => [clip, ...prev]);
    setActiveClipId(clip.id);
  };

  const handleUpdateClipEffects = (clipId: string, effects: StudioEffectsState) => {
    setClipsHistory((prev) =>
      prev.map((c) => (c.id === clipId ? { ...c, effects } : c))
    );
  };

  const navItems: Array<{ id: AppTab; label: string }> = [
    { id: "home", label: "الرئيسية" },
    { id: "tts", label: "تحويل النص" },
    { id: "voices", label: "مكتبة الأصوات" },
    { id: "clone", label: "استنساخ الصوت" },
    { id: "studio", label: "استوديو التعديل" },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#090C12] text-slate-100">
      {/* Top Bar Contract: Zone 1 (Brand) — Zone 2 (5 Nav Links) — Zone 3 (1 Primary CTA) */}
      <header className="sticky top-0 z-30 bg-[#090C12]/90 backdrop-blur-md border-b border-white/10">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab("home")}
            className="text-xl font-extrabold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            صدى استوديو
          </button>

          {/* Zone 2: 5 clean single-line text nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? "border-amber-500 text-amber-400 font-semibold"
                      : "border-transparent text-slate-400 hover:text-slate-100"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action button */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => setActiveTab("tts")}
              className="px-4 py-2 text-xs font-bold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              ابدأ التحويل
            </button>
          </div>
        </div>

        {/* Mobile navigation strip */}
        <div className="md:hidden flex items-center gap-4 px-4 pb-2.5 overflow-x-auto border-t border-white/5 pt-2">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`text-xs font-semibold whitespace-nowrap shrink-0 pb-1 border-b-2 ${
                  isActive
                    ? "border-amber-500 text-amber-400"
                    : "border-transparent text-slate-400"
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content Viewport */}
      <main className="flex-1 max-w-[1360px] w-full mx-auto px-4 sm:px-6 py-7 space-y-6">
        {activeTab === "tts" && (
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-2">
            <div className="space-y-1.5">
              <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
                حوّل النص العربي إلى صوت MP3 نقي واحترافي
              </h1>
              <p className="text-sm text-slate-400 max-w-2xl">
                اختر من {allVoices.length} صوتاً عربياً متنوعاً بين الأطفال والشباب وكبار السن والذكور والنساء، أو استخدم صوتك المستنسخ وعدّله في الاستوديو.
              </p>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-400 whitespace-nowrap shrink-0">
              <span className="font-mono-nums text-amber-400 font-semibold">{allVoices.length} صوتاً</span>
              <span aria-hidden="true">·</span>
              <span>MP3 192 kbps</span>
              <span aria-hidden="true">·</span>
              <span>معالجة 44.1 kHz</span>
            </div>
          </div>
        )}

        {globalError && (
          <div className="p-3.5 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300 flex items-center justify-between gap-4">
            <span>{globalError}</span>
            <button
              type="button"
              onClick={() => setGlobalError(null)}
              className="text-rose-200 hover:text-white underline shrink-0"
            >
              إغلاق
            </button>
          </div>
        )}

        {activeTab === "home" && (
          <HomeWebsiteView
            siteUrl={siteUrl}
            voices={allVoices}
            previewingVoiceId={previewingVoiceId}
            loadingPreviewId={loadingPreviewId}
            onPreviewVoice={(v) => void handlePreviewVoice(v)}
            onNavigateTab={(tab, voice) => {
              if (voice) setSelectedVoiceId(voice.id);
              setActiveTab(tab);
            }}
          />
        )}

        {activeTab === "tts" && (
          <TtsWorkspaceView
            voices={allVoices}
            selectedVoice={selectedVoice}
            onSelectVoice={(v) => setSelectedVoiceId(v.id)}
            activeClip={activeClip}
            clipsHistory={clipsHistory}
            onClipGenerated={handleClipGenerated}
            onSelectClip={(c) => setActiveClipId(c.id)}
            onOpenLibrary={() => setActiveTab("voices")}
            onOpenEditor={(c) => {
              setActiveClipId(c.id);
              setActiveTab("studio");
            }}
          />
        )}

        {activeTab === "voices" && (
          <VoiceLibraryView
            voices={allVoices}
            selectedVoiceId={selectedVoice.id}
            previewingVoiceId={previewingVoiceId}
            loadingPreviewId={loadingPreviewId}
            onSelectVoice={(v) => setSelectedVoiceId(v.id)}
            onPreviewVoice={(v) => void handlePreviewVoice(v)}
            onDeleteClonedVoice={handleDeleteClonedVoice}
            onGoToStudio={(v) => {
              setSelectedVoiceId(v.id);
              setActiveTab("tts");
            }}
          />
        )}

        {activeTab === "clone" && (
          <VoiceCloningView
            onSaveClonedVoice={handleSaveClonedVoice}
            onUseClonedVoiceInTts={(v) => {
              setSelectedVoiceId(v.id);
              setActiveTab("tts");
            }}
          />
        )}

        {activeTab === "studio" && (
          <AudioEditorStudioView
            activeClip={activeClip}
            clipsHistory={clipsHistory}
            onSelectClip={(c) => setActiveClipId(c.id)}
            onUpdateClipEffects={handleUpdateClipEffects}
            onAddExternalClip={handleClipGenerated}
          />
        )}
      </main>

      {/* Quiet Editorial Footer (No telemetry tickers) */}
      <footer className="border-t border-white/10 mt-12">
        <div className="max-w-[1360px] mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-slate-300 font-semibold">صدى استوديو</span>
            <span aria-hidden="true">·</span>
            <a
              href={siteUrl}
              dir="ltr"
              className="font-mono-nums text-amber-400/90 hover:underline truncate max-w-[260px] sm:max-w-xs"
            >
              {siteUrl}
            </a>
            <span aria-hidden="true">·</span>
            <span>منصة تحويل النص العربي إلى صوت MP3 واستنساخ الأصوات</span>
          </div>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setActiveTab("home")}
              className="hover:text-slate-300 transition-colors cursor-pointer"
            >
              الرئيسية
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("voices")}
              className="hover:text-slate-300 transition-colors cursor-pointer"
            >
              تصفح الأصوات
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("clone")}
              className="hover:text-slate-300 transition-colors cursor-pointer"
            >
              مختبر الاستنساخ
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("studio")}
              className="hover:text-slate-300 transition-colors cursor-pointer"
            >
              استوديو التعديل
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
