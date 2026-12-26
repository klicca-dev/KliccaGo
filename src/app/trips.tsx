import { useRouter } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { supabase } from '../lib/supabase';

type TripRow = {
  id: string;
  service_type: string;
  pickup_address: string;
  dropoff_address: string;
  payment_method: string;
  price: number;
  status: string;
  created_at?: string;
};

const STATUS_LABELS: Record<string, string> = {
  buscando: 'Buscando',
  aceptado: 'Aceptado',
  en_curso: 'En curso',
  finalizado: 'Finalizado',
  cancelado: 'Cancelado',
};

export default function TripsScreen() {
  const router = useRouter();
  const [trips, setTrips] = useState<TripRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [cancelingId, setCancelingId] = useState<string | null>(null);

  const loadTrips = useCallback(async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('trips')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        window.alert('ERROR SUPABASE: ' + error.message);
        return;
      }
      setTrips((data as TripRow[]) ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

 useEffect(() => {
  loadTrips();
  const timer = setInterval(loadTrips, 3000);
  return () => clearInterval(timer);
}, [loadTrips]);

  const cancelTrip = async (tripId: string) => {
    setCancelingId(tripId);
    try {
     const { error } = await supabase.rpc('cancel_trip', {
        p_trip_id: tripId,
      });

      if (error) {
        window.alert('ERROR SUPABASE: ' + error.message);
        return;
      }
      await loadTrips();
    } finally {
      setCancelingId(null);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={loadTrips} tintColor="#38BDF8" />}
    >
      <View style={styles.header}>
        <Text style={styles.title}>Mis Viajes</Text>
        <View style={{ flexDirection: 'row', gap: 14 }}>
          <TouchableOpacity onPress={() => router.push('/home')}>
            <Text style={styles.link}>Solicitar</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => router.push('/driver')}>
            <Text style={styles.link}>Conductor</Text>
          </TouchableOpacity>
        </View>
      </View>

      {loading && trips.length === 0 ? (
        <ActivityIndicator color="#38BDF8" style={{ marginTop: 24 }} />
      ) : trips.length === 0 ? (
        <Text style={styles.empty}>Aún no tienes viajes registrados.</Text>
      ) : (
        trips.map((trip) => {
          const canCancel = trip.status === 'buscando' || trip.status === 'aceptado';
          return (
            <View key={trip.id} style={styles.card}>
              <View style={styles.cardTop}>
                <Text style={styles.service}>{trip.service_type} · ${Number(trip.price || 0).toFixed(2)}</Text>
                <Text style={styles.badge}>{STATUS_LABELS[trip.status] ?? trip.status}</Text>
              </View>
              <Text style={styles.route}>Origen: {trip.pickup_address}</Text>
              <Text style={styles.route}>Destino: {trip.dropoff_address}</Text>
              <Text style={styles.meta}>Pago: {trip.payment_method}</Text>

              {canCancel && (
                <TouchableOpacity
                  style={styles.cancelBtn}
                  disabled={cancelingId === trip.id}
                  onPress={() => cancelTrip(trip.id)}
                >
                  <Text style={styles.cancelText}>
                    {cancelingId === trip.id ? 'Cancelando...' : 'Cancelar viaje'}
                  </Text>
                </TouchableOpacity>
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
  content: { padding: 16, paddingBottom: 32 },
  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  title: { color: '#FFFFFF', fontSize: 22, fontWeight: '700' },
  link: { color: '#38BDF8', fontSize: 15, fontWeight: '600' },
  empty: { color: '#94A3B8', textAlign: 'center', marginTop: 30, fontSize: 15 },
  card: { backgroundColor: '#132644', borderRadius: 14, padding: 14, marginBottom: 12 },
  cardTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  service: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  badge: { color: '#38BDF8', fontSize: 13, fontWeight: '700' },
  route: { color: '#E2E8F0', fontSize: 14, marginBottom: 4 },
  meta: { color: '#94A3B8', fontSize: 13, marginTop: 4 },
  cancelBtn: {
    marginTop: 12,
    backgroundColor: '#EF4444',
    paddingVertical: 10,
    borderRadius: 10,
    alignItems: 'center',
  },
  cancelText: { color: '#FFFFFF', fontWeight: '700', fontSize: 14 },
});