import React, { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { motion } from 'framer-motion';
import {
  AlertTriangle,
  Bot,
  MessageSquarePlus,
  Mic,
  MicOff,
  Send,
  VolumeX,
} from 'lucide-react';
import type { RootState } from '../../store';
import { pushToast, setLanguage } from '../../store/uiSlice';
import { useTranslation } from '../../features/i18n/translations';
import { api } from '../../services/api';
import { useVoiceAssistant } from '../../hooks/useVoiceAssistant';
import {
  AIChatBubble,
  type ChatMessageItem,
} from '../../components/domain/DomainCards';
import {
  DashboardCard,
  PrimaryButton,
  SecondaryButton,
} from '../../components/ui/Primitives';

const QUICK_QUESTIONS = {
  en: [
    'Explain my medical report',
    'What does blood pressure mean?',
    'I have a headache and fever',
    'Help me book an appointment',
  ],
  ta: [
    'என் மருத்துவ அறிக்கையை விளக்கவும்',
    'இரத்த அழுத்தம் என்றால் என்ன?',
    'எனக்கு காய்ச்சல் மற்றும் தலைவலி உள்ளது',
    'மருத்துவர் சந்திப்பு முன்பதிவு செய்ய உதவுங்கள்',
  ],
};

export function PatientAssistantPage() {
  const language = useSelector((s: RootState) => s.ui.language);
  const dispatch = useDispatch();
  const t = useTranslation(language);

  const [conversations, setConversations] = useState<{ _id: string; title: string }[]>([]);
  const [activeConversationId, setActiveConversationId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);

  const {
    isListening,
    isSpeaking,
    voiceError,
    startListening,
    stopListening,
    speak,
    stopSpeaking,
  } = useVoiceAssistant(language);

  useEffect(() => {
    api
      .get('/ai/conversations')
      .then((res) => setConversations(res.data.data || []))
      .catch(() => {});
  }, []);

  const loadConversation = async (id: string) => {
    setActiveConversationId(id);
    const res = await api.get(`/ai/conversations/${id}`);
    setMessages(res.data.data?.messages || []);
  };

  const sendMessage = async (textToSend?: string, fromVoice = false) => {
    const content = (textToSend ?? input).trim();
    if (!content || sending) return;

    setInput('');
    const optimisticUser: ChatMessageItem = {
      _id: `tmp-${Date.now()}`,
      sender: 'user',
      content,
    };
    setMessages((prev) => [...prev, optimisticUser]);
    setSending(true);

    try {
      const res = await api.post('/ai/chat', {
        conversationId: activeConversationId,
        message: content,
        language,
        voiceTranscript: fromVoice,
      });
      const { conversation, userMessage, assistantMessage } = res.data.data;
      if (!activeConversationId) {
        setActiveConversationId(conversation._id);
        setConversations((prev) => [conversation, ...prev]);
      }
      setMessages((prev) => [
        ...prev.filter((m) => m._id !== optimisticUser._id),
        userMessage,
        assistantMessage,
      ]);
      if (fromVoice) {
        speak(assistantMessage.content);
      }
    } catch {
      dispatch(pushToast({ type: 'error', message: 'Could not reach AI assistant.' }));
    } finally {
      setSending(false);
    }
  };

  const handleConfirmDoctor = async (messageId: string, doctorId: string, doctorName: string) => {
    const tomorrow = new Date(Date.now() + 86400000);
    if (tomorrow.getUTCDay() === 0) tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    const dateStr = tomorrow.toISOString().slice(0, 10);

    try {
      const slotsRes = await api.get(`/doctors/${doctorId}/slots?date=${dateStr}`);
      const openSlot = (slotsRes.data.data?.slots || []).find((s: { available: boolean }) => s.available);
      if (!openSlot) {
        dispatch(pushToast({ type: 'warning', message: `No open slots found for ${doctorName} on ${dateStr}.` }));
        return;
      }
      await api.post('/ai/confirm-action', {
        messageId,
        confirmed: true,
        doctorId,
        appointmentDate: dateStr,
        startTime: openSlot.startTime,
        reason: 'Confirmed via AI Health Assistant',
      });
      dispatch(
        pushToast({
          type: 'success',
          message: `Confirmed appointment with ${doctorName} on ${dateStr} at ${openSlot.startTime}.`,
        })
      );
    } catch {
      dispatch(pushToast({ type: 'error', message: 'Booking confirmation failed.' }));
    }
  };

  return (
    <div className="grid gap-6 lg:grid-cols-4">
      {/* Conversation History Sidebar */}
      <aside className="surface-card p-4 space-y-4 lg:col-span-1 h-fit">
        <PrimaryButton
          className="w-full"
          onClick={() => {
            setActiveConversationId(null);
            setMessages([]);
          }}
        >
          <MessageSquarePlus className="h-4 w-4" /> New Consultation
        </PrimaryButton>

        <div className="space-y-1.5">
          <p className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            Conversation History
          </p>
          {conversations.length === 0 ? (
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Your AI health threads appear here.
            </p>
          ) : (
            conversations.map((conv) => (
              <button
                key={conv._id}
                onClick={() => loadConversation(conv._id)}
                className={`w-full rounded-xl px-3 py-2 text-left text-xs font-medium truncate cursor-pointer ${
                  activeConversationId === conv._id ? 'font-bold' : ''
                }`}
                style={{
                  backgroundColor:
                    activeConversationId === conv._id ? 'var(--brand-soft)' : 'transparent',
                }}
              >
                {conv.title}
              </button>
            ))
          )}
        </div>
      </aside>

      {/* Main Chat Workspace */}
      <div className="lg:col-span-3 space-y-4">
        <div
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-4"
          style={{
            backgroundColor: 'var(--status-attention-bg)',
            borderColor: 'var(--status-attention-text)',
            color: 'var(--status-attention-text)',
          }}
        >
          <p className="flex items-center gap-2 text-xs font-semibold">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>{t('emergencyBanner')}</span>
          </p>
          <div className="flex items-center gap-2">
            <SecondaryButton onClick={() => dispatch(setLanguage(language === 'en' ? 'ta' : 'en'))}>
              {language === 'en' ? 'Switch to தமிழ்' : 'Switch to English'}
            </SecondaryButton>
            {isSpeaking && (
              <SecondaryButton onClick={stopSpeaking}>
                <VolumeX className="h-4 w-4" /> Stop Audio
              </SecondaryButton>
            )}
          </div>
        </div>

        <DashboardCard className="flex flex-col min-h-[520px] justify-between">
          <div className="space-y-4 overflow-y-auto max-h-[55vh] pr-1">
            {messages.length === 0 && (
              <div className="py-8 text-center space-y-5">
                <div
                  className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl text-white"
                  style={{ backgroundColor: 'var(--brand-secondary)' }}
                >
                  <Bot className="h-8 w-8" />
                </div>
                <div className="space-y-1">
                  <h1 className="text-xl font-extrabold">{t('aiAssistant')}</h1>
                  <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
                    {t('safetyDisclaimer')}
                  </p>
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  {QUICK_QUESTIONS[language].map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => sendMessage(q)}
                      className="rounded-xl border px-3.5 py-2 text-xs font-semibold hover:opacity-80 cursor-pointer"
                      style={{
                        backgroundColor: 'var(--bg-surface-alt)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((m) => (
              <AIChatBubble
                key={m._id}
                message={m}
                onSpeak={speak}
                onConfirmDoctor={(docId, docName) => handleConfirmDoctor(m._id, docId, docName)}
              />
            ))}

            {sending && (
              <div className="flex items-center gap-2 text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                <span className="h-2 w-2 animate-bounce rounded-full bg-teal-500" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-teal-500 delay-75" />
                <span className="h-2 w-2 animate-bounce rounded-full bg-teal-500 delay-150" />
                <span>MediMind AI is thinking...</span>
              </div>
            )}
          </div>

          {/* Input + Voice Controls */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage();
            }}
            className="mt-4 border-t pt-4 space-y-2"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            {voiceError && (
              <p className="text-xs font-medium text-amber-700">{voiceError}</p>
            )}
            <div className="flex flex-wrap items-center gap-2">
              <motion.button
                type="button"
                animate={isListening ? { scale: [1, 1.12, 1] } : { scale: 1 }}
                transition={{ repeat: isListening ? Infinity : 0, duration: 1 }}
                onClick={() =>
                  isListening
                    ? stopListening()
                    : startListening((transcript) => sendMessage(transcript, true))
                }
                aria-label={isListening ? t('voiceStop') : t('voiceStart')}
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-white cursor-pointer"
                style={{
                  backgroundColor: isListening ? '#dc2626' : 'var(--brand-secondary)',
                }}
              >
                {isListening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
              </motion.button>

              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={t('askAiPrompt')}
                aria-label="Message MediMind AI"
                className="flex-1 rounded-xl border px-4 py-3 text-sm"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-strong)',
                  color: 'var(--text-primary)',
                }}
              />

              <PrimaryButton type="submit" size="lg" loading={sending}>
                <Send className="h-4 w-4" />
                <span className="hidden sm:inline">Send</span>
              </PrimaryButton>
            </div>
          </form>
        </DashboardCard>
      </div>
    </div>
  );
}

