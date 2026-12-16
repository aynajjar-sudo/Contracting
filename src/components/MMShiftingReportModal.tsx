import React, { useState, useMemo } from 'react';
import { 
  X, 
  ArrowRightLeft, 
  Building2, 
  MapPin, 
  DollarSign, 
  CheckCircle2, 
  Calculator, 
  FileText, 
  User, 
  Calendar,
  Layers,
  Sparkles,
  Download,
  AlertCircle,
  Plus,
  FileSpreadsheet,
  Search,
  Globe2,
  Filter
} from 'lucide-react';
import { useCRM } from '../context/CRMContext.tsx';
import type { ShiftingReportItem, HotelAccount } from '../types/crm.ts';
import { calculateShiftingFinancials, resolveShiftingDestination } from '../utils/performance.ts';
import { formatCurrency, getAvailableCountries, getAvailableCities } from '../utils/crmLogic.ts';
import { exportToExcelFile } from '../utils/excelExport.ts';
import { WorldCurrencyOptions } from './WorldCurrencyOptions.tsx';
import {
  getVisibleHotelsForUser,
  isMarketManagerOnly,
  isSamePermissionUser,
} from '../utils/rolePermissions.ts';

interface MMShiftingReportModalProps {
  isOpen?: boolean;
  onClose: () => void;
}

export const MMShiftingReportModal: React.FC<MMShiftingReportModalProps> = ({ isOpen = true, onClose }) => {
  const { hotels, currentUser, teamMembers, shiftingReports, addShiftingReport } = useCRM();
  const isMM = isMarketManagerOnly(currentUser);

  const [activeView, setActiveView] = useState<'create' | 'history'>('create');

  const masterHotels = useMemo<HotelAccount[]>(
    () => getVisibleHotelsForUser(hotels, currentUser),
    [hotels, currentUser]
  );

  const scopedShiftingReports = useMemo(
    () =>
      isMM
        ? shiftingReports.filter((r) =>
            isSamePermissionUser(currentUser, { name: r.submittedByMarketManager })
          )
        : shiftingReports,
    [isMM, shiftingReports, currentUser]
  );

  // Form Fields
  const [bookingId, setBookingId] = useState('');
  
  // Country & City filter tape for Create form
  const [createCountry, setCreateCountry] = useState<string>('all');
  const [createCity, setCreateCity] = useState<string>('all');
  const [showHotelSuggestions, setShowHotelSuggestions] = useState<boolean>(false);
  const [hotelName, setHotelName] = useState('');

  // Available countries and cities for Create view filter tapes
  const availableCountries = useMemo(() => getAvailableCountries(masterHotels), [masterHotels]);
  const availableCities = useMemo(() => getAvailableCities(masterHotels, createCountry), [masterHotels, createCountry]);

  // Auto-suggestions matching user typing in hotel name
  const hotelSuggestions = useMemo(() => {
    const query = hotelName.trim().toLowerCase();
    if (!query) {
      if (createCountry !== 'all' || createCity !== 'all') {
        return masterHotels.filter(h => {
          if (createCountry !== 'all' && h.country.toLowerCase() !== createCountry.toLowerCase()) return false;
          if (createCity !== 'all' && h.city.toLowerCase() !== createCity.toLowerCase()) return false;
          return true;
        }).slice(0, 8);
      }
      return [];
    }
    return masterHotels.filter(h => {
      if (createCountry !== 'all' && h.country.toLowerCase() !== createCountry.toLowerCase()) return false;
      if (createCity !== 'all' && h.city.toLowerCase() !== createCity.toLowerCase()) return false;
      return h.name.toLowerCase().includes(query) || h.city.toLowerCase().includes(query);
    }).slice(0, 10);
  }, [hotelName, masterHotels, createCountry, createCity]);

  // Archive / History filter tape states
  const [archiveCountry, setArchiveCountry] = useState<string>('all');
  const [archiveCity, setArchiveCity] = useState<string>('all');
  const [archiveHotelSearch, setArchiveHotelSearch] = useState<string>('');

  const archiveAvailableCities = useMemo(() => getAvailableCities(masterHotels, archiveCountry), [masterHotels, archiveCountry]);

  const filteredArchiveReports = useMemo(() => {
    return scopedShiftingReports.filter((item) => {
      const itemDest = (item.destination || '').toLowerCase();
      if (archiveCountry !== 'all' && !itemDest.includes(archiveCountry.toLowerCase())) {
        return false;
      }
      if (archiveCity !== 'all' && !itemDest.includes(archiveCity.toLowerCase())) {
        return false;
      }
      if (archiveHotelSearch.trim()) {
        const q = archiveHotelSearch.trim().toLowerCase();
        const matchesHotel = item.hotelName.toLowerCase().includes(q);
        const matchesBooking = item.bookingId.toLowerCase().includes(q);
        const matchesMM = item.submittedByMarketManager.toLowerCase().includes(q);
        if (!matchesHotel && !matchesBooking && !matchesMM) return false;
      }
      return true;
    });
  }, [scopedShiftingReports, archiveCountry, archiveCity, archiveHotelSearch]);

  const [currency, setCurrency] = useState<string>('USD');
  const [originalRoomRate, setOriginalRoomRate] = useState<number | ''>('');
  const [numberOfRooms, setNumberOfRooms] = useState<number | ''>(1);
  const [totalRoomNights, setTotalRoomNights] = useState<number | ''>('');
  const [bookingRate, setBookingRate] = useState<number | ''>('');
  const [shiftingRoomRate, setShiftingRoomRate] = useState<number | ''>('');
  const [totalShiftingRateOverride, setTotalShiftingRateOverride] = useState<number | ''>('');
  const [differenceProfitOverride, setDifferenceProfitOverride] = useState<number | ''>('');
  const [notes, setNotes] = useState('');
  const [submittedBy, setSubmittedBy] = useState(
    currentUser?.role === 'contracting' ? currentUser.name : 'Khaled Farouk'
  );

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  // Automated Calculations
  const calculated = useMemo(() => {
    const origRate = typeof originalRoomRate === 'number' ? originalRoomRate : 0;
    const shiftRate = typeof shiftingRoomRate === 'number' ? shiftingRoomRate : 0;
    const nights = typeof totalRoomNights === 'number' ? totalRoomNights : 0;

    const res = calculateShiftingFinancials({
      originalRoomRate: origRate,
      shiftingRoomRate: shiftRate,
      totalRoomNights: nights,
    });

    const displayTotalShifting = typeof totalShiftingRateOverride === 'number' && totalShiftingRateOverride > 0
      ? totalShiftingRateOverride
      : res.totalShiftingRate;

    const displayDiffProfit = typeof differenceProfitOverride === 'number' && differenceProfitOverride !== 0
      ? differenceProfitOverride
      : (displayTotalShifting - res.totalOriginalRate);

    return {
      autoTotalOriginal: res.totalOriginalRate,
      displayTotalShifting,
      displayDiffProfit,
    };
  }, [originalRoomRate, shiftingRoomRate, totalRoomNights, totalShiftingRateOverride, differenceProfitOverride]);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!bookingId.trim()) {
      setErrorMsg('Please enter a valid Booking ID.');
      return;
    }
    if (!hotelName.trim()) {
      setErrorMsg('Please select a hotel partner or provide a custom hotel name.');
      return;
    }
    if (typeof originalRoomRate !== 'number' || originalRoomRate < 0) {
      setErrorMsg('Please enter a valid Original Room Rate.');
      return;
    }
    if (typeof numberOfRooms !== 'number' || numberOfRooms <= 0) {
      setErrorMsg('Number of rooms must be at least 1.');
      return;
    }
    if (typeof totalRoomNights !== 'number' || totalRoomNights <= 0) {
      setErrorMsg('Please enter Total Room Nights.');
      return;
    }
    if (typeof bookingRate !== 'number' || bookingRate < 0) {
      setErrorMsg('Please enter the Booking Rate.');
      return;
    }
    if (typeof shiftingRoomRate !== 'number' || shiftingRoomRate < 0) {
      setErrorMsg('Please enter the Shifting Room Rate.');
      return;
    }

    const resolvedDestination = resolveShiftingDestination({
      selectedCountry: createCountry,
      selectedCity: createCity,
      hotelName,
      hotels: masterHotels,
    });

    const reportData: Omit<ShiftingReportItem, 'id' | 'createdAt'> = {
      bookingId: bookingId.trim(),
      destination: resolvedDestination,
      hotelName: hotelName.trim(),
      currency,
      originalRoomRate: originalRoomRate,
      numberOfRooms: numberOfRooms,
      totalRoomNights: totalRoomNights,
      bookingRate: bookingRate,
      shiftingRoomRate: shiftingRoomRate,
      totalShiftingRate: calculated.displayTotalShifting,
      differenceProfitEarned: calculated.displayDiffProfit,
      submittedByMarketManager: submittedBy,
      notes: notes.trim() || undefined,
    };

    const res = addShiftingReport(reportData);
    if (res.success) {
      setSuccessBanner(`MM Shifting Report for Booking #${bookingId.trim()} saved successfully!`);
      // Reset form
      setBookingId('');
      setNotes('');
      setHotelName('');
      setCreateCountry('all');
      setCreateCity('all');
      setShowHotelSuggestions(false);
      setOriginalRoomRate('');
      setBookingRate('');
      setShiftingRoomRate('');
      setTotalRoomNights('');
      setTotalShiftingRateOverride('');
      setDifferenceProfitOverride('');
      setTimeout(() => {
        setSuccessBanner(null);
        setActiveView('history');
      }, 1500);
    } else {
      setErrorMsg(res.error || 'Failed to submit report');
    }
  };

  const handleExportExcel = () => {
    const headers = [
      'Booking ID',
      'Hotel Name',
      'Destination',
      'Original Room Rate ($)',
      'Number of Rooms',
      'Total Room Nights',
      'Booking Rate ($)',
      'Shifting Room Rate ($)',
      'Total Shifting Rate ($)',
      'Difference / Profit Earned ($)',
      'Market Manager',
      'Date Created'
    ];
    const rows = scopedShiftingReports.map((r) => [
      r.bookingId,
      r.hotelName,
      r.destination,
      r.originalRoomRate,
      r.numberOfRooms,
      r.totalRoomNights,
      r.bookingRate,
      r.shiftingRoomRate,
      r.totalShiftingRate,
      r.differenceProfitEarned,
      r.submittedByMarketManager,
      r.createdAt?.split('T')[0] || ''
    ]);
    exportToExcelFile(
      `MM_Shifting_Report_${new Date().toISOString().split('T')[0]}`,
      headers,
      rows
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-200">
      <div 
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full max-w-4xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between bg-gradient-to-r from-emerald-950 via-slate-900 to-blue-950 text-white">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 text-emerald-300 flex items-center justify-center ring-2 ring-emerald-500/30">
              <ArrowRightLeft className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-extrabold text-white">
                  Market Managers Dispatch: Shifting Report
                </h2>
                <span className="text-[10px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 font-bold px-2 py-0.5 rounded-full">
                  Report Purpose Only &bull; No Ticket Required
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                Log booking reallocations, rate shift differentials, and profit earned across hotel properties
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-3 py-1.5 rounded-xl transition flex items-center gap-1.5 shadow-sm cursor-pointer"
              title="Export all shifting reports to Excel spreadsheet"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Export to Excel</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-xl hover:bg-white/10 text-slate-400 hover:text-white transition cursor-pointer"
              title="Close modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* View Switcher: Create Dispatch vs Archive History */}
        <div className="px-5 pt-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-850/50 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveView('create')}
              className={`pb-2.5 px-3 text-xs font-bold border-b-2 transition ${
                activeView === 'create'
                  ? 'border-emerald-600 text-emerald-600 dark:text-emerald-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              + New MM Shifting Dispatch
            </button>
            <button
              type="button"
              onClick={() => setActiveView('history')}
              className={`pb-2.5 px-3 text-xs font-bold border-b-2 transition flex items-center gap-1.5 ${
                activeView === 'history'
                  ? 'border-emerald-600 text-emerald-600 dark:text-emerald-400'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
              }`}
            >
              <span>Shifting Reports Archive</span>
              <span className="text-[10px] bg-slate-200 dark:bg-slate-700 px-1.5 py-0.2 rounded-full font-bold">
                {scopedShiftingReports.length}
              </span>
            </button>
          </div>
        </div>

        {/* Success / Error Banners */}
        {successBanner && (
          <div className="mx-5 mt-4 p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold flex items-center gap-2 animate-in fade-in">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{successBanner}</span>
          </div>
        )}

        {errorMsg && (
          <div className="mx-5 mt-4 p-3 rounded-2xl bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-bold flex items-center gap-2 animate-in fade-in">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* VIEW 1: CREATE NEW SHIFTING REPORT */}
        {activeView === 'create' ? (
          <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-5 space-y-5">
            {/* Section 1: Country & City Filter Tape + Hotel Auto-Suggestions */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <FileText className="w-3.5 h-3.5 text-blue-500" />
                  <span>1. Booking & Hotel Identification</span>
                </h3>
                <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold bg-emerald-50 dark:bg-emerald-950/60 px-2.5 py-0.5 rounded-full border border-emerald-300 dark:border-emerald-800">
                  Country & City Filter Tape with Hotel Auto-Suggestions
                </span>
              </div>

              {/* Country & City Filter Tape */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-slate-50 dark:bg-slate-850/80 border border-slate-200 dark:border-slate-800 rounded-xl">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1">
                    <Globe2 className="w-3.5 h-3.5 text-emerald-500" />
                    <span>Country Filter Tape:</span>
                  </label>
                  <select
                    value={createCountry}
                    onChange={(e) => {
                      const c = e.target.value;
                      setCreateCountry(c);
                      setCreateCity('all');
                    }}
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-900 dark:text-white"
                  >
                    <option value="all">🌍 All Countries</option>
                    {availableCountries.map((c) => (
                      <option key={c} value={c}>
                        {c.toLowerCase().includes('emirates') ? '🇦🇪 ' : ''}{c}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-blue-500" />
                    <span>City Filter Tape:</span>
                  </label>
                  <select
                    value={createCity}
                    onChange={(e) => {
                      const city = e.target.value;
                      setCreateCity(city);
                    }}
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-900 dark:text-white"
                  >
                    <option value="all">🏙️ All Cities</option>
                    {availableCities.map((city) => (
                      <option key={city} value={city}>{city}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* 1. Booking ID */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Booking ID <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={bookingId}
                    onChange={(e) => setBookingId(e.target.value)}
                    placeholder="e.g. BK-NOW-98421"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100 font-mono font-bold focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                {/* 2. Hotel Name with Live Auto-Suggestions */}
                <div className="relative">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1 flex items-center justify-between">
                    <span>Hotel Name <span className="text-rose-500">*</span></span>
                    <span className="text-[10px] text-blue-500 font-normal">Type to auto-suggest</span>
                  </label>
                  <div className="relative">
                    <Building2 className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                    <input
                      type="text"
                      required
                      value={hotelName}
                      onFocus={() => setShowHotelSuggestions(true)}
                      onChange={(e) => {
                        setHotelName(e.target.value);
                        setShowHotelSuggestions(true);
                      }}
                      placeholder="Type hotel name (e.g. Atlantis, Ritz, Hilton)..."
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-slate-100 font-bold focus:ring-2 focus:ring-blue-500"
                    />
                  </div>

                  {/* Auto-suggestions dropdown */}
                  {showHotelSuggestions && hotelSuggestions.length > 0 && (
                    <div className="absolute z-30 left-0 right-0 mt-1 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl shadow-xl max-h-56 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                      <div className="p-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 bg-slate-50 dark:bg-slate-800/80">
                        Suggested Hotels (Click to auto-complete)
                      </div>
                      {hotelSuggestions.map((h) => (
                        <button
                          key={h.id}
                          type="button"
                          onMouseDown={() => {
                            setHotelName(h.name);
                            setCreateCountry(h.country);
                            setCreateCity(h.city);
                            setShowHotelSuggestions(false);
                          }}
                          className="w-full text-left px-3 py-2 text-xs hover:bg-emerald-50 dark:hover:bg-emerald-950/40 transition flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <div className="truncate">
                            <span className="font-bold text-slate-900 dark:text-white block truncate">{h.name}</span>
                            <span className="text-[10px] text-slate-500 dark:text-slate-400">{h.city}, {h.country}</span>
                          </div>
                          <span className="text-[10px] bg-emerald-100 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 px-1.5 py-0.5 rounded font-semibold shrink-0">
                            {h.starRating}★
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Section 2: Room Rates & Commercial Reallocation */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                  <Calculator className="w-3.5 h-3.5 text-blue-500" />
                  <span>2. Room Rates, Inventory & Commercial Reallocation</span>
                </h3>
                <div className="flex items-center gap-1.5">
                  <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                    Currency:
                  </label>
                  <select
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value)}
                    aria-label="Shifting Report Currency"
                    className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-1 text-xs font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500"
                  >
                    <WorldCurrencyOptions />
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                {/* 4. Original Room Rate */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Original Room Rate ({currency}/night) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={originalRoomRate}
                    onChange={(e) => setOriginalRoomRate(e.target.value === '' ? '' : parseFloat(e.target.value))}
                    placeholder="e.g. 350.00"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100 font-bold focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                {/* 5. Number of Rooms */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Number of Rooms <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={numberOfRooms}
                    onChange={(e) => setNumberOfRooms(e.target.value === '' ? '' : parseInt(e.target.value, 10))}
                    placeholder="e.g. 2"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100 font-bold focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                {/* 6. Total Room Nights */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Total Room Nights <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={totalRoomNights}
                    onChange={(e) => setTotalRoomNights(e.target.value === '' ? '' : parseInt(e.target.value, 10))}
                    placeholder="e.g. 10 (nights * rooms)"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100 font-bold focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                {/* 7. Booking Rate */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Booking Rate (Charged to Client) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={bookingRate}
                    onChange={(e) => setBookingRate(e.target.value === '' ? '' : parseFloat(e.target.value))}
                    placeholder="e.g. 420.00"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100 font-bold focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                {/* 8. Shifting Room Rate */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Shifting Room Rate ($/night) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    required
                    value={shiftingRoomRate}
                    onChange={(e) => setShiftingRoomRate(e.target.value === '' ? '' : parseFloat(e.target.value))}
                    placeholder="e.g. 290.00"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100 font-bold focus:ring-2 focus:ring-blue-500"
                  />
                </div>

                {/* 9. Total Shifting Rate */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
                      Total Shifting Rate ($)
                    </label>
                    <span className="text-[10px] text-blue-600 dark:text-blue-400 font-bold">Auto-calculated</span>
                  </div>
                  <input
                    type="number"
                    step="0.01"
                    value={totalShiftingRateOverride !== '' ? totalShiftingRateOverride : calculated.displayTotalShifting || ''}
                    onChange={(e) => setTotalShiftingRateOverride(e.target.value === '' ? '' : parseFloat(e.target.value))}
                    placeholder={calculated.displayTotalShifting ? String(calculated.displayTotalShifting) : '0.00'}
                    className="w-full bg-slate-100 dark:bg-slate-750 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100 font-mono font-bold focus:ring-2 focus:ring-blue-500"
                  />
                </div>
              </div>
            </div>

            {/* Section 3: Financial Summary & Difference / Profit Earned */}
            <div className="p-4 rounded-2xl bg-gradient-to-r from-emerald-500/10 via-blue-500/10 to-purple-500/10 border border-emerald-200 dark:border-emerald-800/60">
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div>
                  <span className="text-[10px] uppercase font-bold tracking-wider text-emerald-700 dark:text-emerald-300 block">
                    10. Commercial Financial Differential
                  </span>
                  <h4 className="text-sm font-extrabold text-slate-900 dark:text-white mt-0.5">
                    Difference / Profit Earned on Shift
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    Calculated as Total Shifting Rate vs Original Booking Rate allocation across {totalRoomNights || 0} room nights
                  </p>
                </div>

                <div className="text-right">
                  <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400">
                    {formatCurrency(calculated.displayDiffProfit, currency)}
                  </div>
                  <span className={`text-[11px] font-bold ${calculated.displayDiffProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                    {calculated.displayDiffProfit >= 0 ? '▲ Net Profit Surplus' : '▼ Cost Differential'}
                  </span>
                </div>
              </div>

              {/* Submitting Market Manager */}
              <div className="text-xs pt-3 mt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  Market Manager Author:
                </label>
                <select
                  value={isMM && currentUser?.name ? currentUser.name : submittedBy}
                  disabled={isMM}
                  onChange={(e) => setSubmittedBy(e.target.value)}
                  className="bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-2.5 py-1 text-xs font-semibold text-slate-800 dark:text-slate-100 disabled:opacity-75 disabled:cursor-not-allowed"
                >
                  {teamMembers
                    .filter((m) => m.role === 'contracting' && (!isMM || m.name === currentUser?.name))
                    .map((mm) => (
                      <option key={mm.id} value={mm.name}>
                        👤 {mm.name} (MM)
                      </option>
                    ))}
                </select>
              </div>
            </div>

            {/* Notes / Reason for Shift */}
            <div>
              <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                Shifting Notes / Reason (Optional)
              </label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Specify reason: e.g. room category upgrade, hotel maintenance relocation, guest VIP request, etc."
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* Footer Buttons */}
            <div className="pt-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="text-[11px] text-slate-400">
                Notice: Logged strictly for commercial report purposes without generating a pipeline ticket.
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-5 py-2 rounded-xl text-xs shadow-md transition flex items-center gap-2"
                >
                  <Sparkles className="w-4 h-4" />
                  <span>Dispatch Shifting Report</span>
                </button>
              </div>
            </div>
          </form>
        ) : (
          /* VIEW 2: SHIFTING REPORTS ARCHIVE & LOG */
          <div className="flex-1 overflow-y-auto p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
              <div>
                <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">
                  Market Managers Shifting Reports Log
                </h3>
                <span className="text-xs text-slate-400">
                  Historical archive of all booking shifting reports and profit earned
                </span>
              </div>
              <button
                type="button"
                onClick={handleExportExcel}
                className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-3 py-1.5 rounded-xl transition flex items-center gap-1.5 shadow-sm cursor-pointer"
              >
                <FileSpreadsheet className="w-3.5 h-3.5" />
                <span>Export to Excel</span>
              </button>
            </div>

            {/* Filter Tapes: Country, City, and Hotel Name Search */}
            <div className="p-3 bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-800 rounded-xl space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
                  <Filter className="w-3.5 h-3.5 text-[#C59B27]" />
                  <span>Archive Filter Tapes</span>
                </span>
                <span className="text-[11px] font-mono text-slate-400">
                  Showing <strong>{filteredArchiveReports.length}</strong> of {scopedShiftingReports.length} reports
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {/* Country Filter Tape */}
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400 mb-1 flex items-center gap-1">
                    <Globe2 className="w-3 h-3 text-emerald-500" />
                    <span>Country Tape:</span>
                  </label>
                  <select
                    value={archiveCountry}
                    onChange={(e) => {
                      setArchiveCountry(e.target.value);
                      setArchiveCity('all');
                    }}
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-800 dark:text-white"
                  >
                    <option value="all">🌍 All Countries</option>
                    {availableCountries.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                {/* City Filter Tape */}
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400 mb-1 flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-blue-500" />
                    <span>City Tape:</span>
                  </label>
                  <select
                    value={archiveCity}
                    onChange={(e) => setArchiveCity(e.target.value)}
                    className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-bold text-slate-800 dark:text-white"
                  >
                    <option value="all">🏙️ All Cities</option>
                    {archiveAvailableCities.map((city) => (
                      <option key={city} value={city}>{city}</option>
                    ))}
                  </select>
                </div>

                {/* Hotel Name / Booking Search Input */}
                <div>
                  <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-400 mb-1 flex items-center gap-1">
                    <Search className="w-3 h-3 text-[#C59B27]" />
                    <span>Search Hotel / Booking ID:</span>
                  </label>
                  <div className="relative">
                    <input
                      type="text"
                      value={archiveHotelSearch}
                      onChange={(e) => setArchiveHotelSearch(e.target.value)}
                      placeholder="Type hotel name or booking ID..."
                      className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:text-white"
                    />
                    {archiveHotelSearch && (
                      <button
                        type="button"
                        onClick={() => setArchiveHotelSearch('')}
                        className="absolute right-2 top-2 text-slate-400 hover:text-white text-xs"
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {(archiveCountry !== 'all' || archiveCity !== 'all' || archiveHotelSearch.trim()) && (
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                  <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                    ✓ Filtered by: {archiveCountry !== 'all' ? archiveCountry : ''}{archiveCity !== 'all' ? ` • ${archiveCity}` : ''}{archiveHotelSearch ? ` • "${archiveHotelSearch}"` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setArchiveCountry('all');
                      setArchiveCity('all');
                      setArchiveHotelSearch('');
                    }}
                    className="text-[11px] text-rose-500 hover:underline font-bold cursor-pointer"
                  >
                    ✕ Reset All Filters
                  </button>
                </div>
              )}
            </div>

            {scopedShiftingReports.length === 0 ? (
              <div className="text-center py-12 text-slate-400 text-xs">
                No shifting reports recorded yet. Click "+ New MM Shifting Dispatch" to submit.
              </div>
            ) : filteredArchiveReports.length === 0 ? (
              <div className="text-center py-12 text-slate-400 text-xs">
                No reports match your current filter selection. Try adjusting the country, city, or search term.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-850 text-slate-500 font-bold uppercase text-[10px]">
                      <th className="py-2.5 px-3">Booking ID</th>
                      <th className="py-2.5 px-3">Hotel & Destination</th>
                      <th className="py-2.5 px-3">Rooms / Nights</th>
                      <th className="py-2.5 px-3">Orig Rate &rarr; Shifting Rate</th>
                      <th className="py-2.5 px-3">Total Shifting</th>
                      <th className="py-2.5 px-3">Profit Earned</th>
                      <th className="py-2.5 px-3">Market Manager</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredArchiveReports.map((item) => (
                      <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition">
                        <td className="py-3 px-3 font-mono font-bold text-blue-600 dark:text-blue-400">
                          {item.bookingId}
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-bold text-slate-900 dark:text-white">{item.hotelName}</div>
                          {item.destination && (
                            <div className="text-[10px] text-slate-400">{item.destination}</div>
                          )}
                        </td>
                        <td className="py-3 px-3">
                          <span className="font-semibold text-slate-800 dark:text-slate-200">
                            {item.numberOfRooms} Rms / {item.totalRoomNights} Nts
                          </span>
                        </td>
                        <td className="py-3 px-3">
                          <div className="font-medium text-slate-600 dark:text-slate-300">
                            {formatCurrency(item.originalRoomRate, item.currency || 'USD')} &rarr; <strong className="text-emerald-600">{formatCurrency(item.shiftingRoomRate, item.currency || 'USD')}</strong>
                          </div>
                          <div className="text-[10px] text-slate-400">Booking: {formatCurrency(item.bookingRate, item.currency || 'USD')}</div>
                        </td>
                        <td className="py-3 px-3 font-mono font-bold text-slate-800 dark:text-slate-200">
                          {formatCurrency(item.totalShiftingRate, item.currency || 'USD')}
                        </td>
                        <td className="py-3 px-3 font-mono font-black text-emerald-600">
                          {formatCurrency(item.differenceProfitEarned, item.currency || 'USD')}
                        </td>
                        <td className="py-3 px-3 text-slate-700 dark:text-slate-300 font-semibold">
                          {item.submittedByMarketManager}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
