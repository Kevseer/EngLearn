import { Platform } from 'react-native';

export type SpeechAccent = 'en-US' | 'en-GB';

interface SpeakParams {
  accent?: SpeechAccent;
  slow?: boolean;
  onStart?: () => void;
  onDone?: () => void;
  onError?: () => void;
}

let cachedSpeechModule: typeof import('expo-speech') | null | undefined;

function getSpeechModule(): typeof import('expo-speech') | null {
  if (cachedSpeechModule !== undefined) return cachedSpeechModule;
  try {
    // Native modül kontrolü: eski dev-client binary üzerinde hot-reload yapılsa bile çökmez
    if (Platform.OS !== 'web') {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { requireOptionalNativeModule } = require('expo-modules-core');
      const nativeMod = requireOptionalNativeModule('ExpoSpeech');
      if (!nativeMod) {
        cachedSpeechModule = null;
        return null;
      }
    }
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    cachedSpeechModule = require('expo-speech') as typeof import('expo-speech');
    return cachedSpeechModule;
  } catch {
    cachedSpeechModule = null;
    return null;
  }
}

export async function stopSpeech(): Promise<void> {
  try {
    const mod = getSpeechModule();
    if (mod) {
      await mod.stop();
      return;
    }
    if (Platform.OS === 'web' && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  } catch {
    // Sessizce yut (offline/TTS motoru meşgulse uygulamayı kesme)
  }
}

export async function speakEnglish(text: string, params: SpeakParams = {}): Promise<boolean> {
  const cleaned = text?.replace(/\s+/g, ' ').trim();
  if (!cleaned) return false;

  const language: SpeechAccent = params.accent ?? 'en-US';
  const rate = params.slow ? 0.65 : 0.94;

  try {
    const mod = getSpeechModule();
    if (mod) {
      await mod.stop();
      mod.speak(cleaned, {
        language,
        rate,
        pitch: 1.0,
        onStart: params.onStart,
        onDone: params.onDone,
        onStopped: params.onDone,
        onError: () => params.onError?.(),
      });
      return true;
    }

    if (Platform.OS === 'web' && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(cleaned);
      utter.lang = language;
      utter.rate = rate;
      utter.onstart = () => params.onStart?.();
      utter.onend = () => params.onDone?.();
      utter.onerror = () => params.onError?.();
      window.speechSynthesis.speak(utter);
      return true;
    }
  } catch {
    params.onError?.();
  }

  params.onDone?.();
  return false;
}
