import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {
  ArrowUpRight,
  Bot,
  Brain,
  Cloud,
  Cpu,
  Download,
  HardDriveDownload,
  Mic,
  MicOff,
  Send,
  Sparkles,
  Square,
  Store,
  Trash2,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react-native';

import Screen from '../components/Screen';
import { Card, Pill, ProgressBar, SectionHeader } from '../components/ui';
import { GhostButton, IconButton, PrimaryButton } from '../components/buttons';
import { useData } from '../DataContext';
import { useVoice } from '../hooks/useVoice';
import { t } from '../i18n';
import {
  MODEL,
  askFinexisAI,
  cancelModelDownload,
  cloudModelName,
  deleteModel,
  downloadModel,
  getCheaperSwapAdvice,
  getCostReductionAdvice,
  getFinancialAdvice,
  getModelStatus,
  getStoreAdvice,
  isAIMode,
  isCloudEnabled,
  isModelLoaded,
  isVisionReady,
  loadModel,
} from '../aiService';
import { budgetSnapshot, storeFacts } from '../mathEngine';
import { colors, radius, spacing, typography } from '../theme';

const QUICK_PROMPTS = [
  {
    id: 'budget',
    label: t('ai.promptBudget'),
    icon: Zap,
    run: (ctx) => ctx.advice(),
  },
  {
    id: 'cut',
    label: t('ai.promptCut'),
    icon: Brain,
    run: (ctx) => ctx.costReduction(),
  },
  {
    id: 'swap',
    label: t('ai.promptSwap'),
    icon: Sparkles,
    run: (ctx) => ctx.swaps(),
  },
  {
    id: 'store',
    label: t('ai.promptStore'),
    icon: Store,
    run: (ctx) => ctx.stores(t('ai.promptStoreQ')),
  },
];

/**
 * The advisor role answers in prose, the other two answer in JSON. Flatten all
 * three into one chat bubble so the conversation reads the same everywhere.
 */
function formatQuickAnswer(result) {
  if (result.text) return result.text;

  const lines = [result.headline].filter(Boolean);
  (result.actions || []).forEach((action) => {
    lines.push(`• ${action.title} — ${action.detail}`);
  });
  (result.swaps || []).forEach((swap) => {
    lines.push(`• ${swap.item}: ${swap.from} → ${swap.to}. ${swap.note}`);
  });
  return lines.join('\n');
}

const STORE_WORDS = [
  'магазин',
  'магазини',
  'верига',
  'вериги',
  'лидл',
  'кауфланд',
  'билла',
  'цена',
  'цени',
  'евтин',
  'евтино',
  'скъп',
  'скъпо',
  'къде да купя',
  'store',
  'cheap',
  'price',
];

/** Route a free-text question to the store table when it is about shopping. */
function isStoreQuestion(text) {
  const haystack = String(text || '').toLowerCase();
  return STORE_WORDS.some((word) => haystack.includes(word));
}

export default function AIMenuScreen() {
  const { budget, receipts, subscriptions, priceAlerts, swaps, settings, updateSettings, chat, appendChat, prices } =
    useData();
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const [messages, setMessages] = useState(chat || []);
  const [modelState, setModelState] = useState({ downloaded: false, sizeMb: 0 });
  const [downloadProgress, setDownloadProgress] = useState(null);
  const [downloading, setDownloading] = useState(false);
  const [loadingModel, setLoadingModel] = useState(false);
  const [loaded, setLoaded] = useState(isModelLoaded());
  const [vision, setVision] = useState(isVisionReady());
  const [notice, setNotice] = useState(null);
  const scrollRef = useRef(null);

  const cloud = isCloudEnabled();
  const aiReady = cloud || loaded;

  const snapshot = useMemo(() => budgetSnapshot({ budget: budget || {}, receipts }), [budget, receipts]);
  const currency = snapshot.currency;

  const voice = useVoice({
    onFinalTranscript: (text) => {
      setInput(text);
      send(text);
    },
  });

  useEffect(() => {
    const timer = setTimeout(() => setMessages(chat || []), 0);
    return () => clearTimeout(timer);
  }, [chat]);

  useEffect(() => {
    let cancelled = false;
    getModelStatus().then((status) => {
      if (!cancelled) setModelState(status);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const scrollToEnd = useCallback(() => {
    requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
  }, []);

  const facts = useMemo(
    () => ({
      currency,
      month: snapshot.monthLabel,
      budget: snapshot.monthlyBudget,
      spent: snapshot.spent,
      remaining: snapshot.remaining,
      percentUsed: snapshot.percentUsed,
      daysRemaining: snapshot.daysRemaining,
      safeDailySpend: snapshot.dailyAllowance,
      projectedSpend: snapshot.projectedSpend,
      savingsGoal: snapshot.savingsGoal,
      topCategory: snapshot.topCategory?.category || 'none',
      status: snapshot.status,
    }),
    [snapshot, currency],
  );

  // The synced kolkostruva.bg table plus the user's own receipts, reduced to
  // finished numbers so the model only has to phrase them.
  const stores = useMemo(
    () => storeFacts({ prices, priceAlerts, receipts }),
    [prices, priceAlerts, receipts],
  );

  const send = useCallback(
    async (rawText) => {
      const text = String(rawText || '').trim();
      if (!text || thinking) return;

      setInput('');
      const userMessage = { role: 'user', text, createdAt: new Date().toISOString() };
      setMessages((prev) => [...prev, userMessage]);
      await appendChat(userMessage);
      scrollToEnd();

      setThinking(true);
      try {
        const result = await askFinexisAI(
          `You are Finexis, a personal finance co-pilot. Answer in at most 3 short sentences, plain text, no markdown.
Use only the numbers in the JSON facts; never calculate new ones. Currency is ${currency}.
The "stores" object holds the official Bulgarian price table (kolkostruva.bg): cheapestByItem lists the cheapest chain per product, cheaperThanPaid lists what the user overpaid versus the cheapest chain, alerts lists tracked prices. Use it whenever the question is about where to buy something. If a product is not in that table, say there is no data instead of guessing.`,
          { question: text, facts, stores },
          220,
        );

        let answer = result.text?.trim();
        if (!answer) {
          // Pick the fallback that matches the question, so a store question
          // never gets answered with budget advice.
          const fallback = isStoreQuestion(text)
            ? await getStoreAdvice({ question: text, prices, priceAlerts, receipts, budget })
            : await getFinancialAdvice({ budget, receipts, subscriptions, priceAlerts });
          answer = fallback.text;
        }

        const assistantMessage = {
          role: 'assistant',
          text: answer,
          mode: result.mode,
          createdAt: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, assistantMessage]);
        await appendChat(assistantMessage);
        if (settings?.voiceEnabled) voice.speak(answer);
      } catch {
        const assistantMessage = {
          role: 'assistant',
          text: t('ai.modelUnreachable'),
          mode: 'mock',
          createdAt: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, assistantMessage]);
        await appendChat(assistantMessage);
      } finally {
        setThinking(false);
        scrollToEnd();
      }
    },
    [thinking, appendChat, facts, stores, currency, budget, receipts, subscriptions, priceAlerts, prices, settings, voice, scrollToEnd],
  );

  const runQuickPrompt = useCallback(
    async (prompt) => {
      if (thinking) return;
      setThinking(true);
      const userMessage = { role: 'user', text: prompt.label, createdAt: new Date().toISOString() };
      setMessages((prev) => [...prev, userMessage]);
      await appendChat(userMessage);

      try {
        const result = await prompt.run({
          advice: () => getFinancialAdvice({ budget, receipts, subscriptions, priceAlerts }),
          costReduction: () => getCostReductionAdvice({ subscriptions, budget, receipts }),
          swaps: () => getCheaperSwapAdvice({ receipts, priceAlerts, swaps, budget }),
          stores: (question) => getStoreAdvice({ question, prices, priceAlerts, receipts, budget }),
        });

        const answer = formatQuickAnswer(result);
        const assistantMessage = {
          role: 'assistant',
          text: answer,
          mode: result.mode,
          createdAt: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, assistantMessage]);
        await appendChat(assistantMessage);
        if (settings?.voiceEnabled) voice.speak(answer);
      } finally {
        setThinking(false);
        scrollToEnd();
      }
    },
    [
      thinking,
      appendChat,
      budget,
      receipts,
      subscriptions,
      priceAlerts,
      swaps,
      prices,
      settings,
      voice,
      scrollToEnd,
    ],
  );

  const handleDownload = useCallback(async () => {
    setDownloading(true);
    setNotice(null);
    try {
      await downloadModel((p) => setDownloadProgress(p));
      const status = await getModelStatus();
      setModelState(status);
      await updateSettings({ modelDownloaded: status.downloaded });
      setNotice(t('ai.modelDownloaded'));
      setLoadingModel(true);
      const ctx = await loadModel();
      setLoaded(!!ctx);
      setVision(isVisionReady());
      setNotice(ctx ? t('ai.modelReady') : t('ai.modelRuntimeMissing'));
    } catch (err) {
      setNotice(t('ai.downloadFailed', { error: err?.message || err }));
    } finally {
      setDownloading(false);
      setLoadingModel(false);
      setDownloadProgress(null);
    }
  }, [updateSettings]);

  const handleCancelDownload = useCallback(async () => {
    await cancelModelDownload();
    setDownloading(false);
    setDownloadProgress(null);
    setNotice(t('ai.downloadPaused'));
  }, []);

  const handleLoad = useCallback(async () => {
    setLoadingModel(true);
    const ctx = await loadModel();
    setLoaded(!!ctx);
    setVision(isVisionReady());
    setLoadingModel(false);
    setNotice(ctx ? t('ai.modelLoaded') : t('ai.modelLoadFailed'));
  }, []);

  const handleDelete = useCallback(async () => {
    await deleteModel();
    const status = await getModelStatus();
    setModelState(status);
    setLoaded(false);
    setVision(false);
    await updateSettings({ modelDownloaded: false });
    setNotice(t('ai.modelRemoved'));
  }, [updateSettings]);

  const clearChat = useCallback(async () => {
    setMessages([]);
    await appendChat({
      role: 'assistant',
      text: t('ai.chatCleared'),
      createdAt: new Date().toISOString(),
    });
  }, [appendChat]);

  const progressPercent = downloadProgress?.progress ? Math.round(downloadProgress.progress * 100) : 0;

  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={90}
    >
      <Screen scroll={false} contentStyle={styles.screenContent}>
        <View style={styles.header}>
          <View>
            <Text style={styles.eyebrow}>{cloud ? t('ai.eyebrowCloud') : t('ai.eyebrow')}</Text>
            <Text style={styles.title}>{t('ai.title')}</Text>
          </View>
          <Pill
            label={
              cloud
                ? t('ai.cloudLive')
                : loaded
                  ? t('ai.modelLive')
                  : modelState.downloaded
                    ? t('ai.ready')
                    : t('ai.demoMode')
            }
            tone={aiReady ? 'success' : modelState.downloaded ? 'info' : 'neutral'}
            icon={cloud ? Cloud : Cpu}
          />
        </View>

        <ScrollView
          ref={scrollRef}
          style={styles.flex}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Model card */}
          {cloud ? (
            <Card style={styles.modelCard}>
              <View style={styles.modelHeader}>
                <View style={styles.modelIcon}>
                  <Cloud size={18} color={colors.primary} />
                </View>
                <View style={styles.flex}>
                  <Text style={styles.modelName}>{cloudModelName()}</Text>
                  <Text style={styles.modelMeta}>{t('ai.cloudModel')}</Text>
                </View>
              </View>
              <Text style={styles.modelFootnote}>{t('ai.cloudFootnote')}</Text>
            </Card>
          ) : null}

          <Card style={styles.modelCard}>
            <View style={styles.modelHeader}>
              <View style={styles.modelIcon}>
                <HardDriveDownload size={18} color={colors.primary} />
              </View>
              <View style={styles.flex}>
                <Text style={styles.modelName}>{MODEL.displayName}</Text>
                <Text style={styles.modelMeta}>
                  {modelState.downloaded
                    ? t('ai.modelOnDevice', { size: modelState.sizeMb, ctx: MODEL.contextSize })
                    : t('ai.modelNotDownloadedMeta', { size: MODEL.approxSizeMb })}
                </Text>
                <Text style={styles.modelMeta}>
                  {vision
                    ? t('ai.visionReady')
                    : modelState.visionDownloaded
                      ? t('ai.visionNotLoaded')
                      : t('ai.visionMissing', { size: MODEL.mmproj.approxSizeMb })}
                </Text>
              </View>
            </View>

            {downloading ? (
              <View style={styles.downloadBlock}>
                <ProgressBar value={progressPercent} />
                <View style={styles.downloadRow}>
                  <Text style={styles.downloadText}>
                    {downloadProgress?.file === 'mmproj' ? t('ai.downloadingVision') : t('ai.downloadingModel')}{' '}
                    {progressPercent}% ·{' '}
                    {Math.round((downloadProgress?.bytesWritten || 0) / (1024 * 1024))} MB
                  </Text>
                  <GhostButton label={t('ai.pause')} icon={Square} onPress={handleCancelDownload} />
                </View>
              </View>
            ) : (
              <View style={styles.modelActions}>
                {!modelState.downloaded ? (
                  <PrimaryButton
                    label={t('ai.downloadModel')}
                    icon={Download}
                    onPress={handleDownload}
                    loading={downloading}
                    style={styles.flex}
                  />
                ) : (
                  <>
                    <PrimaryButton
                      label={loaded ? t('ai.reload') : t('ai.loadModel')}
                      icon={Cpu}
                      onPress={handleLoad}
                      loading={loadingModel}
                      style={styles.flex}
                    />
                    <PrimaryButton
                      label={t('ai.remove')}
                      icon={Trash2}
                      tone="danger"
                      onPress={handleDelete}
                      style={styles.removeButton}
                    />
                  </>
                )}
              </View>
            )}

            {notice ? <Text style={styles.notice}>{notice}</Text> : null}
            <Text style={styles.modelFootnote}>
              {cloud ? t('ai.localFootnoteCloud') : t('ai.modelFootnote')}
            </Text>
          </Card>

          {/* Quick prompts */}
          <SectionHeader title={t('ai.quickActions')} subtitle={t('ai.quickActionsSub')} />
          <View style={styles.quickList}>
            {QUICK_PROMPTS.map((prompt) => (
              <Pressable
                key={prompt.id}
                onPress={() => runQuickPrompt(prompt)}
                disabled={thinking}
                style={({ pressed }) => [styles.quickRow, pressed && { backgroundColor: colors.surfaceAlt }]}
              >
                <View style={styles.quickIcon}>
                  <prompt.icon size={16} color={colors.primary} />
                </View>
                <Text style={styles.quickLabel}>{prompt.label}</Text>
                <ArrowUpRight size={16} color={colors.textFaint} />
              </Pressable>
            ))}
          </View>

          {/* Chat */}
          <SectionHeader
            title={t('ai.conversation')}
            action={<GhostButton label={t('ai.clear')} icon={Trash2} onPress={clearChat} />}
          />

          {messages.length === 0 ? (
            <Card>
              <Text style={styles.emptyChat}>{t('ai.emptyChat')}</Text>
            </Card>
          ) : (
            messages.map((message) => (
              <View
                key={message.id || `${message.createdAt}-${message.role}`}
                style={[styles.bubble, message.role === 'user' ? styles.bubbleUser : styles.bubbleAI]}
              >
                {message.role === 'assistant' ? (
                  <View style={styles.bubbleHeader}>
                    <Bot size={13} color={colors.primary} />
                    <Text style={styles.bubbleAuthor}>{t('ai.assistant')}</Text>
                    {message.mode ? (
                      <Pill
                        label={
                          message.mode === 'cloud'
                            ? t('home.cloud')
                            : message.mode === 'model'
                              ? t('home.onDevice')
                              : t('home.demo')
                        }
                        tone={isAIMode(message.mode) ? 'success' : 'neutral'}
                      />
                    ) : null}
                  </View>
                ) : null}
                <Text style={[styles.bubbleText, message.role === 'user' && styles.bubbleTextUser]}>
                  {message.text}
                </Text>
                {message.role === 'assistant' ? (
                  <Pressable
                    onPress={() => (voice.speaking ? voice.stopSpeaking() : voice.speak(message.text))}
                    style={styles.speakButton}
                    hitSlop={8}
                  >
                    {voice.speaking ? (
                      <VolumeX size={14} color={colors.textFaint} />
                    ) : (
                      <Volume2 size={14} color={colors.textFaint} />
                    )}
                  </Pressable>
                ) : null}
              </View>
            ))
          )}

          {thinking ? (
            <View style={[styles.bubble, styles.bubbleAI, styles.thinking]}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={styles.thinkingText}>{t('ai.thinking')}</Text>
            </View>
          ) : null}

          <View style={styles.bottomSpacer} />
        </ScrollView>

        {/* Composer */}
        <View style={styles.composer}>
          {voice.listening ? (
            <View style={styles.listeningBar}>
              <View style={styles.pulse} />
              <Text style={styles.listeningText} numberOfLines={1}>
                {voice.transcript || t('ai.listening')}
              </Text>
              <GhostButton label={t('ai.stop')} icon={MicOff} onPress={voice.stopListening} />
            </View>
          ) : null}

          <View style={styles.composerRow}>
            <IconButton
              icon={voice.listening ? MicOff : Mic}
              tone={voice.listening ? 'primary' : 'neutral'}
              accessibilityLabel={t('ai.voiceInput')}
              onPress={() => (voice.listening ? voice.stopListening() : voice.startListening())}
            />
            <TextInput
              value={input}
              onChangeText={setInput}
              placeholder={t('ai.placeholder')}
              placeholderTextColor={colors.textFaint}
              style={styles.composerInput}
              multiline
              maxLength={400}
              onSubmitEditing={() => send(input)}
            />
            <Pressable
              onPress={() => send(input)}
              disabled={!input.trim() || thinking}
              style={[styles.sendButton, (!input.trim() || thinking) && styles.sendDisabled]}
            >
              <Send size={17} color="#04140E" />
            </Pressable>
          </View>
          {voice.error ? <Text style={styles.voiceError}>{voice.error}</Text> : null}
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  screenContent: { paddingBottom: 0 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
  },
  eyebrow: { ...typography.micro, color: colors.primary, textTransform: 'uppercase' },
  title: { ...typography.title, color: colors.text, marginTop: 4 },
  scrollContent: { paddingBottom: spacing.lg },

  modelCard: { gap: spacing.md, borderColor: colors.primaryBorder },
  modelHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  modelIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modelName: { ...typography.body, color: colors.text, fontWeight: '700' },
  modelMeta: { ...typography.micro, color: colors.textFaint, marginTop: 2, letterSpacing: 0, textTransform: 'none' },
  modelActions: { flexDirection: 'row', gap: spacing.sm },
  removeButton: { paddingHorizontal: spacing.lg },
  downloadBlock: { gap: spacing.sm },
  downloadRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  downloadText: { ...typography.micro, color: colors.textMuted, letterSpacing: 0, textTransform: 'none' },
  notice: { ...typography.caption, color: colors.primary, lineHeight: 18 },
  modelFootnote: { ...typography.micro, color: colors.textFaint, lineHeight: 15, letterSpacing: 0, textTransform: 'none' },

  quickList: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  quickRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: colors.borderSoft,
  },
  quickIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickLabel: { ...typography.body, color: colors.text, flex: 1 },

  bubble: {
    borderRadius: radius.lg,
    padding: spacing.md,
    marginBottom: spacing.sm,
    maxWidth: '92%',
  },
  bubbleUser: {
    alignSelf: 'flex-end',
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
  },
  bubbleAI: {
    alignSelf: 'flex-start',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  bubbleHeader: { flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 6 },
  bubbleAuthor: { ...typography.micro, color: colors.primary, textTransform: 'none', letterSpacing: 0 },
  bubbleText: { ...typography.body, color: colors.textMuted, lineHeight: 20 },
  bubbleTextUser: { color: colors.text },
  speakButton: { alignSelf: 'flex-end', marginTop: 6 },
  thinking: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  thinkingText: { ...typography.caption, color: colors.textFaint },
  emptyChat: { ...typography.caption, color: colors.textFaint, lineHeight: 19 },

  composer: {
    borderTopWidth: 1,
    borderTopColor: colors.border,
    backgroundColor: colors.background,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  composerRow: { flexDirection: 'row', alignItems: 'flex-end', gap: spacing.sm },
  composerInput: {
    flex: 1,
    minHeight: 44,
    maxHeight: 110,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingTop: 12,
    paddingBottom: 12,
    color: colors.text,
    ...typography.body,
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendDisabled: { opacity: 0.4 },
  listeningBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  pulse: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary },
  listeningText: { ...typography.caption, color: colors.primary, flex: 1 },
  voiceError: { ...typography.micro, color: colors.danger, letterSpacing: 0, textTransform: 'none' },
  bottomSpacer: { height: spacing.lg },
});
