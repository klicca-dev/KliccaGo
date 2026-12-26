import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import {
    ActivityIndicator,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from 'react-native';
import LiveMap from '../components/liveMap';
import { calculateTripPrice, type ServiceType } from '../lib/pricing';
import { supabase } from '../lib/supabase';

type PaymentMethod = 'Efectivo' | 'Pago Móvil' | 'Zelle';
type RouteInfo = { distanceKm: number; durationMin: number } | null;

const SERVICES: ServiceType[] = ['Moto', 'Carro', 'Delivery'];
const PAYMENTS: PaymentMethod[] = ['Efectivo', 'Pago Móvil', 'Zelle'];

export default function HomeScreen() {
  const router = useRouter();
  const [service, setService] = useState<ServiceType>('Moto');
  const [pickup, setPickup] = useState('');
  const [destination, setDestination] = useState('');
  const [payment, setPayment] = useState<PaymentMethod>('Efectivo');
  const [routeInfo, setRouteInfo] = useState<RouteInfo>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleRouteChange = useCallback((info: RouteInfo) => {
    setRouteInfo(info);
  }, []);

  const getPrice = () => calculateTripPrice(service, routeInfo?.distanceKm);

  const handleRequest = async () => {
    if (!pickup.trim() || !destination.trim()) {
      window.alert('Escribe origen y destino antes de solicitar.');
      return;
    }

    setSubmitting(true);
    try {
      const { data: userData } = await supabase.auth.getUser();
      const { error } = await supabase.from('trips').insert({
        user_id: userData?.user?.id ?? null,
        service_type: service,
        pickup_address: pickup.trim(),
        dropoff_address: destination.trim(),
        payment_method: payment,
        price: getPrice(),
        status: 'buscando',
      });

      if (error) {
        window.alert('ERROR SUPABASE: ' + error.message);
        return;
      }

      router.push('/trips');
    } catch (err: any) {
      window.alert('ERROR: ' + (err?.message ?? 'No se pudo solicitar el viaje'));
    } finally {
      setSubmitting(false);
    }
  };

  const estimatedPrice = getPrice();

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.header}>
        <Text style={styles.brand}>KliccaGo</Text>
        <TouchableOpacity onPress={() => router.push('/trips')}>
          <Text style={styles.link}>Mis Viajes</Text>
        </TouchableOpacity>
      </View>

      <LiveMap
        pickup={pickup}
        destination={destination}
        onRouteChange={handleRouteChange}
      />

      <Text style={styles.label}>Servicio</Text>
      <View style={styles.row}>
        {SERVICES.map((item) => (
          <TouchableOpacity
            key={item}
            style={[styles.chip, service === item && styles.chipActive]}
            onPress={() => setService(item)}
          >
            <Text style={[styles.chipText, service === item && styles.chipTextActive]}>
              {item}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <Text style={styles.label}>Ubicación</Text>
      <TextInput
        style={styles.input}
        placeholder="Origen (ej. Mene de Mauroa)"
        placeholderTextColor="#94A3B8"
        value={pickup}
        onChangeText={setPickup}
      />
      <TextInput
        style={styles.input}
        placeholder="Destino (ej. Maracaibo)"
        placeholderTextColor="#94A3B8"
        value={destination}
        onChangeText={setDestination}
      />

      <Text style={styles.label}>Pago</Text>
      <View style={styles.row}>
        {PAYMENTS.map((item) => (
          <TouchableOpacity
            key={item}
            style={[styles.chip, payment === item && styles.chipActive]}
            onPress={() => setPayment(item)}
          >
            <Text style={[styles.chipText, payment === item && styles.chipTextActive]}>
              {item}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.estimateBox}>
        <Text style={styles.estimateLabel}>
          Estimado{routeInfo ? ` (${routeInfo.distanceKm} km · ~${routeInfo.durationMin} min)` : ''}
        </Text>
        <Text style={styles.estimateValue}>${estimatedPrice.toFixed(2)}</Text>
      </View>

      <TouchableOpacity
        style={[styles.submitBtn, submitting && styles.submitBtnDisabled]}
        onPress={handleRequest}
        disabled={submitting}
      >
        {submitting ? (
          <ActivityIndicator color="#0B172A" />
        ) : (
          <Text style={styles.submitText}>Solicitar</Text>
        )}
      </TouchableOpacity>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0B172A' },
  content: { padding: 16, paddingBottom: 32 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  brand: { color: '#FFFFFF', fontSize: 22, fontWeight: '700' },
  link: { color: '#38BDF8', fontSize: 15, fontWeight: '600' },
  label: { color: '#CBD5E1', fontSize: 14, fontWeight: '600', marginTop: 14, marginBottom: 8 },
  row: { flexDirection: 'row', gap: 8 },
  chip: {
    flex: 1,
    backgroundColor: '#132644',
    paddingVertical: 12,
    borderRadius: 10,
    alignItems: 'center',
  },
  chipActive: { backgroundColor: '#0EA5E9' },
  chipText: { color: '#E2E8F0', fontWeight: '600', fontSize: 14 },
  chipTextActive: { color: '#FFFFFF' },
  input: {
    backgroundColor: '#132644',
    color: '#FFFFFF',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 10,
    fontSize: 15,
  },
  estimateBox: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#132644',
    borderRadius: 12,
    padding: 14,
    marginTop: 16,
  },
  estimateLabel: { color: '#CBD5E1', fontSize: 14, fontWeight: '600' },
  estimateValue: { color: '#38BDF8', fontSize: 20, fontWeight: '700' },
  submitBtn: {
    backgroundColor: '#38BDF8',
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 14,
  },
  submitBtnDisabled: { opacity: 0.6 },
  submitText: { color: '#0B172A', fontSize: 16, fontWeight: '700' },
});