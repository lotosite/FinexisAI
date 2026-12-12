import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import {
  Camera,
  Check,
  Image as ImageIcon,
  Receipt,
  ScanLine,
  Sparkles,
  Trash2,
  Type,
  X,
} from 'lucide-react-native';

import Screen from '../components/Screen';
import { Card, Divider, EmptyState, Pill, SectionHeader } from '../components/ui';
import { GhostButton, PrimaryButton, SegmentedControl } from '../components/buttons';
import { useData } from '../DataContext';
import { isAIMode, isCloudEnabled, isVisionReady, parseReceipt, parseReceiptImage } from '../aiService';
import { categoryLabel, t } from '../i18n';
import { formatCurrency, formatDateLong, round2 } from '../mathEngine';
import { CATEGORIES, categoryColors, colors, radius, spacing, typography } from '../theme';

const SAMPLE_OCR = `REWE City Markt
Maximilianstr. 12, 80539 MГјnchen
Datum: 09.12.2026  Kasse 4  Bon-Nr. 4471

Bio Vollmilch 1L            1,49
HГ¤hnchenbrust 400g          5,99
Basmati Reis 1kg            2,79
Rispentomaten 500g          2,19
Gouda jung 400g             3,49
OlivenГ¶l 500ml              7,99
Kaffee Crema 500g           8,49
Waschmittel 20WL            6,95
Haferflocken 500g           1,29
Bananen 1kg                 1,99

SUMME EUR                  42,66
EC-Karte                   42,66
MwSt 7% enthalten`;

export default function ScannerScreen({ route }) {
  const { receipts, addReceipt, removeReceipt } = useData();
  const [mode, setMode] = useState('camera');
  const [imageUri, setImageUri] = useState(null);
  const [ocrText, setOcrText] = useState('');
  const [busy, setBusy] = useState(false);
  const [stage, setStage] = useState('');
  const [draft, setDraft] = useState(null);
  const [parseMode, setParseMode] = useState('mock');
  const [error, setError] = useState(null);
  const [expandedId, setExpandedId] = useState(route?.params?.focusReceiptId || null);

  const sorted = useMemo(
    () => receipts.slice().sort((a, b) => new Date(b.date) - new Date(a.date)),
    [receipts],
  );

  const monthTotal = useMemo(
    () => round2(sorted.reduce((acc, r) => acc + Number(r.total || 0), 0)),
    [sorted],
  );

  const reset = useCallback(() => {
    setImageUri(null);
    setOcrText('');
    setDraft(null);
    setError(null);
    setStage('');
  }, []);

  const parseText = useCallback(async (text) => {
    setBusy(true);
    setStage(t('scan.reading'));
    try {
      const result = await parseReceipt(text);
      setDraft(result.receipt);
      setParseMode(result.mode);
    } catch (err) {
      setError(String(err?.message || err));
    } finally {
      setBusy(false);
      setStage('');
    }
  }, []);

  const runOCR = useCallback(
    async (uri) => {
      setBusy(true);
      setStage(t('scan.reading'));
      setError(null);

      // 1. Vision model: read the photo directly, no OCR module required.
      if (isVisionReady() || isCloudEnabled()) {
        try {
          const vision = await parseReceiptImage(uri);
          if (vision?.receipt) {
            setDraft(vision.receipt);
            setParseMode(vision.mode);
            setOcrText('');
            return;
          }
        } catch {
          // Fall through to ML Kit.
        } finally {
          setBusy(false);
          setStage('');
        }
      }

      // 2. On-device ML Kit OCR, then the text model structures it.
      try {
        const TextRecognition = require('@react-native-ml-kit/text-recognition').default;
        const result = await TextRecognition.recognize(uri);
        const text = result?.text || '';
        if (!text.trim()) {
          setError(t('scan.noText'));
          setOcrText('');
          return;
        }
        setOcrText(text);
        await parseText(text);
      } catch {
        setError(t('scan.ocrUnavailable'));
        setOcrText('');
      } finally {
        setBusy(false);
        setStage('');
      }
    },
    [parseText],
  );

  const pickFromLibrary = useCallback(async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setError(t('scan.photoPermission'));
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.9,
      allowsEditing: false,
    });
    if (result.canceled || !result.assets?.length) return;
    const uri = result.assets[0].uri;
    setImageUri(uri);
    await runOCR(uri);
  }, [runOCR]);

  const takePhoto = useCallback(async () => {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      setError(t('scan.cameraPermission'));
      return;
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: ['images'],
      quality: 0.9,
      allowsEditing: false,
    });
    if (result.canceled || !result.assets?.length) return;
    const uri = result.assets[0].uri;
    setImageUri(uri);
    await runOCR(uri);
  }, [runOCR]);

  const useSample = useCallback(async () => {
    setImageUri(null);
    setOcrText(SAMPLE_OCR);
    await parseText(SAMPLE_OCR);
  }, [parseText]);

  const saveDraft = useCallback(async () => {
    if (!draft) return;
    await addReceipt({
      ...draft,
      total: round2(draft.total),
      source: imageUri ? 'camera' : 'manual',
      paymentMethod: 'Card',
      createdAt: new Date().toISOString(),
    });
    reset();
    Alert.alert(t('scan.savedTitle'), t('scan.savedBody', { merchant: draft.merchant }));
  }, [draft, addReceipt, imageUri, reset]);

  const confirmDelete = useCallback(
    (receipt) => {
      Alert.alert(t('scan.deleteTitle'), t('scan.deleteBody', { merchant: receipt.merchant }), [
        { text: t('home.cancel'), style: 'cancel' },
        { text: t('scan.delete'), style: 'destructive', onPress: () => removeReceipt(receipt.id) },
      ]);
    },
    [removeReceipt],
  );

  const updateDraftItem = (index, patch) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const items = prev.items.map((item, i) => (i === index ? { ...item, ...patch } : item));
      const total = round2(items.reduce((acc, item) => acc + Number(item.price || 0), 0));
      return { ...prev, items, total: total || prev.total };
    });
  };

  return (
    <Screen>
      <View style={styles.header}>
        <View>
          <Text style={styles.eyebrow}>{t('scan.eyebrow')}</Text>
          <Text style={styles.title}>{t('scan.title')}</Text>
        </View>
        <Pill label={t('scan.saved', { n: sorted.length })} tone="neutral" icon={Receipt} />
      </View>

      <SegmentedControl
        value={mode}
        onChange={setMode}
        options={[
          { value: 'camera', label: t('scan.camera') },
          { value: 'text', label: t('scan.paste') },
        ]}
      />

      {mode === 'camera' ? (
        <Card style={styles.captureCard}>
          {imageUri ? (
            <Image source={{ uri: imageUri }} style={styles.preview} resizeMode="cover" />
          ) : (
            <View style={styles.capturePlaceholder}>
              <View style={styles.scanFrame}>
                <ScanLine size={30} color={colors.primary} />
              </View>
              <Text style={styles.captureTitle}>{t('scan.scanReceipt')}</Text>
              <Text style={styles.captureHint}>{t('scan.scanHint')}</Text>
            </View>
          )}

          <View style={styles.captureActions}>
            <PrimaryButton label={t('scan.takePhoto')} icon={Camera} onPress={takePhoto} style={styles.flex} />
            <PrimaryButton
              label={t('scan.library')}
              icon={ImageIcon}
              tone="secondary"
              onPress={pickFromLibrary}
              style={styles.flex}
            />
          </View>
          <GhostButton label={t('scan.sample')} icon={Sparkles} onPress={useSample} />
        </Card>
      ) : (
        <Card style={styles.captureCard}>
          <Text style={styles.inputLabel}>{t('scan.rawText')}</Text>
          <TextInput
            value={ocrText}
            onChangeText={setOcrText}
            placeholder={t('scan.pastePlaceholder')}
            placeholderTextColor={colors.textFaint}
            multiline
            style={styles.textArea}
            textAlignVertical="top"
          />
          <View style={styles.captureActions}>
            <PrimaryButton
              label={t('scan.parse')}
              icon={Type}
              onPress={() => parseText(ocrText)}
              disabled={!ocrText.trim()}
              style={styles.flex}
            />
            <PrimaryButton
              label={t('scan.sampleShort')}
              icon={Sparkles}
              tone="secondary"
              onPress={useSample}
              style={styles.flex}
            />
          </View>
        </Card>
      )}

      {busy ? (
        <Card style={styles.busyCard}>
          <ActivityIndicator color={colors.primary} />
          <Text style={styles.busyText}>{stage || t('scan.working')}</Text>
        </Card>
      ) : null}

      {error ? (
        <Card style={[styles.busyCard, { borderColor: 'rgba(248,113,113,0.4)' }]}>
          <Text style={styles.errorText}>{error}</Text>
          <GhostButton label={t('scan.dismiss')} onPress={() => setError(null)} />
        </Card>
      ) : null}

      {draft ? (
        <Card style={styles.draftCard}>
          <View style={styles.draftHeader}>
            <View style={styles.draftTitleRow}>
              <Text style={styles.draftTitle}>{t('scan.review')}</Text>
              <Pill
                label={isAIMode(parseMode) ? t('scan.aiParsed') : t('scan.heuristic')}
                tone={isAIMode(parseMode) ? 'success' : 'info'}
              />
            </View>
            <Pressable onPress={reset} hitSlop={10}>
              <X size={18} color={colors.textMuted} />
            </Pressable>
          </View>

          <Field
            label={t('scan.merchant')}
            value={draft.merchant}
            onChangeText={(v) => setDraft({ ...draft, merchant: v })}
          />
          <Field
            label={t('scan.date')}
            value={draft.date}
            onChangeText={(v) => setDraft({ ...draft, date: v })}
          />

          <Text style={styles.inputLabel}>{t('scan.category')}</Text>
          <View style={styles.chips}>
            {CATEGORIES.map((category) => {
              const active = draft.category === category;
              return (
                <Pressable
                  key={category}
                  onPress={() => setDraft({ ...draft, category })}
                  style={[
                    styles.chip,
                    active && {
                      backgroundColor: `${categoryColors[category]}22`,
                      borderColor: categoryColors[category],
                    },
                  ]}
                >
                  <Text style={[styles.chipText, active && { color: categoryColors[category] }]}>
                    {categoryLabel(category)}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Divider />

          <View style={styles.itemsHeader}>
            <Text style={styles.inputLabel}>{t('scan.items', { n: draft.items.length })}</Text>
            <Text style={styles.itemsTotal}>{formatCurrency(draft.total)}</Text>
          </View>

          {draft.items.length === 0 ? (
            <Text style={styles.muted}>{t('scan.noItems')}</Text>
          ) : (
            draft.items.map((item, index) => (
              <View key={`${item.name}-${index}`} style={styles.itemRow}>
                <TextInput
                  value={item.name}
                  onChangeText={(v) => updateDraftItem(index, { name: v })}
                  style={[styles.itemName, styles.inlineInput]}
                  placeholderTextColor={colors.textFaint}
                />
                <TextInput
                  value={String(item.price)}
                  onChangeText={(v) => updateDraftItem(index, { price: v.replace(',', '.') })}
                  keyboardType="decimal-pad"
                  style={[styles.itemPrice, styles.inlineInput]}
                />
              </View>
            ))
          )}

          <PrimaryButton
            label={t('scan.saveReceipt')}
            icon={Check}
            onPress={saveDraft}
            style={{ marginTop: spacing.lg }}
          />
        </Card>
      ) : null}

      <SectionHeader
        title={t('scan.savedReceipts')}
        subtitle={t('scan.savedSummary', { amount: formatCurrency(monthTotal), n: sorted.length })}
      />

      {sorted.length === 0 ? (
        <Card>
          <EmptyState
            icon={Receipt}
            title={t('scan.noReceipts')}
            message={t('scan.noReceiptsMsg')}
          />
        </Card>
      ) : (
        <View style={styles.list}>
          {sorted.map((receipt) => {
            const expanded = expandedId === receipt.id;
            return (
              <Card key={receipt.id} padded={false}>
                <Pressable
                  onPress={() => setExpandedId(expanded ? null : receipt.id)}
                  style={({ pressed }) => [styles.receiptRow, pressed && { backgroundColor: colors.surfaceAlt }]}
                >
                  <View
                    style={[
                      styles.receiptIcon,
                      { backgroundColor: `${categoryColors[receipt.category] || colors.primary}22` },
                    ]}
                  >
                    <Text style={styles.receiptInitial}>{receipt.merchant?.[0]?.toUpperCase() || '?'}</Text>
                  </View>
                  <View style={styles.receiptText}>
                    <Text style={styles.receiptMerchant} numberOfLines={1}>
                      {receipt.merchant}
                    </Text>
                    <Text style={styles.receiptMeta}>
                      {formatDateLong(receipt.date)} В· {categoryLabel(receipt.category)}
                    </Text>
                  </View>
                  <View style={styles.receiptRight}>
                    <Text style={styles.receiptAmount}>{formatCurrency(receipt.total)}</Text>
                    <Text style={styles.receiptItems}>
                      {t('scan.itemsCount', { n: receipt.items?.length || 0 })}
                    </Text>
                  </View>
                </Pressable>

                {expanded ? (
                  <View style={styles.expanded}>
                    {(receipt.items || []).map((item, index) => (
                      <View key={`${receipt.id}-${index}`} style={styles.expandedRow}>
                        <Text style={styles.expandedName} numberOfLines={1}>
                          {item.name}
                        </Text>
                        <Text style={styles.expandedPrice}>{formatCurrency(item.price)}</Text>
                      </View>
                    ))}
                    <View style={styles.expandedFooter}>
                      <Pill
                        label={receipt.source === 'camera' ? t('scan.scanned') : t('scan.manual')}
                        tone="neutral"
                      />
                      <GhostButton
                        label={t('scan.delete')}
                        icon={Trash2}
                        onPress={() => confirmDelete(receipt)}
                      />
                    </View>
                  </View>
                ) : null}
              </Card>
            );
          })}
        </View>
      )}
    </Screen>
  );
}

function Field({ label, value, onChangeText }) {
  return (
    <View style={styles.field}>
      <Text style={styles.inputLabel}>{label}</Text>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        style={styles.input}
        placeholderTextColor={colors.textFaint}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: spacing.sm,
    paddingBottom: spacing.lg,
  },
  eyebrow: { ...typography.micro, color: colors.primary, textTransform: 'uppercase' },
  title: { ...typography.title, color: colors.text, marginTop: 4 },

  captureCard: { marginTop: spacing.lg, gap: spacing.md },
  capturePlaceholder: { alignItems: 'center', paddingVertical: spacing.xl, gap: spacing.sm },
  scanFrame: {
    width: 76,
    height: 76,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  captureTitle: { ...typography.section, color: colors.text },
  captureHint: {
    ...typography.caption,
    color: colors.textFaint,
    textAlign: 'center',
    lineHeight: 18,
    paddingHorizontal: spacing.lg,
  },
  preview: {
    width: '100%',
    height: 190,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceAlt,
    // Neutral white outline at 10%: a tinted border would fringe the photo edge.
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  captureActions: { flexDirection: 'row', gap: spacing.sm },
  flex: { flex: 1 },

  inputLabel: { ...typography.micro, color: colors.textFaint, textTransform: 'uppercase', marginBottom: 6 },
  textArea: {
    minHeight: 150,
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    color: colors.text,
    ...typography.caption,
    lineHeight: 19,
  },
  input: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 11,
    color: colors.text,
    ...typography.body,
  },
  field: { marginBottom: spacing.md },

  busyCard: {
    marginTop: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderColor: colors.primaryBorder,
  },
  busyText: { ...typography.caption, color: colors.textMuted, flex: 1 },
  errorText: { ...typography.caption, color: colors.danger, flex: 1, lineHeight: 18 },

  draftCard: { marginTop: spacing.lg, gap: spacing.sm, borderColor: colors.primaryBorder },
  draftHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  draftTitleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  draftTitle: { ...typography.section, color: colors.text },

  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.md },
  chip: {
    paddingHorizontal: spacing.md,
    paddingVertical: 7,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceAlt,
  },
  chipText: { ...typography.micro, color: colors.textMuted, textTransform: 'none', letterSpacing: 0 },

  itemsHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  itemsTotal: { ...typography.section, color: colors.primary },
  itemRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm },
  inlineInput: {
    backgroundColor: colors.surfaceAlt,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    paddingVertical: 9,
    color: colors.text,
    ...typography.caption,
  },
  itemName: { flex: 1 },
  itemPrice: { width: 84, textAlign: 'right' },

  list: { gap: spacing.md },
  receiptRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg },
  receiptIcon: { width: 38, height: 38, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  receiptInitial: { ...typography.section, color: colors.text },
  receiptText: { flex: 1 },
  receiptMerchant: { ...typography.body, color: colors.text, fontWeight: '600' },
  receiptMeta: { ...typography.micro, color: colors.textFaint, marginTop: 2, letterSpacing: 0, textTransform: 'none' },
  receiptRight: { alignItems: 'flex-end' },
  receiptAmount: { ...typography.body, color: colors.text, fontWeight: '700' },
  receiptItems: { ...typography.micro, color: colors.textFaint, letterSpacing: 0, textTransform: 'none' },

  expanded: {
    borderTopWidth: 1,
    borderTopColor: colors.borderSoft,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  expandedRow: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.md },
  expandedName: { ...typography.caption, color: colors.textMuted, flex: 1 },
  expandedPrice: { ...typography.caption, color: colors.text },
  expandedFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
  },

  muted: { ...typography.caption, color: colors.textFaint },
});
