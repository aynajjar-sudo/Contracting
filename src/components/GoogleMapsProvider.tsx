import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { APIProvider } from '@vis.gl/react-google-maps';
import { isMapsQuotaError } from '../utils/hotelGoogleMapsSync.ts';

interface GoogleMapsContextValue {
  mapsApiKey: string;
  isMapsConfigured: boolean;
  isLoadingKey: boolean;
  isQuotaExceeded: boolean;
  triggerQuotaExceeded: () => void;
}

const GoogleMapsContext = createContext<GoogleMapsContextValue>({
  mapsApiKey: '',
  isMapsConfigured: false,
  isLoadingKey: false,
  isQuotaExceeded: false,
  triggerQuotaExceeded: () => {},
});

export function useGoogleMapsConfig() {
  return useContext(GoogleMapsContext);
}

function resolveEnvMapsKey(): string {
  const raw = import.meta.env.VITE_GOOGLE_MAPS_API_KEY;
  if (typeof raw === 'string' && raw.trim() && raw.trim() !== 'MY_GOOGLE_MAPS_API_KEY') {
    return raw.trim();
  }
  return '';
}

export const GoogleMapsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [mapsApiKey, setMapsApiKey] = useState<string>(() => resolveEnvMapsKey());
  const [isLoadingKey, setIsLoadingKey] = useState<boolean>(() => !resolveEnvMapsKey());
  const [isQuotaExceeded, setIsQuotaExceeded] = useState<boolean>(false);

  const triggerQuotaExceeded = useCallback(() => {
    setIsQuotaExceeded(true);
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }, []);

  useEffect(() => {
    const handleQuotaEvent = () => {
      setIsQuotaExceeded(true);
    };
    window.addEventListener('gmp-quota-exceeded', handleQuotaEvent);
    return () => {
      window.removeEventListener('gmp-quota-exceeded', handleQuotaEvent);
    };
  }, []);

  useEffect(() => {
    if (mapsApiKey) {
      setIsLoadingKey(false);
      return;
    }

    let cancelled = false;
    fetch('/api/maps/config')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { configured?: boolean; apiKey?: string } | null) => {
        if (cancelled) return;
        if (data?.apiKey && data.apiKey.trim()) {
          setMapsApiKey(data.apiKey.trim());
        }
      })
      .catch(() => {
        // Ignore network errors when checking optional server-provided key
      })
      .finally(() => {
        if (!cancelled) setIsLoadingKey(false);
      });

    return () => {
      cancelled = true;
    };
  }, [mapsApiKey]);

  const isMapsConfigured = Boolean(mapsApiKey);

  const contextValue: GoogleMapsContextValue = {
    mapsApiKey,
    isMapsConfigured,
    isLoadingKey,
    isQuotaExceeded,
    triggerQuotaExceeded,
  };

  return (
    <GoogleMapsContext.Provider value={contextValue}>
      {isMapsConfigured ? (
        <APIProvider
          apiKey={mapsApiKey}
          libraries={['places', 'marker']}
          language="en"
          onError={(err) => {
            if (isMapsQuotaError(err)) {
              triggerQuotaExceeded();
            }
          }}
        >
          {children}
        </APIProvider>
      ) : (
        children
      )}
    </GoogleMapsContext.Provider>
  );
};
