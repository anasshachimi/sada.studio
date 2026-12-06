import React, { useEffect, useRef, useState } from "react";
import {
  Play,
  Square,
  Download,
  RotateCcw,
  Upload,
  Sliders,
  Scissors,
  Sparkles,
  Volume2,
} from "lucide-react";
import { GeneratedAudioClip, StudioEffectsState } from "../types/voice";
import {
  createDefaultEffects,
  decodeBase64WavToAudioBuffer,
  encodeAudioBufferToMp3Blob,
  extractWaveformPeaks,
  getSharedAudioContext,
  renderProcessedAudioBuffer,
  STUDIO_PRESETS,
  triggerMp3Download,
  uint8ArrayToBase64,
} from "../utils/audioEngine";
import { WaveformVisualizer } from "./WaveformVisualizer";

interface AudioEditorStudioViewProps {
  activeClip: GeneratedAudioClip | null;
  clipsHistory: GeneratedAudioClip[];
  onSelectClip: (clip: GeneratedAudioClip) => void;
  onUpdateClipEffects: (clipId: string, effects: StudioEffectsState) => void;
  onAddExternalClip: (clip: GeneratedAudioClip) => void;
}

function formatTime(sec: number): string {
  const s = Math.max(0, sec);
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(mins).padStart(2, "0")}:${rem.toFixed(1).padStart(4, "0")}`;
}

export const AudioEditorStudioView: React.FC<AudioEditorStudioViewProps> = ({
  activeClip,
  clipsHistory,
  onSelectClip,
  onUpdateClipEffects,
  onAddExternalClip,
}) => {
  const [effects, setEffects] = useState<StudioEffectsState>(() =>
    activeClip ? activeClip.effects : createDefaultEffects()
  );
  const [rawBuffer, setRawBuffer] = useState<AudioBuffer | null>(null);
  const [peaks, setPeaks] = useState<number[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isRendering, setIsRendering] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [playProgress, setPlayProgress] = useState(0);
  const [durationSec, setDurationSec] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const rafRef = useRef<number | null>(null);
  const playStartTimeRef = useRef<number>(0);
  const playDurationRef = useRef<number>(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!activeClip) {
      setRawBuffer(null);
      setPeaks([]);
      setDurationSec(0);
      return;
    }
    setEffects(activeClip.effects);
    let cancelled = false;
    decodeBase64WavToAudioBuffer(activeClip.rawWavBase64)
      .then((buf) => {
        if (cancelled) return;
        setRawBuffer(buf);
        setPeaks(extractWaveformPeaks(buf, 140));
        setDurationSec(buf.duration);
        setPlayProgress(0);
      })
      .catch(() => {
        if (!cancelled) setErrorMsg("تعذر فك تشفير الملف الصوتي للعرض في الاستوديو.");
      });
    return () => {
      cancelled = true;
    };
  }, [activeClip?.id]);

  useEffect(() => {
    return () => {
      stopPlayback();
    };
  }, []);

  const stopPlayback = () => {
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.stop();
        sourceNodeRef.current.disconnect();
      } catch {
        // ignore already stopped
      }
      sourceNodeRef.current = null;
    }
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setIsPlaying(false);
  };

  const commitEffects = (next: StudioEffectsState) => {
    setEffects(next);
    if (activeClip) {
      onUpdateClipEffects(activeClip.id, next);
    }
  };

  const handlePlayToggle = async (seekRatio?: number) => {
    if (!rawBuffer) return;
    if (isPlaying && seekRatio === undefined) {
      stopPlayback();
      return;
    }
    stopPlayback();
    setIsRendering(true);
    setErrorMsg(null);

    try {
      const processed = await renderProcessedAudioBuffer(rawBuffer, effects, 44100);
      const ctx = getSharedAudioContext();
      const source = ctx.createBufferSource();
      source.buffer = processed;

      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      analyser.connect(ctx.destination);

      const offsetSec = seekRatio !== undefined ? seekRatio * processed.duration : 0;
      sourceNodeRef.current = source;
      analyserRef.current = analyser;
      playStartTimeRef.current = ctx.currentTime - offsetSec;
      playDurationRef.current = processed.duration;
      setDurationSec(processed.duration);

      source.onended = () => {
        setIsPlaying(false);
        setPlayProgress(0);
        if (rafRef.current) cancelAnimationFrame(rafRef.current);
      };

      source.start(0, offsetSec);
      setIsPlaying(true);

      const updatePlayhead = () => {
        const elapsed = ctx.currentTime - playStartTimeRef.current;
        const p = Math.min(1, Math.max(0, elapsed / Math.max(0.05, playDurationRef.current)));
        setPlayProgress(p);
        if (p < 1 && sourceNodeRef.current) {
          rafRef.current = requestAnimationFrame(updatePlayhead);
        }
      };
      rafRef.current = requestAnimationFrame(updatePlayhead);
    } catch {
      setErrorMsg("تعذر تشغيل المعالجة الصوتية.");
    } finally {
      setIsRendering(false);
    }
  };

  const handleExportMp3 = async () => {
    if (!rawBuffer || !activeClip) return;
    setIsExporting(true);
    setErrorMsg(null);
    try {
      const rendered = await renderProcessedAudioBuffer(rawBuffer, effects, 44100);
      const mp3Blob = encodeAudioBufferToMp3Blob(rendered, 192);
      const safeTitle = activeClip.title.replace(/[^\u0600-\u06FFa-zA-Z0-9_-]+/g, "_");
      triggerMp3Download(mp3Blob, `${safeTitle}_studio.mp3`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "فشل تصدير ملف MP3.");
    } finally {
      setIsExporting(false);
    }
  };

  const handleUploadExternalAudio = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    try {
      const arrayBuf = await file.arrayBuffer();
      const ctx = getSharedAudioContext();
      const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
      // Convert decoded buffer to WAV base64 so it uses the unified studio pipeline
      const wavBase64 = audioBufferToWavBase64(decoded);
      const extClip: GeneratedAudioClip = {
        id: `ext-${Date.now()}`,
        title: file.name.replace(/\.[^.]+$/, ""),
        text: "ملف صوتي مرفوع للتعديل في الاستوديو",
        voiceId: "external",
        voiceNameAr: "ملف خارجي",
        dialect: "متنوع",
        createdAt: new Date().toLocaleTimeString("ar-EG", { hour: "2-digit", minute: "2-digit" }),
        durationSec: decoded.duration,
        rawWavBase64: wavBase64,
        effects: createDefaultEffects(),
      };
      onAddExternalClip(extClip);
    } catch {
      setErrorMsg("تعذر قراءة الملف الصوتي المرفوع. تأكد من أنه MP3 أو WAV صالح.");
    }
  };

  const applyPreset = (presetId: string) => {
    const preset = STUDIO_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    const next: StudioEffectsState = {
      ...effects,
      ...preset.effects,
      eq: {
        ...effects.eq,
        ...(preset.effects.eq || {}),
      },
      bypass: false,
    };
    commitEffects(next);
  };

  return (
    <section className="space-y-6">
      {/* Studio Console Header Banner */}
      <div className="relative rounded-xl overflow-hidden border border-white/10 bg-[#111622]">
        <img
          src="/src/assets/images/analog_eq_console_1796564056878.jpg"
          alt="وحدة معالجة الصوت والمؤثرات"
          referrerPolicy="no-referrer"
          className="w-full h-40 sm:h-48 object-cover opacity-55"
        />
        <div className="absolute inset-0 bg-gradient-to-l from-[#090C12] via-[#090C12]/80 to-[#090C12]/40 p-6 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1.5">
            <h2 className="text-2xl sm:text-3xl font-bold text-white">
              استوديو الهندسة والتعديل الصوتي
            </h2>
            <p className="text-sm text-slate-300 max-w-xl">
              عدّل الطبقة الصوتية، السرعة، معادل الترددات الخماسي (5-Band EQ)، الصدى المكاني، والقص بدقة قبل التصدير بصيغة MP3.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*"
              onChange={handleUploadExternalAudio}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-[#1A2233] text-slate-100 border border-white/15 hover:bg-[#232D42] transition-colors whitespace-nowrap shrink-0"
            >
              <Upload className="w-4 h-4 text-amber-400" />
              <span>رفع ملف صوتي للتعديل</span>
            </button>
          </div>
        </div>
      </div>

      {/* Clip Selector Strip if history has items */}
      {clipsHistory.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          <span className="text-xs font-semibold text-slate-400 whitespace-nowrap shrink-0">
            المقاطع المتاحة:
          </span>
          {clipsHistory.map((clip) => (
            <button
              key={clip.id}
              type="button"
              onClick={() => {
                stopPlayback();
                onSelectClip(clip);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                activeClip?.id === clip.id
                  ? "bg-amber-500 text-slate-950 border-amber-400 font-semibold"
                  : "bg-[#111622] text-slate-300 border-white/10 hover:border-white/25"
              }`}
            >
              {clip.title} · {clip.voiceNameAr}
            </button>
          ))}
        </div>
      )}

      {!activeClip || !rawBuffer ? (
        <div className="p-12 rounded-xl bg-[#111622] border border-white/10 text-center space-y-4">
          <Volume2 className="w-10 h-10 text-amber-400 mx-auto" />
          <div className="space-y-1">
            <h3 className="text-lg font-bold text-white">لا يوجد مقطع صوتي محمّل في الاستوديو بعد</h3>
            <p className="text-sm text-slate-400 max-w-md mx-auto">
              قم بتوليد صوت من محول النصوص أولاً أو ارفع ملفاً صوتياً (MP3 / WAV) من جهازك لتعديله وتصديره هنا.
            </p>
          </div>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors"
          >
            <Upload className="w-4 h-4" />
            <span>استيراد ملف صوتي من جهازك</span>
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Transport & Waveform Console */}
          <div className="p-5 sm:p-6 rounded-xl bg-[#111622] border border-white/10 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h3 className="text-lg font-bold text-white">{activeClip.title}</h3>
                <div className="flex items-center gap-2 text-xs text-slate-400 mt-0.5">
                  <span>{activeClip.voiceNameAr}</span>
                  <span>·</span>
                  <span>{activeClip.dialect}</span>
                  <span>·</span>
                  <span className="font-mono-nums text-amber-400">
                    {formatTime(playProgress * durationSec)} / {formatTime(durationSec)}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => handlePlayToggle()}
                  disabled={isRendering}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {isPlaying ? (
                    <>
                      <Square className="w-3.5 h-3.5 fill-slate-950" />
                      <span>إيقاف المعاينة</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-slate-950" />
                      <span>{isRendering ? "جاري المعالجة..." : "تشغيل المعدّل"}</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const next = { ...effects, bypass: !effects.bypass };
                    commitEffects(next);
                    if (isPlaying) stopPlayback();
                  }}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                    effects.bypass
                      ? "bg-sky-500/20 text-sky-300 border-sky-400/50"
                      : "bg-[#1A2233] text-slate-300 border-white/10 hover:text-white"
                  }`}
                >
                  {effects.bypass ? "وضع الأصلي (Bypass)" : "مقارنة بالأصلي"}
                </button>

                <button
                  type="button"
                  onClick={() => commitEffects(createDefaultEffects())}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg bg-[#1A2233] text-slate-300 border border-white/10 hover:text-white transition-colors whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>تصفير</span>
                </button>

                <button
                  type="button"
                  onClick={handleExportMp3}
                  disabled={isExporting}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-bold rounded-lg bg-emerald-500 text-slate-950 hover:bg-emerald-400 transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  <Download className="w-4 h-4" />
                  <span>{isExporting ? "جاري التصدير..." : "تحميل MP3 معدّل"}</span>
                </button>
              </div>
            </div>

            <WaveformVisualizer
              peaks={peaks}
              progress={playProgress}
              trimStart={effects.trimStartRatio}
              trimEnd={effects.trimEndRatio}
              analyser={analyserRef.current}
              isPlaying={isPlaying}
              height={140}
              onSeek={(ratio) => void handlePlayToggle(ratio)}
            />

            {/* Trim Range Controls */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-white/10">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 text-slate-300 font-medium">
                    <Scissors className="w-3.5 h-3.5 text-sky-400" />
                    بداية القص (Trim In)
                  </span>
                  <span className="font-mono-nums text-sky-400">
                    {Math.round(effects.trimStartRatio * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.85}
                  step={0.01}
                  value={effects.trimStartRatio}
                  onChange={(e) => {
                    const val = Math.min(Number(e.target.value), effects.trimEndRatio - 0.08);
                    commitEffects({ ...effects, trimStartRatio: Math.max(0, val) });
                  }}
                  className="w-full studio-slider"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="inline-flex items-center gap-1.5 text-slate-300 font-medium">
                    <Scissors className="w-3.5 h-3.5 text-sky-400" />
                    نهاية القص (Trim Out)
                  </span>
                  <span className="font-mono-nums text-sky-400">
                    {Math.round(effects.trimEndRatio * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.15}
                  max={1}
                  step={0.01}
                  value={effects.trimEndRatio}
                  onChange={(e) => {
                    const val = Math.max(Number(e.target.value), effects.trimStartRatio + 0.08);
                    commitEffects({ ...effects, trimEndRatio: Math.min(1, val) });
                  }}
                  className="w-full studio-slider"
                />
              </div>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
              {errorMsg}
            </div>
          )}

          {/* Presets Strip */}
          <div className="p-4 rounded-xl bg-[#111622] border border-white/10 space-y-3">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-400">
              <Sparkles className="w-4 h-4" />
              <span>قوالب الماسترينغ الجاهزة</span>
            </div>
            <div className="flex flex-wrap gap-2">
              {STUDIO_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset.id)}
                  title={preset.descriptionAr}
                  className="px-3 py-1.5 text-xs font-medium rounded-lg bg-[#1A2233] text-slate-200 border border-white/10 hover:border-amber-500/60 hover:text-amber-300 transition-colors whitespace-nowrap shrink-0"
                >
                  {preset.nameAr}
                </button>
              ))}
            </div>
          </div>

          {/* 3-Module DSP Rack */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {/* Module 1: Pitch, Speed & Gain */}
            <div className="p-5 rounded-xl bg-[#111622] border border-white/10 space-y-4">
              <div className="flex items-center gap-2 border-b border-white/10 pb-3">
                <Sliders className="w-4 h-4 text-amber-400" />
                <h4 className="text-sm font-bold text-white">الطبقة والسرعة ومستوى الصوت</h4>
              </div>

              <div className="space-y-4">
                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">تغيير الطبقة (Pitch Shift)</span>
                    <span className="font-mono-nums text-amber-400">
                      {effects.pitchSemitones > 0 ? `+${effects.pitchSemitones}` : effects.pitchSemitones} ST
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={0.5}
                    value={effects.pitchSemitones}
                    onChange={(e) =>
                      commitEffects({ ...effects, pitchSemitones: Number(e.target.value) })
                    }
                    className="w-full studio-slider"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">سرعة الإلقاء (Tempo)</span>
                    <span className="font-mono-nums text-amber-400">
                      {effects.playbackRate.toFixed(2)}x
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.6}
                    max={1.6}
                    step={0.02}
                    value={effects.playbackRate}
                    onChange={(e) =>
                      commitEffects({ ...effects, playbackRate: Number(e.target.value) })
                    }
                    className="w-full studio-slider"
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">تضخيم الإخراج (Master Gain)</span>
                    <span className="font-mono-nums text-amber-400">
                      {effects.masterGainDb > 0 ? `+${effects.masterGainDb}` : effects.masterGainDb} dB
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-12}
                    max={12}
                    step={0.5}
                    value={effects.masterGainDb}
                    onChange={(e) =>
                      commitEffects({ ...effects, masterGainDb: Number(e.target.value) })
                    }
                    className="w-full studio-slider"
                  />
                </div>

                <label className="flex items-center justify-between pt-2 border-t border-white/10 cursor-pointer">
                  <span className="text-xs text-slate-300">تطبيع الصوت الذكي (-1 dBFS)</span>
                  <input
                    type="checkbox"
                    checked={effects.normalize}
                    onChange={(e) =>
                      commitEffects({ ...effects, normalize: e.target.checked })
                    }
                    className="w-4 h-4 accent-amber-500 rounded"
                  />
                </label>
              </div>
            </div>

            {/* Module 2: 5-Band Parametric EQ */}
            <div className="p-5 rounded-xl bg-[#111622] border border-white/10 space-y-4">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <h4 className="text-sm font-bold text-white">معادل الترددات (5-Band EQ)</h4>
                <span className="text-xs font-mono-nums text-slate-400">dB</span>
              </div>

              <div className="space-y-3.5">
                {[
                  { key: "sub80" as const, label: "جهير عميق", freq: "80 Hz" },
                  { key: "lowMid250" as const, label: "دفء الصوت", freq: "250 Hz" },
                  { key: "presence1k" as const, label: "الحضور الوسطي", freq: "1.0 kHz" },
                  { key: "clarity3k5" as const, label: "وضوح المخارج", freq: "3.5 kHz" },
                  { key: "air10k" as const, label: "اللمعان والهواء", freq: "10 kHz" },
                ].map((band) => {
                  const val = effects.eq[band.key];
                  return (
                    <div key={band.key} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-300">
                          {band.label}{" "}
                          <span className="font-mono-nums text-slate-500">({band.freq})</span>
                        </span>
                        <span className="font-mono-nums text-amber-400">
                          {val > 0 ? `+${val}` : val} dB
                        </span>
                      </div>
                      <input
                        type="range"
                        min={-12}
                        max={12}
                        step={0.5}
                        value={val}
                        onChange={(e) =>
                          commitEffects({
                            ...effects,
                            eq: { ...effects.eq, [band.key]: Number(e.target.value) },
                          })
                        }
                        className="w-full studio-slider"
                      />
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Module 3: Space, Dynamics & Fades */}
            <div className="p-5 rounded-xl bg-[#111622] border border-white/10 space-y-4">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <h4 className="text-sm font-bold text-white">الصدى والديناميكس والتلاشي</h4>
              </div>

              <div className="space-y-3.5">
                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">نسبة الصدى المكاني (Reverb)</span>
                    <span className="font-mono-nums text-amber-400">
                      {Math.round(effects.reverbMix * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={0.85}
                    step={0.01}
                    value={effects.reverbMix}
                    onChange={(e) =>
                      commitEffects({ ...effects, reverbMix: Number(e.target.value) })
                    }
                    className="w-full studio-slider"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">اتساع القاعة (Decay)</span>
                    <span className="font-mono-nums text-amber-400">
                      {effects.reverbSize.toFixed(1)} s
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0.4}
                    max={3.5}
                    step={0.1}
                    value={effects.reverbSize}
                    onChange={(e) =>
                      commitEffects({ ...effects, reverbSize: Number(e.target.value) })
                    }
                    className="w-full studio-slider"
                  />
                </div>

                <div className="space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-300">الضاغط الصوتي (Compressor)</span>
                    <span className="font-mono-nums text-amber-400">
                      {Math.round(effects.compressorAmount * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={effects.compressorAmount}
                    onChange={(e) =>
                      commitEffects({ ...effects, compressorAmount: Number(e.target.value) })
                    }
                    className="w-full studio-slider"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-300">تلاشي البداية</span>
                      <span className="font-mono-nums text-amber-400">
                        {effects.fadeInSec.toFixed(2)}s
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={2}
                      step={0.05}
                      value={effects.fadeInSec}
                      onChange={(e) =>
                        commitEffects({ ...effects, fadeInSec: Number(e.target.value) })
                      }
                      className="w-full studio-slider"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-300">تلاشي النهاية</span>
                      <span className="font-mono-nums text-amber-400">
                        {effects.fadeOutSec.toFixed(2)}s
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={2}
                      step={0.05}
                      value={effects.fadeOutSec}
                      onChange={(e) =>
                        commitEffects({ ...effects, fadeOutSec: Number(e.target.value) })
                      }
                      className="w-full studio-slider"
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};

function audioBufferToWavBase64(buffer: AudioBuffer): string {
  const numChannels = 1;
  const sampleRate = buffer.sampleRate;
  const samples = buffer.getChannelData(0);
  const dataLength = samples.length * 2;
  const wavBuffer = new ArrayBuffer(44 + dataLength);
  const view = new DataView(wavBuffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataLength, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * numChannels * 2, true);
  view.setUint16(32, numChannels * 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, "data");
  view.setUint32(40, dataLength, true);

  let offset = 44;
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    offset += 2;
  }

  return uint8ArrayToBase64(new Uint8Array(wavBuffer));
}
