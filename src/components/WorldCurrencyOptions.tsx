import React from 'react';
import {
  ALL_WORLD_CURRENCIES,
  PRIMARY_WORLD_CURRENCIES,
  OTHER_WORLD_CURRENCIES,
} from '../data/worldCurrencies.ts';

interface WorldCurrencyOptionsProps {
  /** Include currency symbol in option label (e.g. "AED (د.إ) - UAE Dirham") */
  showSymbol?: boolean;
}

/**
 * Standardized option groups containing ALL active ISO 4217 World Currencies.
 * Renders key operational currencies first, followed by all remaining world currencies A–Z,
 * ensuring every single world currency is selectable without duplicate option keys.
 */
export const WorldCurrencyOptions: React.FC<WorldCurrencyOptionsProps> = ({
  showSymbol = true,
}) => {
  const formatLabel = (code: string, name: string, symbol: string) =>
    showSymbol ? `${code} (${symbol}) - ${name}` : `${code} - ${name}`;

  return (
    <>
      <optgroup label={`Primary Operational Currencies (${PRIMARY_WORLD_CURRENCIES.length})`}>
        {PRIMARY_WORLD_CURRENCIES.map((c) => (
          <option key={c.code} value={c.code}>
            {formatLabel(c.code, c.name, c.symbol)}
          </option>
        ))}
      </optgroup>
      <optgroup label={`All World Currencies A–Z (${OTHER_WORLD_CURRENCIES.length} more • ${ALL_WORLD_CURRENCIES.length} total)`}>
        {OTHER_WORLD_CURRENCIES.map((c) => (
          <option key={c.code} value={c.code}>
            {formatLabel(c.code, c.name, c.symbol)}
          </option>
        ))}
      </optgroup>
    </>
  );
};
