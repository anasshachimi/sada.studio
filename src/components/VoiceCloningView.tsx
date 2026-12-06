import React, { useEffect, useRef, useState } from "react";
import { Mic, Square, Upload, Sparkles, Play, CheckCircle2, RotateCcw } from "lucide-react";
import { ArabicVoiceProfile } from "../types/voice";
import { analyzeReferenceAudioSample } from "../utils/audioEngine";
import { WaveformVisualizer } from "./WaveformVisualizer";

interface VoiceCloningViewProps {
  onSaveClonedVoice: (voice: ArabicVoiceProfile) => void;
  onUseClonedVoiceInTts: (voice: ArabicVoiceProfile) => void;
}

const CLONE_SAMPLE_PROMPTS = [
  "مرحباً، أنا أسجل هذه العينة الصوتية لاستنساخ بصمتي الصوتية بدقة عالية في استوديو صدى.",
  "في كل صباح جديد تبدأ حكاية ملهمة، والصوت الصادق هو الجسر الذي يربط القلوب بالكلمات.",
];

export const VoiceCloningView: React.FC<VoiceCloningViewProps> = ({
  onSaveClonedVoice,
  onUseClonedVoiceInTts,
}) => {
  const [customName, setCustomName] = useState("");
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [sampleBlob, setSampleBlob] = useState<Blob | null>(null);
  const [sampleUrl, setSampleUrl] = useState<string | null>(null);
  const [samplePeaks, setSamplePeaks] = useState<number[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [clonedResult, setClonedResult] = useState<ArabicVoiceProfile | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const timerRef = useRef<number | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const analyserRef = useRef<AnalyserNode | null>(null);
  const micCtxRef = useRef<AudioContext | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const audioPreviewRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
      streamRef.current?.getTracks().forEach((t) => t.stop());
      if (sampleUrl) URL.revokeObjectURL(sampleUrl);
    };
  }, [sampleUrl]);

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    streamRef.current?.getTracks().forEach((t) => t.stop());
    setIsRecording(false);
  };

  const handleStartRecording = async () => {
    setErrorMsg(null);
    setClonedResult(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const micCtx = new AudioContext();
      micCtxRef.current = micCtx;
      const source = micCtx.createMediaStreamSource(stream);
      const analyser = micCtx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      analyserRef.current = analyser;

      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      chunksRef.current = [];

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        const blob = new Blob(chunksRef.current, { type: recorder.mimeType || "audio/webm" });
        await loadSampleBlob(blob);
        void micCtx.close();
        analyserRef.current = null;
      };

      recorder.start();
      setIsRecording(true);
      setRecordSeconds(0);
      timerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => {
          if (s >= 29) {
            stopRecording();
            return 30;
          }
          return s + 1;
        });
      }, 1000);
    } catch {
      setErrorMsg("تعذر الوصول إلى الميكروفون. يمكنك رفع ملف صوتي جاهز بدلاً من ذلك.");
    }
  };

  const loadSampleBlob = async (blob: Blob) => {
    if (sampleUrl) URL.revokeObjectURL(sampleUrl);
    const url = URL.createObjectURL(blob);
    setSampleBlob(blob);
    setSampleUrl(url);
    try {
      const analysis = await analyzeReferenceAudioSample(blob);
      setSamplePeaks(analysis.peaks);
    } catch {
      setSamplePeaks([]);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setClonedResult(null);
    if (!customName.trim()) {
      setCustomName(file.name.replace(/\.[^.]+$/, ""));
    }
    await loadSampleBlob(file);
  };

  const handleAnalyzeAndClone = async () => {
    if (!sampleBlob) {
      setErrorMsg("يرجى تسجيل عينة صوتية أو رفع ملف صوتي أولاً.");
      return;
    }

    setIsAnalyzing(true);
    setErrorMsg(null);

    try {
      const acoustic = await analyzeReferenceAudioSample(sampleBlob);
      const res = await fetch("/api/voice-clone/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          audioBase64: acoustic.base64,
          mimeType: acoustic.mimeType,
          customName: customName.trim(),
          acousticMetrics: {
            f0Hz: acoustic.f0Hz,
            centroidHz: acoustic.centroidHz,
          },
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || "تعذر تحليل البصمة الصوتية.");
      }

      const p = data.profile;
      const newVoice: ArabicVoiceProfile = {
        id: `cloned-${Date.now()}`,
        nameAr: p.nameAr,
        category: "cloned",
        gender: p.gender,
        ageLabel:
          p.ageGroup === "child"
            ? "طفل"
            : p.ageGroup === "youth"
              ? "شاب"
              : p.ageGroup === "elderly"
                ? "كبير سن"
                : "ناضج",
        dialect: p.dialectAr,
        roleTitle: "بصمة صوتية مستنسخة",
        descriptionAr: p.timbreDescriptionAr,
        baseVoice: p.baseVoice,
        useVoiceDesign: true,
        stylePrompt: p.stylePrompt,
        sampleText:
          p.transcript && p.transcript.length > 10
            ? p.transcript
            : "مرحباً بكم، هذا اختبار للصوت المستنسخ الجديد في استوديو صدى.",
        defaultPitchSemitones: p.pitchSemitones || 0,
        defaultEq: {
          sub80: p.eqOffsets?.low || 0,
          lowMid250: 0,
          presence1k: p.eqOffsets?.mid || 0,
          clarity3k5: p.eqOffsets?.high || 0,
          air10k: 0,
        },
        waveformSeed: Math.floor(Math.random() * 90) + 10,
        isCloned: true,
        clonedMetadata: {
          f0Hz: p.f0Hz,
          centroidHz: p.centroidHz,
          transcript: p.transcript,
          createdAt: new Date().toLocaleDateString("ar-EG"),
        },
      };

      onSaveClonedVoice(newVoice);
      setClonedResult(newVoice);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "حدث خطأ غير متوقع أثناء استنساخ الصوت.");
    } finally {
      setIsAnalyzing(false);
    }
  };

  return (
    <section className="space-y-6">
      {/* Banner Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left / Right Recording & Upload Console */}
        <div className="lg:col-span-7 p-6 rounded-xl bg-[#111622] border border-white/10 flex flex-col justify-between space-y-6">
          <div className="space-y-2">
            <h2 className="text-2xl font-bold text-slate-100">مختبر استنساخ الصوت</h2>
            <p className="text-sm text-slate-400">
              سجّل 5 إلى 20 ثانية بصوتك أو ارفع عينة صوتية، ليقوم المختبر بتحليل التردد الأساسي (F0) واللهجة والطابع الصوتي وبناء نموذج صوتي قابل للاستخدام الفوري.
            </p>
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                اسم الصوت المستنسخ
              </label>
              <input
                type="text"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="مثال: صوتي الإذاعي، صوت الراوي أحمد..."
                className="w-full px-3.5 py-2.5 text-sm bg-[#090C12] border border-white/10 rounded-lg text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-amber-500/70"
              />
            </div>

            {/* Suggested Arabic Script to read */}
            <div className="p-3.5 rounded-lg bg-[#090C12] border border-white/10 space-y-1.5">
              <span className="text-xs font-medium text-amber-400">
                نص مقترح للقراءة أثناء التسجيل:
              </span>
              <p className="text-sm text-slate-200 leading-relaxed">
                «{CLONE_SAMPLE_PROMPTS[0]}»
              </p>
            </div>

            {/* Live Waveform */}
            <WaveformVisualizer
              peaks={samplePeaks}
              analyser={analyserRef.current}
              isPlaying={isRecording}
              height={110}
            />

            {/* Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5">
                {!isRecording ? (
                  <button
                    type="button"
                    onClick={handleStartRecording}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-rose-600 hover:bg-rose-500 text-white transition-colors whitespace-nowrap shrink-0"
                  >
                    <Mic className="w-4 h-4" />
                    <span>بدء التسجيل</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={stopRecording}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0"
                  >
                    <Square className="w-4 h-4 fill-slate-950" />
                    <span>إيقاف ({recordSeconds} ث)</span>
                  </button>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/*"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-[#1A2233] text-slate-200 hover:bg-[#232D42] border border-white/10 transition-colors whitespace-nowrap shrink-0"
                >
                  <Upload className="w-4 h-4 text-amber-400" />
                  <span>رفع ملف صوتي</span>
                </button>
              </div>

              {sampleUrl && (
                <div className="flex items-center gap-2">
                  <audio ref={audioPreviewRef} src={sampleUrl} controls className="h-9 max-w-[210px]" />
                  <button
                    type="button"
                    onClick={() => {
                      setSampleBlob(null);
                      setSampleUrl(null);
                      setSamplePeaks([]);
                      setClonedResult(null);
                    }}
                    title="إعادة تعيين العينة"
                    className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </div>
              )}
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
              {errorMsg}
            </div>
          )}

          <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-4">
            <span className="text-xs text-slate-400">
              يُفضّل أن تكون العينة خالية من الضجيج الخلفي لنتائج أكثر تطابقاً.
            </span>
            <button
              type="button"
              onClick={handleAnalyzeAndClone}
              disabled={!sampleBlob || isAnalyzing || isRecording}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-bold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors disabled:opacity-45 whitespace-nowrap shrink-0"
            >
              <Sparkles className="w-4 h-4" />
              <span>{isAnalyzing ? "جاري استخلاص البصمة..." : "استنساخ الصوت الآن"}</span>
            </button>
          </div>
        </div>

        {/* Studio Visual + Cloned Result Card */}
        <div className="lg:col-span-5 flex flex-col gap-4">
          <div className="relative rounded-xl overflow-hidden border border-white/10 bg-[#111622] flex-1 min-h-[260px]">
            <img
              src="/src/assets/images/cloning_mic_studio_1796564055593.jpg"
              alt="ميكروفون احترافي في استوديو استنساخ الأصوات"
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#090C12] via-[#090C12]/45 to-transparent flex flex-col justify-end p-5">
              <p className="text-xs font-medium text-amber-400 mb-1">
                غرفة التقاط البصمة الصوتية
              </p>
              <p className="text-base font-bold text-white">
                تحليل التردد الأساسي واللكنة العربية وتوليف النبرة المطابقة
              </p>
            </div>
          </div>

          {clonedResult && (
            <div className="p-5 rounded-xl bg-[#151C2B] border border-amber-500/60 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold mb-1">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>تم إنشاء الصوت المستنسخ بنجاح</span>
                  </div>
                  <h3 className="text-lg font-bold text-white">{clonedResult.nameAr}</h3>
                </div>
                <span className="text-xs font-mono-nums text-amber-400">
                  {clonedResult.clonedMetadata?.f0Hz} Hz
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-300">
                <span>{clonedResult.dialect}</span>
                <span className="text-slate-600">·</span>
                <span>{clonedResult.ageLabel}</span>
                <span className="text-slate-600">·</span>
                <span>{clonedResult.gender === "male" ? "ذكر" : "أنثى"}</span>
              </div>

              <p className="text-xs text-slate-300 leading-relaxed">
                {clonedResult.descriptionAr}
              </p>

              {clonedResult.clonedMetadata?.transcript && (
                <p className="text-xs text-slate-400 bg-[#090C12] p-2.5 rounded-lg border border-white/10">
                  النص المُفرّغ: «{clonedResult.clonedMetadata.transcript}»
                </p>
              )}

              <button
                type="button"
                onClick={() => onUseClonedVoiceInTts(clonedResult)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-bold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors"
              >
                <Play className="w-4 h-4 fill-slate-950" />
                <span>تجربة وتحويل النص بهذا الصوت</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
