import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { supabase } from '../lib/supabase';

type UserRole = 'passenger' | 'driver' | 'admin';

function normalizeRole(value?: string | null): UserRole {
  const v = (value ?? '').toString().trim().toLowerCase();
  if (v === 'admin' || v === 'administrador') return 'admin';
  if (v === 'driver' || v === 'conductor' || v === 'moto') return 'driver';
  return 'passenger';
}

function routeForRole(role: UserRole): '/home' | '/driver' | '/admin' {
  if (role === 'admin') return '/admin';
  if (role === 'driver') return '/driver';
  return '/home';
}

export default function LoginScreen() {
  const router = useRouter();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [selectedRole, setSelectedRole] = useState<UserRole>('passenger');
  const [isSignUp, setIsSignUp] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function resolveUserRole(userId: string, metadataRole?: unknown): Promise<UserRole> {
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', userId)
        .maybeSingle();

      if (!error && data?.role) {
        return normalizeRole(String(data.role));
      }
    } catch {
      // Si aún no existe la tabla profiles, cae al rol en metadata o seleccionado
    }

    if (typeof metadataRole === 'string' && metadataRole.trim()) {
      return normalizeRole(metadataRole);
    }
    return selectedRole;
  }

  async function handleSubmit() {
    setErrorMsg(null);
    setMessage(null);

    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setErrorMsg('Ingresa tu correo y contraseña.');
      return;
    }

    setLoading(true);
    try {
      if (isSignUp) {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: { role: selectedRole },
          },
        });
        if (error) {
          setErrorMsg(error.message);
          return;
        }

        if (data.user) {
          await supabase.from('profiles').upsert(
            { id: data.user.id, role: selectedRole },
            { onConflict: 'id' }
          );
        }

        setMessage('Cuenta creada. Si tu proyecto pide confirmación por correo, revísalo o inicia sesión.');
        setIsSignUp(false);
        return;
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email: cleanEmail,
        password,
      });

      if (error || !data.user) {
        setErrorMsg(error?.message ?? 'No se pudo iniciar sesión.');
        return;
      }

      const role = await resolveUserRole(data.user.id, data.user.user_metadata?.role);
      router.replace(routeForRole(role));
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error de autenticación');
    } finally {
      setLoading(false);
    }
  }

  return (
    <View style={styles.screen}>
      <View style={styles.card}>
        <Text style={styles.brand}>kliccaGo</Text>
        <Text style={styles.subtitle}>
          {isSignUp ? 'Crear cuenta · Municipio Mauroa' : 'Iniciar sesión · Municipio Mauroa'}
        </Text>

        <Text style={styles.label}>Rol inicial</Text>
        <View style={styles.roleRow}>
          {(
            [
              ['passenger', 'Pasajero'],
              ['driver', 'Conductor'],
              ['admin', 'Admin'],
            ] as [UserRole, string][]
          ).map(([roleKey, label]) => {
            const active = selectedRole === roleKey;
            return (
              <Pressable
                key={roleKey}
                style={[styles.roleChip, active && styles.roleChipActive]}
                onPress={() => setSelectedRole(roleKey)}
              >
                <Text style={[styles.roleText, active && styles.roleTextActive]}>
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.label}>Correo</Text>
        <TextInput
          style={styles.input}
          value={email}
          onChangeText={setEmail}
          placeholder="correo@ejemplo.com"
          placeholderTextColor="#64748B"
          autoCapitalize="none"
          keyboardType="email-address"
        />

        <Text style={styles.label}>Contraseña</Text>
        <TextInput
          style={styles.input}
          value={password}
          onChangeText={setPassword}
          placeholder="••••••••"
          placeholderTextColor="#64748B"
          secureTextEntry
        />

        {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}
        {message ? <Text style={styles.infoText}>{message}</Text> : null}

        <Pressable style={styles.btn} onPress={handleSubmit} disabled={loading}>
          {loading ? (
            <ActivityIndicator color="#0F172A" />
          ) : (
            <Text style={styles.btnText}>
              {isSignUp ? 'Registrarme' : 'Entrar'}
            </Text>
          )}
        </Pressable>

        <Pressable
          style={styles.btnSecondary}
          onPress={() => {
            setIsSignUp((prev) => !prev);
            setErrorMsg(null);
            setMessage(null);
          }}
        >
          <Text style={styles.btnSecondaryText}>
            {isSignUp ? 'Ya tengo cuenta · Iniciar sesión' : 'Crear cuenta nueva'}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#0B1324',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 16,
  },
  card: {
    width: '100%',
    backgroundColor: '#162438',
    borderRadius: 16,
    padding: 20,
    maxWidth: 420,
    borderWidth: 1,
    borderColor: '#273C5B',
  },
  brand: {
    color: '#38BDF8',
    fontSize: 28,
    fontWeight: '800',
  },
  subtitle: {
    color: '#94A3B8',
    fontSize: 13,
    marginTop: 2,
    marginBottom: 16,
  },
  label: {
    color: '#E2E8F0',
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 6,
    marginTop: 6,
  },
  roleRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  roleChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 10,
    backgroundColor: '#0F172A',
    borderWidth: 1,
    borderColor: '#334155',
    alignItems: 'center',
  },
  roleChipActive: {
    backgroundColor: '#1D4ED8',
    borderColor: '#60A5FA',
  },
  roleText: {
    color: '#CBD5E1',
    fontSize: 13,
    fontWeight: '600',
  },
  roleTextActive: {
    color: '#FFFFFF',
  },
  input: {
    backgroundColor: '#0F172A',
    color: '#FFF',
    borderRadius: 10,
    padding: 12,
    borderWidth: 1,
    borderColor: '#334155',
    marginBottom: 6,
  },
  errorText: {
    color: '#FCA5A5',
    fontSize: 13,
    marginTop: 6,
  },
  infoText: {
    color: '#86EFAC',
    fontSize: 13,
    marginTop: 6,
  },
  btn: {
    backgroundColor: '#38BDF8',
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 14,
  },
  btnText: {
    color: '#0F172A',
    fontSize: 16,
    fontWeight: 'bold',
  },
  btnSecondary: {
    marginTop: 12,
    paddingVertical: 10,
    alignItems: 'center',
  },
  btnSecondaryText: {
    color: '#94A3B8',
    fontSize: 14,
    fontWeight: '600',
  },
});