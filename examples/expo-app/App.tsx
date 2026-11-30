/**
 * The Localaze React Native SDK, end to end, against the contract's stub server.
 *
 *   npm run stub-server   (in another terminal; needs Dart)
 *   npm run ios           (or android, or web)
 *
 * Pick what the server offers, ask for an update, and watch the policy and the
 * signature check decide. Text changes only when the catalog is applied.
 */
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import {
  deviceLocale,
  LocalazeController,
  LocalazeProvider,
  nativeConfig,
  useLocalaze,
  useLocalazeController,
  useLocalazeState,
} from '@localaze/react-native';

import { Localaze } from './src/localaze.g';

// The iOS simulator and the web reach the host as localhost; the Android
// emulator reaches it as 10.0.2.2.
const stub = Platform.OS === 'android' ? 'http://10.0.2.2:8787' : 'http://localhost:8787';

// What the SDK swallowed, newest first, shown on screen.
let diagnostics: readonly string[] = [];
const diagnosticListeners = new Set<() => void>();
const diagnosticStore = {
  subscribe: (listener: () => void) => {
    diagnosticListeners.add(listener);
    return () => void diagnosticListeners.delete(listener);
  },
  get: () => diagnostics,
};

const config = nativeConfig({
  apiKey: 'demo-key',
  baseUrl: stub,
  onDiagnostic: (message) => {
    console.log(`[localaze] ${message}`);
    diagnostics = [message, ...diagnostics].slice(0, 6);
    diagnosticListeners.forEach((listener) => listener());
  },
});

// deviceLocale reads Intl, and iOS reports only languages the app declares in
// CFBundleLocalizations. Expo Go declares English alone, so in Expo Go it falls
// back to the source language; EXPO_PUBLIC_LOCALE=ru picks one for the demo.
const controller = new LocalazeController({
  create: (locale) => Localaze.forLocale(locale, config),
  initialLocale:
    process.env.EXPO_PUBLIC_LOCALE ?? deviceLocale(Localaze.supportedLocales, Localaze.sourceLocale),
  supportedLocales: Localaze.supportedLocales,
});

const useT = () => useLocalaze<Localaze>();

export default function App() {
  return (
    <LocalazeProvider controller={controller}>
      <Screen />
      <StatusBar style="auto" />
    </LocalazeProvider>
  );
}

const SCENARIOS = ['base', 'patch', 'minor', 'retyped', 'major'] as const;

function Screen() {
  const t = useT();
  const state = useLocalazeState<Localaze>();
  const localaze = useLocalazeController<Localaze>();
  const [count, setCount] = useState(1);
  const [scenario, setScenario] = useState<string>('base');
  const due = useMemo(() => new Date(Date.UTC(2026, 2, 1)), []);
  const reported = useSyncExternalStore(diagnosticStore.subscribe, diagnosticStore.get);

  useEffect(() => {
    fetch(`${stub}/control/scenarios`)
      .then((response) => response.json())
      .then((body: { current: string }) => setScenario(body.current))
      .catch(() => setScenario('nothing (stub server unreachable)'));
  }, []);

  async function serve(name: string) {
    try {
      await fetch(`${stub}/control/serve/${name}`);
      setScenario(name);
    } catch {
      setScenario(`${name} (stub server unreachable)`);
    }
  }

  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Text style={styles.title}>Localaze</Text>

      <Section label="Rendered">
        <Text style={styles.text} testID="sign-out">{t.authSignOut}</Text>
        <Text style={styles.text}>{t.authWelcome({ name: state.locale === 'ru' ? 'Аян' : 'Ayan' })}</Text>
        <Text style={styles.text}>{t.billingDue({ when: due })}</Text>
        <Text style={styles.text} testID="unread">{t.inboxUnread({ count })}</Text>
        <Row>
          <Button label="−" onPress={() => setCount((c) => Math.max(0, c - 1))} />
          <Text style={styles.mono}>count = {count}</Text>
          <Button label="+" onPress={() => setCount((c) => c + 1)} />
        </Row>
      </Section>

      <Section label="Locale">
        <Row>
          {Localaze.supportedLocales.map((locale) => (
            <Button
              key={locale}
              label={locale}
              selected={state.locale === locale}
              onPress={() => void localaze.setLocale(locale)}
            />
          ))}
        </Row>
      </Section>

      <Section label={`Stub server offers: ${scenario}`}>
        <Row>
          {SCENARIOS.map((name) => (
            <Button key={name} label={name} selected={scenario === name} onPress={() => void serve(name)} />
          ))}
        </Row>
        <Row>
          <Button label="Check for update" onPress={() => void localaze.update()} />
          <Button label="Apply now" disabled={!state.hasPending} onPress={() => localaze.applyPending()} />
        </Row>
      </Section>

      <Section label="Status">
        <Text style={styles.mono} testID="status">
          rendering {state.version} · generated from {Localaze.generatedFrom}
        </Text>
        <Text style={styles.mono}>last fetch: {state.lastFetch.outcome}</Text>
        {state.lastFetch.detail ? <Text style={styles.detail}>{state.lastFetch.detail}</Text> : null}
        {state.hasPending ? <Text style={styles.detail}>A newer catalog is waiting; it applies on next launch.</Text> : null}
      </Section>

      {reported.length > 0 ? (
        <Section label="Diagnostics">
          {reported.map((message, index) => (
            <Text key={index} style={styles.detail}>
              {message}
            </Text>
          ))}
        </Section>
      ) : null}
    </ScrollView>
  );
}

function Section({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View style={styles.section}>
      <Text style={styles.label}>{label}</Text>
      {children}
    </View>
  );
}

function Row({ children }: { children: React.ReactNode }) {
  return <View style={styles.row}>{children}</View>;
}

function Button(props: { label: string; onPress: () => void; selected?: boolean; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={props.disabled}
      onPress={props.onPress}
      style={[styles.button, props.selected && styles.selected, props.disabled && styles.disabled]}
    >
      <Text style={[styles.buttonText, props.selected && styles.selectedText]}>{props.label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  page: { padding: 20, paddingTop: 64, gap: 16, backgroundColor: '#fff' },
  title: { fontSize: 28, fontWeight: '700' },
  section: { gap: 8, padding: 12, borderRadius: 10, backgroundColor: '#f4f4f6' },
  label: { fontSize: 12, fontWeight: '600', color: '#666', textTransform: 'uppercase' },
  text: { fontSize: 17 },
  mono: { fontFamily: Platform.select({ ios: 'Menlo', default: 'monospace' }), fontSize: 13 },
  detail: { fontSize: 12, color: '#555' },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  button: { paddingHorizontal: 12, paddingVertical: 8, borderRadius: 8, backgroundColor: '#e2e2e8' },
  selected: { backgroundColor: '#5b3fd6' },
  selectedText: { color: '#fff' },
  disabled: { opacity: 0.4 },
  buttonText: { fontSize: 14 },
});
