import React, { useEffect, useRef, useState } from "react";
import {
  Play,
  Square,
  Download,
  Sliders,
  Users,
  User,
  Plus,
  Trash2,
  Wand2,
  ChevronLeft,
} from "lucide-react";
import { ArabicVoiceProfile, GeneratedAudioClip } from "../types/voice";
import { VOICE_CATEGORY_LABELS } from "../data/arabicVoices";
import {
  createDefaultEffects,
  decodeBase64WavToAudioBuffer,
  encodeAudioBufferToMp3Blob,
  extractWaveformPeaks,
  getSharedAudioContext,
  renderProcessedAudioBuffer,
  triggerMp3Download,
} from "../utils/audioEngine";
import { WaveformVisualizer } from "./WaveformVisualizer";

interface TtsWorkspaceViewProps {
  voices: ArabicVoiceProfile[];
  selectedVoice: ArabicVoiceProfile;
  onSelectVoice: (voice: ArabicVoiceProfile) => void;
  activeClip: GeneratedAudioClip | null;
  clipsHistory: GeneratedAudioClip[];
  onClipGenerated: (clip: GeneratedAudioClip) => void;
  onSelectClip: (clip: GeneratedAudioClip) => void;
  onOpenLibrary: () => void;
  onOpenEditor: (clip: GeneratedAudioClip) => void;
}

const SCRIPT_TEMPLATES = [
  {
    label: "إعلان إبداعي",
    text: "في عالم يتسارع فيه كل شيء، امنح صوتك حضوراً لا يُنسى. مع استوديو صدى، تتحول كلماتك إلى تجربة سمعية آسرة بلمسة واحدة.",
  },
  {
    label: "قصة للأطفال",
    text: "في غابةٍ بعيدة مليئة بالأشجار الراقصة، استيقظ الأرنب الصغير في الصباح الباكر ليبحث عن كنز الألوان المفقود.",
  },
  {
    label: "تقرير وثائقي",
    text: "على مدار قرون طويلة، كانت القوافل تعبر هذه الصحراء الشاسعة، حاملةً معها الحكايات والعلوم عبر قارات العالم القديم.",
  },
  {
    label: "نشرة إخبارية",
    text: "أعلنت المؤسسة الدولية للابتكار عن إطلاق جيل جديد من التقنيات الصوتية العربية المصممة لدعم صناع المحتوى والمنصات الرقمية.",
  },
  {
    label: "تأمل وهدوء",
    text: "توقف للحظة... تنفس بعمق، واستمع إلى هدوء اللحظة الحاضرة. كل فكرة جميلة تبدأ من مساحة صمتٍ صافية.",
  },
];

const EMOTION_OPTIONS = [
  { id: "auto", label: "تلقائي (حسب الصوت)", prompt: "" },
  { id: "cheerful", label: "سعيد ومشرق", prompt: "Warm, cheerful, upbeat and smiling tone" },
  { id: "dramatic", label: "درامي وحماسي", prompt: "Dramatic, intense, epic and commanding delivery" },
  { id: "calm", label: "دافئ وهادئ", prompt: "Calm, gentle, intimate and soothing studio delivery" },
  { id: "news", label: "رصين ورسمي", prompt: "Formal, objective, crisp authoritative broadcast tone" },
  { id: "sad", label: "حزين ومؤثر", prompt: "Melancholic, deeply emotional and poignant tone" },
];

export const TtsWorkspaceView: React.FC<TtsWorkspaceViewProps> = ({
  voices,
  selectedVoice,
  onSelectVoice,
  activeClip,
  clipsHistory,
  onClipGenerated,
  onSelectClip,
  onOpenLibrary,
  onOpenEditor,
}) => {
  const [mode, setMode] = useState<"single" | "dialogue">("single");
  const [text, setText] = useState(selectedVoice.sampleText);
  const [emotionId, setEmotionId] = useState("auto");
  const [quickPitch, setQuickPitch] = useState(selectedVoice.defaultPitchSemitones);
  const [quickSpeed, setQuickSpeed] = useState(1);

  // Dialogue mode state
  const [speaker1Id, setSpeaker1Id] = useState(voices[6]?.id || voices[0].id);
  const [speaker2Id, setSpeaker2Id] = useState(voices[7]?.id || voices[1].id);
  const [dialogueLines, setDialogueLines] = useState<Array<{ speakerSlot: 1 | 2; text: string }>>([
    { speakerSlot: 1, text: "أهلاً بكم في حلقة اليوم من بودكاست صدى!" },
    { speakerSlot: 2, text: "يا هلا بك، متحمسة جداً للحديث عن هندسة الصوت العربية وتقنيات الاستنساخ." },
  ]);

  const [isGenerating, setIsGenerating] = useState(false);
  const [isDownloadingMp3, setIsDownloadingMp3] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Active clip playback state
  const [clipPeaks, setClipPeaks] = useState<number[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playProgress, setPlayProgress] = useState(0);
  const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    setQuickPitch(selectedVoice.defaultPitchSemitones);
    if (!text.trim() || voices.some((v) => v.sampleText === text)) {
      setText(selectedVoice.sampleText);
    }
  }, [selectedVoice.id]);

  useEffect(() => {
    if (!activeClip) {
      setClipPeaks([]);
      return;
    }
    let cancelled = false;
    decodeBase64WavToAudioBuffer(activeClip.rawWavBase64)
      .then((buf) => {
        if (!cancelled) setClipPeaks(extractWaveformPeaks(buf, 110));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [activeClip?.id]);

  useEffect(() => {
    return () => stopActivePlayback();
  }, []);

  const stopActivePlayback = () => {
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.stop();
        sourceNodeRef.current.disconnect();
      } catch {
        // ignore
      }
      sourceNodeRef.current = null;
    }
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setIsPlaying(false);
    setPlayProgress(0);
  };

  const playClip = async (clip: GeneratedAudioClip) => {
    if (isPlaying && activeClip?.id === clip.id) {
      stopActivePlayback();
      return;
    }
    stopActivePlayback();
    try {
      const rawBuf = await decodeBase64WavToAudioBuffer(clip.rawWavBase64);
      const rendered = await renderProcessedAudioBuffer(rawBuf, clip.effects, 44100);
      const ctx = getSharedAudioContext();
      const source = ctx.createBufferSource();
      source.buffer = rendered;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      analyser.connect(ctx.destination);

      const startTime = ctx.currentTime;
      const dur = rendered.duration;
      sourceNodeRef.current = source;
      analyserRef.current = analyser;

      source.onended = () => {
        setIsPlaying(false);
        setPlayProgress(0);
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
      };

      source.start(0);
      setIsPlaying(true);

      const tick = () => {
        const elapsed = ctx.currentTime - startTime;
        const p = Math.min(1, elapsed / Math.max(0.05, dur));
        setPlayProgress(p);
        if (p < 1 && sourceNodeRef.current) {
          rafRef.current = requestAnimationFrame(tick);
        }
      };
      rafRef.current = requestAnimationFrame(tick);
    } catch {
      setErrorMsg("تعذر تشغيل المقطع الصوتي.");
    }
  };

  const handleGenerate = async () => {
    setErrorMsg(null);
    setIsGenerating(true);
    stopActivePlayback();

    try {
      let data: { audioBase64: string; modelUsed?: string };
      let clipTitle = "";
      let clipVoiceName = selectedVoice.nameAr;
      let clipDialect = selectedVoice.dialect;
      let clipText = text.trim();
      let clipEffects = {
        ...createDefaultEffects(selectedVoice),
        pitchSemitones: quickPitch,
        playbackRate: quickSpeed,
      };

      if (mode === "single") {
        if (!clipText) {
          throw new Error("يرجى كتابة النص العربي المراد تحويله إلى صوت.");
        }
        const emotionObj = EMOTION_OPTIONS.find((e) => e.id === emotionId);
        const res = await fetch("/api/tts/generate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: clipText,
            voiceName: selectedVoice.baseVoice,
            stylePrompt: selectedVoice.stylePrompt,
            useVoiceDesign: selectedVoice.useVoiceDesign,
            emotion: emotionObj?.prompt || "",
            dialect: selectedVoice.dialect,
          }),
        });
        data = await res.json();
        if (!res.ok) throw new Error((data as unknown as { error?: string }).error || "فشل توليد الصوت.");
        clipTitle = clipText.slice(0, 28) + (clipText.length > 28 ? "..." : "");
      } else {
        const s1 = voices.find((v) => v.id === speaker1Id) || voices[0];
        const s2 = voices.find((v) => v.id === speaker2Id) || voices[1];
        const validLines = dialogueLines.filter((l) => l.text.trim());
        if (validLines.length === 0) {
          throw new Error("يرجى كتابة جملة واحدة على الأقل في الحوار.");
        }
        const res = await fetch("/api/tts/dialogue", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            speaker1: { name: s1.nameAr, voiceName: s1.baseVoice, style: s1.stylePrompt },
            speaker2: { name: s2.nameAr, voiceName: s2.baseVoice, style: s2.stylePrompt },
            lines: validLines,
          }),
        });
        data = await res.json();
        if (!res.ok) throw new Error((data as unknown as { error?: string }).error || "فشل توليد الحوار.");
        clipVoiceName = `${s1.nameAr} و ${s2.nameAr}`;
        clipDialect = "حوار ثنائي";
        clipText = validLines.map((l) => l.text).join(" / ");
        clipTitle = `حوار: ${s1.nameAr} و ${s2.nameAr}`;
        clipEffects = createDefaultEffects();
      }

      const decoded = await decodeBase64WavToAudioBuffer(data.audioBase64);
      const newClip: GeneratedAudioClip = {
        id: `clip-${Date.now()}`,
        title: clipTitle,
        text: clipText,
        voiceId: selectedVoice.id,
        voiceNameAr: clipVoiceName,
        dialect: clipDialect,
        createdAt: new Date().toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" }),
        durationSec: decoded.duration,
        rawWavBase64: data.audioBase64,
        effects: clipEffects,
      };

      onClipGenerated(newClip);
      void playClip(newClip);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "حدث خطأ غير متوقع أثناء التحويل.");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownloadActiveMp3 = async (clip: GeneratedAudioClip) => {
    setIsDownloadingMp3(true);
    setErrorMsg(null);
    try {
      const rawBuf = await decodeBase64WavToAudioBuffer(clip.rawWavBase64);
      const rendered = await renderProcessedAudioBuffer(rawBuf, clip.effects, 44100);
      const mp3Blob = encodeAudioBufferToMp3Blob(rendered, 192);
      const safeName = clip.voiceNameAr.replace(/\s+/g, "_");
      triggerMp3Download(mp3Blob, `sada_${safeName}_${Date.now()}.mp3`);
    } catch {
      setErrorMsg("تعذر تصدير الملف بصيغة MP3.");
    } finally {
      setIsDownloadingMp3(false);
    }
  };

  return (
    <section className="space-y-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Main Text-to-Speech Writing Console */}
        <div className="lg:col-span-7 p-6 rounded-xl bg-[#111622] border border-white/10 flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            {/* Mode Switcher */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
              <div className="inline-flex items-center gap-1 p-1 bg-[#090C12] border border-white/10 rounded-lg">
                <button
                  type="button"
                  onClick={() => setMode("single")}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    mode === "single"
                      ? "bg-amber-500 text-slate-950"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  <User className="w-3.5 h-3.5" />
                  <span>متحدث واحد</span>
                </button>
                <button
                  type="button"
                  onClick={() => setMode("dialogue")}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                    mode === "dialogue"
                      ? "bg-amber-500 text-slate-950"
                      : "text-slate-300 hover:text-white"
                  }`}
                >
                  <Users className="w-3.5 h-3.5" />
                  <span>حوار ثنائي (بودكاست)</span>
                </button>
              </div>

              <button
                type="button"
                onClick={onOpenLibrary}
                className="inline-flex items-center gap-1 text-xs font-semibold text-amber-400 hover:text-amber-300 transition-colors whitespace-nowrap shrink-0"
              >
                <span>تصفح الـ {voices.length} صوتاً</span>
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>

            {mode === "single" ? (
              <>
                {/* Voice & Emotion Selectors */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                      الصوت العربي المختار
                    </label>
                    <select
                      value={selectedVoice.id}
                      onChange={(e) => {
                        const found = voices.find((v) => v.id === e.target.value);
                        if (found) onSelectVoice(found);
                      }}
                      className="w-full px-3 py-2.5 text-sm bg-[#090C12] border border-white/10 rounded-lg text-slate-100 focus:outline-none focus:border-amber-500/70"
                    >
                      {voices.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.nameAr} — {VOICE_CATEGORY_LABELS[v.category]} ({v.dialect})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-400 mb-1.5">
                      نبرة الإلقاء والشعور
                    </label>
                    <select
                      value={emotionId}
                      onChange={(e) => setEmotionId(e.target.value)}
                      className="w-full px-3 py-2.5 text-sm bg-[#090C12] border border-white/10 rounded-lg text-slate-100 focus:outline-none focus:border-amber-500/70"
                    >
                      {EMOTION_OPTIONS.map((em) => (
                        <option key={em.id} value={em.id}>
                          {em.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Quick Script Templates */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs text-slate-400 ml-1">نصوص جاهزة:</span>
                  {SCRIPT_TEMPLATES.map((tpl) => (
                    <button
                      key={tpl.label}
                      type="button"
                      onClick={() => setText(tpl.text)}
                      className="px-2.5 py-1 text-xs rounded-md bg-[#1A2233] text-slate-300 hover:text-amber-300 border border-white/10 transition-colors whitespace-nowrap shrink-0"
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>

                {/* Textarea */}
                <div className="space-y-1.5">
                  <textarea
                    rows={6}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="اكتب أو الصق النص العربي هنا لتحويله إلى صوت MP3 نقي..."
                    className="w-full p-4 text-base leading-relaxed bg-[#090C12] border border-white/10 rounded-xl text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-amber-500/70 resize-y"
                  />
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span className="font-mono-nums">
                      {text.trim() ? text.trim().split(/\s+/).length : 0} كلمة · {text.length} حرف
                    </span>
                    <span>يدعم التشكيل العربي وعلامات الترقيم لوقفات طبيعية</span>
                  </div>
                </div>

                {/* Quick Pitch & Speed */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-300">طبقة الصوت السريعة</span>
                      <span className="font-mono-nums text-amber-400">
                        {quickPitch > 0 ? `+${quickPitch}` : quickPitch} ST
                      </span>
                    </div>
                    <input
                      type="range"
                      min={-8}
                      max={8}
                      step={0.5}
                      value={quickPitch}
                      onChange={(e) => setQuickPitch(Number(e.target.value))}
                      className="w-full studio-slider"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-300">سرعة القراءة</span>
                      <span className="font-mono-nums text-amber-400">
                        {quickSpeed.toFixed(2)}x
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.7}
                      max={1.4}
                      step={0.05}
                      value={quickSpeed}
                      onChange={(e) => setQuickSpeed(Number(e.target.value))}
                      className="w-full studio-slider"
                    />
                  </div>
                </div>
              </>
            ) : (
              /* Dual Speaker Dialogue Mode */
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-amber-400 mb-1.5">
                      المتحدث الأول
                    </label>
                    <select
                      value={speaker1Id}
                      onChange={(e) => setSpeaker1Id(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-[#090C12] border border-white/10 rounded-lg text-slate-100"
                    >
                      {voices.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.nameAr} ({v.dialect})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-sky-400 mb-1.5">
                      المتحدث الثاني
                    </label>
                    <select
                      value={speaker2Id}
                      onChange={(e) => setSpeaker2Id(e.target.value)}
                      className="w-full px-3 py-2 text-sm bg-[#090C12] border border-white/10 rounded-lg text-slate-100"
                    >
                      {voices.map((v) => (
                        <option key={v.id} value={v.id}>
                          {v.nameAr} ({v.dialect})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-2.5 max-h-[260px] overflow-y-auto pl-1">
                  {dialogueLines.map((line, idx) => (
                    <div key={idx} className="flex items-start gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setDialogueLines((prev) =>
                            prev.map((item, i) =>
                              i === idx
                                ? { ...item, speakerSlot: item.speakerSlot === 1 ? 2 : 1 }
                                : item
                            )
                          )
                        }
                        className={`px-2.5 py-2 text-xs font-bold rounded-lg shrink-0 ${
                          line.speakerSlot === 1
                            ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                            : "bg-sky-500/20 text-sky-300 border border-sky-500/40"
                        }`}
                      >
                        {line.speakerSlot === 1 ? "١" : "٢"}
                      </button>
                      <input
                        type="text"
                        value={line.text}
                        onChange={(e) =>
                          setDialogueLines((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, text: e.target.value } : item
                            )
                          )
                        }
                        placeholder="اكتب جملة الحوار..."
                        className="flex-1 px-3 py-2 text-sm bg-[#090C12] border border-white/10 rounded-lg text-slate-100 focus:outline-none focus:border-amber-500/60"
                      />
                      {dialogueLines.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            setDialogueLines((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="p-2 text-slate-400 hover:text-rose-400"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setDialogueLines((prev) => [
                      ...prev,
                      { speakerSlot: prev[prev.length - 1]?.speakerSlot === 1 ? 2 : 1, text: "" },
                    ])
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#1A2233] text-slate-200 border border-white/10 hover:border-amber-500/40"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>إضافة سطر حواري</span>
                </button>
              </div>
            )}
          </div>

          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
              {errorMsg}
            </div>
          )}

          {/* Generate Action */}
          <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
            <span className="text-xs text-slate-400">
              تصدير مباشر بصيغة MP3 عالية النقاء (192 kbps)
            </span>
            <button
              type="button"
              onClick={handleGenerate}
              disabled={isGenerating}
              className="inline-flex items-center gap-2 px-6 py-3 text-sm font-bold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <Wand2 className="w-4 h-4" />
              <span>{isGenerating ? "جاري توليد الصوت..." : "تحويل النص إلى صوت MP3"}</span>
            </button>
          </div>
        </div>

        {/* Right/Opposite Column: Studio Backdrop + Active Output Player */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          {/* Selected Voice Acoustic Card with Studio Photography */}
          <div className="relative rounded-xl overflow-hidden border border-white/10 bg-[#111622] min-h-[210px]">
            <img
              src="/src/assets/images/studio_hero_backdrop_1796564055488.jpg"
              alt="استوديو التسجيل الصوتي الاحترافي"
              referrerPolicy="no-referrer"
              className="w-full h-52 object-cover opacity-55"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#090C12] via-[#090C12]/60 to-transparent p-5 flex flex-col justify-end space-y-2">
              <div className="flex items-center gap-2 text-xs text-amber-400 font-medium">
                <span>{VOICE_CATEGORY_LABELS[selectedVoice.category]}</span>
                <span className="text-slate-500">·</span>
                <span className="text-slate-200">{selectedVoice.ageLabel}</span>
                <span className="text-slate-500">·</span>
                <span className="text-slate-200">{selectedVoice.dialect}</span>
              </div>
              <h3 className="text-xl font-bold text-white">{selectedVoice.nameAr}</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                {selectedVoice.descriptionAr}
              </p>
            </div>
          </div>

          {/* Active Generated Player + MP3 Export */}
          <div className="p-5 rounded-xl bg-[#111622] border border-white/10 flex-1 flex flex-col justify-between space-y-4">
            {activeClip ? (
              <>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-xs text-amber-400 font-semibold">المقطع الجاهز</span>
                    <h4 className="text-base font-bold text-white truncate">{activeClip.title}</h4>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {activeClip.voiceNameAr} · {activeClip.durationSec.toFixed(1)} ثانية
                    </p>
                  </div>
                </div>

                <WaveformVisualizer
                  peaks={clipPeaks}
                  progress={playProgress}
                  analyser={analyserRef.current}
                  isPlaying={isPlaying}
                  height={96}
                />

                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => void playClip(activeClip)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-bold rounded-lg bg-[#1A2233] text-white border border-white/10 hover:border-amber-500/50 transition-colors whitespace-nowrap"
                  >
                    {isPlaying ? (
                      <>
                        <Square className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                        <span>إيقاف</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                        <span>تشغيل</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleDownloadActiveMp3(activeClip)}
                    disabled={isDownloadingMp3}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-bold rounded-lg bg-emerald-500 text-slate-950 hover:bg-emerald-400 transition-colors disabled:opacity-50 whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>{isDownloadingMp3 ? "تصدير..." : "تحميل MP3"}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      stopActivePlayback();
                      onOpenEditor(activeClip);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 text-xs font-bold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap"
                  >
                    <Sliders className="w-3.5 h-3.5" />
                    <span>تعديل الصوت</span>
                  </button>
                </div>
              </>
            ) : (
              <div className="py-6 text-center space-y-2">
                <p className="text-sm font-semibold text-slate-200">
                  جاهز للتوليد الصوتي
                </p>
                <p className="text-xs text-slate-400 leading-relaxed">
                  اكتب نصك واضغط «تحويل النص إلى صوت MP3» لتظهر الموجة الصوتية وخيارات التحميل والتعديل هنا فوراً.
                </p>
              </div>
            )}

            {/* Recent History List */}
            {clipsHistory.length > 0 && (
              <div className="pt-3 border-t border-white/10 space-y-2">
                <span className="text-xs font-semibold text-slate-400">
                  سجل التحويلات ({clipsHistory.length})
                </span>
                <div className="space-y-1.5 max-h-36 overflow-y-auto">
                  {clipsHistory.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => onSelectClip(item)}
                      className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg cursor-pointer transition-colors text-xs ${
                        activeClip?.id === item.id
                          ? "bg-amber-500/15 border border-amber-500/40 text-white"
                          : "bg-[#090C12] border border-white/5 text-slate-300 hover:border-white/15"
                      }`}
                    >
                      <span className="truncate font-medium">{item.title}</span>
                      <span className="font-mono-nums text-slate-400 shrink-0">
                        {item.durationSec.toFixed(1)}s
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
