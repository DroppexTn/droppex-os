// TEMPORAIRE (test FCM) : à retirer
import { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { registerForPush } from '../src/push';

export default function HomeScreen() {
  useEffect(() => {
    registerForPush().then((token) => console.log('FCM_TOKEN=' + token), (e: unknown) => console.log('FCM_ERROR=' + String(e)));
  }, []);
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Droppex Livreur</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 24, fontWeight: '600' },
});
