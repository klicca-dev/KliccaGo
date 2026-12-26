export type ServiceType = 'Moto' | 'Carro' | 'Delivery';

export type PricingRule = {
  baseFare: number;
  perKmShort: number; // Hasta thresholdKm
  perKmLong: number;  // Después de thresholdKm
  thresholdKm: number;
  minFare: number;
};

// TODO: Reemplazar con tarifas reales de calle cuando las tengas
export const PRICING_CONFIG: Record<ServiceType, PricingRule> = {
  Moto: {
    baseFare: 1.5,
    perKmShort: 0.5,
    perKmLong: 0.5,
    thresholdKm: 20,
    minFare: 2.0,
  },
  Carro: {
    baseFare: 2.5,
    perKmShort: 0.8,
    perKmLong: 0.8,
    thresholdKm: 20,
    minFare: 3.5,
  },
  Delivery: {
    baseFare: 2.0,
    perKmShort: 0.65,
    perKmLong: 0.65,
    thresholdKm: 20,
    minFare: 2.5,
  },
};

export function calculateTripPrice(service: ServiceType, distanceKm?: number | null): number {
  const rule = PRICING_CONFIG[service];
  const km = Math.max(1, distanceKm ?? 3);

  const shortKm = Math.min(km, rule.thresholdKm);
  const longKm = Math.max(0, km - rule.thresholdKm);

  const raw = rule.baseFare + shortKm * rule.perKmShort + longKm * rule.perKmLong;
  return Number(Math.max(rule.minFare, raw).toFixed(2));
}