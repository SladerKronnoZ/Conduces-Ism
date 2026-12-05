import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Volume2,
  AlertCircle,
  Printer,
  RotateCcw,
} from 'lucide-react';
import { ChatMessage } from '../types/conduce';
import { useVoiceDictation } from '../hooks/useVoiceDictation';

interface AssistantPanelProps {
  messages: ChatMessage[];
  onSendCommand: (text: string) => void;
  onQuickPrint: () => void;
  onQuickNew: () => void;
}

const QUICK_PROMPTS = [
  {
    label: 'Ejemplo completo',
    text: 'Crea un conduce para el destino Sur, retira Jeison, agrega 12 unidades de ISLAS DE EXHIBICIÓN y 50 AFICHES KR PRECIO',
  },
  {
    label: 'Modificar cantidad',
    text: 'Cambia la cantidad de islas a 15',
  },
  {
    label: 'Agregar POP y cintas',
    text: 'Agrega 5 kits de material pop y 4 rollos de cinta adhesiva',
  },
  {
    label: 'Quitar afiches',
    text: 'Quita los afiches',
  },
  {
    label: 'Imprimir por comando',
    text: 'Imprimir conduce',
  },
];

function renderFormattedText(text: string): React.ReactNode {
  // Lightweight bold renderer for **text** and line breaks
  return text.split('\n').map((line, lineIdx) => (
    <p key={lineIdx} className="chat-line">
      {line.split(/(\*\*[^*]+\*\*)/g).map((part, idx) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          return <strong key={idx}>{part.slice(2, -2)}</strong>;
        }
        return <React.Fragment key={idx}>{part}</React.Fragment>;
      })}
    </p>
  ));
}

export const AssistantPanel: React.FC<AssistantPanelProps> = ({
  messages,
  onSendCommand,
  onQuickPrint,
  onQuickNew,
}) => {
  const [input, setInput] = useState('');
  const [autoSendVoice, setAutoSendVoice] = useState(true);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const {
    isSupported,
    isListening,
    interimText,
    error: voiceError,
    clearError,
    toggleListening,
  } = useVoiceDictation({
    lang: 'es-DO',
    onFinalTranscript: (transcript) => {
      if (autoSendVoice) {
        onSendCommand(transcript);
      } else {
        setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
        textareaRef.current?.focus();
      }
    },
  });

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, interimText]);

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleaned = input.trim();
    if (!cleaned) return;
    onSendCommand(cleaned);
    setInput('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  return (
    <aside className="assistant-panel no-print" aria-label="Asistente de Digitación">
      <div className="assistant-header">
        <div className="assistant-title-row">
          <div className="assistant-avatar">
            <Bot size={18} />
          </div>
          <div>
            <h2 className="assistant-title">Asistente de Digitación</h2>
            <p className="assistant-subtitle">Chat y dictado por voz en tiempo real</p>
          </div>
        </div>

        <div className="assistant-quick-actions">
          <button
            type="button"
            className="icon-chip-btn"
            onClick={onQuickNew}
            title="Iniciar nuevo conduce"
          >
            <RotateCcw size={13} />
            Nuevo
          </button>
          <button
            type="button"
            className="icon-chip-btn"
            onClick={onQuickPrint}
            title="Imprimir conduce (Ctrl+P)"
          >
            <Printer size={13} />
            Imprimir
          </button>
        </div>
      </div>

      {/* Quick Example Prompts */}
      <div className="quick-prompts-bar">
        <div className="quick-prompts-label">
          <Sparkles size={12} />
          <span>Comandos de prueba rápida:</span>
        </div>
        <div className="quick-prompts-list">
          {QUICK_PROMPTS.map((qp) => (
            <button
              key={qp.label}
              type="button"
              className="quick-prompt-chip"
              onClick={() => onSendCommand(qp.text)}
              title={qp.text}
            >
              {qp.label}
            </button>
          ))}
        </div>
      </div>

      {/* Chat Messages Thread */}
      <div className="chat-thread" role="log" aria-live="polite">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`chat-bubble-wrap ${msg.role === 'user' ? 'is-user' : 'is-assistant'}`}
          >
            <div
              className={`chat-bubble ${msg.role === 'user' ? 'bubble-user' : 'bubble-assistant'} ${
                msg.tone === 'warning' ? 'tone-warning' : ''
              }`}
            >
              <div className="chat-bubble-body">{renderFormattedText(msg.text)}</div>
              {msg.badges && msg.badges.length > 0 && (
                <div className="chat-badges">
                  {msg.badges.map((badge, i) => (
                    <span key={i} className="chat-badge">
                      {badge}
                    </span>
                  ))}
                </div>
              )}
              <span className="chat-time">{msg.timestamp}</span>
            </div>
          </div>
        ))}

        {isListening && (
          <div className="voice-live-banner">
            <Volume2 size={15} className="pulse-icon" />
            <div className="voice-live-content">
              <strong>Escuchando dictado...</strong>
              <span>{interimText || 'Habla con naturalidad (ej. "Agrega 12 islas...")'}</span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Voice Error Banner */}
      {voiceError && (
        <div className="voice-error-bar">
          <AlertCircle size={14} />
          <span>{voiceError}</span>
          <button type="button" onClick={clearError} aria-label="Cerrar aviso">
            ×
          </button>
        </div>
      )}

      {/* Composer */}
      <form className="chat-composer" onSubmit={handleSubmit}>
        <div className="composer-options">
          <label className="voice-toggle-label">
            <input
              type="checkbox"
              checked={autoSendVoice}
              onChange={(e) => setAutoSendVoice(e.target.checked)}
            />
            <span>Ejecutar dictado al terminar de hablar</span>
          </label>
        </div>

        <div className="composer-input-row">
          <button
            type="button"
            className={`mic-btn ${isListening ? 'is-listening' : ''}`}
            onClick={toggleListening}
            disabled={!isSupported}
            title={
              !isSupported
                ? 'Dictado por voz no soportado en este navegador'
                : isListening
                ? 'Detener dictado'
                : 'Dictar por voz (Web Speech API)'
            }
            aria-label={isListening ? 'Detener dictado' : 'Iniciar dictado por voz'}
          >
            {isListening ? <MicOff size={18} /> : <Mic size={18} />}
          </button>

          <textarea
            ref={textareaRef}
            className="composer-textarea"
            rows={2}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder='Ej: "Destino Sur, retira Jeison, agrega 12 islas y 50 afiches..."'
          />

          <button
            type="submit"
            className="send-btn"
            disabled={!input.trim()}
            title="Enviar instrucción (Enter)"
            aria-label="Enviar instrucción"
          >
            <Send size={17} />
          </button>
        </div>
      </form>
    </aside>
  );
};
