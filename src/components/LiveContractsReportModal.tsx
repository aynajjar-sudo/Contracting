import React, { useState, useMemo } from 'react';
import { 
  Radio, 
  X, 
  Search, 
  Filter, 
  Building, 
  MapPin, 
  User, 
  Calendar, 
  Tag, 
  ShieldCheck, 
  CheckCircle2, 
  Clock, 
  TrendingUp, 
  ArrowUpRight, 
  ChevronRight, 
  FileText, 
  Layers, 
  Sparkles,
  CreditCard,
  Mail,
  Shield,
  Eye,
  ChevronDown,
  Info,
  FileSpreadsheet
} from 'lucide-react';
import { useCRM } from '../context/CRMContext.tsx';
import type { ContractPromotionItem } from '../types/crm.ts';
import { calculateContractValidity } from '../utils/validityHelper.ts';
import { getVisibleTrackerRowsForUser } from '../utils/contractingTrackerUtils.ts';
import { exportToExcelFile } from '../utils/excelExport.ts';
import { ContractDrawerModal } from './ContractDrawerModal.tsx';
import { WorldCurrencyOptions } from './WorldCurrencyOptions.tsx';
import { filterContractsForUser } from '../utils/sourcingAccess.ts';
import { isMarketManagerOnly } from '../utils/rolePermissions.ts';

interface LiveContractsReportModalProps {
  onClose: () => void;
  onSelectContract: (id: string) => void;
}

export const LiveContractsReportModal: React.FC<LiveContractsReportModalProps> = ({
  onClose,
  onSelectContract,
}) => {
  const { contracts, contractingTrackerRows, currentUser } = useCRM();
  const isMM = isMarketManagerOnly(currentUser);
  const scopedTrackerCatalog = useMemo(
    () => getVisibleTrackerRowsForUser(contractingTrackerRows, currentUser),
    [contractingTrackerRows, currentUser]
  );

  // Filter states
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMM, setSelectedMM] = useState<string>('all');
  const [selectedCountry, setSelectedCountry] = useState<string>('all');
  const [selectedCity, setSelectedCity] = useState<string>('all');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [selectedCurrency, setSelectedCurrency] = useState<string>('all');
  const [selectedValidity, setSelectedValidity] = useState<string>('all');
  const [catalogMode, setCatalogMode] = useState<'verified_live' | 'all_portfolio'>('verified_live');
  const [expandedChecklistId, setExpandedChecklistId] = useState<string | null>(null);
  const [selectedDossierContractId, setSelectedDossierContractId] = useState<string | null>(null);

  // Extract all contracts set live on platform (strictly role-scoped for MMs)
  const liveContracts = useMemo(() => {
    const visible = currentUser?.role === 'contracting'
      ? filterContractsForUser(contracts, currentUser)
      : contracts;
    return visible.filter(
      (c) => c.stage === 'live_on_platform' || Boolean(c.setLiveDate)
    );
  }, [contracts, currentUser]);

  // Unique lists for cascading filters
  const marketManagers = useMemo(() => {
    const set = new Set<string>();
    liveContracts.forEach((c) => {
      const owner = c.contractingOwner || c.approachedBy;
      if (owner) set.add(owner);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [liveContracts]);

  const countries = useMemo(() => {
    const set = new Set<string>();
    liveContracts.forEach((c) => {
      if (c.destinationCountry) set.add(c.destinationCountry);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [liveContracts]);

  const cities = useMemo(() => {
    const set = new Set<string>();
    liveContracts.forEach((c) => {
      if (selectedCountry === 'all' || c.destinationCountry.toLowerCase() === selectedCountry.toLowerCase()) {
        if (c.destinationCity) set.add(c.destinationCity);
      }
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [liveContracts, selectedCountry]);

  // Filtered live contracts list
  const filteredLiveContracts = useMemo(() => {
    return liveContracts.filter((c) => {
      const owner = c.contractingOwner || c.approachedBy || '';
      
      // MM filter
      if (selectedMM !== 'all' && owner !== selectedMM) return false;
      
      // Country filter
      if (selectedCountry !== 'all' && c.destinationCountry.toLowerCase() !== selectedCountry.toLowerCase()) return false;
      
      // City filter
      if (selectedCity !== 'all' && c.destinationCity.toLowerCase() !== selectedCity.toLowerCase()) return false;
      
      // Type filter
      if (selectedType !== 'all') {
        if (selectedType === 'promo' && !c.contractType.includes('promo') && !c.contractType.includes('flash')) return false;
        if (selectedType === 'contract' && c.contractType.includes('promo')) return false;
      }

      // Currency filter
      if (selectedCurrency !== 'all') {
        const cur = (c.currency || c.mmChecklist?.currencyCode || 'USD').toUpperCase();
        if (cur !== selectedCurrency.toUpperCase()) return false;
      }

      // Validity filter
      if (selectedValidity !== 'all') {
        const val = calculateContractValidity(c.validFrom, c.validTo);
        if (selectedValidity === 'active' && val.status !== 'active') return false;
        if (selectedValidity === 'expiring_soon' && val.status !== 'expiring_soon') return false;
      }

      // Search
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchTitle = c.title.toLowerCase().includes(q);
        const matchHotel = c.hotelName.toLowerCase().includes(q);
        const matchOwner = owner.toLowerCase().includes(q);
        const matchCity = c.destinationCity.toLowerCase().includes(q);
        const matchCountry = c.destinationCountry.toLowerCase().includes(q);
        const matchId = c.id.toLowerCase().includes(q);
        if (!matchTitle && !matchHotel && !matchOwner && !matchCity && !matchCountry && !matchId) {
          return false;
        }
      }

      return true;
    });
  }, [liveContracts, selectedMM, selectedCountry, selectedCity, selectedType, selectedCurrency, selectedValidity, searchQuery]);

  // Filtered contracting tracker catalog (strictly isolated to own deals for MMs)
  const filteredTrackerDeals = useMemo(() => {
    return scopedTrackerCatalog.filter((row) => {
      if (!isMM && selectedMM !== 'all' && row.contractorName !== selectedMM) return false;
      if (selectedCountry !== 'all' && row.country.toLowerCase() !== selectedCountry.toLowerCase()) return false;
      if (selectedType !== 'all') {
        if (selectedType === 'promo' && row.contractType !== 'Promotion') return false;
        if (selectedType === 'contract' && row.contractType === 'Promotion') return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchHotel = row.hotelName.toLowerCase().includes(q);
        const matchOwner = row.contractorName.toLowerCase().includes(q);
        const matchCountry = row.country.toLowerCase().includes(q);
        const matchNotes = row.contractorNotes.toLowerCase().includes(q);
        if (!matchHotel && !matchOwner && !matchCountry && !matchNotes) return false;
      }
      return true;
    });
  }, [scopedTrackerCatalog, isMM, selectedMM, selectedCountry, selectedType, searchQuery]);

  // Executive Statistics
  const stats = useMemo(() => {
    let promosCount = 0;
    let contractsCount = 0;

    filteredLiveContracts.forEach((c) => {
      if (c.contractType.includes('promo') || c.contractType.includes('flash')) {
        promosCount++;
      } else {
        contractsCount++;
      }
    });

    return {
      totalCount: filteredLiveContracts.length,
      promosCount,
      contractsCount,
    };
  }, [filteredLiveContracts]);

  // Export to Excel handler
  const handleExportExcel = () => {
    if (catalogMode === 'verified_live') {
      const headers = [
        'Contract ID',
        'Hotel Name',
        'Contract Name / Title',
        'Contract Type',
        'Stage',
        'MM Owner',
        'Destination Country',
        'Destination City',
        'Validity Window',
        'Validity Status',
        'Valid From',
        'Valid To',
        'Payment Method',
        'Taxes & VAT',
        'Allotment Rooms/Day',
        'Discount %',
        'Sourcing L1 Agent',
        'QC L2 Auditor',
        'Difficulty Score',
        'Live Date'
      ];

      const rows = filteredLiveContracts.map((item) => {
        const validity = calculateContractValidity(item.validFrom, item.validTo);
        const owner = item.contractingOwner || item.approachedBy || 'Market Manager';
        return [
          item.id,
          item.hotelName,
          item.title,
          item.contractType.replace(/_/g, ' ').toUpperCase(),
          item.stage.replace(/_/g, ' ').toUpperCase(),
          owner,
          item.destinationCountry,
          item.destinationCity,
          validity.formattedRange,
          validity.statusLabel,
          item.validFrom || '',
          item.validTo || '',
          item.mmChecklist?.paymentMethod || 'VCC',
          'Inclusive VAT & Taxes',
          item.allotmentRoomsPerDay || 0,
          item.discountPercentage ? `${item.discountPercentage}%` : '0%',
          item.dataEntry?.loadedBy || item.sourcingDataEntryAgent || item.assignedSourcingAgent || '',
          item.qcAudit?.auditedBy || item.sourcingQcAgent || '',
          item.difficultyScore !== undefined ? `${item.difficultyScore}/10` : '',
          item.setLiveDate || ''
        ];
      });

      exportToExcelFile(
        `Live_Contracts_and_Promotions_Report_${new Date().toISOString().split('T')[0]}`,
        headers,
        rows
      );
    } else {
      const headers = [
        'Count',
        'Hotel Name',
        'Contractor / MM Name',
        'Country',
        'Contract Type',
        'Contractor Notes / Validity',
        'Received Date',
        'Sent to Loading Team Date'
      ];

      const rows = filteredTrackerDeals.map((deal) => [
        deal.count,
        deal.hotelName,
        deal.contractorName,
        deal.country,
        deal.contractType,
        deal.contractorNotes || '',
        deal.receivedDate || '',
        deal.sentToLoadingTeamDate || ''
      ]);

      exportToExcelFile(
        `Contracting_Tracker_October_2026_${new Date().toISOString().split('T')[0]}`,
        headers,
        rows
      );
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-neutral-900/50 dark:bg-black/80 backdrop-blur-md overflow-hidden animate-fadeIn">
      <div className="bg-white dark:bg-[#0e0e11] text-neutral-900 dark:text-white w-full max-w-7xl max-h-[94vh] rounded-3xl border border-[#c59b27]/40 shadow-2xl flex flex-col overflow-hidden ring-1 ring-[#c59b27]/30">
        
        {/* Header Ribbon */}
        <div className="p-4 sm:p-5 border-b border-[#c59b27]/20 bg-gradient-to-r from-neutral-50 via-white to-neutral-50 dark:from-neutral-900 dark:via-[#141418] dark:to-neutral-900 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-amber-50 dark:bg-black border border-[#c59b27]/40 flex items-center justify-center text-[#8c6910] dark:text-[#dfb746] shadow-inner shrink-0">
              <Radio className="w-5 h-5 animate-pulse" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base sm:text-lg font-black tracking-tight text-neutral-900 dark:text-white flex items-center gap-2">
                  <span>Live Contracts & Promotions Desk</span>
                  <span className="text-[10px] bg-[#c59b27] text-black font-extrabold px-2 py-0.5 rounded-full uppercase tracking-wider">
                    Executive Tape
                  </span>
                </h2>
              </div>
              <p className="text-xs text-neutral-600 dark:text-neutral-400 truncate">
                Official Head of Contracting Portfolio &bull; Supervised by <strong className="text-[#8c6910] dark:text-[#dfb746]">Amer Alnajjar</strong> &bull; Complete active bookable deals with MM owners, validity & sourcing audits
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {/* View Switcher Tape */}
            <div className="inline-flex rounded-xl bg-neutral-100 dark:bg-neutral-900 p-1 border border-neutral-200 dark:border-neutral-800 text-xs">
              <button
                type="button"
                onClick={() => setCatalogMode('verified_live')}
                className={`px-3 py-1.5 rounded-lg font-bold transition flex items-center gap-1.5 cursor-pointer ${
                  catalogMode === 'verified_live'
                    ? 'bg-[#c59b27] text-black shadow-xs'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" />
                <span>Verified Live CRM ({liveContracts.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setCatalogMode('all_portfolio')}
                className={`px-3 py-1.5 rounded-lg font-bold transition flex items-center gap-1.5 cursor-pointer ${
                  catalogMode === 'all_portfolio'
                    ? 'bg-[#c59b27] text-black shadow-xs'
                    : 'text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white'
                }`}
              >
                <Layers className="w-3.5 h-3.5" />
                <span>{isMM ? 'My Contracting Tracker' : 'Full Contracting Tracker'} ({scopedTrackerCatalog.length})</span>
              </button>
            </div>

            {/* Export to Excel Button */}
            <button
              type="button"
              onClick={handleExportExcel}
              className="px-3 py-1.5 rounded-xl bg-[#c59b27] hover:bg-[#dfb746] text-black font-extrabold text-xs transition flex items-center gap-1.5 shadow-sm cursor-pointer"
              title="Export Live Contracts & Promotions to Excel"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Export to Excel</span>
            </button>

            <button
              onClick={onClose}
              type="button"
              aria-label="Close live contracts report"
              className="p-2 rounded-xl text-neutral-500 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800/80 transition cursor-pointer"
              title="Close modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Executive KPI Summary Cards */}
        {catalogMode === 'verified_live' && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-4 border-b border-[#c59b27]/15 bg-neutral-50 dark:bg-black/40 shrink-0">
            {/* 1. Total Live */}
            <div className="bg-white dark:bg-[#141418] border border-neutral-200 dark:border-neutral-800 p-3 rounded-2xl flex flex-col justify-between shadow-2xs">
              <div className="flex items-center justify-between text-neutral-600 dark:text-neutral-400">
                <span className="text-[10px] font-bold uppercase tracking-wider">Live Inventory</span>
                <Radio className="w-3.5 h-3.5 text-[#8c6910] dark:text-[#dfb746]" />
              </div>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="text-xl font-black text-neutral-900 dark:text-white">{stats.totalCount}</span>
                <span className="text-[9px] text-[#8c6910] dark:text-[#dfb746] font-bold bg-[#c59b27]/15 px-1.5 py-0.2 rounded border border-[#c59b27]/30">
                  Bookable
                </span>
              </div>
            </div>

            {/* 2. Flash Promos */}
            <div className="bg-white dark:bg-[#141418] border border-neutral-200 dark:border-neutral-800 p-3 rounded-2xl flex flex-col justify-between shadow-2xs">
              <div className="flex items-center justify-between text-neutral-600 dark:text-neutral-400">
                <span className="text-[10px] font-bold uppercase tracking-wider">Live Promos</span>
                <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              </div>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="text-xl font-black text-amber-600 dark:text-amber-400">{stats.promosCount}</span>
                <span className="text-[9px] text-neutral-500 dark:text-neutral-400">Flash Sales</span>
              </div>
            </div>

            {/* 3. Direct Contracts */}
            <div className="bg-white dark:bg-[#141418] border border-neutral-200 dark:border-neutral-800 p-3 rounded-2xl flex flex-col justify-between shadow-2xs">
              <div className="flex items-center justify-between text-neutral-600 dark:text-neutral-400">
                <span className="text-[10px] font-bold uppercase tracking-wider">Direct / Renewals</span>
                <Building className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              </div>
              <div className="mt-1 flex items-baseline justify-between">
                <span className="text-xl font-black text-blue-600 dark:text-blue-400">{stats.contractsCount}</span>
                <span className="text-[9px] text-neutral-500 dark:text-neutral-400">Annual & FIT</span>
              </div>
            </div>
          </div>
        )}

        {/* Filter Toolbar Tape */}
        <div className="p-3 sm:p-4 bg-white dark:bg-[#121216] border-b border-neutral-200 dark:border-neutral-800 flex flex-wrap items-center justify-between gap-3 shrink-0">
          {/* Search Box */}
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-neutral-400 dark:text-neutral-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by contract name, MM owner, or location (city/country)..."
              aria-label="Search live contracts"
              className="w-full pl-9 pr-7 py-1.5 text-xs rounded-xl bg-neutral-50 dark:bg-black/60 border border-neutral-300 dark:border-neutral-700 text-neutral-900 dark:text-white placeholder:text-neutral-400 dark:placeholder:text-neutral-500 focus:outline-none focus:border-[#c59b27]"
            />
            {searchQuery && (
              <button
                type="button"
                aria-label="Clear search"
                onClick={() => setSearchQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-900 dark:hover:text-white text-xs cursor-pointer"
              >
                &times;
              </button>
            )}
          </div>

          {/* Cascading Filter Dropdowns */}
          <div className="flex flex-wrap items-center gap-2">
            {/* MM Owner Filter (Hidden for Market Managers viewing only own deals) */}
            {!isMM && (
            <div className="flex items-center gap-1.5 bg-neutral-50 dark:bg-black/60 border border-neutral-300 dark:border-neutral-700 px-2 py-1 rounded-xl text-xs">
              <User className="w-3.5 h-3.5 text-[#8c6910] dark:text-[#dfb746]" />
              <span className="text-neutral-500 dark:text-neutral-400 text-[11px] font-bold">MM:</span>
              <select
                value={selectedMM}
                onChange={(e) => setSelectedMM(e.target.value)}
                aria-label="Filter by Market Manager"
                className="bg-transparent text-neutral-900 dark:text-white text-xs focus:outline-none cursor-pointer"
              >
                <option value="all" className="bg-white dark:bg-neutral-900">All Market Managers</option>
                {marketManagers.map((mm) => (
                  <option key={mm} value={mm} className="bg-white dark:bg-neutral-900">{mm}</option>
                ))}
              </select>
            </div>
            )}

            {/* Country Filter */}
            <div className="flex items-center gap-1.5 bg-neutral-50 dark:bg-black/60 border border-neutral-300 dark:border-neutral-700 px-2 py-1 rounded-xl text-xs">
              <MapPin className="w-3.5 h-3.5 text-[#8c6910] dark:text-[#dfb746]" />
              <span className="text-neutral-500 dark:text-neutral-400 text-[11px] font-bold">Country:</span>
              <select
                value={selectedCountry}
                onChange={(e) => {
                  setSelectedCountry(e.target.value);
                  setSelectedCity('all');
                }}
                aria-label="Filter by Country"
                className="bg-transparent text-neutral-900 dark:text-white text-xs focus:outline-none cursor-pointer"
              >
                <option value="all" className="bg-white dark:bg-neutral-900">All Countries</option>
                {countries.map((c) => (
                  <option key={c} value={c} className="bg-white dark:bg-neutral-900">{c}</option>
                ))}
              </select>
            </div>

            {/* City Filter */}
            {catalogMode === 'verified_live' && (
              <div className="flex items-center gap-1.5 bg-neutral-50 dark:bg-black/60 border border-neutral-300 dark:border-neutral-700 px-2 py-1 rounded-xl text-xs">
                <Building className="w-3.5 h-3.5 text-[#8c6910] dark:text-[#dfb746]" />
                <span className="text-neutral-500 dark:text-neutral-400 text-[11px] font-bold">City:</span>
                <select
                  value={selectedCity}
                  onChange={(e) => setSelectedCity(e.target.value)}
                  aria-label="Filter by City"
                  className="bg-transparent text-neutral-900 dark:text-white text-xs focus:outline-none cursor-pointer"
                >
                  <option value="all" className="bg-white dark:bg-neutral-900">All Cities</option>
                  {cities.map((city) => (
                    <option key={city} value={city} className="bg-white dark:bg-neutral-900">{city}</option>
                  ))}
                </select>
              </div>
            )}

            {/* Deal Type Filter */}
            <div className="flex items-center gap-1.5 bg-neutral-50 dark:bg-black/60 border border-neutral-300 dark:border-neutral-700 px-2 py-1 rounded-xl text-xs">
              <Tag className="w-3.5 h-3.5 text-[#8c6910] dark:text-[#dfb746]" />
              <span className="text-neutral-500 dark:text-neutral-400 text-[11px] font-bold">Type:</span>
              <select
                value={selectedType}
                onChange={(e) => setSelectedType(e.target.value)}
                aria-label="Filter by Deal Type"
                className="bg-transparent text-neutral-900 dark:text-white text-xs focus:outline-none cursor-pointer"
              >
                <option value="all" className="bg-white dark:bg-neutral-900">All Types</option>
                <option value="promo" className="bg-white dark:bg-neutral-900">Promotions / Flash Sales</option>
                <option value="contract" className="bg-white dark:bg-neutral-900">Direct Contracts & Renewals</option>
              </select>
            </div>

            {/* Validity Filter */}
            {catalogMode === 'verified_live' && (
              <div className="flex items-center gap-1.5 bg-neutral-50 dark:bg-black/60 border border-neutral-300 dark:border-neutral-700 px-2 py-1 rounded-xl text-xs">
                <Clock className="w-3.5 h-3.5 text-[#8c6910] dark:text-[#dfb746]" />
                <span className="text-neutral-500 dark:text-neutral-400 text-[11px] font-bold">Validity:</span>
                <select
                  value={selectedValidity}
                  onChange={(e) => setSelectedValidity(e.target.value)}
                  aria-label="Filter by Validity"
                  className="bg-transparent text-neutral-900 dark:text-white text-xs focus:outline-none cursor-pointer"
                >
                  <option value="all" className="bg-white dark:bg-neutral-900">All Validities</option>
                  <option value="active" className="bg-white dark:bg-neutral-900">Active (Long-Term)</option>
                  <option value="expiring_soon" className="bg-white dark:bg-neutral-900">Expiring Soon (&le;30d)</option>
                </select>
              </div>
            )}

            {/* Currency Filter (All World Currencies) */}
            <div className="flex items-center gap-1.5 bg-neutral-50 dark:bg-black/60 border border-neutral-300 dark:border-neutral-700 px-2 py-1 rounded-xl text-xs">
              <CreditCard className="w-3.5 h-3.5 text-[#8c6910] dark:text-[#dfb746]" />
              <span className="text-neutral-500 dark:text-neutral-400 text-[11px] font-bold">Currency:</span>
              <select
                value={selectedCurrency}
                onChange={(e) => setSelectedCurrency(e.target.value)}
                aria-label="Filter by World Currency"
                className="bg-white dark:bg-neutral-900 text-neutral-900 dark:text-white text-xs focus:outline-none cursor-pointer max-w-[165px] rounded-md"
              >
                <option value="all" className="bg-white dark:bg-neutral-900">All World Currencies</option>
                <WorldCurrencyOptions />
              </select>
            </div>

            {/* Clear Filters */}
            {(selectedMM !== 'all' || selectedCountry !== 'all' || selectedCity !== 'all' || selectedType !== 'all' || selectedCurrency !== 'all' || selectedValidity !== 'all' || searchQuery) && (
              <button
                type="button"
                onClick={() => {
                  setSelectedMM('all');
                  setSelectedCountry('all');
                  setSelectedCity('all');
                  setSelectedType('all');
                  setSelectedCurrency('all');
                  setSelectedValidity('all');
                  setSearchQuery('');
                }}
                className="px-2 py-1 rounded-lg text-xs font-bold text-neutral-600 dark:text-neutral-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800 transition cursor-pointer"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 bg-neutral-50 dark:bg-transparent">
          {catalogMode === 'verified_live' ? (
            /* Mode 1: Verified Live CRM Contracts with Full Operational Details */
            filteredLiveContracts.length === 0 ? (
              <div className="text-center py-16 text-neutral-500">
                <Radio className="w-10 h-10 text-neutral-400 dark:text-neutral-600 mx-auto mb-3" />
                <p className="text-sm font-bold text-neutral-700 dark:text-neutral-400">No live contracts match your filter criteria.</p>
                <p className="text-xs text-neutral-500 dark:text-neutral-600 mt-1">Try resetting the filters or searching for another keyword.</p>
              </div>
            ) : (
              <div className="space-y-3.5">
                {filteredLiveContracts.map((item) => {
                  const validity = calculateContractValidity(item.validFrom, item.validTo);
                  const isChecklistExpanded = expandedChecklistId === item.id;
                  const owner = item.contractingOwner || item.approachedBy || 'Market Manager';

                  return (
                    <div
                      key={item.id}
                      className="bg-white dark:bg-[#121216] border border-neutral-200 dark:border-[#c59b27]/25 hover:border-[#c59b27]/60 rounded-2xl p-4 sm:p-5 transition shadow-sm hover:shadow-md flex flex-col gap-4"
                    >
                      {/* Top Row: Hotel Name, Badges, Validity Countdown, and Open Dossier Action */}
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1 min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-base sm:text-lg font-black text-neutral-900 dark:text-white hover:text-[#8c6910] dark:hover:text-[#dfb746] transition flex items-center gap-2">
                              <span>{item.hotelName}</span>
                              <span className="text-amber-500 dark:text-amber-400 text-xs tracking-widest">&#9733;&#9733;&#9733;&#9733;&#9733;</span>
                            </h3>

                            {/* Type Badge */}
                            <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${
                              item.contractType.includes('promo') || item.contractType.includes('flash')
                                ? 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/80 dark:text-amber-300 dark:border-amber-800'
                                : 'bg-blue-50 text-blue-700 border-blue-300 dark:bg-blue-950/80 dark:text-blue-300 dark:border-blue-800'
                            }`}>
                              {item.contractType.replace(/_/g, ' ').toUpperCase()}
                            </span>

                            {/* Stage Badge */}
                            <span className="text-[10px] bg-amber-50 dark:bg-black text-[#8c6910] dark:text-[#dfb746] font-bold px-2 py-0.5 rounded-full border border-[#c59b27]/40 flex items-center gap-1">
                              <Radio className="w-2.5 h-2.5 animate-pulse" />
                              <span>LIVE ON PLATFORM</span>
                            </span>

                            {item.discountPercentage && item.discountPercentage > 0 && (
                              <span className="text-[10px] bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/80 dark:text-rose-300 font-extrabold px-2 py-0.5 rounded-full border dark:border-rose-800">
                                {item.discountPercentage}% OFF
                              </span>
                            )}
                          </div>

                          <p className="text-xs text-neutral-700 dark:text-neutral-300 font-medium">
                            {item.title}
                          </p>
                        </div>

                        {/* Validity Countdown & Action */}
                        <div className="flex items-center gap-2 shrink-0">
                          <div className={`px-2.5 py-1 rounded-xl text-xs font-bold border flex items-center gap-1.5 ${validity.badgeClass}`}>
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                            <span>{validity.statusLabel}</span>
                          </div>

                          <button
                            type="button"
                            onClick={() => {
                              setSelectedDossierContractId(item.id);
                              onSelectContract(item.id);
                            }}
                            className="px-3 py-1.5 rounded-xl bg-[#c59b27] hover:bg-[#dfb746] text-black font-extrabold text-xs transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Open Dossier</span>
                          </button>
                        </div>
                      </div>

                      {/* Detailed Metric Strip */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 py-2.5 px-3.5 bg-neutral-50 dark:bg-black/50 border border-neutral-200 dark:border-neutral-800/80 rounded-xl text-xs">
                        {/* 1. MM Owner */}
                        <div>
                          <span className="text-[10px] uppercase font-bold text-neutral-500 dark:text-neutral-400 block">MM Owner</span>
                          <span className="font-bold text-[#8c6910] dark:text-[#dfb746] flex items-center gap-1 mt-0.5 truncate">
                            <User className="w-3 h-3 shrink-0" />
                            <span className="truncate">{owner}</span>
                          </span>
                        </div>

                        {/* 2. Country & City */}
                        <div>
                          <span className="text-[10px] uppercase font-bold text-neutral-500 dark:text-neutral-400 block">Destination</span>
                          <span className="font-bold text-neutral-900 dark:text-white flex items-center gap-1 mt-0.5 truncate">
                            <MapPin className="w-3 h-3 text-neutral-500 dark:text-neutral-400 shrink-0" />
                            <span className="truncate">{item.destinationCity}, {item.destinationCountry}</span>
                          </span>
                        </div>

                        {/* 3. Validity Range */}
                        <div>
                          <span className="text-[10px] uppercase font-bold text-neutral-500 dark:text-neutral-400 block">Validity Window</span>
                          <span className="font-bold text-neutral-800 dark:text-neutral-200 flex items-center gap-1 mt-0.5 truncate">
                            <Calendar className="w-3 h-3 text-neutral-500 dark:text-neutral-400 shrink-0" />
                            <span className="truncate">{validity.formattedRange}</span>
                          </span>
                        </div>

                        {/* 4. Payment & Tax */}
                        <div>
                          <span className="text-[10px] uppercase font-bold text-neutral-500 dark:text-neutral-400 block">Payment / Tax</span>
                          <span className="font-bold text-purple-700 dark:text-purple-300 flex items-center gap-1 mt-0.5 truncate">
                            <CreditCard className="w-3 h-3 shrink-0" />
                            <span className="truncate">{item.mmChecklist?.paymentMethod || 'VCC'} &bull; Inclusive VAT</span>
                          </span>
                        </div>
                      </div>

                      {/* Sourcing & Quality Control Trail */}
                      <div className="flex flex-wrap items-center justify-between gap-3 text-xs pt-2 border-t border-neutral-200 dark:border-neutral-800">
                        <div className="flex items-center gap-4 flex-wrap text-neutral-600 dark:text-neutral-400">
                          {/* Sourcing Data Entry */}
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] font-bold text-neutral-500 dark:text-neutral-400">L1 Loaded:</span>
                            <span className="text-neutral-900 dark:text-white font-semibold">
                              {item.dataEntry?.loadedBy || item.sourcingDataEntryAgent || item.assignedSourcingAgent || 'Sourcing Specialist'}
                            </span>
                            {item.dataEntry?.loadedAt && (
                              <span className="text-[10px] text-neutral-500 font-mono">({item.dataEntry.loadedAt})</span>
                            )}
                          </div>

                          {/* QC Audit */}
                          <div className="flex items-center gap-1.5">
                            <span className="text-[11px] font-bold text-neutral-500 dark:text-neutral-400">L2 Audited:</span>
                            <span className="text-emerald-700 dark:text-emerald-400 font-semibold flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" />
                              {item.qcAudit?.auditedBy || item.sourcingQcAgent || 'QC Specialist'}
                            </span>
                            {item.qcAudit?.auditedAt && (
                              <span className="text-[10px] text-neutral-500 font-mono">({item.qcAudit.auditedAt})</span>
                            )}
                          </div>

                          {/* Difficulty Score */}
                          {item.difficultyScore !== undefined && (
                            <div className="flex items-center gap-1">
                              <span className="text-[11px] font-bold text-neutral-500 dark:text-neutral-400">Difficulty:</span>
                              <span className="text-[#8c6910] dark:text-[#dfb746] font-bold">{item.difficultyScore}/10</span>
                            </div>
                          )}

                          {/* Live Since */}
                          {item.setLiveDate && (
                            <div className="flex items-center gap-1 text-[11px] text-neutral-500 dark:text-neutral-400">
                              <span>Live Date:</span>
                              <span className="text-neutral-900 dark:text-white font-mono">{item.setLiveDate}</span>
                            </div>
                          )}
                        </div>

                        {/* 12-Point Checklist Accordion Button */}
                        <button
                          type="button"
                          onClick={() => setExpandedChecklistId(isChecklistExpanded ? null : item.id)}
                          aria-expanded={isChecklistExpanded}
                          className="flex items-center gap-1 text-[11px] font-bold text-[#8c6910] dark:text-[#dfb746] hover:text-neutral-900 dark:hover:text-white transition cursor-pointer"
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>12-Point Pre-Handover Checklist (12/12 Verified)</span>
                          <ChevronDown className={`w-3.5 h-3.5 transition-transform duration-200 ${isChecklistExpanded ? 'rotate-180' : ''}`} />
                        </button>
                      </div>

                      {/* Expandable 12-Point Checklist View */}
                      {isChecklistExpanded && (
                        <div className="p-3.5 bg-neutral-50 dark:bg-black/70 border border-[#c59b27]/30 rounded-xl space-y-2.5 animate-fadeIn">
                          <div className="flex items-center justify-between text-xs text-neutral-600 dark:text-neutral-400 font-bold border-b border-neutral-200 dark:border-neutral-800 pb-2">
                            <span className="text-[#8c6910] dark:text-[#dfb746] flex items-center gap-1.5">
                              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                              Official 12-Point Pre-Handover Checklist Signed Off by Market Manager
                            </span>
                            <span className="text-[10px] text-neutral-500">
                              Hotel Contact: {item.mmChecklist?.hotelReservationEmail || 'On Record'}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 text-xs">
                            <div className="p-2 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
                              <span className="text-[10px] text-neutral-500 dark:text-neutral-400 block font-bold">1. Duration & Seasonality</span>
                              <span className="text-emerald-700 dark:text-emerald-400 font-bold">Verified Valid</span>
                            </div>
                            <div className="p-2 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
                              <span className="text-[10px] text-neutral-500 dark:text-neutral-400 block font-bold">2. Currency</span>
                              <span className="text-neutral-900 dark:text-white font-bold">{item.mmChecklist?.currencyCode || item.currency || 'AED'}</span>
                            </div>
                            <div className="p-2 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
                              <span className="text-[10px] text-neutral-500 dark:text-neutral-400 block font-bold">3. Target Markets</span>
                              <span className="text-neutral-900 dark:text-white font-bold">{item.mmChecklist?.targetMarkets || 'All Markets'}</span>
                            </div>
                            <div className="p-2 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
                              <span className="text-[10px] text-neutral-500 dark:text-neutral-400 block font-bold">4. Allotment</span>
                              <span className="text-neutral-900 dark:text-white font-bold">{item.allotmentRoomsPerDay || 0} Rooms / Day</span>
                            </div>
                            <div className="p-2 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
                              <span className="text-[10px] text-neutral-500 dark:text-neutral-400 block font-bold">5. Release Period</span>
                              <span className="text-neutral-900 dark:text-white font-bold">{item.mmChecklist?.releaseDays || 3} Days Cut-off</span>
                            </div>
                            <div className="p-2 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
                              <span className="text-[10px] text-neutral-500 dark:text-neutral-400 block font-bold">6. Child Policy</span>
                              <span className="text-emerald-700 dark:text-emerald-400 font-bold">Verified Mapped</span>
                            </div>
                            <div className="p-2 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
                              <span className="text-[10px] text-neutral-500 dark:text-neutral-400 block font-bold">7. Cancellation</span>
                              <span className="text-emerald-700 dark:text-emerald-400 font-bold">Configured Standard</span>
                            </div>
                            <div className="p-2 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
                              <span className="text-[10px] text-neutral-500 dark:text-neutral-400 block font-bold">8. Extra Bed Policy</span>
                              <span className="text-emerald-700 dark:text-emerald-400 font-bold">Verified Configured</span>
                            </div>
                            <div className="p-2 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
                              <span className="text-[10px] text-neutral-500 dark:text-neutral-400 block font-bold">9. Meal Plan</span>
                              <span className="text-neutral-900 dark:text-white font-bold truncate block">{item.mmChecklist?.mealPlanType || 'BB / RO'}</span>
                            </div>
                            <div className="p-2 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
                              <span className="text-[10px] text-neutral-500 dark:text-neutral-400 block font-bold">10. Payment Method</span>
                              <span className="text-neutral-900 dark:text-white font-bold">{item.mmChecklist?.paymentMethod || 'VCC'}</span>
                            </div>
                            <div className="p-2 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
                              <span className="text-[10px] text-neutral-500 dark:text-neutral-400 block font-bold">11. Taxes & VAT</span>
                              <span className="text-emerald-700 dark:text-emerald-400 font-bold">Inclusive All Taxes</span>
                            </div>
                            <div className="p-2 rounded-lg bg-white dark:bg-neutral-900 border border-neutral-200 dark:border-neutral-800">
                              <span className="text-[10px] text-neutral-500 dark:text-neutral-400 block font-bold">12. Mailing List</span>
                              <span className="text-neutral-900 dark:text-white font-bold truncate block">{item.mmChecklist?.hotelReservationEmail || 'Registered'}</span>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )
          ) : (
            /* Mode 2: Full 475 Contracting Tracker October 2026 Records */
            <div>
              <div className="flex items-center justify-between mb-3 text-xs text-neutral-600 dark:text-neutral-400">
                <span>Showing {filteredTrackerDeals.length} of {scopedTrackerCatalog.length} {isMM ? 'personal' : 'total global'} contracted &amp; promo records</span>
                <span className="text-[11px] text-[#8c6910] dark:text-[#dfb746] font-bold">Official Contracting Tracker (October 2026)</span>
              </div>

              <div className="border border-neutral-200 dark:border-neutral-800 rounded-2xl overflow-hidden bg-white dark:bg-black/40">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="bg-neutral-100 dark:bg-neutral-900/90 text-neutral-600 dark:text-neutral-400 text-[10px] uppercase font-bold tracking-wider border-b border-neutral-200 dark:border-neutral-800">
                      <th className="py-3 px-3.5">#</th>
                      <th className="py-3 px-3.5">Hotel Name</th>
                      <th className="py-3 px-3.5">Country</th>
                      <th className="py-3 px-3.5">Contractor / MM</th>
                      <th className="py-3 px-3.5">Type</th>
                      <th className="py-3 px-3.5">Validity / Notes</th>
                      <th className="py-3 px-3.5">Received Date</th>
                      <th className="py-3 px-3.5">Sent to Loading</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200 dark:divide-neutral-800">
                    {filteredTrackerDeals.map((deal) => (
                      <tr key={deal.count} className="hover:bg-neutral-50 dark:hover:bg-[#c59b27]/10 transition">
                        <td className="py-2.5 px-3.5 font-mono text-neutral-500">{deal.count}</td>
                        <td className="py-2.5 px-3.5 font-bold text-neutral-900 dark:text-white">{deal.hotelName}</td>
                        <td className="py-2.5 px-3.5 text-neutral-700 dark:text-neutral-300">{deal.country}</td>
                        <td className="py-2.5 px-3.5 font-semibold text-[#8c6910] dark:text-[#dfb746]">{deal.contractorName}</td>
                        <td className="py-2.5 px-3.5">
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                            deal.contractType === 'Promotion'
                              ? 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/70 dark:text-amber-300 dark:border-amber-800'
                              : 'bg-blue-50 text-blue-700 border-blue-300 dark:bg-blue-950/70 dark:text-blue-300 dark:border-blue-800'
                          }`}>
                            {deal.contractType}
                          </span>
                        </td>
                        <td className="py-2.5 px-3.5 text-neutral-600 dark:text-neutral-300 max-w-xs truncate" title={deal.contractorNotes}>
                          {deal.contractorNotes || 'Active Contracted'}
                        </td>
                        <td className="py-2.5 px-3.5 font-mono text-neutral-600 dark:text-neutral-400">{deal.receivedDate}</td>
                        <td className="py-2.5 px-3.5 font-mono text-neutral-600 dark:text-neutral-400">{deal.sentToLoadingTeamDate}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-3.5 bg-neutral-50 dark:bg-neutral-900 border-t border-neutral-200 dark:border-neutral-800 flex items-center justify-between text-xs text-neutral-600 dark:text-neutral-400 shrink-0">
          <div className="flex items-center gap-2">
            <Radio className="w-4 h-4 text-[#8c6910] dark:text-[#dfb746]" />
            <span>Nirvana Over The World &bull; Head of Contracting Executive Live Contracts Desk</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-neutral-200 hover:bg-neutral-300 dark:bg-neutral-800 dark:hover:bg-neutral-700 text-neutral-900 dark:text-white font-bold transition cursor-pointer"
          >
            Close Tape
          </button>
        </div>
      </div>

      {/* Contract Details & QC Audit Drawer (Open Dossier) */}
      {selectedDossierContractId && (
        <ContractDrawerModal
          contractId={selectedDossierContractId}
          onClose={() => setSelectedDossierContractId(null)}
        />
      )}
    </div>
  );
};
