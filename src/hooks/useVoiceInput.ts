import { useCallback, useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { SpeechRecognition as NativeSpeechRecognition } from '@capacitor-community/speech-recognition';
import type {
  SpeechRecognitionConstructor,
  SpeechRecognitionErrorEventLike,
  SpeechRecognitionEventLike,
  SpeechRecognitionLike
} from '../types/speech.ts';

interface UseVoiceInputOptions {
  onAlternatives: (alternatives: string[]) => void;
}

export interface UseVoiceInputResult {
  isSupported: boolean;
  isListening: boolean;
  interimTranscript: string;
  errorMessage: string | null;
  startListening: () => void;
  stopListening: () => void;
  clearError: () => void;
}

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  return window.SpeechRecognition ?? window.webkitSpeechRecognition ?? null;
}

function mapWebSpeechError(code: string): string {
  switch (code) {
    case 'not-allowed':
    case 'service-not-allowed':
      return 'Нет доступа к микрофону. Разрешите доступ в настройках браузера.';
    case 'audio-capture':
      return 'Микрофон не найден или занят другим приложением.';
    case 'no-speech':
      return 'Речь не распознана — попробуйте произнести название страны чётче.';
    case 'network':
      return 'Для голосового ввода браузеру требуется интернет-соединение.';
    case 'aborted':
      return '';
    default:
      return 'Не удалось распознать голос. Попробуйте ещё раз или введите текстом.';
  }
}

function mapNativeSpeechError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes('permission') || lower.includes('missing')) {
    return 'Разрешите приложению доступ к микрофону в настройках Android.';
  }
  if (lower.includes('no match') || lower.includes('no speech') || lower.includes('timeout')) {
    return 'Речь не распознана — попробуйте произнести название страны чётче.';
  }
  if (lower.includes('network')) {
    return 'Нужен интернет или скачанный офлайн-пакет русского языка в Google Распознавании речи.';
  }
  if (lower.includes('busy')) {
    return 'Микрофон сейчас занят. Попробуйте через секунду.';
  }
  if (lower.includes('not available') || lower.includes('unavailable')) {
    return 'На устройстве не найдена служба распознавания речи (Google / системный синтез речи).';
  }
  return 'Не удалось распознать голос. Попробуйте ещё раз или введите текстом.';
}

export function useVoiceInput({ onAlternatives }: UseVoiceInputOptions): UseVoiceInputResult {
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const nativeSessionActiveRef = useRef(false);
  const onAlternativesRef = useRef(onAlternatives);
  onAlternativesRef.current = onAlternatives;

  const isNative = Capacitor.isNativePlatform();
  const isSupported = isNative || getSpeechRecognitionCtor() !== null;

  useEffect(() => {
    return () => {
      recognitionRef.current?.abort();
      recognitionRef.current = null;
      if (isNative && nativeSessionActiveRef.current) {
        nativeSessionActiveRef.current = false;
        void NativeSpeechRecognition.stop().catch(() => {});
        void NativeSpeechRecognition.removeAllListeners().catch(() => {});
      }
    };
  }, [isNative]);

  const stopListening = useCallback(() => {
    if (isNative) {
      nativeSessionActiveRef.current = false;
      setIsListening(false);
      // Plugin's stop() does not always resolve its Promise on Android, so don't await it.
      void NativeSpeechRecognition.stop().catch(() => {});
      return;
    }
    recognitionRef.current?.stop();
  }, [isNative]);

  const clearError = useCallback(() => {
    setErrorMessage(null);
  }, []);

  const startNativeListening = useCallback(async () => {
    try {
      const { available } = await NativeSpeechRecognition.available();
      if (!available) {
        setErrorMessage(
          'На телефоне не подключена служба распознавания речи. Попробуйте диктовку с клавиатуры.'
        );
        return;
      }

      let perms = await NativeSpeechRecognition.checkPermissions();
      if (perms.speechRecognition !== 'granted') {
        perms = await NativeSpeechRecognition.requestPermissions();
      }
      if (perms.speechRecognition !== 'granted') {
        setErrorMessage('Нет доступа к микрофону. Разрешите доступ в настройках Android.');
        return;
      }

      nativeSessionActiveRef.current = true;
      setIsListening(true);
      setInterimTranscript('');

      const result = await NativeSpeechRecognition.start({
        language: 'ru-RU',
        maxResults: 5,
        prompt: 'Назовите страну',
        partialResults: false,
        popup: false
      });

      if (!nativeSessionActiveRef.current) return;
      nativeSessionActiveRef.current = false;
      setIsListening(false);

      const matches = (result.matches ?? []).map((m) => m.trim()).filter(Boolean);
      if (matches.length > 0) {
        onAlternativesRef.current(matches);
      } else {
        setErrorMessage('Речь не распознана — попробуйте произнести название страны чётче.');
      }
    } catch (err) {
      nativeSessionActiveRef.current = false;
      setIsListening(false);
      const msg = err instanceof Error ? err.message : String(err ?? '');
      setErrorMessage(mapNativeSpeechError(msg));
    }
  }, []);

  const startListening = useCallback(() => {
    setErrorMessage(null);

    if (isNative) {
      void startNativeListening();
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setErrorMessage(
        'Голосовой ввод через браузер здесь недоступен — используйте микрофон на клавиатуре телефона.'
      );
      return;
    }

    if (
      typeof window !== 'undefined' &&
      !window.isSecureContext &&
      window.location.hostname !== 'localhost' &&
      window.location.hostname !== '127.0.0.1'
    ) {
      setErrorMessage(
        'Для микрофона в браузере нужен HTTPS или localhost. Вводите текст или используйте диктовку на клавиатуре.'
      );
      return;
    }

    recognitionRef.current?.abort();

    const recognition = new Ctor();
    recognition.lang = 'ru-RU';
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 5;

    recognition.onstart = () => {
      setIsListening(true);
      setInterimTranscript('');
    };

    recognition.onresult = (event: SpeechRecognitionEventLike) => {
      let interim = '';
      const finalAlternatives: string[] = [];

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (result.isFinal) {
          for (let j = 0; j < result.length; j++) {
            const text = result[j].transcript.trim();
            if (text && !finalAlternatives.includes(text)) {
              finalAlternatives.push(text);
            }
          }
        } else {
          interim += result[0]?.transcript ?? '';
        }
      }

      if (interim) {
        setInterimTranscript(interim.trim());
      }

      if (finalAlternatives.length > 0) {
        setInterimTranscript('');
        onAlternativesRef.current(finalAlternatives);
      }
    };

    recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
      const msg = mapWebSpeechError(event.error);
      if (msg) {
        setErrorMessage(msg);
      }
      setIsListening(false);
      setInterimTranscript('');
    };

    recognition.onend = () => {
      setIsListening(false);
      setInterimTranscript('');
      recognitionRef.current = null;
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setIsListening(false);
      setErrorMessage('Не получилось запустить микрофон. Попробуйте нажать ещё раз.');
    }
  }, [isNative, startNativeListening]);

  return {
    isSupported,
    isListening,
    interimTranscript,
    errorMessage,
    startListening,
    stopListening,
    clearError
  };
}
