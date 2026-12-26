import { router } from 'expo-router';
import { useState } from 'react';
import {
    ActivityIndicator,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import { supabase } from '../lib/supabase'; // Ajusta la ruta si tu archivo está en otro lugar

export default function LoginScreen() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const showMessage = (msg: string) => {
    if (typeof window !== 'undefined' && window.alert) {
      window.alert(msg);
    }
  };

  const handleLogin = async () => {
    if (!email.trim() || !password.trim()) {
      showMessage('Ingresa tu correo y contraseña.');
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) {
        showMessage('Error al entrar: ' + error.message);
        return;
      }

      router.replace('/home');
    } finally {
      setLoading(false);
    }
  };

  const handleSignUp = async () => {
    if (!email.trim() || !password.trim()) {
      showMessage('Ingresa un correo y una contraseña (mín. 6 caracteres).');
      return;
    }

    setLoading(true);
    try {
      const { error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
      });

      if (error) {
        showMessage('Error al registrarte: ' + error.message);
        return;
      }

      showMessage('Cuenta creada. Si no te deja entrar aún, revisa tu correo para confirmarla.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={styles.brand}>KliccaGo</Text>
      <Text style={styles.subtitle}>Inicia sesión para viajar o enviar</Text>

      <View style={styles.card}>
        <Text style={styles.label}>Correo</Text>
        <TextInput
          style={styles.input}
          placeholder="tu@correo.com"
          placeholderTextColor="#64748B"
          autoCapitalize="none"
          keyboardType="email-address"
          value={email}
          onChangeText={setEmail}
        />

        <Text style={styles.label}>Contraseña</Text>
        <TextInput
          style={styles.input}
          placeholder="Tu contraseña"
          placeholderTextColor="#64748B"
          secureTextEntry
          value={password}
          onChangeText={setPassword}
        />

        <TouchableOpacity style={styles.btn} onPress={handleLogin} disabled={loading}>
          {loading ? (
            <ActivityIndicator color="#0F172A" />
          ) : (
            <Text style={styles.btnText}>Entrar</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity style={styles.btnSecondary} onPress={handleSignUp} disabled={loading}>
          <Text style={styles.btnSecondaryText}>Crear cuenta</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0F172A', justifyContent: 'center', padding: 20 },
  brand: { fontSize: 38, fontWeight: 'bold', color: '#38BDF8', textAlign: 'center' },
  subtitle: { fontSize: 15, color: '#CBD5E1', textAlign: 'center', marginBottom: 24 },
  card: { backgroundColor: '#1E293B', borderRadius: 16, padding: 20, maxWidth: 420, width: '100%', alignSelf: 'center' },
  label: { color: '#E2E8F0', fontSize: 14, fontWeight: '600', marginBottom: 6, marginTop: 12 },
  input: { backgroundColor: '#0F172A', color: '#FFF', borderRadius: 10, padding: 12 },
  btn: { backgroundColor: '#38BDF8', paddingVertical: 14, borderRadius: 12, alignItems: 'center', marginTop: 20 },
  btnText: { color: '#0F172A', fontSize: 16, fontWeight: 'bold' },
  btnSecondary: { marginTop: 12, paddingVertical: 10, alignItems: 'center' },
  btnSecondaryText: { color: '#94A3B8', fontSize: 14, fontWeight: '600' },
});