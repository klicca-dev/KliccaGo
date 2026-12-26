import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { supabase } from './lib/supabase';

export type AppRole = 'passenger' | 'driver' | 'admin';

function normalizeRole(value?: string | null): AppRole {
  const v = (value ?? '').toString().trim().toLowerCase();
  if (v === 'admin' || v === 'administrador') return 'admin';
  if (v === 'driver' || v === 'conductor' || v === 'moto') return 'driver';
  return 'passenger';
}

export function useRoleGuard(allowedRoles: AppRole[]) {
  const router = useRouter();
  const [authorized, setAuthorized] = useState(false);
  const [checking, setChecking] = useState(true);
  const [role, setRole] = useState<AppRole | null>(null);

  useEffect(() => {
    let active = true;

    async function verify() {
      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        if (!session?.user) {
          if (active) {
            setAuthorized(false);
            setChecking(false);
          }
          router.replace('/login');
          return;
        }

        let resolvedRole: AppRole = normalizeRole(
          session.user.user_metadata?.role as string | undefined
        );

        const { data: profile } = await supabase
          .from('profiles')
          .select('role')
          .eq('id', session.user.id)
          .maybeSingle();

        if (profile?.role) {
          resolvedRole = normalizeRole(String(profile.role));
        }

        if (!active) return;
        setRole(resolvedRole);

        if (!allowedRoles.includes(resolvedRole)) {
          setAuthorized(false);
          setChecking(false);
          router.replace(resolvedRole === 'driver' ? '/driver' : '/home');
          return;
        }

        setAuthorized(true);
      } catch {
        if (active) {
          setAuthorized(false);
          router.replace('/login');
        }
      } finally {
        if (active) setChecking(false);
      }
    }

    verify();

    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        setAuthorized(false);
        router.replace('/login');
      } else {
        verify();
      }
    });

    return () => {
      active = false;
      authListener.subscription.unsubscribe();
    };
  }, [allowedRoles, router]);

  return { checking, authorized, role };
}