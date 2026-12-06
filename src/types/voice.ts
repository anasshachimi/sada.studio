export type VoiceCategory = "children" | "youth" | "elderly" | "male" | "female" | "cloned";

export type VoiceGender = "male" | "female";

export type PrebuiltVoiceName = "Puck" | "Charon" | "Kore" | "Fenrir" | "Zephyr";

export interface StudioEqSettings {
  sub80: number;      // -12 to +12 dB
  lowMid250: number;  // -12 to +12 dB
  presence1k: number; // -12 to +12 dB
  clarity3k5: number; // -12 to +12 dB
  air10k: number;     // -12 to +12 dB
}

export interface StudioEffectsState {
  pitchSemitones: number; // -12 to +12
  playbackRate: number;   // 0.6 to 1.6
  eq: StudioEqSettings;
  reverbMix: number;      // 0 to 1
  reverbSize: number;     // 0.4 to 3.5 seconds
  compressorAmount: number; // 0 to 1
  masterGainDb: number;   // -12 to +12 dB
  normalize: boolean;
  fadeInSec: number;      // 0 to 2
  fadeOutSec: number;     // 0 to 2
  trimStartRatio: number; // 0 to 0.9
  trimEndRatio: number;   // 0.1 to 1
  bypass: boolean;
}

export interface ArabicVoiceProfile {
  id: string;
  nameAr: string;
  category: VoiceCategory;
  gender: VoiceGender;
  ageLabel: string;
  dialect: string;
  roleTitle: string;
  descriptionAr: string;
  baseVoice: PrebuiltVoiceName;
  useVoiceDesign: boolean;
  stylePrompt: string;
  sampleText: string;
  defaultPitchSemitones: number;
  defaultEq: Partial<StudioEqSettings>;
  waveformSeed: number;
  isCloned?: boolean;
  clonedMetadata?: {
    f0Hz: number;
    centroidHz: number;
    transcript: string;
    createdAt: string;
  };
}

export interface GeneratedAudioClip {
  id: string;
  title: string;
  text: string;
  voiceId: string;
  voiceNameAr: string;
  dialect: string;
  createdAt: string;
  durationSec: number;
  rawWavBase64: string;
  effects: StudioEffectsState;
}
