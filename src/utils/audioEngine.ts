import { Mp3Encoder } from "@breezystack/lamejs";
import { ArabicVoiceProfile, StudioEffectsState } from "../types/voice";

export interface StudioPreset {
  id: string;
  nameAr: string;
  descriptionAr: string;
  effects: Partial<StudioEffectsState>;
}

export const STUDIO_PRESETS: StudioPreset[] = [
  {
    id: "balanced",
    nameAr: "متوازن (الاستوديو)",
    descriptionAr: "صوت نقي متوازن بدون إضافات درامية",
    effects: {
      pitchSemitones: 0,
      playbackRate: 1,
      eq: { sub80: 0, lowMid250: 0, presence1k: 0, clarity3k5: 0, air10k: 0 },
      reverbMix: 0,
      reverbSize: 1.2,
      compressorAmount: 0.25,
      masterGainDb: 0,
      normalize: true,
    },
  },
  {
    id: "podcast-pro",
    nameAr: "بودكاست احترافي",
    descriptionAr: "دفء صوتي غني مع وضوح الحروف وضغط متقن",
    effects: {
      eq: { sub80: 3.5, lowMid250: -1.5, presence1k: 1.5, clarity3k5: 3, air10k: 2.5 },
      reverbMix: 0.06,
      reverbSize: 0.8,
      compressorAmount: 0.65,
      masterGainDb: 1.5,
      normalize: true,
    },
  },
  {
    id: "broadcast-radio",
    nameAr: "مذيع إذاعي فخم",
    descriptionAr: "جهير عميق وحضور إذاعي قوي للأخبار والتقارير",
    effects: {
      pitchSemitones: -0.8,
      eq: { sub80: 5, lowMid250: 1.5, presence1k: 2.5, clarity3k5: 3.5, air10k: 1.5 },
      reverbMix: 0.08,
      reverbSize: 0.9,
      compressorAmount: 0.8,
      masterGainDb: 2,
      normalize: true,
    },
  },
  {
    id: "cinema-trailer",
    nameAr: "تريلر سينمائي",
    descriptionAr: "نبرة عميقة مهيبة مع صدى سينمائي واسع",
    effects: {
      pitchSemitones: -2.2,
      playbackRate: 0.94,
      eq: { sub80: 6, lowMid250: 2, presence1k: 1, clarity3k5: 2.5, air10k: 2 },
      reverbMix: 0.32,
      reverbSize: 2.4,
      compressorAmount: 0.75,
      masterGainDb: 2,
      normalize: true,
    },
  },
  {
    id: "cartoon-playful",
    nameAr: "كرتوني مرح",
    descriptionAr: "طبقة عالية مشرقة للرسوم المتحركة والأطفال",
    effects: {
      pitchSemitones: 4,
      playbackRate: 1.08,
      eq: { sub80: -4, lowMid250: -2, presence1k: 3, clarity3k5: 4, air10k: 3.5 },
      reverbMix: 0.05,
      reverbSize: 0.7,
      compressorAmount: 0.5,
      masterGainDb: 1,
      normalize: true,
    },
  },
  {
    id: "grand-hall",
    nameAr: "صدى قاعة فخمة",
    descriptionAr: "اتساع مكاني وصدى دافئ للقصائد والخطابات",
    effects: {
      eq: { sub80: 2, lowMid250: 1, presence1k: 1.5, clarity3k5: 2, air10k: 2.5 },
      reverbMix: 0.45,
      reverbSize: 3.0,
      compressorAmount: 0.4,
      masterGainDb: 0.5,
      normalize: true,
    },
  },
  {
    id: "vintage-radio",
    nameAr: "مذياع كلاسيكي",
    descriptionAr: "تضييق الترددات لمحاكاة المذياع القديم والهاتف",
    effects: {
      eq: { sub80: -12, lowMid250: 3, presence1k: 7, clarity3k5: 2, air10k: -12 },
      reverbMix: 0.05,
      reverbSize: 0.6,
      compressorAmount: 0.85,
      masterGainDb: 1,
      normalize: true,
    },
  },
];

export function createDefaultEffects(voice?: ArabicVoiceProfile): StudioEffectsState {
  return {
    pitchSemitones: voice?.defaultPitchSemitones ?? 0,
    playbackRate: 1,
    eq: {
      sub80: voice?.defaultEq?.sub80 ?? 0,
      lowMid250: voice?.defaultEq?.lowMid250 ?? 0,
      presence1k: voice?.defaultEq?.presence1k ?? 0,
      clarity3k5: voice?.defaultEq?.clarity3k5 ?? 0,
      air10k: voice?.defaultEq?.air10k ?? 0,
    },
    reverbMix: 0.05,
    reverbSize: 1.1,
    compressorAmount: 0.35,
    masterGainDb: 0,
    normalize: true,
    fadeInSec: 0.03,
    fadeOutSec: 0.08,
    trimStartRatio: 0,
    trimEndRatio: 1,
    bypass: false,
  };
}

let sharedAudioCtx: AudioContext | null = null;

export function getSharedAudioContext(): AudioContext {
  if (!sharedAudioCtx || sharedAudioCtx.state === "closed") {
    sharedAudioCtx = new AudioContext();
  }
  if (sharedAudioCtx.state === "suspended") {
    void sharedAudioCtx.resume();
  }
  return sharedAudioCtx;
}

export function base64ToUint8Array(base64: string): Uint8Array {
  const clean = base64.includes(",") ? base64.split(",")[1] : base64;
  const binary = atob(clean);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function uint8ArrayToBase64(bytes: Uint8Array): string {
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export async function decodeBase64WavToAudioBuffer(base64Wav: string): Promise<AudioBuffer> {
  const ctx = getSharedAudioContext();
  const bytes = base64ToUint8Array(base64Wav);
  const copy = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(copy).set(bytes);
  return await ctx.decodeAudioData(copy);
}

/**
 * Independent time-domain WSOLA time-stretcher + cubic resampler
 * Allows shifting pitch in semitones independently from playback speed.
 */
function wsolaTimeStretch(input: Float32Array, sampleRate: number, stretchFactor: number): Float32Array {
  if (Math.abs(stretchFactor - 1) < 0.01 || input.length < 2048) {
    return input;
  }

  const winSize = Math.min(2048, Math.max(512, Math.round(sampleRate * 0.046)));
  const halfWin = Math.floor(winSize / 2);
  const analysisHopBase = Math.floor(winSize / 4);
  const synthesisHop = analysisHopBase;
  const outLength = Math.max(winSize, Math.round(input.length * stretchFactor));
  const output = new Float32Array(outLength);
  const norm = new Float32Array(outLength);

  // Hann window
  const win = new Float32Array(winSize);
  for (let i = 0; i < winSize; i++) {
    win[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (winSize - 1)));
  }

  const searchRadius = Math.floor(sampleRate * 0.012);
  let outPos = 0;
  let stepIndex = 0;

  while (outPos + winSize < outLength) {
    const targetInPos = Math.round((stepIndex * synthesisHop) / stretchFactor);
    if (targetInPos + winSize >= input.length) break;

    let bestOffset = 0;
    if (stepIndex > 0 && targetInPos > searchRadius && targetInPos + winSize + searchRadius < input.length) {
      let bestCorr = -Infinity;
      const stride = 4;
      for (let d = -searchRadius; d <= searchRadius; d += 2) {
        let corr = 0;
        const candStart = targetInPos + d;
        for (let k = 0; k < halfWin; k += stride) {
          corr += output[outPos + k] * input[candStart + k];
        }
        if (corr > bestCorr) {
          bestCorr = corr;
          bestOffset = d;
        }
      }
    }

    const inStart = Math.max(0, Math.min(input.length - winSize, targetInPos + bestOffset));
    for (let i = 0; i < winSize; i++) {
      const w = win[i];
      output[outPos + i] += input[inStart + i] * w;
      norm[outPos + i] += w;
    }

    outPos += synthesisHop;
    stepIndex++;
  }

  for (let i = 0; i < outLength; i++) {
    if (norm[i] > 1e-5) {
      output[i] /= norm[i];
    }
  }
  return output;
}

function cubicResample(input: Float32Array, ratio: number): Float32Array {
  if (Math.abs(ratio - 1) < 0.005 || input.length < 4) {
    return input;
  }
  const outLen = Math.max(1, Math.floor(input.length / ratio));
  const output = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const srcPos = i * ratio;
    const idx = Math.floor(srcPos);
    const t = srcPos - idx;
    const s0 = input[Math.max(0, idx - 1)];
    const s1 = input[Math.min(input.length - 1, idx)];
    const s2 = input[Math.min(input.length - 1, idx + 1)];
    const s3 = input[Math.min(input.length - 1, idx + 2)];
    const a0 = -0.5 * s0 + 1.5 * s1 - 1.5 * s2 + 0.5 * s3;
    const a1 = s0 - 2.5 * s1 + 2 * s2 - 0.5 * s3;
    const a2 = -0.5 * s0 + 0.5 * s2;
    const a3 = s1;
    output[i] = ((a0 * t + a1) * t + a2) * t + a3;
  }
  return output;
}

function createStudioImpulseResponse(
  ctx: BaseAudioContext,
  durationSec: number,
  decayRate = 2.6
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = Math.max(1, Math.floor(sampleRate * durationSec));
  const impulse = ctx.createBuffer(2, length, sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const data = impulse.getChannelData(ch);
    let lp = 0;
    for (let i = 0; i < length; i++) {
      const t = i / length;
      const env = Math.pow(1 - t, decayRate);
      const white = Math.random() * 2 - 1;
      // Warm gentle low-pass damping on reverb tail
      lp = lp * 0.45 + white * 0.55;
      data[i] = lp * env * 0.65;
    }
  }
  return impulse;
}

/**
 * Full offline DSP render: Trim -> Pitch & Speed -> 5-Band EQ -> Compressor -> Reverb -> Gain -> Fades -> Normalize
 */
export async function renderProcessedAudioBuffer(
  sourceBuffer: AudioBuffer,
  effects: StudioEffectsState,
  targetSampleRate = 44100
): Promise<AudioBuffer> {
  const srcRate = sourceBuffer.sampleRate;
  const startSample = Math.max(0, Math.floor(effects.trimStartRatio * sourceBuffer.length));
  const endSample = Math.min(
    sourceBuffer.length,
    Math.max(startSample + 512, Math.floor(effects.trimEndRatio * sourceBuffer.length))
  );
  const trimmedLen = Math.max(256, endSample - startSample);
  const rawSlice = sourceBuffer.getChannelData(0).subarray(startSample, endSample);

  if (effects.bypass) {
    const offline = new OfflineAudioContext(1, Math.round((trimmedLen / srcRate) * targetSampleRate), targetSampleRate);
    const buf = offline.createBuffer(1, trimmedLen, srcRate);
    buf.copyToChannel(new Float32Array(rawSlice), 0);
    const src = offline.createBufferSource();
    src.buffer = buf;
    src.connect(offline.destination);
    src.start(0);
    return await offline.startRendering();
  }

  // 1. Pitch & Speed processing
  const pitchFactor = Math.pow(2, effects.pitchSemitones / 12);
  const speed = Math.max(0.5, Math.min(2, effects.playbackRate));
  const stretchFactor = pitchFactor / speed;

  let processedMono: Float32Array = new Float32Array(rawSlice);
  if (Math.abs(stretchFactor - 1) >= 0.01) {
    processedMono = wsolaTimeStretch(processedMono, srcRate, stretchFactor);
  }
  if (Math.abs(pitchFactor - 1) >= 0.005) {
    processedMono = cubicResample(processedMono, pitchFactor);
  }

  // 2. Render through Web Audio EQ + Dynamics + Reverb at targetSampleRate
  const reverbTailSamples = effects.reverbMix > 0.02 ? Math.round(effects.reverbSize * 0.45 * targetSampleRate) : 0;
  const resampledLen = Math.max(256, Math.round((processedMono.length / srcRate) * targetSampleRate)) + reverbTailSamples;

  const offline = new OfflineAudioContext(2, resampledLen, targetSampleRate);
  const srcBuf = offline.createBuffer(1, processedMono.length, srcRate);
  srcBuf.getChannelData(0).set(processedMono);

  const sourceNode = offline.createBufferSource();
  sourceNode.buffer = srcBuf;

  // 5-Band EQ
  const f80 = offline.createBiquadFilter();
  f80.type = "lowshelf";
  f80.frequency.value = 80;
  f80.gain.value = effects.eq.sub80;

  const f250 = offline.createBiquadFilter();
  f250.type = "peaking";
  f250.frequency.value = 250;
  f250.Q.value = 1.1;
  f250.gain.value = effects.eq.lowMid250;

  const f1k = offline.createBiquadFilter();
  f1k.type = "peaking";
  f1k.frequency.value = 1000;
  f1k.Q.value = 1.0;
  f1k.gain.value = effects.eq.presence1k;

  const f3k5 = offline.createBiquadFilter();
  f3k5.type = "peaking";
  f3k5.frequency.value = 3500;
  f3k5.Q.value = 1.2;
  f3k5.gain.value = effects.eq.clarity3k5;

  const f10k = offline.createBiquadFilter();
  f10k.type = "highshelf";
  f10k.frequency.value = 10000;
  f10k.gain.value = effects.eq.air10k;

  // Dynamics Compressor
  const comp = offline.createDynamicsCompressor();
  const cAmt = Math.max(0, Math.min(1, effects.compressorAmount));
  comp.threshold.value = -6 - cAmt * 24;
  comp.knee.value = 18;
  comp.ratio.value = 1 + cAmt * 7;
  comp.attack.value = 0.005;
  comp.release.value = 0.16;

  // Dry / Wet Reverb
  const dryGain = offline.createGain();
  const wetGain = offline.createGain();
  const mix = Math.max(0, Math.min(1, effects.reverbMix));
  dryGain.gain.value = 1 - mix * 0.45;
  wetGain.gain.value = mix * 0.85;

  const convolver = offline.createConvolver();
  if (mix > 0.01) {
    convolver.buffer = createStudioImpulseResponse(offline, Math.max(0.4, effects.reverbSize));
  }

  // Master Gain
  const masterGain = offline.createGain();
  masterGain.gain.value = Math.pow(10, effects.masterGainDb / 20);

  // Connect graph
  sourceNode.connect(f80);
  f80.connect(f250);
  f250.connect(f1k);
  f1k.connect(f3k5);
  f3k5.connect(f10k);
  f10k.connect(comp);

  comp.connect(dryGain);
  dryGain.connect(masterGain);

  if (mix > 0.01) {
    comp.connect(convolver);
    convolver.connect(wetGain);
    wetGain.connect(masterGain);
  }

  masterGain.connect(offline.destination);
  sourceNode.start(0);

  const rendered = await offline.startRendering();

  // 3. Apply Fades & Peak Normalization
  const fadeInSamples = Math.min(rendered.length >> 1, Math.round(effects.fadeInSec * targetSampleRate));
  const fadeOutSamples = Math.min(rendered.length >> 1, Math.round(effects.fadeOutSec * targetSampleRate));

  let globalPeak = 0;
  for (let ch = 0; ch < rendered.numberOfChannels; ch++) {
    const data = rendered.getChannelData(ch);
    for (let i = 0; i < fadeInSamples; i++) {
      data[i] *= i / Math.max(1, fadeInSamples);
    }
    for (let i = 0; i < fadeOutSamples; i++) {
      const idx = data.length - 1 - i;
      if (idx >= 0) data[idx] *= i / Math.max(1, fadeOutSamples);
    }
    for (let i = 0; i < data.length; i++) {
      const abs = Math.abs(data[i]);
      if (abs > globalPeak) globalPeak = abs;
    }
  }

  if (effects.normalize && globalPeak > 0.001) {
    const targetPeak = 0.891; // -1 dBFS
    const normFactor = targetPeak / globalPeak;
    for (let ch = 0; ch < rendered.numberOfChannels; ch++) {
      const data = rendered.getChannelData(ch);
      for (let i = 0; i < data.length; i++) {
        data[i] = Math.max(-0.99, Math.min(0.99, data[i] * normFactor));
      }
    }
  } else if (globalPeak > 0.99) {
    const clampScale = 0.96 / globalPeak;
    for (let ch = 0; ch < rendered.numberOfChannels; ch++) {
      const data = rendered.getChannelData(ch);
      for (let i = 0; i < data.length; i++) {
        data[i] *= clampScale;
      }
    }
  }

  return rendered;
}

/**
 * Encodes an AudioBuffer (44.1kHz stereo or mono) into a genuine MP3 Blob (audio/mpeg).
 */
export function encodeAudioBufferToMp3Blob(buffer: AudioBuffer, kbps = 192): Blob {
  const channels = Math.min(2, buffer.numberOfChannels);
  const sampleRate = buffer.sampleRate;
  const encoder = new Mp3Encoder(channels, sampleRate, kbps);

  const floatToInt16 = (arr: Float32Array): Int16Array => {
    const out = new Int16Array(arr.length);
    for (let i = 0; i < arr.length; i++) {
      const clamped = Math.max(-1, Math.min(1, arr[i]));
      out[i] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    }
    return out;
  };

  const left = floatToInt16(buffer.getChannelData(0));
  const right = channels === 2 ? floatToInt16(buffer.getChannelData(1)) : undefined;

  const mp3Chunks: BlobPart[] = [];
  const blockSize = 1152;
  for (let i = 0; i < left.length; i += blockSize) {
    const leftChunk = left.subarray(i, i + blockSize);
    const rightChunk = right ? right.subarray(i, i + blockSize) : undefined;
    const encoded = encoder.encodeBuffer(leftChunk, rightChunk);
    if (encoded.length > 0) {
      mp3Chunks.push(new Uint8Array(encoded));
    }
  }

  const flushed = encoder.flush();
  if (flushed.length > 0) {
    mp3Chunks.push(new Uint8Array(flushed));
  }

  return new Blob(mp3Chunks, { type: "audio/mpeg" });
}

export function triggerMp3Download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename.endsWith(".mp3") ? filename : `${filename}.mp3`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/**
 * Extracts normalized waveform bars (0..1) from an AudioBuffer for Canvas rendering.
 */
export function extractWaveformPeaks(buffer: AudioBuffer, numBars = 140): number[] {
  const data = buffer.getChannelData(0);
  const blockSize = Math.max(1, Math.floor(data.length / numBars));
  const peaks: number[] = [];
  for (let i = 0; i < numBars; i++) {
    const start = i * blockSize;
    const end = Math.min(data.length, start + blockSize);
    let maxVal = 0;
    for (let j = start; j < end; j++) {
      const abs = Math.abs(data[j]);
      if (abs > maxVal) maxVal = abs;
    }
    peaks.push(maxVal);
  }
  const peakMax = Math.max(0.05, ...peaks);
  return peaks.map((p) => Math.min(1, p / peakMax));
}

/**
 * Measures acoustic fundamental pitch (F0 Hz) and spectral brightness from a user's voice sample
 * for the Voice Cloning Lab.
 */
export async function analyzeReferenceAudioSample(blob: Blob): Promise<{
  f0Hz: number;
  centroidHz: number;
  durationSec: number;
  base64: string;
  mimeType: string;
  peaks: number[];
}> {
  const arrayBuf = await blob.arrayBuffer();
  const ctx = getSharedAudioContext();
  const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
  const data = decoded.getChannelData(0);
  const sampleRate = decoded.sampleRate;

  // Estimate F0 using autocorrelation on the loudest voiced segment
  const frameSize = Math.min(2048, data.length);
  let bestStart = 0;
  let maxEnergy = 0;
  for (let s = 0; s + frameSize < data.length; s += 512) {
    let e = 0;
    for (let i = 0; i < frameSize; i += 4) {
      e += data[s + i] * data[s + i];
    }
    if (e > maxEnergy) {
      maxEnergy = e;
      bestStart = s;
    }
  }

  const minLag = Math.floor(sampleRate / 380);
  const maxLag = Math.floor(sampleRate / 70);
  let bestLag = Math.floor(sampleRate / 150);
  let bestCorr = -Infinity;

  for (let lag = minLag; lag <= maxLag; lag++) {
    let corr = 0;
    for (let i = 0; i < frameSize - lag; i++) {
      corr += data[bestStart + i] * data[bestStart + i + lag];
    }
    if (corr > bestCorr) {
      bestCorr = corr;
      bestLag = lag;
    }
  }

  const f0Hz = Math.round(Math.max(75, Math.min(360, sampleRate / Math.max(1, bestLag))));

  // Zero-crossing approximation for spectral centroid proxy
  let zeroCrossings = 0;
  for (let i = bestStart + 1; i < bestStart + frameSize && i < data.length; i++) {
    if ((data[i - 1] >= 0 && data[i] < 0) || (data[i - 1] < 0 && data[i] >= 0)) {
      zeroCrossings++;
    }
  }
  const centroidHz = Math.round((zeroCrossings * sampleRate) / (2 * Math.max(1, frameSize)));

  const base64 = uint8ArrayToBase64(new Uint8Array(arrayBuf));
  const peaks = extractWaveformPeaks(decoded, 90);

  return {
    f0Hz,
    centroidHz,
    durationSec: decoded.duration,
    base64,
    mimeType: blob.type || "audio/webm",
    peaks,
  };
}
