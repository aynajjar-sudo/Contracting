import React, { useState, useMemo } from 'react';
import { 
  X, 
  AlertTriangle, 
  Building2, 
  MapPin, 
  DollarSign, 
  CheckCircle2, 
  FileText, 
  User, 
  Calendar,
  AlertCircle,
  Plus,
  Filter,
  Search,
  ArrowRight,
  TrendingDown,
  Layers,
  FileSpreadsheet
} from 'lucide-react';
import { useCRM } from '../context/CRMContext.tsx';
import type {
  BookingIssueReportItem,
  BookingIssueStatus,
  HotelAccount,
} from '../types/crm.ts';
import { formatCurrency } from '../utils/crmLogic.ts';
import { MARKET_MANAGER_ALLOCATIONS } from '../utils/marketAllocations.ts';
import { exportToExcelFile } from '../utils/excelExport.ts';
import { WorldCurrencyOptions } from './WorldCurrencyOptions.tsx';
import {
  getBookingIssueCountryOptions,
  getBookingIssueCityOptions,
  getHotelAutoSuggestions,
  validateBookingIssueForm,
} from '../utils/bookingIssuesUtils.ts';
import {
  getVisibleHotelsForUser,
  isMarketManagerOnly,
  isSamePermissionUser,
} from '../utils/rolePermissions.ts';

interface BookingIssuesReportModalProps {
  isOpen?: boolean;
  onClose: () => void;
}

export const BookingIssuesReportModal: React.FC<BookingIssuesReportModalProps> = ({ isOpen = true, onClose }) => {
  const { hotels, currentUser, teamMembers, bookingIssueReports, addBookingIssueReport } = useCRM();
  const isMM = isMarketManagerOnly(currentUser);

  const [activeView, setActiveView] = useState<'create' | 'history'>('create');

  const masterHotels = useMemo<HotelAccount[]>(
    () => getVisibleHotelsForUser(hotels, currentUser),
    [hotels, currentUser]
  );

  const scopedReports = useMemo(
    () =>
      isMM
        ? (bookingIssueReports || []).filter((item) =>
            isSamePermissionUser(currentUser, { name: item.marketManager })
          )
        : bookingIssueReports || [],
    [isMM, bookingIssueReports, currentUser]
  );

  // Form Fields
  const [bookingRef, setBookingRef] = useState('');
  const [marketManager, setMarketManager] = useState(
    currentUser?.role === 'contracting' ? currentUser.name : 'Khaled Farouk'
  );
  
  // Hotel selector: free-typing auto-suggestion + country/city dropdowns
  const [hotelName, setHotelName] = useState('');
  const [showHotelSuggestions, setShowHotelSuggestions] = useState(false);
  const [country, setCountry] = useState('');
  const [city, setCity] = useState('');

  const [numberOfBookings, setNumberOfBookings] = useState<number | ''>(1);
  const [totalRoomNights, setTotalRoomNights] = useState<number | ''>('');
  const [sellingPrice, setSellingPrice] = useState<number | ''>('');
  const [currency, setCurrency] = useState<string>('USD');
  const [loss, setLoss] = useState<number | ''>('');
  const [createdBy, setCreatedBy] = useState(currentUser?.name || 'Amer Alnajjar');
  const [bookingStatus, setBookingStatus] = useState<BookingIssueStatus>('confirmed_with_loss');
  const [errorDescription, setErrorDescription] = useState('');
  const [remarks, setRemarks] = useState('');

  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successBanner, setSuccessBanner] = useState<string | null>(null);

  // History Filter State
  const [filterMM, setFilterMM] = useState<string>('all');
  const [filterStatus, setFilterStatus] = useState<string>('all');
  const [searchFilter, setSearchFilter] = useState<string>('');

  const marketManagersList = useMemo(() => {
    const list = teamMembers.filter((m) => m.role === 'contracting');
    if (list.length > 0) return list;
    return MARKET_MANAGER_ALLOCATIONS.map((a) => ({ name: a.managerName, id: a.memberId }));
  }, [teamMembers]);

  // Dropdown options for Country & City
  const countryOptions = useMemo(() => getBookingIssueCountryOptions(masterHotels), [masterHotels]);
  const cityOptions = useMemo(
    () => getBookingIssueCityOptions(country, masterHotels, city),
    [country, masterHotels, city]
  );

  // Auto-suggestions while typing Hotel Name
  const hotelSuggestions = useMemo(
    () => getHotelAutoSuggestions(hotelName, country, city, masterHotels, 12),
    [hotelName, country, city, masterHotels]
  );

  const applySelectedHotel = (found: HotelAccount) => {
    setHotelName(found.name);
    setCountry(found.country);
    setCity(found.city);
    if (found.currency) {
      setCurrency(found.currency);
    }
    setShowHotelSuggestions(false);
  };

  // Submission
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessBanner(null);

    const validation = validateBookingIssueForm({
      bookingRef,
      hotelName,
      country,
      city,
      bookingStatus,
      loss,
      errorDescription,
    });

    if (!validation.valid) {
      setErrorMsg(validation.error || 'Please complete all mandatory fields.');
      return;
    }

    const res = addBookingIssueReport({
      bookingRef: bookingRef.trim().toUpperCase(),
      marketManager,
      hotelName: hotelName.trim(),
      country: country.trim(),
      city: city.trim(),
      numberOfBookings: Number(numberOfBookings) || 1,
      totalRoomNights: Number(totalRoomNights) || 0,
      sellingPrice: Number(sellingPrice) || 0,
      currency,
      loss: loss === '' ? 0 : Number(loss),
      createdBy: createdBy.trim(),
      bookingStatus,
      errorDescription: errorDescription.trim(),
      remarks: remarks.trim() || undefined,
    });

    if (res.success) {
      setSuccessBanner(`Booking issue report for "${bookingRef.toUpperCase()}" logged successfully!`);
      // Reset form
      setBookingRef('');
      setHotelName('');
      setCountry('');
      setCity('');
      setShowHotelSuggestions(false);
      setNumberOfBookings(1);
      setTotalRoomNights('');
      setSellingPrice('');
      setLoss('');
      setErrorDescription('');
      setRemarks('');
      setTimeout(() => setActiveView('history'), 900);
    } else {
      setErrorMsg(res.error || 'Failed to submit booking issue report.');
    }
  };

  // Filtered History
  const filteredHistory = useMemo(() => {
    return scopedReports.filter((item) => {
      if (!isMM && filterMM !== 'all' && item.marketManager !== filterMM) return false;
      if (filterStatus !== 'all' && item.bookingStatus !== filterStatus) return false;
      if (searchFilter.trim()) {
        const q = searchFilter.toLowerCase();
        const match =
          item.bookingRef.toLowerCase().includes(q) ||
          item.hotelName.toLowerCase().includes(q) ||
          item.country.toLowerCase().includes(q) ||
          item.city.toLowerCase().includes(q) ||
          item.errorDescription.toLowerCase().includes(q);
        if (!match) return false;
      }
      return true;
    });
  }, [scopedReports, isMM, filterMM, filterStatus, searchFilter]);

  // Statistics
  const stats = useMemo(() => {
    const list = scopedReports;
    const totalLossUSD = list.reduce((acc, curr) => acc + (curr.loss || 0), 0);
    const totalBookings = list.reduce((acc, curr) => acc + (curr.numberOfBookings || 0), 0);
    const cancelledCount = list.filter((i) => i.bookingStatus === 'cancelled').length;
    const withLossCount = list.filter((i) => i.bookingStatus === 'confirmed_with_loss').length;
    const withoutLossCount = list.filter((i) => i.bookingStatus === 'confirmed_without_loss').length;

    return { totalLossUSD, totalBookings, cancelledCount, withLossCount, withoutLossCount, totalReports: list.length };
  }, [scopedReports]);

  // Export to Excel
  const handleExportExcel = () => {
    const headers = [
      'Report ID',
      'Booking Reference',
      'Market Manager',
      'Hotel Name',
      'Country',
      'City',
      'Number of Bookings',
      'Total Room Nights',
      'Selling Price',
      'Currency',
      'Financial Loss',
      'Created By',
      'Booking Status',
      'Error Description',
      'Remarks',
      'Date Created'
    ];

    const rows = filteredHistory.map((item) => [
      item.id,
      item.bookingRef,
      item.marketManager,
      item.hotelName,
      item.country,
      item.city,
      item.numberOfBookings,
      item.totalRoomNights,
      item.sellingPrice,
      item.currency,
      item.loss,
      item.createdBy,
      item.bookingStatus.replace(/_/g, ' ').toUpperCase(),
      item.errorDescription,
      item.remarks || '',
      item.createdAt
    ]);

    exportToExcelFile(
      `Booking_Issues_Report_${new Date().toISOString().split('T')[0]}`,
      headers,
      rows
    );
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-slate-950/80 backdrop-blur-sm animate-in fade-in duration-200">
      <div 
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden text-slate-800 dark:text-slate-100"
        role="dialog"
        aria-labelledby="booking-issues-title"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-gradient-to-r from-slate-900 via-amber-950/40 to-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 id="booking-issues-title" className="text-base font-extrabold tracking-tight text-white">
                  Market Managers: Booking Issues Report
                </h3>
                <span className="bg-amber-500/20 text-amber-300 text-[10px] font-bold px-2 py-0.5 rounded border border-amber-500/30">
                  MM Dispatch Task (Report Only &bull; No Ticket Needed)
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                Log and track commercial discrepancies, extranet rate mismatches, overbookings, and financial loss reconciliations.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleExportExcel}
              className="bg-amber-600 hover:bg-amber-500 text-white text-xs font-bold px-3 py-1.5 rounded-lg transition flex items-center gap-1.5 shadow-sm cursor-pointer"
              title="Export all booking issues reports to Excel"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Export to Excel</span>
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition cursor-pointer"
              aria-label="Close modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* View Switcher Bar */}
        <div className="px-6 py-2.5 bg-slate-50 dark:bg-slate-850 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveView('create')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                activeView === 'create'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Log New Booking Issue</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveView('history')}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                activeView === 'history'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>Report History & Audit Log ({scopedReports.length})</span>
            </button>
          </div>

          <button
            type="button"
            onClick={handleExportExcel}
            className="bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-750 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-xs font-bold px-3 py-1.5 rounded-lg transition flex items-center gap-1.5 shadow-2xs cursor-pointer"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-amber-500" />
            <span>Export to Excel</span>
          </button>
        </div>

        {/* Main Content Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {errorMsg && (
            <div className="mb-4 p-3 bg-rose-50 dark:bg-rose-950/50 border border-rose-300 dark:border-rose-800 rounded-xl text-rose-800 dark:text-rose-300 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          {successBanner && (
            <div className="mb-4 p-3 bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-800 rounded-xl text-emerald-800 dark:text-emerald-300 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
              <span>{successBanner}</span>
            </div>
          )}

          {activeView === 'create' ? (
            <form onSubmit={handleSubmit} noValidate className="space-y-5">
              {/* 3-Column Form Grid */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* 1. Booking Reference */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Booking Ref *
                  </label>
                  <input
                    type="text"
                    required
                    value={bookingRef}
                    onChange={(e) => setBookingRef(e.target.value)}
                    placeholder="e.g. BK-NOW-99218"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-mono font-bold focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  />
                </div>

                {/* 2. Market Manager Dropdown */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Market Manager *
                  </label>
                  <select
                    value={isMM && currentUser?.name ? currentUser.name : marketManager}
                    disabled={isMM}
                    onChange={(e) => setMarketManager(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-semibold focus:ring-2 focus:ring-amber-500 focus:outline-none disabled:opacity-75 disabled:cursor-not-allowed"
                  >
                    {marketManagersList
                      .filter((mm) => !isMM || mm.name === currentUser?.name)
                      .map((mm) => (
                        <option key={mm.id || mm.name} value={mm.name}>
                          {mm.name}
                        </option>
                      ))}
                    {!isMM && <option value="Amer Alnajjar">Amer Alnajjar (Head of Contracting)</option>}
                  </select>
                </div>

                {/* 3. Created By */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Created By *
                  </label>
                  <input
                    type="text"
                    required
                    disabled={isMM}
                    value={isMM && currentUser?.name ? currentUser.name : createdBy}
                    onChange={(e) => setCreatedBy(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-medium focus:ring-2 focus:ring-amber-500 focus:outline-none disabled:opacity-75 disabled:cursor-not-allowed"
                  />
                </div>

                {/* 4. Hotel Name Auto-Suggestion & Country, City Dropdowns */}
                <div className="md:col-span-3 grid grid-cols-1 md:grid-cols-2 gap-4 p-3.5 bg-slate-50 dark:bg-slate-850 rounded-xl border border-slate-200 dark:border-slate-800">
                  <div className="relative">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Hotel Name (Type for Auto-Suggestion) *
                    </label>
                    <input
                      type="text"
                      required
                      value={hotelName}
                      onFocus={() => setShowHotelSuggestions(true)}
                      onBlur={() => setTimeout(() => setShowHotelSuggestions(false), 180)}
                      onChange={(e) => {
                        setHotelName(e.target.value);
                        setShowHotelSuggestions(true);
                      }}
                      placeholder="Type hotel name or pick from suggestions..."
                      autoComplete="off"
                      aria-label="Hotel Name"
                      className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-bold focus:ring-2 focus:ring-amber-500 focus:outline-none"
                    />
                    {showHotelSuggestions && hotelSuggestions.length > 0 && (
                      <div
                        role="listbox"
                        aria-label="Hotel Name Auto-Suggestions"
                        className="absolute z-40 left-0 right-0 mt-1 max-h-52 overflow-y-auto bg-white dark:bg-slate-900 border border-amber-300 dark:border-amber-700 rounded-xl shadow-xl divide-y divide-slate-100 dark:divide-slate-800"
                      >
                        {hotelSuggestions.map((h) => (
                          <button
                            key={h.id}
                            type="button"
                            onMouseDown={(e) => {
                              e.preventDefault();
                              applySelectedHotel(h);
                            }}
                            className="w-full text-left px-3 py-2 hover:bg-amber-50 dark:hover:bg-amber-950/50 transition flex items-center justify-between gap-2 text-xs cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="font-bold text-slate-900 dark:text-white truncate">{h.name}</div>
                              <div className="text-[10px] text-slate-500 truncate">
                                {h.city}, {h.country}
                              </div>
                            </div>
                            {h.currency && (
                              <span className="text-[10px] font-mono font-bold px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                                {h.currency}
                              </span>
                            )}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        Country *
                      </label>
                      <select
                        required
                        value={country}
                        aria-label="Destination Country"
                        onChange={(e) => {
                          const nextCountry = e.target.value;
                          setCountry(nextCountry);
                          const nextCities = getBookingIssueCityOptions(nextCountry, masterHotels);
                          if (!nextCities.includes(city)) {
                            setCity(nextCities[0] || '');
                          }
                        }}
                        className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-2 text-xs font-medium focus:ring-2 focus:ring-amber-500 focus:outline-none"
                      >
                        <option value="">Select Country...</option>
                        {countryOptions.map((cName) => (
                          <option key={cName} value={cName}>
                            {cName}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                        City *
                      </label>
                      <select
                        required
                        value={city}
                        aria-label="Destination City"
                        disabled={!country}
                        onChange={(e) => setCity(e.target.value)}
                        className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-2 text-xs font-medium focus:ring-2 focus:ring-amber-500 focus:outline-none disabled:opacity-60"
                      >
                        <option value="">{country ? 'Select City...' : 'Select Country first...'}</option>
                        {cityOptions.map((cityName) => (
                          <option key={cityName} value={cityName}>
                            {cityName}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* 5. Commercials: Number of bookings, Room Nights, Selling Price, Currency, Loss */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Number of Bookings *
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={numberOfBookings}
                    onChange={(e) => setNumberOfBookings(e.target.value === '' ? '' : Number(e.target.value))}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-bold focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Total Room Nights *
                  </label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={totalRoomNights}
                    onChange={(e) => setTotalRoomNights(e.target.value === '' ? '' : Number(e.target.value))}
                    placeholder="e.g. 16"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-bold focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Currency
                    </label>
                    <select
                      value={currency}
                      onChange={(e) => setCurrency(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-2 text-xs font-bold focus:ring-2 focus:ring-amber-500 focus:outline-none"
                    >
                      <WorldCurrencyOptions />
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                      Selling Price
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={sellingPrice}
                      onChange={(e) => setSellingPrice(e.target.value === '' ? '' : Number(e.target.value))}
                      placeholder="e.g. 7200"
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-bold focus:ring-2 focus:ring-amber-500 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Financial Loss ({currency}){bookingStatus === 'confirmed_with_loss' ? ' * (Mandatory)' : ' (Optional)'}
                  </label>
                  <input
                    type="number"
                    step="any"
                    min={bookingStatus === 'confirmed_with_loss' ? '0.01' : '0'}
                    required={bookingStatus === 'confirmed_with_loss'}
                    aria-label="Financial Loss"
                    value={loss}
                    onChange={(e) => setLoss(e.target.value === '' ? '' : Number(e.target.value))}
                    placeholder={bookingStatus === 'confirmed_with_loss' ? 'Required (> 0), e.g. 1850' : 'Optional (e.g. 0)'}
                    className={`w-full rounded-lg px-3 py-2 text-xs font-bold focus:outline-none ${
                      bookingStatus === 'confirmed_with_loss'
                        ? 'bg-rose-50 dark:bg-rose-950/40 border-2 border-rose-400 dark:border-rose-700 text-rose-800 dark:text-rose-200 focus:ring-2 focus:ring-rose-500'
                        : 'bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-amber-500'
                    }`}
                  />
                  {bookingStatus === 'confirmed_with_loss' && (
                    <span className="text-[10px] text-rose-600 dark:text-rose-400 font-semibold mt-0.5 block">
                      Mandatory greater than 0 for Confirmed With Loss bookings.
                    </span>
                  )}
                </div>

                {/* 6. Booking Status Dropdown */}
                <div className="md:col-span-2">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Booking Status *
                  </label>
                  <select
                    value={bookingStatus}
                    onChange={(e) => setBookingStatus(e.target.value as BookingIssueStatus)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-bold focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  >
                    <option value="cancelled">Cancelled (Full booking cancelled)</option>
                    <option value="confirmed_with_loss">Confirmed With Loss (Stay completed with cost variance)</option>
                    <option value="confirmed_without_loss">Confirmed Without Loss (Resolved via hotel concession)</option>
                  </select>
                </div>

                {/* 7. Error Description */}
                <div className="md:col-span-3">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Error Description (Free text) *
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={errorDescription}
                    onChange={(e) => setErrorDescription(e.target.value)}
                    placeholder="Provide specific technical or commercial explanation of the discrepancy..."
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  />
                </div>

                {/* 8. Remarks */}
                <div className="md:col-span-3">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Remarks / Follow-Up Notes (Free text)
                  </label>
                  <textarea
                    rows={2}
                    value={remarks}
                    onChange={(e) => setRemarks(e.target.value)}
                    placeholder="Commercial goodwill, compensation claim, rebate offset, or partner agreement references..."
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none"
                  />
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-xl text-xs font-extrabold bg-amber-600 hover:bg-amber-500 text-white shadow-md shadow-amber-600/30 transition flex items-center gap-2 cursor-pointer"
                >
                  <AlertTriangle className="w-4 h-4" />
                  <span>Submit Booking Issue Report</span>
                </button>
              </div>
            </form>
          ) : (
            /* History & Reporting Table */
            <div className="space-y-4">
              {/* Summary Metric Cards */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="bg-slate-50 dark:bg-slate-800 p-3 rounded-xl border border-slate-200 dark:border-slate-700">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium block">Total Recorded Loss</span>
                  <span className="text-lg font-black text-rose-600 dark:text-rose-400 mt-1 block">
                    {formatCurrency(stats.totalLossUSD, 'USD')}
                  </span>
                </div>
                <div className="bg-slate-50 dark:bg-slate-800 p-3 rounded-xl border border-slate-200 dark:border-slate-700">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium block">Impacted Bookings</span>
                  <span className="text-lg font-black text-amber-600 dark:text-amber-400 mt-1 block">
                    {stats.totalBookings} Bookings
                  </span>
                </div>
                <div className="bg-slate-50 dark:bg-slate-800 p-3 rounded-xl border border-slate-200 dark:border-slate-700">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium block">Confirmed with Loss</span>
                  <span className="text-lg font-black text-amber-500 mt-1 block">
                    {stats.withLossCount} Issues
                  </span>
                </div>
                <div className="bg-slate-50 dark:bg-slate-800 p-3 rounded-xl border border-slate-200 dark:border-slate-700">
                  <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium block">Cancelled / Disputed</span>
                  <span className="text-lg font-black text-rose-500 mt-1 block">
                    {stats.cancelledCount} Cancelled
                  </span>
                </div>
              </div>

              {/* Filters Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 dark:bg-slate-850 p-3 rounded-xl border border-slate-200 dark:border-slate-800 text-xs">
                <div className="flex items-center gap-2 flex-1 min-w-[200px] max-w-sm">
                  <Search className="w-3.5 h-3.5 text-slate-400" />
                  <input
                    type="text"
                    value={searchFilter}
                    onChange={(e) => setSearchFilter(e.target.value)}
                    placeholder="Search booking ref, hotel, country, error..."
                    className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs focus:outline-none"
                  />
                </div>

                <div className="flex items-center gap-2">
                  {!isMM && (
                    <select
                      value={filterMM}
                      onChange={(e) => setFilterMM(e.target.value)}
                      className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs font-semibold focus:outline-none"
                    >
                      <option value="all">All Market Managers</option>
                      {marketManagersList.map((mm) => (
                        <option key={mm.id || mm.name} value={mm.name}>
                          {mm.name}
                        </option>
                      ))}
                    </select>
                  )}

                  <select
                    value={filterStatus}
                    onChange={(e) => setFilterStatus(e.target.value)}
                    className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs font-semibold focus:outline-none"
                  >
                    <option value="all">All Statuses</option>
                    <option value="cancelled">Cancelled</option>
                    <option value="confirmed_with_loss">Confirmed with Loss</option>
                    <option value="confirmed_without_loss">Confirmed without Loss</option>
                  </select>
                </div>
              </div>

              {/* Table */}
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-100 dark:bg-slate-800/80 text-slate-700 dark:text-slate-300 uppercase text-[10px] tracking-wider font-extrabold border-b border-slate-200 dark:border-slate-700">
                    <tr>
                      <th className="py-2.5 px-3">Booking Ref</th>
                      <th className="py-2.5 px-3">Hotel & Destination</th>
                      <th className="py-2.5 px-3">Market Manager</th>
                      <th className="py-2.5 px-3 text-center">Bookings / Nights</th>
                      <th className="py-2.5 px-3 text-right">Selling Price</th>
                      <th className="py-2.5 px-3 text-right">Loss</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3">Error & Remarks</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                    {filteredHistory.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="text-center py-8 text-slate-400">
                          No booking issues found matching the criteria.
                        </td>
                      </tr>
                    ) : (
                      filteredHistory.map((item) => (
                        <tr key={item.id} className="hover:bg-slate-50 dark:hover:bg-slate-800/50 transition">
                          <td className="py-2.5 px-3 font-mono font-bold text-amber-700 dark:text-amber-400">
                            {item.bookingRef}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-bold text-slate-900 dark:text-white">{item.hotelName}</div>
                            <div className="text-[10px] text-slate-500">{item.city}, {item.country}</div>
                          </td>
                          <td className="py-2.5 px-3 font-medium text-slate-700 dark:text-slate-300">
                            {item.marketManager}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <span className="font-bold">{item.numberOfBookings}</span> bkg / <span className="font-bold">{item.totalRoomNights}</span> nts
                          </td>
                          <td className="py-2.5 px-3 text-right font-semibold">
                            {item.sellingPrice} {item.currency}
                          </td>
                          <td className="py-2.5 px-3 text-right font-extrabold text-rose-600 dark:text-rose-400">
                            {item.loss > 0 ? `-${item.loss} ${item.currency}` : `0 ${item.currency}`}
                          </td>
                          <td className="py-2.5 px-3">
                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full inline-block ${
                              item.bookingStatus === 'cancelled'
                                ? 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300 border border-rose-300'
                                : item.bookingStatus === 'confirmed_with_loss'
                                ? 'bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 border border-amber-300'
                                : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300 border border-emerald-300'
                            }`}>
                              {item.bookingStatus.replace(/_/g, ' ')}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 max-w-xs">
                            <div className="text-[11px] text-slate-700 dark:text-slate-300 line-clamp-1" title={item.errorDescription}>
                              {item.errorDescription}
                            </div>
                            {item.remarks && (
                              <div className="text-[10px] text-slate-500 line-clamp-1 italic" title={item.remarks}>
                                {item.remarks}
                              </div>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
