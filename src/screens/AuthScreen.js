import React, { useCallback, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ArrowRight, Lock, Mail, ShieldCheck, User, Wallet } from 'lucide-react-native';

import { PrimaryButton, SegmentedControl } from '../components/buttons';
import { useAuth } from '../AuthContext';
import { t } from '../i18n';
import { isRemoteAuthEnabled } from '../remoteAuth';
import { colors, radius, spacing, typography } from '../theme';

const MODES = [
  { value: 'signin', label: t('auth.signIn') },
  { value: 'signup', label: t('auth.signUp') },
];

export default function AuthScreen() {
  const { signIn, signUp } = useAuth();
  const [mode, setMode] = useState('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const isSignUp = mode === 'signup';

  const switchMode = useCallback((next) => {
    setMode(next);
    setError(null);
  }, []);

  const submit = useCallback(async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      if (isSignUp) {
        await signUp({ name, email, password });
      } else {
        await signIn({ email, password });
      }
    } catch (err) {
      setError(err?.message || t('auth.errGeneric'));
    } finally {
      setBusy(false);
    }
  }, [busy, isSignUp, signUp, signIn, name, email, password]);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.brand}>
            <View style={styles.logo}>
              <Wallet size={26} color={colors.primary} />
            </View>
            <Text style={styles.brandName}>Finexis AI</Text>
            <Text style={styles.tagline}>{t('auth.tagline')}</Text>
          </View>

          <View style={styles.card}>
            <SegmentedControl options={MODES} value={mode} onChange={switchMode} />

            <View style={styles.fields}>
              {isSignUp ? (
                <Field
                  icon={User}
                  placeholder={t('auth.name')}
                  value={name}
                  onChangeText={setName}
                  autoCapitalize="words"
                  textContentType="name"
                />
              ) : null}

              <Field
                icon={Mail}
                placeholder={t('auth.email')}
                value={email}
                onChangeText={setEmail}
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                textContentType="emailAddress"
              />

              <Field
                icon={Lock}
                placeholder={isSignUp ? t('auth.passwordNew') : t('auth.password')}
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                autoCapitalize="none"
                textContentType={isSignUp ? 'newPassword' : 'password'}
                onSubmitEditing={submit}
              />
            </View>

            {error ? <Text style={styles.error}>{error}</Text> : null}

            <PrimaryButton
              label={isSignUp ? t('auth.submitSignUp') : t('auth.submitSignIn')}
              icon={ArrowRight}
              loading={busy}
              onPress={submit}
            />

            <Pressable
              onPress={() => switchMode(isSignUp ? 'signin' : 'signup')}
              style={styles.switchRow}
              accessibilityRole="button"
            >
              <Text style={styles.switchText}>
                {isSignUp ? t('auth.haveAccount') : t('auth.noAccount')}
                <Text style={styles.switchLink}>
                  {isSignUp ? t('auth.linkSignIn') : t('auth.linkSignUp')}
                </Text>
              </Text>
            </Pressable>
          </View>

          <View style={styles.privacy}>
            <ShieldCheck size={14} color={colors.primary} />
            <Text style={styles.privacyText}>
              {isRemoteAuthEnabled() ? t('auth.privacyCloud') : t('auth.privacy')}
            </Text>
          </View>

          <View style={styles.modeRow}>
            <Text style={styles.modeText}>
              {isRemoteAuthEnabled() ? t('auth.cloudBadge') : t('auth.localBadge')}
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function Field({ icon: Icon, ...props }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={[styles.field, focused && styles.fieldFocused]}>
      <Icon size={16} color={focused ? colors.primary : colors.textFaint} />
      <TextInput
        {...props}
        style={styles.input}
        placeholderTextColor={colors.textFaint}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xxl,
    gap: spacing.xl,
  },
  brand: { alignItems: 'center', gap: spacing.sm },
  logo: {
    width: 62,
    height: 62,
    borderRadius: 20,
    backgroundColor: colors.primarySoft,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandName: { ...typography.display, fontSize: 28, color: colors.text },
  tagline: { ...typography.caption, color: colors.textMuted, textAlign: 'center' },

  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.lg,
  },
  fields: { gap: spacing.md },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surfaceAlt,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    minHeight: 50,
  },
  fieldFocused: { borderColor: colors.primaryBorder, backgroundColor: colors.surfaceRaised },
  input: { flex: 1, ...typography.body, color: colors.text, paddingVertical: spacing.md },
  error: { ...typography.caption, color: colors.danger },
  switchRow: { alignItems: 'center' },
  switchText: { ...typography.caption, color: colors.textMuted },
  switchLink: { color: colors.primary, fontWeight: '700' },

  privacy: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  privacyText: { flex: 1, ...typography.micro, color: colors.textFaint, letterSpacing: 0, textTransform: 'none', lineHeight: 16 },
  modeRow: { alignItems: 'center' },
  modeText: { ...typography.micro, color: colors.textFaint, letterSpacing: 0, textTransform: 'none' },
});
