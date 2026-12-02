import { useFocusEffect } from 'expo-router';
import { ReactNode, useCallback, useRef, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';

export const colors = {
  paper: '#FBF4E7', card: '#FFFBF2', ink: '#332735', muted: '#625461',
  softBlue: '#E0EDF6', blueTile: '#B7D1E6', pink: '#F9DBE5', accent: '#8E3251',
  rule: '#D8C4CC', error: '#9B252E',
};

const tileColors = [colors.blueTile, '#C1D8EA', '#ADCADF', '#C7DDEE'];
const displayFont = Platform.OS === 'ios' ? 'Georgia' : 'serif';

function ScreenTitle({ title }: { title: string }) {
  return <View style={styles.titleCard}>
    <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden
      style={StyleSheet.absoluteFill}>
      {Array.from({ length: 4 }, (_, row) => <View key={row} style={styles.tileRow}>
        {Array.from({ length: 10 }, (_, column) => <View key={column} style={[styles.tile, {
          backgroundColor: (row + column) % 2 ? tileColors[(row + Math.floor(column / 2)) % tileColors.length] : colors.paper,
        }]} />)}
      </View>)}
    </View>
    <Text accessible={false} accessibilityElementsHidden importantForAccessibility="no"
      style={[styles.titleDecoration, styles.cherries]}>🍒</Text>
    <Text accessibilityRole="header" style={styles.title}>{title}</Text>
    <Text accessible={false} accessibilityElementsHidden importantForAccessibility="no"
      style={[styles.titleDecoration, styles.heart]}>♥</Text>
  </View>;
}

export function Screen({ title, caption, children }: { title: string; caption?: string; children: ReactNode }) {
  return <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.screen}>
      <ScreenTitle title={title} />
      {caption && <Copy muted>{caption}</Copy>}
      {children}
    </ScrollView>
  </KeyboardAvoidingView>;
}

export function Card({ children, tint }: { children: ReactNode; tint?: boolean }) {
  return <View style={[styles.card, tint && styles.tintedCard]}>{children}</View>;
}
export function Row({ children }: { children: ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}
export function Heading({ children }: { children: ReactNode }) {
  return <Text style={styles.heading} accessibilityRole="header">{children}</Text>;
}
export function Copy({ children, muted }: { children: ReactNode; muted?: boolean }) {
  return <Text style={[styles.copy, muted && { color: colors.muted }]}>{children}</Text>;
}
export function Button({ label, onPress, secondary, disabled }: {
  label: string; onPress: () => void; secondary?: boolean; disabled?: boolean;
}) {
  return <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled}
    onPress={onPress} style={({ pressed }) => [styles.button, secondary && styles.secondary, (pressed || disabled) && { opacity: 0.65 }]}>
    <Text style={[styles.buttonText, secondary && { color: colors.ink }]}>{label}</Text>
  </Pressable>;
}
export function Field({ label, value, onChange, placeholder, multiline, numeric }: {
  label: string; value: string; onChange: (value: string) => void; placeholder?: string; multiline?: boolean; numeric?: boolean;
}) {
  return <View style={{ gap: 5 }}>
    <Copy>{label}</Copy>
    <TextInput accessibilityLabel={label} value={value} onChangeText={onChange} placeholder={placeholder}
      placeholderTextColor={colors.muted} multiline={multiline} keyboardType={numeric ? 'decimal-pad' : 'default'}
      style={[styles.input, multiline && { minHeight: 100, textAlignVertical: 'top' }]} />
  </View>;
}

export function Failure({ message }: { message: string }) {
  return message ? <Text accessibilityRole="alert" style={styles.error}>{message}</Text> : null;
}

export function useResource<T>(load: () => Promise<T>) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  useFocusEffect(useCallback(() => {
    let active = true;
    setLoading(true);
    setError('');
    load().then(value => { if (active) setData(value); })
      .catch(cause => { if (active) setError(String(cause.message)); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [load, revision]));
  return { data, error, loading, refresh: () => setRevision(value => value + 1) };
}
export function LoadStatus({ loading, error, refresh }: { loading: boolean; error: string; refresh: () => void }) {
  if (loading) return <ActivityIndicator accessibilityLabel="Loading" color={colors.accent} />;
  return error ? <Card><Failure message={error} /><Button label="Retry" secondary onPress={refresh} /></Card> : null;
}
export function useSave() {
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  const inFlight = useRef(false);
  async function run(action: () => Promise<unknown>) {
    if (inFlight.current) return;
    inFlight.current = true;
    setPending(true);
    setError('');
    try { await action(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'The action failed.'); }
    finally { inFlight.current = false; setPending(false); }
  }
  return { run, error, pending };
}

const styles = StyleSheet.create({
  fill: { flex: 1, backgroundColor: colors.paper },
  screen: { padding: 20, paddingBottom: 40, gap: 14, width: '100%', maxWidth: 680, alignSelf: 'center' },
  titleCard: { minHeight: 106, alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
    borderRadius: 22, borderWidth: 1, borderColor: '#A8C0D3', backgroundColor: colors.softBlue, padding: 13 },
  tileRow: { flex: 1, flexDirection: 'row' },
  tile: { flex: 1, borderWidth: StyleSheet.hairlineWidth, borderColor: '#AFC4D344' },
  title: { alignSelf: 'center', maxWidth: '82%', backgroundColor: colors.card, borderRadius: 23,
    overflow: 'hidden', paddingHorizontal: 17, paddingVertical: 6, textAlign: 'center',
    fontSize: 36, fontFamily: displayFont, fontStyle: 'italic', fontWeight: '700', color: colors.ink },
  titleDecoration: { position: 'absolute', fontSize: 22 },
  cherries: { left: 9, top: 7, transform: [{ rotate: '-12deg' }] },
  heart: { right: 12, bottom: 7, color: '#B53C50', transform: [{ rotate: '12deg' }] },
  heading: { fontSize: 21, fontFamily: displayFont, fontWeight: '700', color: colors.ink },
  copy: { fontSize: 16, color: colors.ink, lineHeight: 23 },
  card: { backgroundColor: colors.card, borderColor: colors.rule, borderWidth: 1, borderRadius: 18, padding: 16, gap: 12 },
  tintedCard: { backgroundColor: colors.pink, borderColor: '#E4B6C6' },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  button: { backgroundColor: colors.accent, borderRadius: 15, paddingHorizontal: 13, paddingVertical: 11, minHeight: 44, justifyContent: 'center' },
  secondary: { backgroundColor: colors.softBlue },
  buttonText: { color: '#FFFFFF', fontWeight: '700', fontSize: 15 },
  input: { backgroundColor: '#FFFDF8', borderWidth: 1, borderColor: '#AA8F9C', borderRadius: 12, color: colors.ink, minHeight: 46, fontSize: 16, paddingHorizontal: 12, paddingVertical: 10 },
  error: { color: colors.error, fontSize: 16 },
});
