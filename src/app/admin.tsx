import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Pressable,
    RefreshControl,
    ScrollView,
    StyleSheet,
    Text,
    View,
} from 'react-native';
import { supabase } from '../lib/supabase';
import { useRoleGuard } from '../useRoleGuard';

type AdminTripRow = Record<string, unknown> & {
  id: string;
  status?: string | null;
  retry_count?: number | null;
  created_at?: string | null;
};

type FilterKey = 'all' | 'active' | 'completed' | 'cancelled';

function pickString(row: AdminTripRow, keys: string[], fallback = '—'): string {
  for (const key of keys) {
    const val = row[key];
    if (typeof val === 'string' && val.trim().length > 0) return val.trim();
  }
  return fallback;
}

function normalizeStatus(status?: string | null): string {
  return (status ?? '').toString().trim().toLowerCase();
}

function isActiveStatus(status?: string | null): boolean {
  return [
    'searching',
    'buscando',
    'accepted',
    'aceptado',
    'in_progress',
    'en_curso',
    'en curso',
    'active',
  ].includes(normalizeStatus(status));
}

function isCompletedStatus(status?: string | null): boolean {
  return ['completed', 'finalizado', 'completado'].includes(normalizeStatus(status));
}

function isCancelledStatus(status?: string | null): boolean {
  return ['cancelled', 'canceled', 'cancelado'].includes(normalizeStatus(status));
}

function normalizeService(row: AdminTripRow): string {
  const raw = pickString(row, ['service_type', 'service', 'vehicle_type', 'type'], 'Moto').toLowerCase();
  if (raw.includes('car') || raw.includes('carro')) return 'Carro';
  if (raw.includes('deliv')) return 'Delivery';
  return 'Moto';
}

function normalizePayment(row: AdminTripRow): string {
  const raw = pickString(row, ['payment_method', 'payment', 'metodo_pago'], 'Efectivo').toLowerCase();
  if (raw.includes('movil') || raw.includes('móvil') || raw.includes('pago')) {
    return 'Pago Móvil';
  }
  if (raw.includes('zelle')) return 'Zelle';
  return 'Efectivo';
}

function getFareNumber(row: AdminTripRow): number {
  for (const key of ['fare', 'price', 'amount', 'total', 'monto']) {
    const raw = row[key];
    if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
    if (typeof raw === 'string') {
      const parsed = Number(raw.replace(/[^0-9.-]/g, ''));
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return 0;
}

function getStatusMeta(status?: string | null): { label: string; color: string; bg: string } {
  const s = normalizeStatus(status);
  if (isActiveStatus(s)) {
    if (s.includes('accept') || s.includes('acept')) {
      return { label: 'Aceptado', color: '#FBBF24', bg: 'rgba(245, 158, 11, 0.18)' };
    }
    if (s.includes('progress') || s.includes('curso')) {
      return { label: 'En curso', color: '#34D399', bg: 'rgba(16, 185, 129, 0.18)' };
    }
    return { label: 'Buscando', color: '#60A5FA', bg: 'rgba(59, 130, 246, 0.18)' };
  }
  if (isCompletedStatus(s)) {
    return { label: 'Finalizado', color: '#4ADE80', bg: 'rgba(34, 197, 94, 0.18)' };
  }
  if (isCancelledStatus(s)) {
    return { label: 'Cancelado', color: '#F87171', bg: 'rgba(239, 68, 68, 0.18)' };
  }
  return { label: status || 'Pendiente', color: '#94A3B8', bg: 'rgba(148, 163, 184, 0.18)' };
}

export default function AdminScreen() {
  const router = useRouter();
  const { checking: authChecking, authorized } = useRoleGuard(['admin']);
  const [trips, setTrips] = useState<AdminTripRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [filter, setFilter] = useState<FilterKey>('all');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadTrips = useCallback(async (isPullToRefresh = false) => {
    if (isPullToRefresh) setRefreshing(true);
    try {
      const { data, error } = await supabase
        .from('trips')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100);

      if (error) {
        setErrorMsg(error.message);
        return;
      }

      setErrorMsg(null);
      setTrips((data as AdminTripRow[]) ?? []);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Error cargando viajes');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    if (!authorized) return;
    loadTrips();
    const interval = setInterval(() => {
      loadTrips(false);
    }, 3000);
    return () => clearInterval(interval);
  }, [authorized, loadTrips]);

  const stats = useMemo(() => {
    let active = 0;
    let completed = 0;
    let cancelled = 0;
    let revenue = 0;

    for (const trip of trips) {
      if (isActiveStatus(trip.status)) {
        active += 1;
      } else if (isCompletedStatus(trip.status)) {
        completed += 1;
        revenue += getFareNumber(trip);
      } else if (isCancelledStatus(trip.status)) {
        cancelled += 1;
      }
    }

    return {
      total: trips.length,
      active,
      completed,
      cancelled,
      revenue,
    };
  }, [trips]);

  const filteredTrips = useMemo(() => {
    if (filter === 'active') return trips.filter((t) => isActiveStatus(t.status));
    if (filter === 'completed') return trips.filter((t) => isCompletedStatus(t.status));
    if (filter === 'cancelled') return trips.filter((t) => isCancelledStatus(t.status));
    return trips;
  }, [trips, filter]);

  if (authChecking || !authorized) {
    return (
      <View style={styles.centerBox}>
        <ActivityIndicator size="large" color="#38BDF8" />
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => loadTrips(true)}
          tintColor="#38BDF8"
        />
      }
    >
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Panel Admin</Text>
          <Text style={styles.subtitle}>kliccaGo · Municipio Mauroa</Text>
        </View>

        <View style={styles.navRow}>
          <Pressable style={styles.navBtn} onPress={() => router.push('/driver')}>
            <Text style={styles.navBtnText}>Conductor</Text>
          </Pressable>
          <Pressable style={styles.navBtn} onPress={() => router.push('/home')}>
            <Text style={styles.navBtnText}>Inicio</Text>
          </Pressable>
          <Pressable style={styles.navBtn} onPress={() => router.push('/trips')}>
            <Text style={styles.navBtnText}>Mis Viajes</Text>
          </Pressable>
        </View>
      </View>

      <View style={styles.statsGrid}>
        <View style={styles.statCard}>
          <Text style={styles.statLabel}>Total</Text>
          <Text style={styles.statValue}>{stats.total}</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statLabel}>Activos</Text>
          <Text style={[styles.statValue, { color: '#60A5FA' }]}>{stats.active}</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statLabel}>Finalizados</Text>
          <Text style={[styles.statValue, { color: '#4ADE80' }]}>{stats.completed}</Text>
        </View>
        <View style={styles.statCard}>
          <Text style={styles.statLabel}>Cancelados</Text>
          <Text style={[styles.statValue, { color: '#F87171' }]}>{stats.cancelled}</Text>
        </View>
      </View>

      <View style={styles.revenueBanner}>
        <Text style={styles.revenueLabel}>Ingresos finalizados</Text>
        <Text style={styles.revenueValue}>${stats.revenue.toFixed(2)}</Text>
      </View>

      <View style={styles.filtersRow}>
        {(
          [
            ['all', 'Todos'],
            ['active', 'Activos'],
            ['completed', 'Finalizados'],
            ['cancelled', 'Cancelados'],
          ] as [FilterKey, string][]
        ).map(([key, label]) => {
          const selected = filter === key;
          return (
            <Pressable
              key={key}
              style={[styles.filterChip, selected && styles.filterChipActive]}
              onPress={() => setFilter(key)}
            >
              <Text style={[styles.filterText, selected && styles.filterTextActive]}>
                {label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {errorMsg ? (
        <View style={styles.errorBox}>
          <Text style={styles.errorText}>Error Supabase: {errorMsg}</Text>
        </View>
      ) : null}

      {loading ? (
        <View style={styles.centerBox}>
          <ActivityIndicator size="large" color="#38BDF8" />
        </View>
      ) : filteredTrips.length === 0 ? (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyText}>No hay viajes para este filtro.</Text>
        </View>
      ) : (
        filteredTrips.map((trip) => {
          const meta = getStatusMeta(trip.status);
          const service = normalizeService(trip);
          const payment = normalizePayment(trip);
          const fare = getFareNumber(trip);
          const origin = pickString(trip, ['origin', 'origin_text', 'pickup', 'origen']);
          const destination = pickString(trip, ['destination', 'destination_text', 'dropoff', 'destino']);

          return (
            <View key={trip.id} style={styles.tripCard}>
              <View style={styles.tripTop}>
                <Text style={styles.tripTitle}>
                  {service} · ${fare.toFixed(2)}
                </Text>
                <View style={[styles.badge, { backgroundColor: meta.bg }]}>
                  <Text style={[styles.badgeText, { color: meta.color }]}>{meta.label}</Text>
                </View>
              </View>

              <Text style={styles.tripMeta}>Origen: {origin}</Text>
              <Text style={styles.tripMeta}>Destino: {destination}</Text>
              <Text style={styles.tripMeta}>
                Pago: {payment} · Reintentos: {trip.retry_count ?? 0}/3
              </Text>
            </View>
          );
        })
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0B1324',
  },
  content: {
    padding: 16,
    paddingBottom: 40,
    gap: 12,
  },
  header: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 12,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    color: '#F8FAFC',
  },
  subtitle: {
    fontSize: 13,
    color: '#94A3B8',
    marginTop: 2,
  },
  navRow: {
    flexDirection: 'row',
    gap: 8,
    flexWrap: 'wrap',
  },
  navBtn: {
    backgroundColor: '#1E293B',
    borderWidth: 1,
    borderColor: '#334155',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  navBtnText: {
    color: '#E2E8F0',
    fontWeight: '600',
    fontSize: 13,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  statCard: {
    flex: 1,
    minWidth: 130,
    backgroundColor: '#111C33',
    borderWidth: 1,
    borderColor: '#1E3A5F',
    borderRadius: 12,
    padding: 12,
  },
  statLabel: {
    color: '#94A3B8',
    fontSize: 12,
  },
  statValue: {
    color: '#F8FAFC',
    fontSize: 22,
    fontWeight: '700',
    marginTop: 4,
  },
  revenueBanner: {
    backgroundColor: '#11253B',
    borderWidth: 1,
    borderColor: '#1D4ED8',
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  revenueLabel: {
    color: '#BFDBFE',
    fontSize: 14,
    fontWeight: '600',
  },
  revenueValue: {
    color: '#4ADE80',
    fontSize: 20,
    fontWeight: '700',
  },
  filtersRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  filterChip: {
    backgroundColor: '#111C33',
    borderWidth: 1,
    borderColor: '#263B5E',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
  },
  filterChipActive: {
    backgroundColor: '#2563EB',
    borderColor: '#3B82F6',
  },
  filterText: {
    color: '#CBD5E1',
    fontSize: 13,
    fontWeight: '600',
  },
  filterTextActive: {
    color: '#FFFFFF',
  },
  tripCard: {
    backgroundColor: '#13223D',
    borderWidth: 1,
    borderColor: '#233A63',
    borderRadius: 12,
    padding: 14,
    gap: 4,
  },
  tripTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  tripTitle: {
    color: '#F8FAFC',
    fontSize: 16,
    fontWeight: '700',
  },
  badge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 999,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  tripMeta: {
    color: '#CBD5E1',
    fontSize: 13,
  },
  errorBox: {
    backgroundColor: 'rgba(239, 68, 68, 0.16)',
    borderWidth: 1,
    borderColor: '#EF4444',
    borderRadius: 10,
    padding: 12,
  },
  errorText: {
    color: '#FCA5A5',
    fontSize: 13,
  },
  centerBox: {
    paddingVertical: 40,
    alignItems: 'center',
  },
  emptyBox: {
    backgroundColor: '#111C33',
    borderRadius: 12,
    padding: 24,
    alignItems: 'center',
  },
  emptyText: {
    color: '#94A3B8',
    fontSize: 14,
  },
});