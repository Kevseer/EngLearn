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

export type AccentVoices = Partial<Record<SpeechAccent, string>>;

const ACCENTS: SpeechAccent[] = ['en-US', 'en-GB'];
const VOICE_LOOKUP_TIMEOUT_MS = 1500;

let cachedVoices: AccentVoices | null = null;
let pendingVoices: Promise<AccentVoices> | null = null;
// Her yeni speak/stop çağrısında artar; geride kalan çağrılar ve callback'leri yok sayılır
let speechRequestId = 0;

/** Offline kullanım için sıralama: cihaza inmiş (-local) sesler önce, ağ sesleri hiç. */
function voiceRank(identifier: string): number {
  if (identifier.endsWith('-local')) return 0;
  if (identifier.endsWith('-language')) return 1;
  return 2;
}

async function loadAccentVoices(): Promise<AccentVoices> {
  const mod = getSpeechModule();
  if (!mod) return {};
  const voices = await mod.getAvailableVoicesAsync();
  const result: AccentVoices = {};
  for (const accent of ACCENTS) {
    const best = voices
      .filter((v) => v.language?.replace('_', '-') === accent && !v.identifier.includes('network'))
      .sort(
        (a, b) =>
          voiceRank(a.identifier) - voiceRank(b.identifier) || a.identifier.localeCompare(b.identifier)
      )[0];
    if (best) result[accent] = best.identifier;
  }
  return result;
}

/**
 * Cihazdaki en-US / en-GB seslerini döndürür. TTS motoru geç yanıt verirse beklemeden
 * boş döner; boş sonuç önbelleğe alınmaz, bir sonraki çağrıda yeniden sorgulanır.
 */
export function getAccentVoices(): Promise<AccentVoices> {
  if (cachedVoices) return Promise.resolve(cachedVoices);
  if (!pendingVoices) {
    pendingVoices = loadAccentVoices()
      .then((voices) => {
        if (Object.keys(voices).length > 0) cachedVoices = voices;
        return voices;
      })
      .catch(() => ({}))
      .finally(() => {
        pendingVoices = null;
      });
  }
  const timeout = new Promise<AccentVoices>((resolve) =>
    setTimeout(() => resolve({}), VOICE_LOOKUP_TIMEOUT_MS)
  );
  return Promise.race([pendingVoices, timeout]);
}

export async function stopSpeech(): Promise<void> {
  speechRequestId += 1;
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

  const accent: SpeechAccent = params.accent ?? 'en-US';
  const rate = params.slow ? 0.65 : 0.94;
  const requestId = ++speechRequestId;
  const isCurrent = () => requestId === speechRequestId;
  const handleDone = () => {
    if (isCurrent()) params.onDone?.();
  };
  const handleError = () => {
    if (isCurrent()) params.onError?.();
  };

  try {
    const mod = getSpeechModule();
    if (mod) {
      await mod.stop();

      // Android: expo-speech "en-US" etiketini tek parça dil kodu sayıp cihazın varsayılan
      // diline düşüyor. Bu yüzden dil 'en' verilir, aksan gerçek voice ID ile seçilir.
      let language: string = accent;
      let voice: string | undefined;
      if (Platform.OS === 'android') {
        const voices = await getAccentVoices();
        language = 'en';
        voice = voices[accent] ?? voices['en-US'] ?? voices['en-GB'];
      }
      if (!isCurrent()) return false;

      mod.speak(cleaned, {
        language,
        voice,
        rate,
        pitch: 1.0,
        onStart: params.onStart,
        onDone: handleDone,
        onStopped: handleDone,
        onError: handleError,
      });
      return true;
    }

    if (Platform.OS === 'web' && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utter = new SpeechSynthesisUtterance(cleaned);
      utter.lang = accent;
      utter.rate = rate;
      utter.onstart = () => params.onStart?.();
      utter.onend = handleDone;
      utter.onerror = handleError;
      window.speechSynthesis.speak(utter);
      return true;
    }
  } catch {
    params.onError?.();
  }

  params.onDone?.();
  return false;
}
