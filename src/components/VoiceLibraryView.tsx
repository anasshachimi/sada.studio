import React, { useMemo, useState } from "react";
import { Play, Square, Check, Search, Volume2, Trash2 } from "lucide-react";
import { ArabicVoiceProfile, VoiceCategory } from "../types/voice";
import { DIALECT_OPTIONS, VOICE_CATEGORY_LABELS } from "../data/arabicVoices";

interface VoiceLibraryViewProps {
  voices: ArabicVoiceProfile[];
  selectedVoiceId: string;
  previewingVoiceId: string | null;
  loadingPreviewId: string | null;
  onSelectVoice: (voice: ArabicVoiceProfile) => void;
  onPreviewVoice: (voice: ArabicVoiceProfile) => void;
  onDeleteClonedVoice?: (voiceId: string) => void;
  onGoToStudio: (voice: ArabicVoiceProfile) => void;
}

const CATEGORY_ORDER: Array<VoiceCategory | "all"> = [
  "all",
  "children",
  "youth",
  "elderly",
  "male",
  "female",
  "cloned",
];

function VoiceSignatureSvg({ seed, isActive }: { seed: number; isActive: boolean }) {
  const bars = useMemo(() => {
    return Array.from({ length: 9 }, (_, i) => {
      const h = 6 + ((seed * (i + 3) * 17) % 18);
      return h;
    });
  }, [seed]);

  return (
    <svg
      width="36"
      height="28"
      viewBox="0 0 36 28"
      className="shrink-0"
      aria-hidden="true"
    >
      {bars.map((barH, idx) => (
        <rect
          key={idx}
          x={idx * 4}
          y={(28 - barH) / 2}
          width="2.5"
          height={barH}
          rx="1.25"
          fill={isActive ? "#F59E0B" : "#475569"}
        />
      ))}
    </svg>
  );
}

export const VoiceLibraryView: React.FC<VoiceLibraryViewProps> = ({
  voices,
  selectedVoiceId,
  previewingVoiceId,
  loadingPreviewId,
  onSelectVoice,
  onPreviewVoice,
  onDeleteClonedVoice,
  onGoToStudio,
}) => {
  const [categoryFilter, setCategoryFilter] = useState<VoiceCategory | "all">("all");
  const [dialectFilter, setDialectFilter] = useState<string>("الكل");
  const [searchQuery, setSearchQuery] = useState<string>("");

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: voices.length };
    for (const v of voices) {
      counts[v.category] = (counts[v.category] || 0) + 1;
    }
    return counts;
  }, [voices]);

  const filteredVoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return voices.filter((v) => {
      if (categoryFilter !== "all" && v.category !== categoryFilter) return false;
      if (dialectFilter !== "الكل" && v.dialect !== dialectFilter) return false;
      if (q) {
        const hay = `${v.nameAr} ${v.roleTitle} ${v.dialect} ${v.descriptionAr}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [voices, categoryFilter, dialectFilter, searchQuery]);

  return (
    <section className="space-y-6">
      {/* Header & Filter Bar */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-white/10 pb-6">
        <div className="space-y-1.5">
          <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-100">
            مكتبة الأصوات العربية ({voices.length} صوتاً)
          </h2>
          <p className="text-sm text-slate-400 max-w-2xl">
            اختر من بين أكثر من 36 صوتاً عربياً متميزاً تشمل الأطفال، الشباب، كبار السن، الذكور، النساء، بالإضافة إلى أصواتك المستنسخة.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative min-w-[220px]">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ابحث بالاسم أو الدور أو اللهجة..."
              className="w-full pr-9 pl-3 py-2 text-sm bg-[#111622] border border-white/10 rounded-lg text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-500/60"
            />
          </div>

          <select
            value={dialectFilter}
            onChange={(e) => setDialectFilter(e.target.value)}
            aria-label="تصفية حسب اللهجة"
            className="px-3 py-2 text-sm bg-[#111622] border border-white/10 rounded-lg text-slate-200 focus:outline-none focus:border-amber-500/60"
          >
            {DIALECT_OPTIONS.map((d) => (
              <option key={d} value={d}>
                اللهجة: {d}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Category Segmented Controls */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        <div className="inline-flex items-center gap-1 p-1 bg-[#111622] border border-white/10 rounded-lg">
          {CATEGORY_ORDER.map((cat) => {
            const count = categoryCounts[cat] || 0;
            const active = categoryFilter === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? "bg-amber-500 text-slate-950"
                    : "text-slate-300 hover:text-white hover:bg-white/5"
                }`}
              >
                {VOICE_CATEGORY_LABELS[cat]}{" "}
                <span className={`font-mono-nums ${active ? "text-slate-900" : "text-slate-500"}`}>
                  ({count})
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Voices Grid */}
      {filteredVoices.length === 0 ? (
        <div className="py-16 text-center border border-white/10 rounded-xl bg-[#111622]">
          <Volume2 className="w-8 h-8 text-slate-500 mx-auto mb-3" />
          <p className="text-slate-200 font-semibold">لا توجد أصوات مطابقة لخيارات البحث الحالية</p>
          <button
            type="button"
            onClick={() => {
              setCategoryFilter("all");
              setDialectFilter("الكل");
              setSearchQuery("");
            }}
            className="mt-4 px-4 py-2 text-xs font-semibold bg-amber-500 text-slate-950 rounded-lg hover:bg-amber-400 transition-colors"
          >
            إعادة ضبط التصفية
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredVoices.map((voice) => {
            const isSelected = voice.id === selectedVoiceId;
            const isPreviewing = previewingVoiceId === voice.id;
            const isLoading = loadingPreviewId === voice.id;

            return (
              <article
                key={voice.id}
                className={`flex flex-col justify-between p-5 rounded-xl border transition-colors ${
                  isSelected
                    ? "bg-[#151C2B] border-amber-500/70"
                    : "bg-[#111622] border-white/10 hover:border-white/20"
                }`}
              >
                <div className="space-y-3">
                  {/* Top Title & Acoustic Crest (No badge sandwiches) */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-slate-100 truncate">
                        {voice.nameAr}
                      </h3>
                      <p className="text-xs text-slate-400 mt-0.5 truncate">
                        {voice.roleTitle}
                      </p>
                    </div>
                    <VoiceSignatureSvg seed={voice.waveformSeed} isActive={isSelected || isPreviewing} />
                  </div>

                  {/* Unboxed Metadata with typographic separators */}
                  <div className="flex flex-wrap items-center gap-1.5 text-xs text-amber-400/90 font-medium">
                    <span>{VOICE_CATEGORY_LABELS[voice.category]}</span>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <span className="text-slate-300">{voice.ageLabel}</span>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <span className="text-slate-300">{voice.dialect}</span>
                    <span aria-hidden="true" className="text-slate-600">·</span>
                    <span className="text-slate-400">{voice.gender === "male" ? "ذكر" : "أنثى"}</span>
                  </div>

                  <p className="text-sm text-slate-300 leading-relaxed line-clamp-2">
                    {voice.descriptionAr}
                  </p>
                </div>

                {/* Actions */}
                <div className="flex items-center justify-between gap-2 pt-4 mt-4 border-t border-white/10">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onPreviewVoice(voice)}
                      disabled={isLoading}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[#1A2233] text-slate-200 hover:bg-[#232D42] transition-colors disabled:opacity-50 whitespace-nowrap shrink-0"
                    >
                      {isLoading ? (
                        <span>جاري التحميل...</span>
                      ) : isPreviewing ? (
                        <>
                          <Square className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                          <span>إيقاف</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                          <span>استماع</span>
                        </>
                      )}
                    </button>

                    {voice.isCloned && onDeleteClonedVoice && (
                      <button
                        type="button"
                        onClick={() => onDeleteClonedVoice(voice.id)}
                        title="حذف الصوت المستنسخ"
                        className="p-2 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      onSelectVoice(voice);
                      onGoToStudio(voice);
                    }}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                      isSelected
                        ? "bg-amber-500 text-slate-950"
                        : "bg-white/10 text-slate-100 hover:bg-amber-500 hover:text-slate-950"
                    }`}
                  >
                    {isSelected && <Check className="w-3.5 h-3.5" />}
                    <span>{isSelected ? "مختار حالياً" : "استخدام الصوت"}</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
