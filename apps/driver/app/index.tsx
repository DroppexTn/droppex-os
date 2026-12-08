import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { type ApiHealth, fetchApiHealth } from '../src/api-health';
import { API_URL } from '../src/config';

const DEPENDENCY_LABELS: Record<string, string> = {
  database: 'PostgreSQL',
  redis: 'Redis',
  storage: 'Stockage S3',
};

/** Accueil provisoire du squelette : contrôle de la communication avec l'API (`GET /health`). */
export default function HomeScreen() {
  const [health, setHealth] = useState<ApiHealth | null>(null);
  const [checking, setChecking] = useState(true);
  const lastCheck = useRef(0);

  // Lance la vérification ; l'état ne change qu'à la réponse (`checking` vaut déjà true au montage).
  const start = useCallback(() => {
    const id = ++lastCheck.current;
    void fetchApiHealth().then((result) => {
      // Seule la vérification la plus récente s'affiche
      if (id !== lastCheck.current) return;
      setHealth(result);
      setChecking(false);
    });
  }, []);

  const check = () => {
    setChecking(true);
    start();
  };

  useEffect(() => {
    start();
    const checks = lastCheck;
    return () => {
      checks.current++; // ignore la réponse en cours si l'écran est retiré
    };
  }, [start]);

  return (
    <View style={styles.container}>
      <Text style={styles.title}>Droppex Livreur</Text>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Communication avec l'API</Text>
        <Text style={styles.muted}>{API_URL}/health</Text>

        <View accessibilityLiveRegion="polite" style={styles.result}>
          {health === null ? (
            <ActivityIndicator />
          ) : !health.reachable ? (
            <>
              <Text style={[styles.status, styles.down]}>API injoignable</Text>
              <Text style={styles.muted}>
                Vérifier que l'API tourne (pnpm dev), que le téléphone est sur le même réseau que le
                PC, le pare-feu Windows (port 3000) et EXPO_PUBLIC_API_URL.
              </Text>
            </>
          ) : (
            <>
              <Text
                style={[styles.status, health.report.status === 'ok' ? styles.up : styles.down]}
              >
                {health.report.status === 'ok'
                  ? 'API joignable, tous les services répondent'
                  : 'API joignable, service en panne'}
              </Text>
              {Object.entries(health.report.dependencies).map(([name, state]) => (
                <Text key={name} style={state === 'up' ? styles.up : styles.down}>
                  {DEPENDENCY_LABELS[name] ?? name} : {state === 'up' ? 'OK' : 'en panne'}
                </Text>
              ))}
            </>
          )}
        </View>

        <Pressable
          accessibilityRole="button"
          accessibilityState={{ disabled: checking }}
          disabled={checking}
          onPress={check}
          style={({ pressed }) => [styles.button, (pressed || checking) && styles.buttonDimmed]}
        >
          <Text style={styles.buttonText}>{checking ? 'Vérification…' : 'Vérifier'}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 24, padding: 24 },
  title: { fontSize: 24, fontWeight: '600' },
  card: {
    alignSelf: 'stretch',
    gap: 8,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#d4d4d4',
  },
  cardTitle: { fontSize: 16, fontWeight: '600' },
  muted: { fontSize: 13, color: '#737373' },
  result: { gap: 4, minHeight: 48, justifyContent: 'center' },
  status: { fontSize: 15, fontWeight: '600' },
  up: { color: '#15803d' },
  down: { color: '#b91c1c' },
  button: {
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 8,
    backgroundColor: '#171717',
  },
  buttonDimmed: { opacity: 0.6 },
  buttonText: { color: '#fafafa', fontWeight: '600' },
});
