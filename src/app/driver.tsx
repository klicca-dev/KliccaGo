import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { supabase } from '../lib/supabase';
import { useRoleGuard } from '../useRoleGuard';
const ACCEPT_WINDOW_SEC = 60;
const START_WINDOW_SEC = 120;
const MAX_RELEASES = 3;

type Trip = {
  id: string;
  service_type?: string | null;
  pickup_address?: string | null;
  dropoff_address?: string | null;
  price?: number | string | null;
  price_usd?: number | string | null;
  payment_method?: string | null;
  payment_status?: string | null;
  payment_reference?: string | null;
  status: string;
  driver_id?: string | null;
  last_driver_id?: string | null;
  release_count?: number | null;
  accepted_at?: string | null;
  created_at: string;
};

export default function DriverScreen() {
  const [trips, setTrips] = useState<Trip[]>([]);
  const [driverId, setDriverId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejectedIds, setRejectedIds] = useState<string[]>([]);
  const [paymentRefs, setPaymentRefs] = useState<Record<string, string>>({});
  const [now, setNow] = useState(() => Date.now());
const [roleChecked, setRoleChecked] = useState(false);
const [userRole, setUserRole] = useState<string | null>(null);
const { checking: authChecking, authorized } = useRoleGuard(['driver', 'admin']);
useEffect(() => {
  const timer = setInterval(() => setNow(Date.now()), 1000);
  return () => clearInterval(timer);
}, []);
 useEffect(() => {
    let active = true;

    async function verifyDriverRole() {
      const { data: { session } } = await supabase.auth.getSession();
      const user = session?.user;

      if (!user) {
        router.replace('/login');
        return;
      }

      const { data: profile, error } = await supabase
        .from('profiles')
        .select('role, is_active')
        .eq('id', user.id)
        .maybeSingle();

      if (error || !profile) {
        notify(
          'Error de perfil',
          error?.message || 'No se encontró tu fila en profiles.'
        );
        return;
      }

      if (!profile.is_active || !['driver', 'admin'].includes(profile.role)) {
        notify(
          'Acceso restringido',
          `Rol actual: ${profile.role} | Activo: ${String(profile.is_active)}`
        );
        router.replace('/home');
        return;
      }

     if (active) setUserRole(profile.role); if (active) setRoleChecked(true);
    }

    verifyDriverRole();
    return () => { active = false; };
  }, []);
  const notify = (title: string, message: string) => {
    if (typeof window !== 'undefined' && typeof window.alert === 'function') {
      window.alert(`${title}: ${message}`);
    } else {
      Alert.alert(title, message);
    }
  };

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      setDriverId(data?.user?.id ?? null);
    });
  }, []);

  const fetchTrips = useCallback(async () => {
    const { data, error } = await supabase
      .from('trips')
      .select('*')
      .in('status', ['buscando', 'aceptado', 'en_curso'])
      .order('created_at', { ascending: false });

    if (!error && data) {
      setTrips(data as Trip[]);
    }
    setLoading(false);
  }, []);

  const releaseExpiredTrip = useCallback(
    async (trip: Trip) => {
      if (busyId === trip.id) return;
      setBusyId(trip.id);

      const { error } = await supabase.rpc('release_expired_trip', {
        p_trip_id: trip.id,
      });

      if (error) {
        notify('Error al liberar', error.message);
      }

      setBusyId(null);
      await fetchTrips();
    },
    [busyId, fetchTrips]
  );

  useEffect(() => {
    fetchTrips();
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 5000);
    const poller = setInterval(() => {
      fetchTrips();
    }, 5000);

    return () => {
      clearInterval(timer);
      clearInterval(poller);
    };
  }, [fetchTrips]);

  useEffect(() => {
    for (const trip of trips) {
      if (trip.status === 'aceptado' && trip.accepted_at) {
        const elapsedSec = Math.floor(
          (now - new Date(trip.accepted_at).getTime()) / 1000
        );
        if (elapsedSec >= START_WINDOW_SEC) {
          releaseExpiredTrip(trip);
          break;
        }
      }
    }
  }, [now, trips, releaseExpiredTrip]);

  const handleAccept = async (trip: Trip) => {
    setBusyId(trip.id);
    const { error } = await supabase.rpc('accept_trip', {
      p_trip_id: trip.id,
      p_driver_id: driverId,
    });

    if (error) notify('Error', error.message);
    setBusyId(null);
    await fetchTrips();
  };

  const handleStart = async (trip: Trip) => {
    setBusyId(trip.id);
    const { error } = await supabase.rpc('start_trip', {
      p_trip_id: trip.id,
    });

    if (error) notify('Error', error.message);
    setBusyId(null);
    await fetchTrips();
  };

  const handleFinishWithPayment = async (trip: Trip) => {
    const method = (trip.payment_method ?? '').toLowerCase();
    const needsRef = method.includes('pago') || method.includes('zelle');
    const ref = (paymentRefs[trip.id] ?? '').trim();

    if (needsRef && !ref) {
      notify('Pago requerido', 'Ingresa la referencia de pago antes de finalizar.');
      return;
    }

    setBusyId(trip.id);
    const { error } = await supabase.rpc('finish_trip_with_payment', {
      p_trip_id: trip.id,
      p_reference: needsRef ? ref : 'EFECTIVO',
    });

    if (error) {
      notify('Error', error.message);
    } else {
      setPaymentRefs((prev) => {
        const copy = { ...prev };
        delete copy[trip.id];
        return copy;
      });
    }

    setBusyId(null);
    await fetchTrips();
  };

 const handleCancel = async (trip: Trip) => {
  setBusyId(trip.id);
  const { error } = await supabase.rpc('cancel_trip', {
    p_trip_id: trip.id,
  });

  if (error) notify('Error', error.message);
  setBusyId(null);
  await fetchTrips();
};

  const visibleTrips = trips.filter((trip) => {
    if (rejectedIds.includes(trip.id)) return false;

    if (trip.status === 'buscando') {
      if (driverId && trip.last_driver_id === driverId) return false;
      const ageSec = Math.floor(
        (now - new Date(trip.created_at).getTime()) / 1000
      );
      if (ageSec > ACCEPT_WINDOW_SEC) return false;
      return true;
    }

    if (driverId && trip.driver_id && trip.driver_id !== driverId) return false;
    return true;
  });

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Text style={styles.title}>Panel Conductor</Text>
        <Pressable onPress={() => router.push('/home')}>
          <Text style={styles.link}>{userRole === 'admin' ? 'Admin' : userRole === 'driver' ? 'Conductor' : 'Pasajero'}</Text>
        </Pressable>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#38BDF8" style={{ marginTop: 40 }} />
      ) : visibleTrips.length === 0 ? (
        <Text style={styles.empty}>No hay viajes disponibles o activos por ahora.</Text>
      ) : (
        visibleTrips.map((trip) => {
          const isBusy = busyId === trip.id;
          const ageSec = Math.floor(
            (now - new Date(trip.created_at).getTime()) / 1000
          );
          const acceptLeft = Math.max(0, ACCEPT_WINDOW_SEC - ageSec);

          const startElapsed = trip.accepted_at
            ? Math.floor((now - new Date(trip.accepted_at).getTime()) / 1000)
            : 0;
          const startLeft = Math.max(0, START_WINDOW_SEC - startElapsed);

          const method = (trip.payment_method ?? '').toLowerCase();
          const needsRef = method.includes('pago') || method.includes('zelle');

          return (
            <View key={trip.id} style={styles.card}>
              <Text style={styles.cardTitle}>
              {trip.service_type || 'Viaje'} · ${Number(trip.price ?? trip.price_usd ?? 0).toFixed(2)}
              </Text>
              <Text style={styles.text}>Origen: {trip.pickup_address || '—'}</Text>
              <Text style={styles.text}>Destino: {trip.dropoff_address || '—'}</Text>
              <Text style={styles.meta}>
                Pago: {trip.payment_method || 'Efectivo'} · Reintentos:{' '}
                {trip.release_count ?? 0}/{MAX_RELEASES}
              </Text>

              {trip.status === 'buscando' && (
                <>
                  <Text style={styles.timer}>Tiempo para aceptar: {acceptLeft}s</Text>
                  <View style={styles.actions}>
                    <Pressable
                      disabled={isBusy}
                      style={[styles.btn, styles.btnReject]}
                      onPress={() => setRejectedIds((prev) => [...prev, trip.id])}
                    >
                      <Text style={styles.btnTextLight}>Rechazar</Text>
                    </Pressable>
                    <Pressable
                      disabled={isBusy}
                      style={[styles.btn, styles.btnAccept]}
                      onPress={() => handleAccept(trip)}
                    >
                      <Text style={styles.btnTextDark}>Aceptar</Text>
                    </Pressable>
                  </View>
                </>
              )}

              {trip.status === 'aceptado' && (
                <>
                  <Text style={styles.timerWarn}>
                    Tiempo para iniciar: {startLeft}s
                  </Text>
                  <View style={styles.actions}>
                    <Pressable
                      disabled={isBusy}
                      style={[styles.btn, styles.btnCancel]}
                      onPress={() => handleCancel(trip)}
                    >
                      <Text style={styles.btnTextLight}>Cancelar</Text>
                    </Pressable>
                    <Pressable
                      disabled={isBusy}
                      style={[styles.btn, styles.btnStart]}
                      onPress={() => handleStart(trip)}
                    >
                      <Text style={styles.btnTextDark}>Iniciar</Text>
                    </Pressable>
                  </View>
                </>
              )}

              {trip.status === 'en_curso' && (
                <>
                  {needsRef ? (
                    <TextInput
                      value={paymentRefs[trip.id] ?? ''}
                      onChangeText={(text) =>
                        setPaymentRefs((prev) => ({ ...prev, [trip.id]: text }))
                      }
                      placeholder="Referencia Pago Móvil / Zelle"
                      placeholderTextColor="#94A3B8"
                      style={styles.input}
                    />
                  ) : (
                    <Text style={styles.meta}>
                      Confirma que recibiste el pago en efectivo antes de finalizar.
                    </Text>
                  )}

                  <View style={styles.actions}>
                    <Pressable
                      disabled={isBusy}
                      style={[styles.btn, styles.btnFinish]}
                      onPress={() => handleFinishWithPayment(trip)}
                    >
                      <Text style={styles.btnTextDark}>
                        {needsRef ? 'Confirmar Pago y Finalizar' : 'Cobré Efectivo · Finalizar'}
                      </Text>
                    </Pressable>
                  </View>
                </>
              )}
            </View>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0B172A' },
  content: { padding: 16, paddingBottom: 40 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  title: { color: '#F8FAFC', fontSize: 22, fontWeight: '800' },
  link: { color: '#38BDF8', fontSize: 15, fontWeight: '700' },
  empty: { color: '#94A3B8', textAlign: 'center', marginTop: 40, fontSize: 15 },
  card: {
    backgroundColor: '#1E293B',
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
  },
  cardTitle: { color: '#F8FAFC', fontSize: 17, fontWeight: '800', marginBottom: 4 },
  text: { color: '#E2E8F0', fontSize: 14, marginTop: 2 },
  meta: { color: '#94A3B8', fontSize: 13, fontWeight: '700', marginTop: 8 },
  timer: { color: '#38BDF8', fontSize: 13, fontWeight: '700', marginTop: 8 },
  timerWarn: { color: '#F59E0B', fontSize: 13, fontWeight: '700', marginTop: 8 },
  input: {
    backgroundColor: '#0F172A',
    color: '#FFFFFF',
    padding: 10,
    borderRadius: 8,
    marginTop: 10,
    borderWidth: 1,
    borderColor: '#334155',
  },
  actions: { flexDirection: 'row', gap: 8, marginTop: 10 },
  btn: { flex: 1, paddingVertical: 11, borderRadius: 10, alignItems: 'center' },
  btnReject: { backgroundColor: '#334155' },
  btnAccept: { backgroundColor: '#22C55E' },
  btnStart: { backgroundColor: '#38BDF8' },
  btnFinish: { backgroundColor: '#F59E0B' },
  btnCancel: { backgroundColor: '#EF4444' },
  btnTextDark: { color: '#0B172A', fontWeight: '700', fontSize: 14 },
  btnTextLight: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
});