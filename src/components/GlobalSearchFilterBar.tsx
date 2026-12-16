import React, { useState, useMemo } from 'react';
import { 
  Search, 
  X, 
  Filter, 
  Layers, 
  Building2, 
  ChevronDown, 
  ArrowRight
} from 'lucide-react';
import { useCRM } from '../context/CRMContext.tsx';
import { canSourcingStaffViewContract } from '../utils/sourcingAccess.ts';
import { resolveHotelPortfolioStatus } from '../utils/hotelStatus.ts';
import { WorldCurrencyOptions } from './WorldCurrencyOptions.tsx';

export type GlobalSearchCategory = 'all' | 'contracts' | 'hotels';

interface GlobalSearchFilterBarProps {
  onSelectContract: (id: string) => void;
  onNavigateToTab: (tab: 'staff_performance' | 'pipeline' | 'sourcing_hub' | 'hotels' | 'analytics') => void;
  onSelectHotel?: (hotelId: string) => void;
}

export const GlobalSearchFilterBar: React.FC<GlobalSearchFilterBarProps> = ({
  onSelectContract,
  onNavigateToTab,
  onSelectHotel
}) => {
  const { 
    contracts, 
    hotels, 
    searchQuery, 
    setSearchQuery,
    currentUser
  } = useCRM();

  const [activeCategory, setActiveCategory] = useState<GlobalSearchCategory>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [selectedCountry, setSelectedCountry] = useState<string>('all');
  const [selectedCurrency, setSelectedCurrency] = useState<string>('all');
  const [showResultsDropdown, setShowResultsDropdown] = useState<boolean>(false);

  // Extract unique countries
  const allCountries = useMemo(() => {
    const set = new Set<string>();
    contracts.forEach(c => { if (c.destinationCountry) set.add(c.destinationCountry); });
    hotels.forEach(h => { if (h.country) set.add(h.country); });
    return Array.from(set).sort();
  }, [contracts, hotels]);

  // Combined filter matches
  const filteredResults = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();

    // 1. Contracts & Promotions (Role-isolated)
    const matchedContracts = contracts.filter((c) => {
      if (!canSourcingStaffViewContract(c, currentUser)) return false;
      if (activeCategory !== 'all' && activeCategory !== 'contracts') return false;
      if (selectedCountry !== 'all' && c.destinationCountry !== selectedCountry) return false;
      if (selectedCurrency !== 'all') {
        const cur = (c.currency || c.mmChecklist?.currencyCode || 'USD').toUpperCase();
        if (cur !== selectedCurrency.toUpperCase()) return false;
      }
      if (selectedStatus !== 'all') {
        if (selectedStatus === 'live' && c.stage !== 'live_on_platform') return false;
        if (selectedStatus === 'sourcing' && !['assigned_to_sourcing', 'sourcing_data_entry', 'assigned_to_qc', 'sourcing_qc'].includes(c.stage)) return false;
        if (selectedStatus === 'urgent' && c.priority !== 'urgent') return false;
      }
      if (!q) return true;
      return (
        c.title.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q) ||
        c.hotelName.toLowerCase().includes(q) ||
        c.destinationCountry.toLowerCase().includes(q) ||
        (c.destinationCity && c.destinationCity.toLowerCase().includes(q)) ||
        (c.contractingOwner && c.contractingOwner.toLowerCase().includes(q)) ||
        (c.backOfficeCode && c.backOfficeCode.toLowerCase().includes(q))
      );
    });

    // 2. Hotels & Properties
    const allHotelsList = hotels.map((h) => ({
      ...h,
      contractStatus: resolveHotelPortfolioStatus(h, contracts),
    }));
    const matchedHotels = allHotelsList.filter((h) => {
      if (activeCategory !== 'all' && activeCategory !== 'hotels') return false;
      if (selectedCountry !== 'all' && h.country !== selectedCountry) return false;
      if (selectedCurrency !== 'all' && (h.currency || 'USD').toUpperCase() !== selectedCurrency.toUpperCase()) return false;
      if (selectedStatus === 'live' && h.contractStatus !== 'Active') return false;
      if (selectedStatus === 'avoided' && !h.isAvoided) return false;
      if (!q) return true;
      const contactMatch = Array.isArray(h.contacts) && h.contacts.some((c) =>
        (c.name && c.name.toLowerCase().includes(q)) ||
        (c.email && c.email.toLowerCase().includes(q)) ||
        (c.phone && c.phone.toLowerCase().includes(q)) ||
        (c.role && c.role.toLowerCase().includes(q))
      );
      return (
        h.name.toLowerCase().includes(q) ||
        h.id.toLowerCase().includes(q) ||
        (h.hotelCode && h.hotelCode.toLowerCase().includes(q)) ||
        (h.countryCode && h.countryCode.toLowerCase().includes(q)) ||
        (h.chain && h.chain.toLowerCase().includes(q)) ||
        (h.managedBy && h.managedBy.toLowerCase().includes(q)) ||
        (h.contractStatus && h.contractStatus.toLowerCase().includes(q)) ||
        (h.address && h.address.toLowerCase().includes(q)) ||
        (h.contactDetailsRaw && h.contactDetailsRaw.toLowerCase().includes(q)) ||
        h.country.toLowerCase().includes(q) ||
        h.city.toLowerCase().includes(q) ||
        contactMatch
      );
    });

    return {
      contracts: matchedContracts,
      hotels: matchedHotels,
      totalCount: matchedContracts.length + matchedHotels.length
    };
  }, [contracts, hotels, searchQuery, activeCategory, selectedStatus, selectedCountry, selectedCurrency, currentUser]);

  const hasActiveFilters = searchQuery.trim() !== '' || activeCategory !== 'all' || selectedStatus !== 'all' || selectedCountry !== 'all' || selectedCurrency !== 'all';

  const clearAllFilters = () => {
    setSearchQuery('');
    setActiveCategory('all');
    setSelectedStatus('all');
    setSelectedCountry('all');
    setSelectedCurrency('all');
    setShowResultsDropdown(false);
  };

  return (
    <div className="relative mb-5 z-20">
      {/* Search Bar Container */}
      <div className="bg-white dark:bg-[#111113] border border-neutral-200 dark:border-[#c59b27]/30 rounded-2xl p-3 sm:p-4 shadow-sm space-y-3 transition">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Main Search Input */}
          <div className="relative flex-1">
            <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-[#c59b27]">
              <Search className="w-4 h-4" />
            </div>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setShowResultsDropdown(true);
              }}
              onFocus={() => {
                if (searchQuery.trim().length > 0) setShowResultsDropdown(true);
              }}
              placeholder="Search contracts & hotels by name, hotel code (e.g. S000001459), city, country, manager, or contact..."
              className="w-full pl-10 pr-10 py-2.5 bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-700 rounded-xl text-xs sm:text-sm text-neutral-900 dark:text-white placeholder-neutral-400 focus:outline-hidden focus:ring-1 focus:ring-[#c59b27] focus:border-[#c59b27] transition shadow-2xs font-medium"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear search query"
                onClick={() => setSearchQuery('')}
                className="absolute inset-y-0 right-0 pr-3 flex items-center text-neutral-400 hover:text-neutral-900 dark:hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Quick Filters Pill Toggles */}
          <div className="flex items-center gap-1.5 flex-wrap">
            <div className="inline-flex rounded-xl bg-neutral-100 dark:bg-black p-1 border border-neutral-200 dark:border-neutral-800 text-xs">
              <button
                type="button"
                onClick={() => setActiveCategory('all')}
                className={`px-3 py-1 font-black rounded-lg transition cursor-pointer flex items-center gap-1.5 ${
                  activeCategory === 'all'
                    ? 'bg-gradient-to-r from-[#a9801a] via-[#c59b27] to-[#dfb746] text-black shadow-xs'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                <span>All Items</span>
                <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-black/10 dark:bg-white/10 font-bold">
                  {contracts.length + hotels.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveCategory('contracts')}
                className={`px-3 py-1 font-bold rounded-lg transition cursor-pointer flex items-center gap-1.5 ${
                  activeCategory === 'contracts'
                    ? 'bg-black text-[#dfb746] border border-[#c59b27]/60 shadow-xs'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>Contracts</span>
                <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-black/10 dark:bg-white/10">
                  {contracts.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveCategory('hotels')}
                className={`px-3 py-1 font-bold rounded-lg transition cursor-pointer flex items-center gap-1.5 ${
                  activeCategory === 'hotels'
                    ? 'bg-black text-white border border-[#c59b27]/60 shadow-xs'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" />
                <span>Hotels</span>
                <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-black/10 dark:bg-white/10">
                  {hotels.length}
                </span>
              </button>

            </div>
          </div>
        </div>

        {/* Secondary Filter Row: Country & Status Selectors */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-slate-500 font-semibold flex items-center gap-1 text-[11px]">
              <Filter className="w-3.5 h-3.5 text-slate-400" />
              Filter By:
            </span>

            {/* Country Selector */}
            <select
              value={selectedCountry}
              onChange={(e) => setSelectedCountry(e.target.value)}
              className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 text-slate-800 dark:text-slate-200 text-xs font-medium cursor-pointer"
            >
              <option value="all">All Destinations (Worldwide & UAE)</option>
              {allCountries.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>

            {/* Status / Priority Selector */}
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 text-slate-800 dark:text-slate-200 text-xs font-medium cursor-pointer"
            >
              <option value="all">All Statuses & Stages</option>
              <option value="live">Live on Platform</option>
              <option value="sourcing">In Sourcing Queue (L1/L2)</option>
              <option value="urgent">Urgent Priority Only</option>
              <option value="avoided">Avoided / High Risk</option>
            </select>

            {/* Currency Selector (All World Currencies) */}
            <select
              value={selectedCurrency}
              onChange={(e) => setSelectedCurrency(e.target.value)}
              aria-label="Filter Global Search by World Currency"
              className="bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 text-slate-800 dark:text-slate-200 text-xs font-medium cursor-pointer max-w-[190px]"
            >
              <option value="all">All Currencies (World)</option>
              <WorldCurrencyOptions />
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="text-xs text-rose-600 dark:text-rose-400 hover:underline flex items-center gap-1 font-bold ml-1 cursor-pointer"
              >
                <X className="w-3 h-3" />
                <span>Reset Filters</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-slate-500 text-[11px]">
              Matches: <strong className="text-slate-900 dark:text-white">{filteredResults.totalCount}</strong> found
            </span>
            {searchQuery && (
              <button
                type="button"
                onClick={() => setShowResultsDropdown(!showResultsDropdown)}
                className="text-[11px] font-bold text-amber-600 dark:text-amber-400 hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span>{showResultsDropdown ? 'Hide Results' : 'Show Results'}</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showResultsDropdown ? 'rotate-180' : ''}`} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Quick Search Interactive Results Panel */}
      {showResultsDropdown && searchQuery.trim().length > 0 && (
        <div className="absolute left-0 right-0 top-full mt-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl p-4 max-h-[60vh] overflow-y-auto z-50 text-xs animate-in fade-in duration-150">
          <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800 mb-3">
            <span className="font-extrabold text-slate-900 dark:text-white uppercase tracking-wider text-[11px]">
              Global Search Results for "{searchQuery}" ({filteredResults.totalCount})
            </span>
            <button
              type="button"
              aria-label="Close search results"
              onClick={() => setShowResultsDropdown(false)}
              className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {filteredResults.totalCount === 0 ? (
            <div className="text-center py-6 text-slate-400">
              <Search className="w-8 h-8 mx-auto mb-2 opacity-50" />
              <p>No contracts or hotels found matching "{searchQuery}".</p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* 1. Contracts & Promotions */}
              {filteredResults.contracts.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-bold text-blue-600 dark:text-blue-400 flex items-center gap-1.5 uppercase text-[10px] tracking-wider">
                      <Layers className="w-3.5 h-3.5" />
                      Contracts & Promotions ({filteredResults.contracts.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onNavigateToTab('pipeline');
                        setShowResultsDropdown(false);
                      }}
                      className="text-[10px] text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-0.5 font-bold"
                    >
                      <span>View in Pipeline</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {filteredResults.contracts.slice(0, 6).map((c) => (
                      <div
                        key={c.id}
                        onClick={() => {
                          onSelectContract(c.id);
                          setShowResultsDropdown(false);
                        }}
                        className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/80 hover:border-blue-400 hover:bg-blue-50/30 dark:hover:bg-blue-950/20 transition cursor-pointer flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <strong className="text-slate-900 dark:text-white truncate font-bold text-xs">
                              {c.hotelName}
                            </strong>
                            <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300">
                              {c.id}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {c.title} &bull; {c.destinationCity}, {c.destinationCountry} &bull; Owner: {c.contractingOwner}
                          </div>
                        </div>

                        <span className="text-[10px] px-2 py-0.5 rounded-md font-bold shrink-0 bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300">
                          {c.stage.replace(/_/g, ' ')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* 2. Hotels & Properties */}
              {filteredResults.hotels.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-2">
                    <span className="font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5 uppercase text-[10px] tracking-wider">
                      <Building2 className="w-3.5 h-3.5" />
                      Hotels & Properties ({filteredResults.hotels.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onNavigateToTab('hotels');
                        setShowResultsDropdown(false);
                      }}
                      className="text-[10px] text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-0.5 font-bold"
                    >
                      <span>View in Hotel Catalog</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {filteredResults.hotels.slice(0, 6).map((h) => (
                      <div
                        key={h.id}
                        onClick={() => {
                          onNavigateToTab('hotels');
                          if (onSelectHotel) onSelectHotel(h.id);
                          setShowResultsDropdown(false);
                        }}
                        className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700/80 hover:border-emerald-400 hover:bg-emerald-50/30 dark:hover:bg-emerald-950/20 transition cursor-pointer flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <strong className="text-slate-900 dark:text-white truncate font-bold text-xs">
                              {h.name}
                            </strong>
                            {h.hotelCode && (
                              <span className="text-[10px] font-mono tabular-nums px-1.5 py-0.2 rounded bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 shrink-0">
                                {h.hotelCode}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {h.city}, {h.country}{h.countryCode ? ` (${h.countryCode})` : ''} &bull; {h.starRating}★{h.managedBy ? ` • ${h.managedBy}` : ''}
                          </div>
                        </div>

                        <span className={`text-[10px] px-2 py-0.5 rounded-md font-bold shrink-0 ${
                          h.contractStatus === 'Inactive'
                            ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                            : h.contractStatus === 'Under Loading'
                            ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300'
                            : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                        }`}>
                          {h.contractStatus || (h.activeContractsCount > 0 ? 'Active' : 'Catalog')}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

            </div>
          )}
        </div>
      )}
    </div>
  );
};
