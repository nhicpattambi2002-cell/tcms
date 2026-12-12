import { createContext, useContext, useState, useMemo, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { supabase } from '../lib/supabase';
import { useAuth } from './AuthContext';
import type { ChallengeYear } from '../types/auth';

interface YearContextValue {
  years: ChallengeYear[];
  selectedYear: ChallengeYear | null;
  activeYear: ChallengeYear | null;
  setSelectedYearId: (id: string) => void;
  isReadOnlyYear: boolean;
  loading: boolean;
  refreshYears: () => Promise<void>;
}

const YearContext = createContext<YearContextValue | undefined>(undefined);

export function YearProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [manualYearId, setManualYearId] = useState<string | null>(null);

  const { data: years = [], isLoading } = useQuery({
    queryKey: ['challenge_years'],
    enabled: Boolean(user),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('challenge_years')
        .select('*')
        .order('start_date', { ascending: false });
      if (error) throw error;
      return (data ?? []) as ChallengeYear[];
    },
  });

  const activeYear = useMemo(
    () => years.find((y) => y.is_active) ?? years[0] ?? null,
    [years]
  );

  const selectedYear = useMemo(() => {
    if (manualYearId) {
      const found = years.find((y) => y.id === manualYearId);
      if (found) return found;
    }
    return activeYear;
  }, [years, manualYearId, activeYear]);

  const isReadOnlyYear = Boolean(selectedYear?.is_archived);

  const refreshYears = async () => {
    await queryClient.invalidateQueries({ queryKey: ['challenge_years'] });
  };

  return (
    <YearContext.Provider
      value={{
        years,
        selectedYear,
        activeYear,
        setSelectedYearId: setManualYearId,
        isReadOnlyYear,
        loading: isLoading,
        refreshYears,
      }}
    >
      {children}
    </YearContext.Provider>
  );
}

export function useYear() {
  const ctx = useContext(YearContext);
  if (!ctx) throw new Error('useYear must be used inside YearProvider');
  return ctx;
}