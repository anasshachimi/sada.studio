import React, { useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Play,
  Square,
  Download,
  Mic,
  Sliders,
  Volume2,
  Globe,
  Copy,
  Check,
} from "lucide-react";
import { ArabicVoiceProfile } from "../types/voice";
import { VOICE_CATEGORY_LABELS } from "../data/arabicVoices";

interface HomeWebsiteViewProps {
  siteUrl: string;
  voices: ArabicVoiceProfile[];
  previewingVoiceId: string | null;
  loadingPreviewId: string | null;
  onPreviewVoice: (voice: ArabicVoiceProfile) => void;
  onNavigateTab: (tab: "tts" | "voices" | "clone" | "studio", voice?: ArabicVoiceProfile) => void;
}

export const HomeWebsiteView: React.FC<HomeWebsiteViewProps> = ({
  siteUrl,
  voices,
  previewingVoiceId,
  loadingPreviewId,
  onPreviewVoice,
  onNavigateTab,
}) => {
  const [copiedUrl, setCopiedUrl] = useState(false);

  const handleCopySiteUrl = async () => {
    try {
      await navigator.clipboard.writeText(siteUrl);
      setCopiedUrl(true);
      setTimeout(() => setCopiedUrl(false), 2200);
    } catch {
      // clipboard unavailable
    }
  };
  // Featured showcase voices across all 5 categories
  const featuredVoices = [
    voices.find((v) => v.category === "children") || voices[0],
    voices.find((v) => v.category === "youth") || voices[6],
    voices.find((v) => v.category === "elderly") || voices[16],
    voices.find((v) => v.category === "male") || voices[22],
    voices.find((v) => v.category === "female") || voices[29],
  ].filter(Boolean);

  // Contact / Studio inquiry form state with validation
  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [projectType, setProjectType] = useState("إنتاج بودكاست وكتب صوتية");
  const [contactMessage, setContactMessage] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [formSubmitted, setFormSubmitted] = useState(false);

  const handleContactSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    if (!contactName.trim()) {
      setFormError("يرجى إدخال الاسم الكامل.");
      return;
    }
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailPattern.test(contactEmail.trim())) {
      setFormError("يرجى إدخال بريد إلكتروني صحيح.");
      return;
    }
    if (contactMessage.trim().length < 10) {
      setFormError("يرجى كتابة تفاصيل قصيرة لا تقل عن 10 أحرف.");
      return;
    }

    setFormSubmitted(true);
    setContactName("");
    setContactEmail("");
    setContactMessage("");
  };

  return (
    <div className="space-y-16 pb-8">
      {/* 1. Hero Section */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch pt-2">
        <div className="lg:col-span-6 flex flex-col justify-between space-y-8 py-2">
          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-amber-400">
              <Globe className="w-3.5 h-3.5 shrink-0" />
              <span className="text-slate-300">الرابط الخاص بالموقع:</span>
              <a
                href={siteUrl}
                dir="ltr"
                className="font-mono-nums text-amber-400 hover:underline truncate max-w-[260px] sm:max-w-[340px]"
                title={siteUrl}
              >
                {siteUrl}
              </a>
              <button
                type="button"
                onClick={() => void handleCopySiteUrl()}
                className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#111622] border border-white/10 text-slate-200 hover:border-amber-500/50 transition-colors cursor-pointer shrink-0"
              >
                {copiedUrl ? (
                  <>
                    <Check className="w-3 h-3 text-emerald-400" />
                    <span className="text-emerald-400">تم النسخ</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3 text-amber-400" />
                    <span>نسخ</span>
                  </>
                )}
              </button>
            </div>

            <h1
              style={{ fontSize: "clamp(2.15rem, 3.8vw, 3.5rem)" }}
              className="font-extrabold text-white leading-[1.18] tracking-tight"
            >
              حوّل نصوصك العربية إلى صوت بشري نقي بصيغة MP3
            </h1>

            <p className="text-base text-slate-300 leading-relaxed max-w-xl">
              منصة صدى تمنحك أكثر من {voices.length} صوتاً عربياً متنوعاً من الأطفال والشباب وكبار السن والذكور والنساء، مع مختبر متكامل لاستنساخ الصوت واستوديو هندسة صوتية للتعديل والتصدير الفوري.
            </p>
          </div>

          <div className="space-y-5">
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigateTab("tts")}
                className="inline-flex items-center gap-2 px-6 py-3.5 text-sm font-bold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>ابدأ تحويل النص الآن</span>
                <ArrowLeft className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => onNavigateTab("voices")}
                className="inline-flex items-center gap-2 px-5 py-3.5 text-sm font-semibold rounded-lg bg-[#111622] text-slate-100 border border-white/15 hover:border-amber-500/50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>تصفح {voices.length} صوتاً عربياً</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
              <span>تصدير MP3 فوري</span>
              <span aria-hidden="true">·</span>
              <span>استنساخ البصمة الصوتية</span>
              <span aria-hidden="true">·</span>
              <span>استوديو EQ وصدى مدمج</span>
            </div>
          </div>
        </div>

        <div className="lg:col-span-6 relative rounded-xl overflow-hidden border border-white/10 bg-[#111622] min-h-[320px]">
          <img
            src="/src/assets/images/studio_hero_backdrop_1796564055488.jpg"
            alt="غرفة التحكم والماسترينغ الصوتي في منصة صدى"
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#090C12] via-[#090C12]/35 to-transparent flex flex-col justify-end p-6">
            <p className="text-xs text-amber-400 font-semibold mb-1">
              استوديو صدى المتكامل · منصة حصرية لتوليد وتعديل الصوت
            </p>
            <p className="text-base font-bold text-white">
              من كتابة النص العربي حتى تحميل ملف MP3 النهائي في مكان واحد
            </p>
          </div>
        </div>
      </section>

      {/* 2. Quantitative Proof Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4 border-y border-white/10 py-8">
        <div className="space-y-1">
          <div className="text-3xl font-extrabold text-amber-400 font-mono-nums">
            +{voices.length}
          </div>
          <div className="text-sm font-semibold text-white">صوت عربي متنوع</div>
          <p className="text-xs text-slate-400">أطفال وشباب وكبار سن وذكور ونساء</p>
        </div>
        <div className="space-y-1">
          <div className="text-3xl font-extrabold text-white font-mono-nums">192 kbps</div>
          <div className="text-sm font-semibold text-white">جودة تصدير MP3</div>
          <p className="text-xs text-slate-400">ترميز حقيقي جاهز للنشر والمونتاج</p>
        </div>
        <div className="space-y-1">
          <div className="text-3xl font-extrabold text-white font-mono-nums">44.1 kHz</div>
          <div className="text-sm font-semibold text-white">معالجة استوديو رقمية</div>
          <p className="text-xs text-slate-400">معادل خماسي EQ وصدى وضاغط صوتي</p>
        </div>
        <div className="space-y-1">
          <div className="text-3xl font-extrabold text-white font-mono-nums">5</div>
          <div className="text-sm font-semibold text-white">لهجات عربية رئيسية</div>
          <p className="text-xs text-slate-400">الفصحى والمصري والخليجي والشامي والمغربي</p>
        </div>
      </section>

      {/* 3. Core Capabilities (Asymmetric Bento Grid with Editorial Numbering) */}
      <section className="space-y-6">
        <div className="space-y-1.5">
          <h2 className="text-2xl sm:text-3xl font-bold text-white">
            قدرات المنصة الأساسية
          </h2>
          <p className="text-sm text-slate-400 max-w-2xl">
            أربع منظومات مترابطة صُممت خصيصاً لصناع المحتوى العربي والبودكاست والدبلجة والإعلانات.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          {/* Card 01 (Wide span) */}
          <div className="lg:col-span-2 p-6 rounded-xl bg-[#111622] border border-white/10 flex flex-col justify-between space-y-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-amber-400 font-mono-nums">
                  01. التوليف الصوتي العصبي
                </span>
                <Download className="w-4 h-4 text-amber-400" />
              </div>
              <h3 className="text-xl font-bold text-white">
                تحويل النص إلى صوت MP3 أو حوار بودكاست ثنائي
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed max-w-2xl">
                اكتب نصك مع التشكيل أو اختر وضع الحوار الثنائي بين متحدثين، وحدد النبرة العاطفية وسرعة الإلقاء، ثم عاين الموجة الصوتية وحمّل الملف مباشرة بصيغة MP3.
              </p>
            </div>
            <div className="pt-4 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-slate-400">
                يدعم النصوص الطويلة والقوالب الجاهزة للإعلانات والقصص والوثائقيات
              </span>
              <button
                type="button"
                onClick={() => onNavigateTab("tts")}
                className="px-4 py-2 text-xs font-bold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                فتح محول النصوص
              </button>
            </div>
          </div>

          {/* Card 02 */}
          <div className="p-6 rounded-xl bg-[#111622] border border-white/10 flex flex-col justify-between space-y-6">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-amber-400 font-mono-nums">
                  02. تنوع الأعمار واللكنات
                </span>
                <Volume2 className="w-4 h-4 text-amber-400" />
              </div>
              <h3 className="text-xl font-bold text-white">
                مكتبة تضم {voices.length} صوتاً عربياً
              </h3>
              <p className="text-sm text-slate-300 leading-relaxed">
                أصوات أطفال مرحة، شباب عصريون، كبار سن حكماء، مذيعات ومذيعون بالفصحى واللهجات العربية مع معاينة حية قبل الاختيار.
              </p>
            </div>
            <div className="pt-4 border-t border-white/10">
              <button
                type="button"
                onClick={() => onNavigateTab("voices")}
                className="w-full px-4 py-2 text-xs font-semibold rounded-lg bg-[#1A2233] text-slate-100 hover:bg-[#232D42] border border-white/10 transition-colors cursor-pointer"
              >
                استعراض مكتبة الأصوات
              </button>
            </div>
          </div>

          {/* Card 03 (Cloning with photo) */}
          <div className="rounded-xl bg-[#111622] border border-white/10 overflow-hidden flex flex-col justify-between">
            <img
              src="/src/assets/images/cloning_mic_studio_1796564055593.jpg"
              alt="ميكروفون مختبر استنساخ الصوت"
              referrerPolicy="no-referrer"
              className="w-full h-44 object-cover"
            />
            <div className="p-6 flex-1 flex flex-col justify-between space-y-5">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-amber-400 font-mono-nums">
                    03. مختبر البصمة الصوتية
                  </span>
                  <Mic className="w-4 h-4 text-amber-400" />
                </div>
                <h3 className="text-xl font-bold text-white">استنساخ الصوت من عينة قصيرة</h3>
                <p className="text-sm text-slate-300 leading-relaxed">
                  سجّل بصوتك أو ارفع ملفاً صوتياً ليقوم النظام بقياس التردد الأساسي وتحليل الطابع واللكنة وإنشاء نسخة صوتية خاصة بك.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab("clone")}
                className="w-full px-4 py-2 text-xs font-semibold rounded-lg bg-[#1A2233] text-slate-100 hover:bg-[#232D42] border border-white/10 transition-colors cursor-pointer"
              >
                الدخول إلى مختبر الاستنساخ
              </button>
            </div>
          </div>

          {/* Card 04 (Studio with photo, spans 2 cols) */}
          <div className="lg:col-span-2 rounded-xl bg-[#111622] border border-white/10 overflow-hidden grid grid-cols-1 md:grid-cols-2 items-stretch">
            <img
              src="/src/assets/images/analog_eq_console_1796564056878.jpg"
              alt="مفاتيح المعادل الصوتي في استوديو صدى"
              referrerPolicy="no-referrer"
              className="w-full h-full min-h-[220px] object-cover"
            />
            <div className="p-6 flex flex-col justify-between space-y-5">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-amber-400 font-mono-nums">
                    04. الهندسة والماسترينغ
                  </span>
                  <Sliders className="w-4 h-4 text-amber-400" />
                </div>
                <h3 className="text-xl font-bold text-white">
                  استوديو متكامل لتعديل الأصوات قبل التحميل
                </h3>
                <p className="text-sm text-slate-300 leading-relaxed">
                  تحكم في الطبقة الصوتية (Pitch) والسرعة دون تشويه، واضبط معادل الترددات الخماسي والصدى المكاني والضاغط والقص الدقيق مع مقارنة فورية بالصوت الأصلي.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigateTab("studio")}
                className="px-4 py-2.5 text-xs font-bold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer self-start"
              >
                فتح استوديو التعديل الصوتي
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Interactive Live Audition Showcase across all 5 Demographics */}
      <section className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1">
            <h2 className="text-2xl font-bold text-white">نماذج حية من مكتبة صدى</h2>
            <p className="text-sm text-slate-400">
              استمع مباشرة إلى عينة من كل فئة عمرية أو انتقل لاستخدام الصوت فوراً.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab("voices")}
            className="text-xs font-semibold text-amber-400 hover:text-amber-300 transition-colors self-start sm:self-auto cursor-pointer"
          >
            عرض جميع الأصوات ({voices.length})
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-5 gap-4">
          {featuredVoices.map((voice) => {
            const isPreviewing = previewingVoiceId === voice.id;
            const isLoading = loadingPreviewId === voice.id;
            return (
              <div
                key={voice.id}
                className="p-4 rounded-xl bg-[#111622] border border-white/10 flex flex-col justify-between space-y-4"
              >
                <div className="space-y-1.5">
                  <div className="text-xs text-amber-400 font-medium">
                    {VOICE_CATEGORY_LABELS[voice.category]} · {voice.ageLabel}
                  </div>
                  <h3 className="text-base font-bold text-white">{voice.nameAr}</h3>
                  <p className="text-xs text-slate-400">{voice.roleTitle} · {voice.dialect}</p>
                </div>

                <div className="flex items-center gap-2 pt-2 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => onPreviewVoice(voice)}
                    disabled={isLoading}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-2.5 py-2 text-xs font-semibold rounded-lg bg-[#1A2233] text-slate-100 hover:bg-[#232D42] transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    {isLoading ? (
                      <span>تحميل...</span>
                    ) : isPreviewing ? (
                      <>
                        <Square className="w-3 h-3 text-amber-400 fill-amber-400" />
                        <span>إيقاف</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3 h-3 text-amber-400 fill-amber-400" />
                        <span>استماع</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigateTab("tts", voice)}
                    className="px-2.5 py-2 text-xs font-bold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer"
                  >
                    تجربة
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 5. Contact & Enterprise Studio Request Form */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 p-6 sm:p-8 rounded-xl bg-[#111622] border border-white/10">
        <div className="lg:col-span-5 space-y-4">
          <h2 className="text-2xl font-bold text-white">تواصل مع فريق صدى</h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            هل تحتاج إلى حزم أصوات مخصصة لشركتك، أو دمج واجهة التحويل الصوتي في منصتك، أو استوديو دبلجة متكامل؟ أرسل طلبك وسيتواصل معك فريقنا.
          </p>
          <div className="pt-2 space-y-2 text-xs text-slate-400">
            <div className="flex flex-wrap items-center gap-1.5">
              <span>الرابط الخاص بالموقع:</span>
              <span className="text-amber-400 font-mono-nums break-all" dir="ltr">
                {siteUrl}
              </span>
            </div>
          </div>
        </div>

        <form onSubmit={handleContactSubmit} className="lg:col-span-7 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                الاسم الكامل
              </label>
              <input
                type="text"
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="مثال: سارة المنصور"
                className="w-full px-3.5 py-2.5 text-sm bg-[#090C12] border border-white/10 rounded-lg text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-amber-500/70"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                البريد الإلكتروني
              </label>
              <input
                type="email"
                dir="ltr"
                value={contactEmail}
                onChange={(e) => setContactEmail(e.target.value)}
                placeholder="name@company.com"
                className="w-full px-3.5 py-2.5 text-sm bg-[#090C12] border border-white/10 rounded-lg text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-amber-500/70 text-right"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              مجال الاستخدام
            </label>
            <select
              value={projectType}
              onChange={(e) => setProjectType(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm bg-[#090C12] border border-white/10 rounded-lg text-slate-100 focus:outline-none focus:border-amber-500/70"
            >
              <option value="إنتاج بودكاست وكتب صوتية">إنتاج بودكاست وكتب صوتية</option>
              <option value="إعلانات ودبلجة مرئية">إعلانات ودبلجة مرئية</option>
              <option value="تطبيقات تعليمية ومحتوى أطفال">تطبيقات تعليمية ومحتوى أطفال</option>
              <option value="ربط برمجي وحلول مؤسسية">ربط برمجي وحلول مؤسسية</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-300 mb-1.5">
              تفاصيل الطلب
            </label>
            <textarea
              rows={3}
              value={contactMessage}
              onChange={(e) => setContactMessage(e.target.value)}
              placeholder="اكتب نبذة مختصرة عن مشروعك الصوتي..."
              className="w-full px-3.5 py-2.5 text-sm bg-[#090C12] border border-white/10 rounded-lg text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-amber-500/70"
            />
          </div>

          {formError && (
            <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs text-rose-300">
              {formError}
            </div>
          )}

          {formSubmitted && (
            <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>تم استلام رسالتك بنجاح! سيتواصل معك فريق صدى استوديو قريباً.</span>
            </div>
          )}

          <button
            type="submit"
            className="px-5 py-2.5 text-sm font-bold rounded-lg bg-amber-500 text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer"
          >
            إرسال الطلب
          </button>
        </form>
      </section>
    </div>
  );
};
