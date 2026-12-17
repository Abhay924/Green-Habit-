import React, { useState } from 'react';
import { SafeAreaView, View, Text, TextInput, TouchableOpacity, StyleSheet, ScrollView } from 'react-native';
import { enqueueHabitDraft, flushHabitDrafts } from './src/offline/draftQueue';

const API_URL = 'http://localhost:5000/api/v1';

export default function App() {
  const [token, setToken] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [categoryCode, setCategoryCode] = useState('TREE_PLANTATION');
  const [notes, setNotes] = useState('');
  const [qrInput, setQrInput] = useState('');
  const [status, setStatus] = useState('Ready (Kanpur Pilot Mobile)');

  const handleLogin = async () => {
    try {
      const res = await fetch(`${API_URL}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const json = await res.json();
      if (json.success) {
        setToken(json.data.accessToken);
        setStatus('Signed in! Offline sync ready.');
      } else {
        setStatus(json.error?.message || 'Login failed');
      }
    } catch {
      setStatus('Offline mode: you can still queue habits locally.');
    }
  };

  const submitOrQueueHabit = async () => {
    const draft = {
      id: String(Date.now()),
      categoryCode,
      quantity: 1,
      notes: notes || 'Captured via Green Habit Mobile',
      capturedAt: new Date().toISOString(),
    };
    await enqueueHabitDraft(draft);
    setNotes('');
    if (token) {
      const res = await flushHabitDrafts(API_URL, token);
      setStatus(`Synced: ${res.synced}, Pending offline: ${res.pending}`);
    } else {
      setStatus('Saved to offline draft queue. Will sync once signed in & online.');
    }
  };

  return (
    <SafeAreaView style={styles.root}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.title}>Green Habit Mobile</Text>
        <Text style={styles.sub}>One Nation. One Green Ecosystem. · Kanpur Pilot</Text>
        <Text style={styles.banner}>{status}</Text>

        {!token ? (
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Citizen Sign In</Text>
            <TextInput style={styles.input} placeholder="Email" placeholderTextColor="#64748b" value={email} onChangeText={setEmail} />
            <TextInput style={styles.input} placeholder="Password" placeholderTextColor="#64748b" secureTextEntry value={password} onChangeText={setPassword} />
            <TouchableOpacity style={styles.btn} onPress={handleLogin}>
              <Text style={styles.btnText}>Sign In</Text>
            </TouchableOpacity>
          </View>
        ) : null}

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Log Habit (Offline-First + GPS)</Text>
          <TextInput style={styles.input} placeholder="Category (TREE_PLANTATION)" placeholderTextColor="#64748b" value={categoryCode} onChangeText={setCategoryCode} />
          <TextInput style={styles.input} placeholder="Activity notes" placeholderTextColor="#64748b" value={notes} onChangeText={setNotes} />
          <TouchableOpacity style={styles.btn} onPress={submitOrQueueHabit}>
            <Text style={styles.btnText}>Save & Sync Activity</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.card}>
          <Text style={styles.cardTitle}>Event QR Check-In</Text>
          <TextInput style={styles.input} placeholder="Paste Event QR Secret" placeholderTextColor="#64748b" value={qrInput} onChangeText={setQrInput} />
          <TouchableOpacity style={styles.btnSecondary} onPress={() => setStatus(`QR Check-in queued: ${qrInput}`)}>
            <Text style={styles.btnSecondaryText}>Verify Event Attendance</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#060d0b' },
  container: { padding: 20, gap: 16 },
  title: { fontSize: 24, fontWeight: '700', color: '#10b981' },
  sub: { fontSize: 12, color: '#94a3b8' },
  banner: { backgroundColor: '#0f1d18', color: '#6ee7b7', padding: 12, borderRadius: 10, fontSize: 12 },
  card: { backgroundColor: '#0f1d18', padding: 16, borderRadius: 14, gap: 10, borderWidth: 1, borderColor: '#134e4a' },
  cardTitle: { color: '#f8fafc', fontWeight: '600', fontSize: 15 },
  input: { backgroundColor: '#020617', color: '#f8fafc', padding: 12, borderRadius: 10, fontSize: 14 },
  btn: { backgroundColor: '#10b981', padding: 12, borderRadius: 10, alignItems: 'center' },
  btnText: { color: '#020617', fontWeight: '700' },
  btnSecondary: { backgroundColor: '#1e293b', padding: 12, borderRadius: 10, alignItems: 'center' },
  btnSecondaryText: { color: '#34d399', fontWeight: '600' },
});
