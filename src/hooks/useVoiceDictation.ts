import { useCallback, useEffect, useRef, useState } from 'react';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

declare global {
  interface Window {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  }
}

export interface UseVoiceDictationOptions {
  onFinalTranscript: (text: string) => void;
  lang?: string;
}

export function useVoiceDictation({
  onFinalTranscript,
  lang = 'es-DO',
}: UseVoiceDictationOptions) {
  const [isSupported, setIsSupported] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [interimText, setInterimText] = useState('');
  const [error, setError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const callbackRef = useRef(onFinalTranscript);
  const finalBufferRef = useRef('');
  const interimBufferRef = useRef('');
  const retriedFallbackRef = useRef(false);

  useEffect(() => {
    callbackRef.current = onFinalTranscript;
  }, [onFinalTranscript]);

  useEffect(() => {
    const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
    setIsSupported(Boolean(Ctor));
    return () => {
      try {
        recognitionRef.current?.abort();
      } catch {
        // Ignore cleanup errors
      }
    };
  }, []);

  const stopListening = useCallback(() => {
    try {
      recognitionRef.current?.stop();
    } catch {
      setIsListening(false);
    }
  }, []);

  const startWithLang = useCallback((targetLang: string) => {
    const Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!Ctor) {
      setError(
        'Este navegador no soporta dictado web. Abre http://localhost:5173/ en Chrome o Edge, o usa Win + H en Windows.'
      );
      return;
    }

    // Abort any dangling recognition instance cleanly
    try {
      recognitionRef.current?.abort();
    } catch {
      // Ignore abort errors
    }

    setError(null);
    setInterimText('');
    finalBufferRef.current = '';
    interimBufferRef.current = '';

    const recognition = new Ctor();
    recognition.lang = targetLang;
    recognition.continuous = false;
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;

    recognition.onstart = () => {
      setIsListening(true);
    };

    recognition.onresult = (event) => {
      let interim = '';
      let finalChunk = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const transcript = res[0]?.transcript ?? '';
        if (res.isFinal) {
          finalChunk += transcript;
        } else {
          interim += transcript;
        }
      }
      if (finalChunk) {
        finalBufferRef.current = `${finalBufferRef.current} ${finalChunk}`.trim();
      }
      interimBufferRef.current = interim.trim();
      setInterimText(interim || finalBufferRef.current);
    };

    recognition.onerror = (event) => {
      const code = event.error;

      // Auto-retry with generic Spanish if es-DO is rejected by browser engine
      if (code === 'language-not-supported' && !retriedFallbackRef.current && targetLang !== 'es-ES') {
        retriedFallbackRef.current = true;
        startWithLang('es-ES');
        return;
      }

      if (code === 'not-allowed') {
        setError(
          'Permiso de micrófono denegado. Habilita el micrófono en el ícono de candado del navegador o usa Win + H.'
        );
      } else if (code === 'service-not-allowed' || code === 'network') {
        setError(
          'El visor integrado bloquea el servicio de voz del navegador (error "' +
            code +
            '"). Abre http://localhost:5173/ en Google Chrome o Edge, o haz clic en el cuadro de texto y presiona Win + H para dictar con Windows.'
        );
      } else if (code === 'audio-capture') {
        setError(
          'No se detectó un micrófono disponible. Verifica que esté conectado y seleccionado en Windows.'
        );
      } else if (code === 'no-speech') {
        setError('No se detectó voz. Intenta hablar más cerca del micrófono.');
      } else if (code !== 'aborted') {
        setError(
          `Error de dictado (${code}). Prueba abriendo http://localhost:5173/ en Chrome/Edge o usando Win + H.`
        );
      }
      setIsListening(false);
    };

    recognition.onend = () => {
      setIsListening(false);
      const captured = (finalBufferRef.current || interimBufferRef.current).trim();
      setInterimText('');
      finalBufferRef.current = '';
      interimBufferRef.current = '';
      if (captured) {
        callbackRef.current(captured);
      }
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
    } catch {
      setError('No se pudo iniciar el micrófono. Verifica que no esté siendo usado por otra aplicación.');
      setIsListening(false);
    }
  }, []);

  const startListening = useCallback(() => {
    retriedFallbackRef.current = false;
    startWithLang(lang);
  }, [lang, startWithLang]);

  const toggleListening = useCallback(() => {
    if (isListening) {
      stopListening();
    } else {
      startListening();
    }
  }, [isListening, startListening, stopListening]);

  return {
    isSupported,
    isListening,
    interimText,
    error,
    clearError: () => setError(null),
    startListening,
    stopListening,
    toggleListening,
  };
}
