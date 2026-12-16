import React, { useState, useMemo, useEffect } from 'react';
import { 
  X, 
  Building2, 
  MapPin, 
  Globe2, 
  Send,
  Mail,
  ChevronRight,
  Filter,
  Star,
  Info,
  Calendar,
  DollarSign,
  PlusCircle,
  Sparkles,
  CheckCircle2,
  Paperclip,
  FileText,
  Trash2,
  HardDrive,
  Loader2
} from 'lucide-react';
import { useCRM } from '../context/CRMContext.tsx';
import type {
  ContractType,
  PriorityLevel,
  MarketManagerChecklist,
  HotelAccount,
  ContractAttachment,
} from '../types/crm.ts';
import {
  validateContractAttachmentFile,
  formatFileSize,
  createPcContractAttachmentRecord,
  triggerBrowserPcDownload,
} from '../utils/contractAttachments.ts';
import { 
  isCountryPermitted, 
  validateMarketManagerChecklist, 
  DEFAULT_TASK_FLAGS,
  getAvailableHotels
} from '../utils/crmLogic.ts';
import { 
  ALL_WORLD_COUNTRIES, 
  getAllCitiesForCountry 
} from '../data/worldDestinations.ts';
import { WorldCurrencyOptions } from './WorldCurrencyOptions.tsx';
import { DropdownDateTimeCalendar } from './DropdownDateTimeCalendar.tsx';
import {
  SHARED_BY_OPTIONS,
  getCurrentLocalSharedDateTime,
  isValidSharedByChannel,
  isValidSharedDateTime,
  type SharedByChannel,
} from '../utils/contractShareUtils.ts';
import { getVisibleHotelsForUser, isMarketManagerOnly } from '../utils/rolePermissions.ts';

interface InitialFallbackHotel {
  name: string;
  city: string;
  country: string;
  currency?: string;
  contactName?: string;
  contactEmail?: string;
  contactPhone?: string;
}

interface NewContractModalProps {
  onClose: () => void;
  initialHotelId?: string | null;
  initialContractType?: ContractType;
  initialOwner?: string;
  initialFallbackHotel?: InitialFallbackHotel | null;
}

export const NewContractModal: React.FC<NewContractModalProps> = ({
  onClose,
  initialHotelId,
  initialContractType,
  initialOwner,
  initialFallbackHotel,
}) => {
  const { hotels, teamMembers, currentUser, addContract } = useCRM();
  const isMM = isMarketManagerOnly(currentUser);

  const contractingMembers = useMemo(() => {
    const all = teamMembers.filter((m) => m.role === 'contracting');
    return isMM && currentUser ? all.filter((m) => m.name === currentUser.name) : all;
  }, [teamMembers, isMM, currentUser]);

  const allHotels = useMemo<HotelAccount[]>(
    () => getVisibleHotelsForUser(hotels, currentUser),
    [hotels, currentUser]
  );

  // Initial lookup if initialHotelId provided
  const initialHotel = useMemo(() => {
    if (!initialHotelId) return null;
    return allHotels.find((h) => h.id === initialHotelId) || null;
  }, [initialHotelId, allHotels]);

  // --- 3-TIER CASCADE FILTER STATE ---
  // 1st Filter: Country
  const [selectedCountry, setSelectedCountry] = useState<string>(() => {
    if (initialHotel) return initialHotel.country;
    return allHotels[0]?.country || 'Saudi Arabia';
  });

  // 2nd Filter: City
  const [selectedCity, setSelectedCity] = useState<string>(() => {
    if (initialHotel) return initialHotel.city;
    return allHotels[0]?.city || 'Riyadh';
  });
  const [customCityName, setCustomCityName] = useState<string>('');

  // 3rd Filter: Hotel
  const [selectedHotelId, setSelectedHotelId] = useState<string>(() => {
    if (initialHotel) return initialHotel.id;
    return allHotels[0]?.id || '__NEW_HOTEL__';
  });

  // Custom Hotel Fields (if "__NEW_HOTEL__" is selected in 3rd filter)
  const [customHotelName, setCustomHotelName] = useState<string>('');
  const [customChain, setCustomChain] = useState<string>('');
  const [customAddress, setCustomAddress] = useState<string>('');
  const [customContactEmail, setCustomContactEmail] = useState<string>('');

  // Free text tapes for Contact Person, Designation, Hotel Address, Email, and Phone
  const [contactPerson, setContactPerson] = useState<string>('');
  const [contactDesignation, setContactDesignation] = useState<string>('Director of Sales');
  const [hotelAddress, setHotelAddress] = useState<string>('');
  const [contactEmail, setContactEmail] = useState<string>('');
  const [contactPhone, setContactPhone] = useState<string>('');

  // Contract Details
  const [title, setTitle] = useState<'Contract' | 'Promotion'>('Contract');
  const [contractType, setContractType] = useState<ContractType>(initialContractType || 'new_contract');
  const [receivedBy, setReceivedBy] = useState<'Email' | 'WhatsApp'>('Email');
  const [sharedBy, setSharedBy] = useState<SharedByChannel>('Email');
  const [sharedDateTime, setSharedDateTime] = useState<string>(() => getCurrentLocalSharedDateTime());
  const [priority, setPriority] = useState<PriorityLevel>('high');
  const [currency, setCurrency] = useState('AED');
  const [allotmentRoomsPerDay, setAllotmentRoomsPerDay] = useState(10);
  const [minNightsStay, setMinNightsStay] = useState(2);
  const [validFrom, setValidFrom] = useState('2026-11-01');
  const [validTo, setValidTo] = useState('2027-04-30');
  const [contractingOwner, setContractingOwner] = useState(
    (isMM && currentUser?.name) ||
      initialOwner ||
      initialHotel?.managedBy ||
      initialHotel?.recommendedMarketManager ||
      contractingMembers[0]?.name ||
      'Mohamed Badawy'
  );
  const [notes, setNotes] = useState('');
  const [errorMessage, setErrorMessage] = useState('');
  const [attachedDoc, setAttachedDoc] = useState<ContractAttachment | null>(null);
  const [isUploadingDoc, setIsUploadingDoc] = useState(false);
  const [docUploadError, setDocUploadError] = useState('');

  // 12-point Market Manager Pre-Handover Checklist
  const [mmChecklist, setMmChecklist] = useState<MarketManagerChecklist>({
    durationChecked: true,
    durationSeasonalityNotes: 'Verified seasonality dates and rates',
    currencyChecked: true,
    currencyCode: 'AED',
    marketsChecked: true,
    targetMarkets: 'all_markets',
    allotmentChecked: true,
    allotmentType: 'allotment_rooms',
    allotmentRoomCount: 10,
    releasePeriodChecked: true,
    releaseDays: 3,
    childrenPolicyChecked: true,
    childrenPolicyNotes: 'Children 0-5 stay complimentary on parent meal plan',
    cancellationPolicyChecked: true,
    cancellationPolicyNotes: 'Standard 72-hour cut-off cancellation without penalty',
    extraBedChecked: true,
    extraBedNotes: 'Triple supplement and rollaway bed rate specified',
    mealPlanChecked: true,
    mealPlanType: 'Buffet Breakfast (BB) Included',
    paymentMethodChecked: true,
    paymentMethod: 'VCC',
    taxesAndVatChecked: true,
    taxPolicy: 'inclusive_all',
    mailingListChecked: true,
    hotelReservationEmail: 'reservations@hotelpartner.com',
  });

  // Sync with initialHotel / initialContractType / initialOwner / fallback on mount if provided
  useEffect(() => {
    if (initialContractType) {
      setContractType(initialContractType);
      setTitle('Contract');
    }
    if (isMM && currentUser?.name) {
      setContractingOwner(currentUser.name);
    } else if (initialOwner) {
      setContractingOwner(initialOwner);
    } else if (initialHotel && (initialHotel.managedBy || initialHotel.recommendedMarketManager)) {
      setContractingOwner(initialHotel.managedBy || initialHotel.recommendedMarketManager || 'Mohamed Badawy');
    }
    if (initialHotel) {
      setSelectedCountry(initialHotel.country);
      setSelectedCity(initialHotel.city);
      setSelectedHotelId(initialHotel.id);
      const cur = initialHotel.currency || (initialHotel.country.toLowerCase().includes('emirates') ? 'AED' : 'EUR');
      setCurrency(cur);
      setMmChecklist(prev => ({
        ...prev,
        currencyCode: cur,
        hotelReservationEmail: initialHotel.contacts?.[0]?.email || prev.hotelReservationEmail
      }));
    } else if (initialFallbackHotel) {
      setSelectedCountry(initialFallbackHotel.country);
      setSelectedCity(initialFallbackHotel.city);
      setSelectedHotelId('__NEW_HOTEL__');
      setCustomHotelName(initialFallbackHotel.name);
      if (initialFallbackHotel.contactName) setContactPerson(initialFallbackHotel.contactName);
      if (initialFallbackHotel.contactEmail) {
        setContactEmail(initialFallbackHotel.contactEmail);
        setCustomContactEmail(initialFallbackHotel.contactEmail);
      }
      if (initialFallbackHotel.contactPhone) setContactPhone(initialFallbackHotel.contactPhone);
      const cur = initialFallbackHotel.currency || 'USD';
      setCurrency(cur);
      setMmChecklist(prev => ({
        ...prev,
        currencyCode: cur,
        hotelReservationEmail: initialFallbackHotel.contactEmail || prev.hotelReservationEmail
      }));
    }
  }, [initialHotel, initialContractType, initialOwner, initialFallbackHotel]);

  // Available Cities for selected country (merges world cities with existing hotel locations)
  const availableCitiesForCountry = useMemo(() => {
    return getAllCitiesForCountry(selectedCountry, allHotels);
  }, [selectedCountry, allHotels]);

  // Effective city value (either selected city or custom city name)
  const effectiveCity = selectedCity === '__NEW_CITY__' ? customCityName.trim() : selectedCity;

  // Available Hotels for selected country and city
  const availableHotelsInCascade = useMemo(() => {
    if (selectedCity === '__NEW_CITY__') {
      return [];
    }
    return getAvailableHotels(allHotels, selectedCountry, selectedCity);
  }, [allHotels, selectedCountry, selectedCity]);

  // Current active hotel object (if picking an existing hotel)
  const activeHotelAccount = useMemo(() => {
    if (selectedHotelId === '__NEW_HOTEL__') return null;
    return allHotels.find((h) => h.id === selectedHotelId) || null;
  }, [selectedHotelId, allHotels]);

  // Synchronize contact person & address details from selected hotel
  useEffect(() => {
    if (activeHotelAccount) {
      if (activeHotelAccount.contacts?.[0]) {
        const c = activeHotelAccount.contacts[0];
        setContactPerson(c.name || '');
        setContactDesignation(c.role || 'Director of Sales');
        setContactEmail(c.email || '');
        setContactPhone(c.phone || '');
      }
      if (activeHotelAccount.address) {
        setHotelAddress(activeHotelAccount.address);
      }
    }
  }, [activeHotelAccount]);

  // Auto-determine currency from country
  const getCurrencyForCountry = (country: string): string => {
    const matched = ALL_WORLD_COUNTRIES.find(c => c.name.toLowerCase() === country.toLowerCase());
    if (matched) return matched.currency;
    const c = country.toLowerCase();
    if (c.includes('emirates') || c === 'uae') return 'AED';
    if (c === 'united kingdom' || c === 'uk') return 'GBP';
    if (['france', 'italy', 'spain', 'germany', 'austria', 'greece', 'turkey'].includes(c)) return 'EUR';
    if (c === 'japan') return 'JPY';
    if (c === 'thailand') return 'THB';
    if (c === 'switzerland') return 'CHF';
    if (c === 'qatar') return 'QAR';
    if (c === 'saudi arabia') return 'SAR';
    return 'USD';
  };

  // Auto-determine recommended market manager
  const getRecommendedManager = (country: string): string => {
    const c = country.toLowerCase();
    if (c.includes('emirates') || c === 'uae' || c === 'egypt' || c === 'qatar' || c === 'saudi arabia' || c === 'oman' || c === 'bahrain' || c === 'kuwait') {
      return 'Mohamed Badawy';
    }
    if (c === 'italy' || c === 'spain' || c === 'greece' || c === 'cyprus' || c === 'portugal') {
      return 'Khaled Farouk';
    }
    if (c === 'france' || c === 'united kingdom' || c === 'switzerland' || c === 'germany' || c === 'austria' || c === 'belgium' || c === 'netherlands') {
      return 'Sara Mohamed';
    }
    if (c === 'japan' || c === 'thailand' || c === 'indonesia' || c === 'maldives' || c === 'vietnam' || c === 'malaysia' || c === 'singapore') {
      return 'Tamer Mosaad';
    }
    if (c === 'united states' || c === 'usa' || c === 'mexico' || c === 'brazil' || c === 'canada' || c === 'caribbean' || c === 'argentina') {
      return 'Amir Essam';
    }
    if (c === 'turkey' || c === 'poland' || c === 'czechia' || c === 'georgia' || c === 'hungary') {
      return 'Toqa Mohamed';
    }
    return contractingMembers[0]?.name || 'Mohamed Badawy';
  };

  // Handler for 1st Filter: Country
  const handleCountrySelect = (newCountry: string) => {
    setSelectedCountry(newCountry);

    // Compute cities in new country from our worldwide database
    const citiesInCountry = getAllCitiesForCountry(newCountry, allHotels);
    const newCity = citiesInCountry[0] || 'Main City';
    setSelectedCity(newCity);
    setCustomCityName('');

    // Compute hotels in new country & city
    const hotelsInNewCity = getAvailableHotels(allHotels, newCountry, newCity);
    if (hotelsInNewCity.length > 0) {
      setSelectedHotelId(hotelsInNewCity[0].id);
      setCustomHotelName('');
    } else {
      setSelectedHotelId('__NEW_HOTEL__');
    }

    // Auto set currency and manager
    const autoCurrency = getCurrencyForCountry(newCountry);
    setCurrency(autoCurrency);
    if (!isMM) {
      const autoManager = getRecommendedManager(newCountry);
      setContractingOwner(autoManager);
    }

    setMmChecklist(prev => ({
      ...prev,
      currencyCode: autoCurrency,
      hotelReservationEmail: hotelsInNewCity[0]?.contacts?.[0]?.email || prev.hotelReservationEmail
    }));

    setErrorMessage('');
  };

  // Handler for 2nd Filter: City
  const handleCitySelect = (val: string) => {
    setSelectedCity(val);
    if (val === '__NEW_CITY__') {
      // User chosen to create a new city
      setSelectedHotelId('__NEW_HOTEL__');
    } else {
      // User selected an existing city
      const hotelsInCity = getAvailableHotels(allHotels, selectedCountry, val);
      if (hotelsInCity.length > 0) {
        setSelectedHotelId(hotelsInCity[0].id);
        setCustomHotelName('');
        if (hotelsInCity[0].contacts?.[0]?.email) {
          setMmChecklist(prev => ({
            ...prev,
            hotelReservationEmail: hotelsInCity[0].contacts[0].email
          }));
        }
      } else {
        setSelectedHotelId('__NEW_HOTEL__');
      }
    }
  };

  // Handler for 3rd Filter: Hotel
  const handleHotelSelect = (newHotelId: string) => {
    setSelectedHotelId(newHotelId);
    if (newHotelId !== '__NEW_HOTEL__') {
      const h = allHotels.find((item) => item.id === newHotelId);
      if (h) {
        const autoCur = h.currency || getCurrencyForCountry(h.country);
        setCurrency(autoCur);
        setMmChecklist(prev => ({
          ...prev,
          currencyCode: autoCur,
          hotelReservationEmail: h.contacts?.[0]?.email || prev.hotelReservationEmail
        }));
      }
    }
  };

  const toggleChecklistItem = (key: keyof MarketManagerChecklist) => {
    setMmChecklist((prev) => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  const isPromo = title === 'Promotion' || contractType.includes('promo') || contractType === 'stay_pay_offer';
  const checklistValidation = validateMarketManagerChecklist(mmChecklist, isPromo);
  const countryValidation = isCountryPermitted(selectedCountry);

  const handleDocumentFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setDocUploadError('');
    const validation = validateContractAttachmentFile({
      name: file.name,
      type: file.type,
      size: file.size,
    });
    if (!validation.valid) {
      setDocUploadError(validation.error || 'Unsupported attachment format.');
      return;
    }

    setIsUploadingDoc(true);
    try {
      triggerBrowserPcDownload(file, file.name);
      const record = createPcContractAttachmentRecord({
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        fileSizeBytes: file.size,
        uploadedBy: contractingOwner,
      });
      setAttachedDoc(record);
    } catch (err) {
      setDocUploadError(
        err instanceof Error ? err.message : 'Could not save contract copy to your PC.'
      );
    } finally {
      setIsUploadingDoc(false);
    }
  };

  const handleRemoveAttachedDoc = () => {
    if (attachedDoc?.id && attachedDoc.downloadUrl?.startsWith('/api/contract-attachments/')) {
      void fetch(`/api/contract-attachments/${attachedDoc.id}`, {
        method: 'DELETE',
      }).catch(() => {
        // ignore cleanup errors
      });
    }
    setAttachedDoc(null);
    setDocUploadError('');
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    if (!countryValidation.permitted) {
      setErrorMessage(countryValidation.reason || 'Please select a valid country.');
      return;
    }

    // Determine final city name
    const finalCity = selectedCity === '__NEW_CITY__' ? customCityName.trim() : selectedCity.trim();
    if (!finalCity) {
      setErrorMessage('Please specify the City destination for this contract.');
      return;
    }

    // Determine final hotel name
    let finalHotelName = '';
    if (selectedHotelId === '__NEW_HOTEL__') {
      if (!customHotelName.trim()) {
        setErrorMessage('Please provide the Hotel Name for the property.');
        return;
      }
      finalHotelName = customHotelName.trim();
    } else {
      const h = allHotels.find((item) => item.id === selectedHotelId);
      finalHotelName = h ? h.name : customHotelName.trim();
    }

    if (!finalHotelName) {
      setErrorMessage('Please select or create a Hotel Property.');
      return;
    }

    if (!checklistValidation.isValid) {
      setErrorMessage(
        `Pre-handover checklist incomplete! Missing points: ${checklistValidation.missingPoints.join('; ')}`
      );
      return;
    }

    if (!title) {
      setErrorMessage('Please select Contract or Promotion.');
      return;
    }

    if (!isValidSharedByChannel(sharedBy)) {
      setErrorMessage('Please select how the contract/promotion was Shared By (Email or WhatsApp).');
      return;
    }

    if (!isValidSharedDateTime(sharedDateTime)) {
      setErrorMessage('Please select a valid Shared Date & Time from the calendar.');
      return;
    }

    const defaultTaskFlag = isPromo ? DEFAULT_TASK_FLAGS[0] : DEFAULT_TASK_FLAGS[1];

    const res = addContract({
      title: title,
      hotelId: selectedHotelId === '__NEW_HOTEL__' ? `custom-hotel-${Date.now()}` : selectedHotelId,
      hotelName: finalHotelName,
      destinationCity: finalCity,
      destinationCountry: selectedCountry.trim(),
      contractType,
      priority,
      receivedBy,
      sharedBy,
      sharedDateTime,
      contactPerson: contactPerson.trim() || undefined,
      contactDesignation: contactDesignation.trim() || undefined,
      hotelAddress: hotelAddress.trim() || undefined,
      contactEmail: contactEmail.trim() || undefined,
      contactPhone: contactPhone.trim() || undefined,
      currency,
      commissionPercentage: 0,
      discountPercentage: undefined,
      allotmentRoomsPerDay: Number(allotmentRoomsPerDay) || undefined,
      minNightsStay: Number(minNightsStay) || 1,
      validFrom,
      validTo,
      contractingOwner: isMM && currentUser?.name ? currentUser.name : contractingOwner,
      stage: 'assigned_to_sourcing', // Dispatched by Market Manager directly to Sourcing Department -> enters Direct Supervision Pool
      assignedToSourcingBy: 'Yousef Ahmed', // Sourcing Supervision authority
      assignedToSourcingDate: new Date().toISOString().split('T')[0],
      taskFlag: defaultTaskFlag,
      mmChecklist: {
        ...mmChecklist,
        hotelReservationEmail: customContactEmail.trim() || mmChecklist.hotelReservationEmail
      },
      attachment: attachedDoc || undefined,
      notes: notes.trim() || undefined,
    });

    if (!res.success) {
      setErrorMessage(res.error || 'Failed to dispatch contract ticket.');
      return;
    }

    onClose();
  };

  const isUAE = selectedCountry.toLowerCase().includes('emirates') || selectedCountry.toLowerCase() === 'uae';

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/80 flex items-center justify-center p-3 sm:p-4">
      <div 
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-4xl overflow-hidden shadow-2xl animate-in zoom-in-95 duration-150 max-h-[94vh] flex flex-col"
        role="dialog"
        aria-modal="true"
      >
        {/* Modal Header */}
        <div className="px-6 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-900/80">
          <div>
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 px-2 py-0.5 rounded">
                MARKET MANAGER DISPATCH
              </span>
              <span className="text-xs text-slate-500 font-medium flex items-center gap-1">
                <Globe2 className="w-3.5 h-3.5 text-emerald-500" />
                Worldwide & UAE Portfolio (All Countries & Cities Included • No Hotel Avoided)
              </span>
            </div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white mt-0.5">
              Send Contract / Promotion to Sourcing Team
            </h2>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-5 flex-1">
          {/* Dispatch Notice with Sourcing Emails */}
          <div className="bg-blue-50 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-900/60 rounded-xl p-3.5 text-xs text-blue-900 dark:text-blue-200 flex items-start gap-2.5">
            <Mail className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-bold">Ticket Routing: Sourcing Team Inbox & Supervisors</div>
              <p className="text-[11px] text-blue-800 dark:text-blue-300">
                This contract/promo ticket routes to Sourcing Leadership: <code className="bg-blue-100 dark:bg-blue-900 px-1 py-0.2 rounded font-mono font-bold">contracting@nowworld.com</code>, <code className="bg-blue-100 dark:bg-blue-900 px-1 py-0.2 rounded font-mono">youssef.ahmed@nowworld.com</code>, and <code className="bg-blue-100 dark:bg-blue-900 px-1 py-0.2 rounded font-mono">karim.khamis@nowworld.com</code> for Level 1 Data Entry staff loading.
              </p>
            </div>
          </div>

          {/* Error Message */}
          {errorMessage && (
            <div className="bg-rose-50 dark:bg-rose-950/60 border border-rose-300 dark:border-rose-800 rounded-lg p-3 text-xs text-rose-700 dark:text-rose-300 font-medium flex items-center gap-2">
              <X className="w-4 h-4 text-rose-500 shrink-0" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* ======================================================== */}
          {/* 3-TIER CASCADE FILTER CARD: 1. Country -> 2. City -> 3. Hotel */}
          {/* ======================================================== */}
          <div className="bg-gradient-to-br from-indigo-50/60 via-white to-blue-50/50 dark:from-slate-900 dark:via-slate-850 dark:to-slate-900 border-2 border-indigo-200 dark:border-indigo-900/70 rounded-2xl p-4 shadow-xs space-y-3.5">
            {/* Cascade Stepper Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-indigo-100 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <div className="w-6 h-6 rounded-lg bg-indigo-600 text-white flex items-center justify-center font-bold text-xs">
                  <Filter className="w-3.5 h-3.5" />
                </div>
                <div>
                  <span className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider block">
                    Property Selection (1st: Country ➔ 2nd: City ➔ 3rd: Hotel)
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Includes all world countries & cities, with instant option to create a new city or hotel
                  </span>
                </div>
              </div>

              {/* Quick Country Buttons */}
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-[11px] text-slate-400 mr-1 font-medium hidden sm:inline">Quick:</span>
                <button
                  type="button"
                  onClick={() => handleCountrySelect('Saudi Arabia')}
                  className={`px-2 py-0.5 rounded-lg border text-xs font-semibold transition flex items-center gap-1 ${
                    selectedCountry === 'Saudi Arabia'
                      ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border-emerald-400'
                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-400'
                  }`}
                >
                  Saudi Arabia
                </button>
                <button
                  type="button"
                  onClick={() => handleCountrySelect('France')}
                  className={`px-2 py-0.5 rounded-lg border text-xs font-semibold transition ${
                    selectedCountry === 'France'
                      ? 'bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300 border-blue-400'
                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-400'
                  }`}
                >
                  🇫🇷 France
                </button>
                <button
                  type="button"
                  onClick={() => handleCountrySelect('United Kingdom')}
                  className={`px-2 py-0.5 rounded-lg border text-xs font-semibold transition ${
                    selectedCountry === 'United Kingdom'
                      ? 'bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300 border-blue-400'
                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-400'
                  }`}
                >
                  🇬🇧 UK
                </button>
                <button
                  type="button"
                  onClick={() => handleCountrySelect('Italy')}
                  className={`px-2 py-0.5 rounded-lg border text-xs font-semibold transition ${
                    selectedCountry === 'Italy'
                      ? 'bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300 border-blue-400'
                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-400'
                  }`}
                >
                  🇮🇹 Italy
                </button>
                <button
                  type="button"
                  onClick={() => handleCountrySelect('Spain')}
                  className={`px-2 py-0.5 rounded-lg border text-xs font-semibold transition ${
                    selectedCountry === 'Spain'
                      ? 'bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300 border-blue-400'
                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-400'
                  }`}
                >
                  🇪🇸 Spain
                </button>
                <button
                  type="button"
                  onClick={() => handleCountrySelect('Saudi Arabia')}
                  className={`px-2 py-0.5 rounded-lg border text-xs font-semibold transition ${
                    selectedCountry === 'Saudi Arabia'
                      ? 'bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300 border-blue-400'
                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-400'
                  }`}
                >
                  🇸🇦 Saudi
                </button>
                <button
                  type="button"
                  onClick={() => handleCountrySelect('Egypt')}
                  className={`px-2 py-0.5 rounded-lg border text-xs font-semibold transition ${
                    selectedCountry === 'Egypt'
                      ? 'bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300 border-blue-400'
                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-400'
                  }`}
                >
                  🇪🇬 Egypt
                </button>
                <button
                  type="button"
                  onClick={() => handleCountrySelect('Japan')}
                  className={`px-2 py-0.5 rounded-lg border text-xs font-semibold transition ${
                    selectedCountry === 'Japan'
                      ? 'bg-blue-100 dark:bg-blue-950 text-blue-800 dark:text-blue-300 border-blue-400'
                      : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-400'
                  }`}
                >
                  🇯🇵 Japan
                </button>
              </div>
            </div>

            {/* Stepper Breadcrumbs */}
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 font-medium">
              <span className="bg-emerald-100 dark:bg-emerald-950/80 text-emerald-800 dark:text-emerald-300 px-2 py-0.5 rounded-md font-bold">
                1. {selectedCountry}
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              <span className="bg-blue-100 dark:bg-blue-950/80 text-blue-800 dark:text-blue-300 px-2 py-0.5 rounded-md font-bold">
                2. {selectedCity === '__NEW_CITY__' ? (customCityName || 'New City') : selectedCity}
              </span>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              <span className="bg-indigo-100 dark:bg-indigo-950/80 text-indigo-800 dark:text-indigo-300 px-2 py-0.5 rounded-md font-bold truncate max-w-[220px]">
                3. {activeHotelAccount ? activeHotelAccount.name : (customHotelName || 'New Hotel')}
              </span>
            </div>

            {/* The 3 Cascading Selectors */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {/* 1st Filter: Country (All World Countries) */}
              <div className="space-y-1">
                <label className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200">
                  <span className="flex items-center gap-1.5">
                    <span className="w-4 h-4 rounded-full bg-indigo-600 text-white text-[10px] flex items-center justify-center font-bold">1</span>
                    1st Filter: Country
                  </span>
                  <span className="text-[10px] text-slate-400 font-normal">
                    {ALL_WORLD_COUNTRIES.length} world countries
                  </span>
                </label>
                <select
                  value={selectedCountry}
                  onChange={(e) => handleCountrySelect(e.target.value)}
                  className="w-full bg-white dark:bg-slate-800 border-2 border-indigo-200 dark:border-indigo-900 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 shadow-xs"
                >
                  {ALL_WORLD_COUNTRIES.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.flag} {c.name} ({c.currency})
                    </option>
                  ))}
                </select>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  Selects destination country from full world database
                </p>
              </div>

              {/* 2nd Filter: City (All Cities + Option to create new city) */}
              <div className="space-y-1">
                <label className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200">
                  <span className="flex items-center gap-1.5">
                    <span className="w-4 h-4 rounded-full bg-blue-600 text-white text-[10px] flex items-center justify-center font-bold">2</span>
                    2nd Filter: City
                  </span>
                  <span className="text-[10px] text-slate-400 font-normal">
                    {availableCitiesForCountry.length} destinations
                  </span>
                </label>
                <select
                  value={selectedCity}
                  onChange={(e) => handleCitySelect(e.target.value)}
                  className="w-full bg-white dark:bg-slate-800 border-2 border-blue-200 dark:border-blue-900 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 shadow-xs"
                >
                  {availableCitiesForCountry.map((city) => (
                    <option key={city} value={city}>
                      🏙️ {city}
                    </option>
                  ))}
                  <option value="__NEW_CITY__" className="text-blue-600 dark:text-blue-400 font-bold">
                    ➕ + Add / Create New City in {selectedCountry}...
                  </option>
                </select>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  {selectedCity === '__NEW_CITY__' ? 'Creating custom destination city' : `Cities belonging to ${selectedCountry}`}
                </p>
              </div>

              {/* 3rd Filter: Hotel (All Hotels + Option to create new hotel) */}
              <div className="space-y-1">
                <label className="flex items-center justify-between text-xs font-bold text-slate-800 dark:text-slate-200">
                  <span className="flex items-center gap-1.5">
                    <span className="w-4 h-4 rounded-full bg-emerald-600 text-white text-[10px] flex items-center justify-center font-bold">3</span>
                    3rd Filter: Hotel Property
                  </span>
                  <span className="text-[10px] text-slate-400 font-normal">
                    {availableHotelsInCascade.length} in {effectiveCity || 'city'}
                  </span>
                </label>
                <select
                  value={selectedHotelId}
                  onChange={(e) => handleHotelSelect(e.target.value)}
                  className="w-full bg-white dark:bg-slate-800 border-2 border-emerald-200 dark:border-emerald-900 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500 shadow-xs"
                >
                  {availableHotelsInCascade.map((h) => (
                    <option key={h.id} value={h.id}>
                      🏨 {h.name} ({h.starRating}★)
                    </option>
                  ))}
                  <option value="__NEW_HOTEL__" className="text-emerald-600 dark:text-emerald-400 font-bold">
                    ➕ + Add / Create New Hotel Property...
                  </option>
                </select>
                <p className="text-[10px] text-slate-500 dark:text-slate-400">
                  {selectedHotelId === '__NEW_HOTEL__' ? 'Creating new hotel property' : 'Cascades from chosen city & country'}
                </p>
              </div>
            </div>

            {/* Dynamic New City Creation Input (if __NEW_CITY__ selected) */}
            {selectedCity === '__NEW_CITY__' && (
              <div className="p-3 bg-blue-50/80 dark:bg-blue-950/50 border border-blue-200 dark:border-blue-900 rounded-xl space-y-2 animate-in fade-in duration-150">
                <div className="flex items-center justify-between text-xs font-bold text-blue-900 dark:text-blue-200">
                  <span className="flex items-center gap-1.5">
                    <PlusCircle className="w-4 h-4 text-blue-600" />
                    Create New City in {selectedCountry}:
                  </span>
                  <span className="text-[11px] text-blue-600 dark:text-blue-400 font-normal">
                    Not in list? Enter destination below:
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    required
                    value={customCityName}
                    onChange={(e) => setCustomCityName(e.target.value)}
                    placeholder={`e.g. Al Dhafra, Fujairah Port, Portofino, Biarritz`}
                    className="flex-1 bg-white dark:bg-slate-800 border border-blue-300 dark:border-blue-800 rounded-lg px-3 py-1.5 text-xs text-slate-900 dark:text-white font-medium focus:ring-2 focus:ring-blue-500"
                  />
                  {customCityName && (
                    <span className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      Destination Set
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Dynamic New Hotel Creation Inputs (if __NEW_HOTEL__ selected) */}
            {selectedHotelId === '__NEW_HOTEL__' && (
              <div className="p-3.5 bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900/80 rounded-xl space-y-3 animate-in fade-in duration-150">
                <div className="flex items-center justify-between text-xs font-bold text-emerald-900 dark:text-emerald-200">
                  <div className="flex items-center gap-1.5">
                    <PlusCircle className="w-4 h-4 text-emerald-600" />
                    Create New Hotel Property in {effectiveCity || 'Destination'}, {selectedCountry}:
                  </div>
                  <span className="text-[11px] text-emerald-700 dark:text-emerald-300 font-normal">
                    Will be added to portfolio upon submission
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Hotel Name <span className="text-rose-500">*</span>:
                    </label>
                    <input
                      type="text"
                      required
                      value={customHotelName}
                      onChange={(e) => setCustomHotelName(e.target.value)}
                      placeholder="e.g. Bulgari Resort Dubai"
                      className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500 font-medium"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Hotel Chain / Group:
                    </label>
                    <input
                      type="text"
                      value={customChain}
                      onChange={(e) => setCustomChain(e.target.value)}
                      placeholder="e.g. Kerzner, Marriott, Independent"
                      className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Street / Island Address:
                    </label>
                    <input
                      type="text"
                      value={customAddress}
                      onChange={(e) => setCustomAddress(e.target.value)}
                      placeholder="e.g. Jumeirah Bay Island"
                      className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                      Hotel Reservation Email:
                    </label>
                    <input
                      type="email"
                      value={customContactEmail}
                      onChange={(e) => {
                        setCustomContactEmail(e.target.value);
                        setMmChecklist(prev => ({ ...prev, hotelReservationEmail: e.target.value }));
                      }}
                      placeholder="contracting@hotel.com"
                      className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* Selected Hotel Summary Preview */}
            {activeHotelAccount && selectedHotelId !== '__NEW_HOTEL__' && (
              <div className="bg-white/90 dark:bg-slate-800/90 rounded-xl p-3 border border-slate-200 dark:border-slate-700 flex flex-wrap items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-3">
                  <div className="w-9 h-9 rounded-xl bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-slate-900 dark:text-white text-sm">
                        {activeHotelAccount.name}
                      </span>
                      {isUAE && (
                        <span className="bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-300 text-[10px] font-bold px-1.5 py-0.2 rounded-full">
                          🇦🇪 UAE Property
                        </span>
                      )}
                      <span className="text-[10px] text-slate-500 font-medium">
                        {activeHotelAccount.chain || 'Independent'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-slate-500 text-[11px] mt-0.5">
                      <MapPin className="w-3 h-3 text-rose-500" />
                      <span>{activeHotelAccount.city}, {activeHotelAccount.country}</span>
                      <span>•</span>
                      <span>{activeHotelAccount.address}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <div className="flex items-center gap-0.5 text-amber-400">
                    {Array.from({ length: activeHotelAccount.starRating || 5 }).map((_, i) => (
                      <Star key={i} className="w-3.5 h-3.5 fill-current" />
                    ))}
                  </div>
                  <div className="bg-indigo-50 dark:bg-indigo-950/70 border border-indigo-200 dark:border-indigo-800 px-2.5 py-1 rounded-lg text-indigo-800 dark:text-indigo-300 font-bold text-xs flex items-center gap-1">
                    <DollarSign className="w-3.5 h-3.5" />
                    Currency: {currency}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Market Manager, Title & Received Via Channel */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Approaching Market Manager:
              </label>
              <select
                value={isMM && currentUser?.name ? currentUser.name : contractingOwner}
                disabled={isMM}
                onChange={(e) => setContractingOwner(e.target.value)}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-blue-500 disabled:opacity-75 disabled:cursor-not-allowed"
              >
                {contractingMembers.map((m) => (
                  <option key={m.id} value={m.name}>
                    {m.name} ({m.title})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Contract or Promotion Title <span className="text-rose-500">*</span>:
              </label>
              <select
                value={title}
                onChange={(e) => {
                  const val = e.target.value as 'Contract' | 'Promotion';
                  setTitle(val);
                  if (val === 'Contract') {
                    setContractType('annual_contract');
                  } else {
                    setContractType('flash_sale_promo');
                  }
                }}
                className="w-full bg-slate-50 dark:bg-slate-800 border-2 border-indigo-200 dark:border-indigo-900 rounded-lg px-3 py-2 text-xs font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-blue-500 shadow-xs"
              >
                <option value="Contract">Contract</option>
                <option value="Promotion">Promotion</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center justify-between">
                <span>Received By <span className="text-emerald-500 font-bold">*</span></span>
                <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium">Channel</span>
              </label>
              <select
                value={receivedBy}
                onChange={(e) => setReceivedBy(e.target.value as 'Email' | 'WhatsApp')}
                className="w-full bg-emerald-50/70 dark:bg-emerald-950/30 border-2 border-emerald-300 dark:border-emerald-700 rounded-lg px-3 py-2 text-xs font-bold text-emerald-900 dark:text-emerald-200 focus:ring-2 focus:ring-emerald-500 shadow-xs"
              >
                <option value="Email">📧 Email</option>
                <option value="WhatsApp">💬 WhatsApp</option>
              </select>
            </div>
          </div>

          {/* Shared By & Shared Date and Time */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="shared-by-select"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center justify-between"
              >
                <span>Shared By <span className="text-indigo-500 font-bold">*</span></span>
                <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-medium">Sharing Channel</span>
              </label>
              <select
                id="shared-by-select"
                data-testid="shared-by-select"
                value={sharedBy}
                onChange={(e) => setSharedBy(e.target.value as SharedByChannel)}
                className="w-full bg-indigo-50/60 dark:bg-indigo-950/30 border-2 border-indigo-200 dark:border-indigo-800 rounded-lg px-3 py-2 text-xs font-bold text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 shadow-xs cursor-pointer"
              >
                {SHARED_BY_OPTIONS.map((channel) => (
                  <option key={channel} value={channel}>
                    {channel}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="shared-datetime-trigger"
                className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center justify-between"
              >
                <span>Shared Date & Time <span className="text-indigo-500 font-bold">*</span></span>
                <span className="text-[10px] text-indigo-600 dark:text-indigo-400 font-medium">Calendar & Time</span>
              </label>
              <DropdownDateTimeCalendar
                id="shared-datetime-trigger"
                label="Shared Date & Time"
                value={sharedDateTime}
                onChange={setSharedDateTime}
              />
            </div>
          </div>

          {/* Type, Priority, Currency, and Allotment */}
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center justify-between">
                <span>Contract Type: <span className="text-blue-500 font-bold">*</span></span>
                <span className="text-[10px] text-blue-600 dark:text-blue-400 font-medium">Type Tape</span>
              </label>
              <select
                value={contractType}
                onChange={(e) => setContractType(e.target.value as ContractType)}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-800 dark:text-slate-100 font-bold focus:ring-2 focus:ring-blue-500"
              >
                {title === 'Promotion' ? (
                  <>
                    <option value="flash_sale_promo">Flash Sale Promo</option>
                    <option value="early_bird_promo">Early Bird Promo</option>
                    <option value="stay_pay_offer">Stay / Pay Offer</option>
                    <option value="last_minute_promo">Last Minute Promo</option>
                  </>
                ) : (
                  <>
                    <option value="new_contract">New Contract</option>
                    <option value="renewal_contract">Renewal Contract</option>
                    <option value="annual_contract">Annual FIT Contract</option>
                    <option value="seasonal_renewal">Seasonal Renewal</option>
                    <option value="rate_amendment">Rate Amendment</option>
                  </>
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Priority:
              </label>
              <select
                value={priority}
                onChange={(e) => setPriority(e.target.value as PriorityLevel)}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-blue-500"
              >
                <option value="urgent">🔴 Urgent (Same-day Loading)</option>
                <option value="high">🟠 High (Within 24 Hours)</option>
                <option value="medium">🟡 Medium</option>
                <option value="low">🟢 Low</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Currency:
              </label>
              <select
                value={currency}
                onChange={(e) => {
                  setCurrency(e.target.value);
                  setMmChecklist((prev) => ({ ...prev, currencyCode: e.target.value }));
                }}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-blue-500 font-bold"
              >
                <WorldCurrencyOptions />
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Allotment Rooms/Day:
              </label>
              <input
                type="number"
                value={allotmentRoomsPerDay}
                onChange={(e) => setAllotmentRoomsPerDay(Number(e.target.value))}
                min="0"
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-blue-500"
              />
            </div>
          </div>

          {/* Hotel Contact Person & Details (Reflected in Hotels & Properties Directory) */}
          <div className="bg-slate-50 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                <span>🏨</span> Hotel Contact Details & Property Address
              </span>
              <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-full border border-emerald-300 dark:border-emerald-800">
                Reflects in Active Contracted Properties
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Contact Person:
                </label>
                <input
                  type="text"
                  value={contactPerson}
                  onChange={(e) => setContactPerson(e.target.value)}
                  placeholder="e.g. Matteo Bellini"
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-800 dark:text-slate-100 font-medium focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Designation / Role:
                </label>
                <input
                  type="text"
                  value={contactDesignation}
                  onChange={(e) => setContactDesignation(e.target.value)}
                  placeholder="e.g. Director of Sales & Contracting"
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-800 dark:text-slate-100 font-medium focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Contact Phone No:
                </label>
                <input
                  type="text"
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="e.g. +971 4 426 2000"
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-800 dark:text-slate-100 font-medium focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Contact Email Address:
                </label>
                <input
                  type="email"
                  value={contactEmail}
                  onChange={(e) => {
                    setContactEmail(e.target.value);
                    setMmChecklist((prev) => ({ ...prev, hotelReservationEmail: e.target.value }));
                  }}
                  placeholder="e.g. reservations@hotelpartner.com"
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-800 dark:text-slate-100 font-medium focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Hotel Address (Full physical address):
                </label>
                <input
                  type="text"
                  value={hotelAddress}
                  onChange={(e) => setHotelAddress(e.target.value)}
                  placeholder="e.g. Crescent Rd, The Palm Jumeirah, Dubai"
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-800 dark:text-slate-100 font-medium focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>

          {/* Dates */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Validity Start Date:
              </label>
              <div className="relative">
                <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="date"
                  value={validFrom}
                  onChange={(e) => setValidFrom(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg pl-9 pr-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Validity End Date:
              </label>
              <div className="relative">
                <Calendar className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="date"
                  value={validTo}
                  onChange={(e) => setValidTo(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg pl-9 pr-3 py-2 text-xs text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>
          </div>

          {/* 12-point Pre-Handover Checklist */}
          <div className="bg-slate-50 dark:bg-slate-850 border border-slate-200 dark:border-slate-750 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-900 dark:text-white uppercase tracking-wider">
                12 Mandatory Pre-Handover Checklist Points
              </span>
              <span className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                checklistValidation.isValid 
                  ? 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300' 
                  : 'bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300'
              }`}>
                {checklistValidation.completedCount} / {checklistValidation.totalCount} Complete
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2 text-xs">
              <label className="flex items-center gap-2 p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mmChecklist.durationChecked}
                  onChange={() => toggleChecklistItem('durationChecked')}
                  className="rounded text-blue-600 focus:ring-blue-500"
                />
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  1. Duration & Seasonality
                </span>
              </label>

              <label className="flex items-center gap-2 p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mmChecklist.currencyChecked}
                  onChange={() => toggleChecklistItem('currencyChecked')}
                  className="rounded text-blue-600 focus:ring-blue-500"
                />
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  2. Currency ({currency})
                </span>
              </label>

              <label className="flex items-center gap-2 p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mmChecklist.marketsChecked}
                  onChange={() => toggleChecklistItem('marketsChecked')}
                  className="rounded text-blue-600 focus:ring-blue-500"
                />
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  3. Markets (All vs Excl.)
                </span>
              </label>

              <label className="flex items-center gap-2 p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mmChecklist.allotmentChecked}
                  onChange={() => toggleChecklistItem('allotmentChecked')}
                  className="rounded text-blue-600 focus:ring-blue-500"
                />
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  4. Allotment ({allotmentRoomsPerDay} rooms)
                </span>
              </label>

              <label className="flex items-center gap-2 p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mmChecklist.releasePeriodChecked}
                  onChange={() => toggleChecklistItem('releasePeriodChecked')}
                  className="rounded text-blue-600 focus:ring-blue-500"
                />
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  5. Release Period (Cut-off)
                </span>
              </label>

              <label className="flex items-center gap-2 p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mmChecklist.childrenPolicyChecked}
                  onChange={() => toggleChecklistItem('childrenPolicyChecked')}
                  className="rounded text-blue-600 focus:ring-blue-500"
                />
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  6. Children Policy
                </span>
              </label>

              <label className="flex items-center gap-2 p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mmChecklist.cancellationPolicyChecked}
                  onChange={() => toggleChecklistItem('cancellationPolicyChecked')}
                  className="rounded text-blue-600 focus:ring-blue-500"
                />
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  7. Cancellation Policy
                </span>
              </label>

              <label className="flex items-center gap-2 p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mmChecklist.extraBedChecked}
                  onChange={() => toggleChecklistItem('extraBedChecked')}
                  className="rounded text-blue-600 focus:ring-blue-500"
                />
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  8. Extra-Bed / 3rd Adult
                </span>
              </label>

              <label className="flex items-center gap-2 p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mmChecklist.mealPlanChecked}
                  onChange={() => toggleChecklistItem('mealPlanChecked')}
                  className="rounded text-blue-600 focus:ring-blue-500"
                />
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  9. Meal Plan (RO/BB/HB)
                </span>
              </label>

              <label className="flex items-center gap-2 p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mmChecklist.paymentMethodChecked}
                  onChange={() => toggleChecklistItem('paymentMethodChecked')}
                  className="rounded text-blue-600 focus:ring-blue-500"
                />
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  10. Payment (VCC/Credit)
                </span>
              </label>

              <label className="flex items-center gap-2 p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mmChecklist.taxesAndVatChecked}
                  onChange={() => toggleChecklistItem('taxesAndVatChecked')}
                  className="rounded text-blue-600 focus:ring-blue-500"
                />
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  11. Taxes, VAT & Service
                </span>
              </label>

              <label className="flex items-center gap-2 p-2 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mmChecklist.mailingListChecked}
                  onChange={() => toggleChecklistItem('mailingListChecked')}
                  className="rounded text-blue-600 focus:ring-blue-500"
                />
                <span className="font-medium text-slate-800 dark:text-slate-200">
                  12. Hotel Mailing List
                </span>
              </label>
            </div>
          </div>

          {/* Optional Contract / Promotion Copy Saved Directly on User PC */}
          <div className="bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/70 rounded-xl p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <HardDrive className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                <div>
                  <span className="text-xs font-bold text-slate-900 dark:text-white block">
                    Contract / Promotion Copy (Saved on My PC)
                  </span>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Optional PDF, Excel, or Word copy — attaching a file saves it directly to your PC without taking CRM or system space; only the filename reference is logged.
                  </span>
                </div>
              </div>
              <label
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${
                  isUploadingDoc
                    ? 'bg-slate-200 dark:bg-slate-800 text-slate-500 cursor-wait'
                    : 'bg-emerald-600 hover:bg-emerald-500 text-white shadow-xs'
                }`}
              >
                {isUploadingDoc ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Saving to PC...</span>
                  </>
                ) : (
                  <>
                    <Paperclip className="w-3.5 h-3.5" />
                    <span>{attachedDoc ? 'Replace & Save to PC' : 'Attach File (Save to My PC)'}</span>
                  </>
                )}
                <input
                  type="file"
                  accept=".pdf,.xls,.xlsx,.doc,.docx"
                  disabled={isUploadingDoc}
                  onChange={handleDocumentFileSelect}
                  aria-label="Attach contract or promotion document to save on my PC"
                  className="hidden"
                />
              </label>
            </div>

            {docUploadError && (
              <p className="text-xs text-rose-600 dark:text-rose-400 font-medium">
                {docUploadError}
              </p>
            )}

            {attachedDoc && (
              <div
                data-testid="new-contract-attached-doc"
                className="flex flex-wrap items-center justify-between gap-2 bg-white dark:bg-slate-900 border border-emerald-300 dark:border-emerald-800 rounded-lg px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="font-bold text-slate-900 dark:text-white truncate">
                    {attachedDoc.fileName}
                  </span>
                  <span className="text-[11px] text-slate-500 font-mono shrink-0">
                    {formatFileSize(attachedDoc.fileSizeBytes)}
                  </span>
                  <span className="text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 px-2 py-0.5 rounded shrink-0">
                    Saved on My PC (0 System Space)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleRemoveAttachedDoc}
                  aria-label="Remove attached contract document"
                  className="inline-flex items-center gap-1 text-rose-600 hover:text-rose-500 font-semibold cursor-pointer shrink-0"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Remove</span>
                </button>
              </div>
            )}
          </div>

          {/* Notes */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Handover Remarks for Sourcing Team (Yousef & Karim):
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Contracted high-demand UAE allocation. All 12 points checked. Ready for Level 1 Data Entry loading."
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg p-2.5 text-xs text-slate-800 dark:text-slate-100 focus:ring-2 focus:ring-blue-500"
            />
          </div>
        </form>

        {/* Modal Footer */}
        <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition"
          >
            Cancel
          </button>

          <button
            onClick={handleSubmit}
            disabled={!countryValidation.permitted || !checklistValidation.isValid || isUploadingDoc}
            className="flex items-center gap-2 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 disabled:bg-slate-400 disabled:cursor-not-allowed text-white px-5 py-2 rounded-xl text-xs font-bold shadow-md shadow-blue-500/20 transition cursor-pointer"
            title="Dispatch directly to Sourcing Department & Direct Supervision Pool"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Dispatch to Sourcing Department (Supervision Pool)</span>
          </button>
        </div>
      </div>
    </div>
  );
};
