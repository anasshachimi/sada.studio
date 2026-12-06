import "dotenv/config";
import express from "express";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI, Type } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const VALID_PREBUILT_VOICES = new Set(["Puck", "Charon", "Kore", "Fenrir", "Zephyr"]);

function getGeminiClients() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return null;
  }
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
  const ttsAi = new GoogleGenAI({
    apiKey,
    apiVersion: "v1beta",
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
  return { ai, ttsAi };
}

const clients = getGeminiClients();

function formatApiError(err: unknown): { status: number; message: string } {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes("API_KEY_INVALID") || raw.includes("PERMISSION_DENIED") || raw.includes("403")) {
    return {
      status: 403,
      message: "تعذر التحقق من مفتاح Gemini API. يرجى التحقق من المفتاح في لوحة Settings > Secrets.",
    };
  }
  if (raw.includes("RESOURCE_EXHAUSTED") || raw.includes("429")) {
    return {
      status: 429,
      message: "تم تجاوز حد الطلبات المؤقت لواجهة الصوت. انتظر لحظات ثم أعد المحاولة.",
    };
  }
  if (raw.includes("NOT_FOUND") || raw.includes("404")) {
    return {
      status: 404,
      message: "نموذج الصوت المطلوب غير متاح حالياً. تأكد من إعدادات النموذج.",
    };
  }
  return {
    status: 500,
    message: `حدث خطأ أثناء معالجة الصوت: ${raw}`,
  };
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: "25mb" }));

  // Health check & self-referential app URL
  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      configured: Boolean(process.env.GEMINI_API_KEY),
      appUrl: process.env.APP_URL || "",
    });
  });

  // Single-speaker TTS generation
  app.post("/api/tts/generate", async (req, res) => {
    if (!clients) {
      res.status(500).json({
        error: "مفتاح GEMINI_API_KEY غير مهيأ على الخادم. يرجى إضافته من Settings > Secrets.",
      });
      return;
    }

    const {
      text,
      voiceName = "Kore",
      stylePrompt = "",
      useVoiceDesign = true,
      emotion = "",
      dialect = "",
    } = req.body ?? {};

    if (typeof text !== "string" || !text.trim()) {
      res.status(400).json({ error: "يرجى إدخال نص صالح للتحويل إلى صوت." });
      return;
    }

    const safeVoice = VALID_PREBUILT_VOICES.has(voiceName) ? voiceName : "Kore";
    const styleParts = [stylePrompt, emotion, dialect ? `Arabic dialect/accent: ${dialect}` : ""]
      .map((s) => (typeof s === "string" ? s.trim() : ""))
      .filter(Boolean);
    const combinedStyle = styleParts.join(". ");

    const model = useVoiceDesign ? "gemini-3.8-flash-tts" : "gemini-3.8-flash-lite-tts";

    try {
      const part: { text: string; speechMetadata?: { style: string } } = {
        text: text.trim(),
      };
      if (combinedStyle) {
        part.speechMetadata = { style: combinedStyle };
      }

      const response = await clients.ttsAi.models.generateContent({
        model,
        contents: [
          {
            role: "user",
            parts: [part],
          },
        ],
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: safeVoice },
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({
          error: "لم يُرجع نموذج الصوت بيانات صوتية. حاول تقصير النص أو تعديل أسلوب الإلقاء.",
        });
        return;
      }

      res.json({
        audioBase64: base64Audio,
        mimeType: "audio/wav",
        sampleRate: 24000,
        modelUsed: model,
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Dual-speaker dialogue TTS generation (Podcast / Screenplay)
  app.post("/api/tts/dialogue", async (req, res) => {
    if (!clients) {
      res.status(500).json({
        error: "مفتاح GEMINI_API_KEY غير مهيأ على الخادم.",
      });
      return;
    }

    const { speaker1, speaker2, lines } = req.body ?? {};
    if (!speaker1 || !speaker2 || !Array.isArray(lines) || lines.length === 0) {
      res.status(400).json({ error: "يرجى تحديد متحدثين ونص حواري صالح." });
      return;
    }

    const s1Name = String(speaker1.name || "المتحدث الأول").slice(0, 40);
    const s2Name = String(speaker2.name || "المتحدث الثاني").slice(0, 40);
    const s1Voice = VALID_PREBUILT_VOICES.has(speaker1.voiceName) ? speaker1.voiceName : "Puck";
    const s2Voice = VALID_PREBUILT_VOICES.has(speaker2.voiceName) ? speaker2.voiceName : "Kore";

    const parts = lines
      .filter((line: { text?: string }) => typeof line?.text === "string" && line.text.trim())
      .map((line: { speakerSlot?: number; text: string }) => {
        const isFirst = line.speakerSlot !== 2;
        const speakerLabel = isFirst ? s1Name : s2Name;
        const style = isFirst ? speaker1.style : speaker2.style;
        return {
          text: `${speakerLabel}: ${line.text.trim()}`,
          speechMetadata: {
            speaker: speakerLabel,
            ...(style ? { style: String(style) } : {}),
          },
        };
      });

    if (parts.length === 0) {
      res.status(400).json({ error: "الحوار فارغ، أضف جملة واحدة على الأقل." });
      return;
    }

    try {
      const response = await clients.ttsAi.models.generateContent({
        model: "gemini-3.8-flash-tts",
        contents: [
          {
            role: "user",
            parts,
          },
        ],
        config: {
          responseModalities: ["AUDIO"],
          speechConfig: {
            multiSpeakerVoiceConfig: {
              speakerVoiceConfigs: [
                {
                  speaker: s1Name,
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName: s1Voice },
                  },
                },
                {
                  speaker: s2Name,
                  voiceConfig: {
                    prebuiltVoiceConfig: { voiceName: s2Voice },
                  },
                },
              ],
            },
          },
        },
      });

      const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
      if (!base64Audio) {
        res.status(502).json({ error: "تعذر توليد الحوار الصوتي من النموذج." });
        return;
      }

      res.json({
        audioBase64: base64Audio,
        mimeType: "audio/wav",
        sampleRate: 24000,
        modelUsed: "gemini-3.8-flash-tts",
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // Voice cloning acoustic & AI fingerprint analysis
  app.post("/api/voice-clone/analyze", async (req, res) => {
    if (!clients) {
      res.status(500).json({
        error: "مفتاح GEMINI_API_KEY غير مهيأ على الخادم.",
      });
      return;
    }

    const { audioBase64, mimeType = "audio/webm", customName = "", acousticMetrics = {} } = req.body ?? {};
    if (typeof audioBase64 !== "string" || !audioBase64) {
      res.status(400).json({ error: "لم يتم استلام العينة الصوتية للتحليل." });
      return;
    }

    const f0Hz = typeof acousticMetrics.f0Hz === "number" ? acousticMetrics.f0Hz : 150;
    const centroidHz = typeof acousticMetrics.centroidHz === "number" ? acousticMetrics.centroidHz : 1600;

    try {
      const response = await clients.ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: audioBase64,
              },
            },
            {
              text:
                `Analyze this speaker's voice recording carefully for Arabic voice cloning and voice design.\n` +
                `Measured acoustic pitch F0: ${f0Hz} Hz, Spectral Centroid: ${centroidHz} Hz.\n` +
                `Return a structured JSON vocal profile:\n` +
                `- transcript: exact transcription of what was said\n` +
                `- gender: "male" or "female"\n` +
                `- ageGroup: "child", "youth", "adult", or "elderly"\n` +
                `- dialectAr: Arabic name of dialect/accent (e.g. "العربية الفصحى", "مصري", "خليجي", "شامي", "مغربي")\n` +
                `- recommendedBaseVoice: pick the closest base voice from strictly ["Puck", "Charon", "Kore", "Fenrir", "Zephyr"] where Charon=deep mature male, Fenrir=energetic/bold male, Puck=bright/youthful/playful, Kore=warm clear female, Zephyr=soft airy/young female\n` +
                `- timbreDescriptionAr: concise, vivid Arabic description of the vocal color, warmth, pace, and resonance (under 20 words)\n` +
                `- voiceDesignStylePrompt: detailed English voice direction prompt for Gemini TTS speechMetadata.style describing exact age, gender, Arabic accent, vocal texture, pitch, breathiness, and cadence so synthesized speech closely mimics this speaker\n` +
                `- pitchShiftSemitones: number between -5 and +5 to align the base voice pitch to ${f0Hz} Hz\n` +
                `- eqBoostLow: number -4 to +4 dB\n` +
                `- eqBoostMid: number -4 to +4 dB\n` +
                `- eqBoostHigh: number -4 to +4 dB`,
            },
          ],
        },
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              transcript: { type: Type.STRING },
              gender: { type: Type.STRING },
              ageGroup: { type: Type.STRING },
              dialectAr: { type: Type.STRING },
              recommendedBaseVoice: { type: Type.STRING },
              timbreDescriptionAr: { type: Type.STRING },
              voiceDesignStylePrompt: { type: Type.STRING },
              pitchShiftSemitones: { type: Type.NUMBER },
              eqBoostLow: { type: Type.NUMBER },
              eqBoostMid: { type: Type.NUMBER },
              eqBoostHigh: { type: Type.NUMBER },
            },
          },
        },
      });

      const rawText = (response.text ?? "{}").trim();
      const parsed = JSON.parse(rawText);
      const baseVoice = VALID_PREBUILT_VOICES.has(parsed.recommendedBaseVoice)
        ? parsed.recommendedBaseVoice
        : parsed.gender === "female"
          ? "Kore"
          : "Charon";

      res.json({
        profile: {
          nameAr: customName.trim() || `صوت مستنسخ (${parsed.dialectAr || "عربي"})`,
          transcript: parsed.transcript || "",
          gender: parsed.gender === "female" ? "female" : "male",
          ageGroup: ["child", "youth", "adult", "elderly"].includes(parsed.ageGroup)
            ? parsed.ageGroup
            : "adult",
          dialectAr: parsed.dialectAr || "العربية الفصحى",
          baseVoice,
          timbreDescriptionAr:
            parsed.timbreDescriptionAr || "نبرة مستنسخة متوازنة مطابقة للبصمة الصوتية",
          stylePrompt:
            parsed.voiceDesignStylePrompt ||
            "Natural expressive Arabic voice matching reference speaker timbre and cadence",
          pitchSemitones: Math.max(-6, Math.min(6, Number(parsed.pitchShiftSemitones) || 0)),
          eqOffsets: {
            low: Math.max(-5, Math.min(5, Number(parsed.eqBoostLow) || 0)),
            mid: Math.max(-5, Math.min(5, Number(parsed.eqBoostMid) || 0)),
            high: Math.max(-5, Math.min(5, Number(parsed.eqBoostHigh) || 0)),
          },
          f0Hz,
          centroidHz,
        },
      });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Sada Studio server listening on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
