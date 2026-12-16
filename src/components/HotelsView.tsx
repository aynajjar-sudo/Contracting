import React, { useState, useMemo } from 'react';
import {
  Building2,
  MapPin,
  Star,
  Phone,
  Mail,
  Plus,
  Search,
  Globe2,
  CheckCircle2,
  RotateCcw,
  ChevronRight,
  ChevronLeft,
  Filter,
  Check,
  FileSpreadsheet,
  X,
  Edit3,
  Calendar,
  UserCheck,
  Eye,
  Briefcase,
  Hash,
  Trash2,
  FileMinus2,
  Clock,
  ExternalLink,
  ArrowRightLeft,
} from 'lucide-react';
import { useCRM } from '../context/CRMContext.tsx';
import type { HotelAccount, HotelContact } from '../types/crm.ts';
import { exportToExcelFile } from '../utils/excelExport.ts';
import {
  getAvailableCountries,
  getAvailableCities,
  getAvailableHotels,
  filterHotelsCascade,
} from '../utils/crmLogic.ts';
import {
  CUSTOM_CHAIN_OPTION,
  CUSTOM_CITY_OPTION,
  getEditHotelCityOptions,
  getEditHotelCountryOptions,
  getGlobalHotelChainOptions,
} from '../utils/hotelEditing.ts';
import {
  PORTFOLIO_HOTEL_STATUS_OPTIONS,
  EDITABLE_HOTEL_STATUS_OPTIONS,
  normalizePortfolioHotelStatus,
  resolveHotelPortfolioStatus,
  getOpenSourcingTicketsForHotel,
  type PortfolioHotelStatus,
} from '../utils/hotelStatus.ts';
import { RemoveHotelModal } from './RemoveHotelModal.tsx';
import { getCurrentMonthKey } from '../utils/lostHotels.ts';
import { GoogleMapsHotelLookupPanel } from './GoogleMapsHotelLookupPanel.tsx';
import { GoogleMapsBatchVerifyModal } from './GoogleMapsBatchVerifyModal.tsx';
import { HotelDirectoryUpdatesModal } from './HotelDirectoryUpdatesModal.tsx';
import {
  getVisibleHotelsForUser,
  getVisibleLostHotelsForUser,
  isMarketManagerOnly,
  isOwnHotelProperty,
} from '../utils/rolePermissions.ts';
import { canSourcingStaffViewContract } from '../utils/sourcingAccess.ts';

interface HotelsViewProps {
  onApproachContractForHotel: (hotelId: string) => void;
  onOpenLostHotelsReport?: () => void;
}

const KNOWN_MANAGERS = [
  'Khaled Farouk',
  'Mohamed Badawy',
  'Amir Essam',
  'Tamer Mosaad',
  'Toqa Mohamed',
  'Sara Mohamed',
];

function getStatusBadgeClasses(status?: string): string {
  switch ((status || '').toLowerCase()) {
    case 'inactive':
      return 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800';
    case 'under loading':
      return 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800';
    case 'active':
    default:
      return 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800';
  }
}

function parseAdditionalEmailsToContacts(
  primaryName: string,
  primaryRole: string,
  primaryEmail: string,
  primaryPhone: string,
  rawDetails: string,
  existingContacts: HotelContact[] = []
): HotelContact[] {
  const baseContact: HotelContact = {
    id: existingContacts[0]?.id || `hc-${Date.now()}`,
    name: primaryName.trim() || 'Contracting Contact',
    role: primaryRole.trim() || 'Contracting Contact',
    email: primaryEmail.trim(),
    phone: primaryPhone.trim(),
  };

  const raw = rawDetails.trim();
  if (!raw) return [baseContact];

  const emailRegex = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g;
  const foundEmails = Array.from(new Set((raw.match(emailRegex) || []).map((e) => e.trim())));
  if (foundEmails.length === 0) return [baseContact];

  if (!baseContact.email) {
    baseContact.email = foundEmails[0];
  }

  const extras: HotelContact[] = foundEmails
    .filter((em) => em.toLowerCase() !== baseContact.email.toLowerCase())
    .map((em, idx) => ({
      id: existingContacts[idx + 1]?.id || `hc-${Date.now()}-${idx + 2}`,
      name: existingContacts[idx + 1]?.name || baseContact.name,
      role: existingContacts[idx + 1]?.role || baseContact.role,
      email: em,
      phone: baseContact.phone,
    }));

  return [baseContact, ...extras];
}

export const HotelsView: React.FC<HotelsViewProps> = ({
  onApproachContractForHotel,
  onOpenLostHotelsReport,
}) => {
  const {
    hotels,
    lostHotels,
    hotelDirectoryUpdates,
    contracts,
    searchQuery,
    currentUser,
    addHotel,
    updateHotel,
    setHotelActiveStatus,
    removeHotel,
    canEditActiveProperties,
    canManageHotelProperty,
    canToggleHotelStatus,
  } = useCRM();

  const canEditProperties = canEditActiveProperties();
  const canToggleStatus = canToggleHotelStatus();
  const isMarketManager = isMarketManagerOnly(currentUser);
  const scopedHotels = useMemo(
    () => getVisibleHotelsForUser(hotels, currentUser),
    [hotels, currentUser]
  );
  const scopedLostHotels = useMemo(
    () => getVisibleLostHotelsForUser(lostHotels, currentUser),
    [lostHotels, currentUser]
  );
  const scopedContracts = useMemo(
    () => contracts.filter((c) => canSourcingStaffViewContract(c, currentUser)),
    [contracts, currentUser]
  );
  const scopedDirectoryUpdates = useMemo(
    () =>
      isMarketManager
        ? hotelDirectoryUpdates.filter((u) => isOwnHotelProperty(currentUser, u))
        : hotelDirectoryUpdates,
    [isMarketManager, hotelDirectoryUpdates, currentUser]
  );
  const currentMonthLostCount = useMemo(() => {
    const mk = getCurrentMonthKey();
    return scopedLostHotels.filter((r) => r.monthKey === mk).length;
  }, [scopedLostHotels]);
  const currentYearAddedCount = useMemo(() => {
    const yr = new Date().getFullYear();
    return scopedDirectoryUpdates.filter(
      (u) => u.year === yr && u.eventType === 'added'
    ).length;
  }, [scopedDirectoryUpdates]);

  // Detail View Modal
  const [viewingHotel, setViewingHotel] = useState<HotelAccount | null>(null);
  const [showDirectoryUpdatesModal, setShowDirectoryUpdatesModal] = useState<boolean>(false);

  // Remove Hotel Modal
  const [removingHotel, setRemovingHotel] = useState<HotelAccount | null>(null);

  // Edit Hotel Modal
  const [editingHotel, setEditingHotel] = useState<HotelAccount | null>(null);
  const [editHotelCode, setEditHotelCode] = useState<string>('');
  const [editCountryCode, setEditCountryCode] = useState<string>('');
  const [editName, setEditName] = useState<string>('');
  const [editCity, setEditCity] = useState<string>('');
  const [editCountry, setEditCountry] = useState<string>('');
  const [editAddress, setEditAddress] = useState<string>('');
  const [editContactPerson, setEditContactPerson] = useState<string>('');
  const [editDesignation, setEditDesignation] = useState<string>('');
  const [editContactEmail, setEditContactEmail] = useState<string>('');
  const [editContactPhone, setEditContactPhone] = useState<string>('');
  const [editContactDetailsRaw, setEditContactDetailsRaw] = useState<string>('');
  const [editStarRating, setEditStarRating] = useState<1 | 2 | 3 | 4 | 5>(4);
  const [editChain, setEditChain] = useState<string>('');
  const [editContractStartDate, setEditContractStartDate] = useState<string>('');
  const [editContractEndDate, setEditContractEndDate] = useState<string>('');
  const [editContractStatus, setEditContractStatus] = useState<string>('Active');
  const [editManagedBy, setEditManagedBy] = useState<string>('Khaled Farouk');
  const [editContractType, setEditContractType] = useState<string>('New');
  const [editCustomCity, setEditCustomCity] = useState<boolean>(false);
  const [editCustomChain, setEditCustomChain] = useState<boolean>(false);
  const [editFormError, setEditFormError] = useState<string | null>(null);
  const [editGooglePlaceId, setEditGooglePlaceId] = useState<string>('');
  const [editGoogleMapsUri, setEditGoogleMapsUri] = useState<string>('');
  const [editMapsVerifiedAt, setEditMapsVerifiedAt] = useState<string>('');
  const [editAutoLookupKey, setEditAutoLookupKey] = useState<string | undefined>(undefined);

  // Batch Google Maps Verification Modal
  const [showBatchMapsModal, setShowBatchMapsModal] = useState<boolean>(false);

  // --- 3-TIER CASCADE FILTERS ---
  const [selectedCountry, setSelectedCountry] = useState<string>('all');
  const [selectedCity, setSelectedCity] = useState<string>('all');
  const [selectedHotelId, setSelectedHotelId] = useState<string>('all');

  // Secondary filters
  const [selectedStar, setSelectedStar] = useState<number | 'all'>('all');
  const [selectedRegion, setSelectedRegion] = useState<string>('all');
  const [selectedManager, setSelectedManager] = useState<string>('all');
  const [selectedStatus, setSelectedStatus] = useState<string>('all');
  const [localSearch, setLocalSearch] = useState<string>('');

  // Pagination
  const [currentPage, setCurrentPage] = useState<number>(1);
  const PAGE_SIZE = 24;

  // Add Custom Hotel Modal
  const [showAddModal, setShowAddModal] = useState<boolean>(false);
  const [newHotelCode, setNewHotelCode] = useState<string>('');
  const [newCountryCode, setNewCountryCode] = useState<string>('');
  const [newHotelName, setNewHotelName] = useState<string>('');
  const [newHotelCity, setNewHotelCity] = useState<string>('');
  const [newHotelCountry, setNewHotelCountry] = useState<string>('Saudi Arabia');
  const [newHotelChain, setNewHotelChain] = useState<string>('Independent Hotel');
  const [newHotelStars, setNewHotelStars] = useState<1 | 2 | 3 | 4 | 5>(4);
  const [newHotelAddress, setNewHotelAddress] = useState<string>('');
  const [newContactName, setNewContactName] = useState<string>('');
  const [newContactRole, setNewContactRole] = useState<string>('Director of Sales');
  const [newContactEmail, setNewContactEmail] = useState<string>('');
  const [newContactPhone, setNewContactPhone] = useState<string>('');
  const [newContactDetailsRaw, setNewContactDetailsRaw] = useState<string>('');
  const [newContractStartDate, setNewContractStartDate] = useState<string>('2026-01-01');
  const [newContractEndDate, setNewContractEndDate] = useState<string>('2026-12-31');
  const [newContractStatus, setNewContractStatus] = useState<string>('Active');
  const [newManagedBy, setNewManagedBy] = useState<string>('Khaled Farouk');
  const [newContractType, setNewContractType] = useState<string>('New');
  const [newGooglePlaceId, setNewGooglePlaceId] = useState<string>('');
  const [newGoogleMapsUri, setNewGoogleMapsUri] = useState<string>('');
  const [newMapsVerifiedAt, setNewMapsVerifiedAt] = useState<string>('');
  const [addFormError, setAddFormError] = useState<string | null>(null);

  // Toast notification
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 4000);
  };

  const currentDataset = useMemo(
    () =>
      scopedHotels.map((h) => ({
        ...h,
        contractStatus: resolveHotelPortfolioStatus(h, contracts),
      })),
    [scopedHotels, contracts]
  );

  // Dynamic options
  const availableCountries = useMemo(() => getAvailableCountries(currentDataset), [currentDataset]);
  const availableCities = useMemo(
    () => getAvailableCities(currentDataset, selectedCountry),
    [currentDataset, selectedCountry]
  );
  const availableHotelsInTier = useMemo(
    () => getAvailableHotels(currentDataset, selectedCountry, selectedCity),
    [currentDataset, selectedCountry, selectedCity]
  );

  const availableManagers = useMemo(() => {
    const set = new Set<string>(KNOWN_MANAGERS);
    currentDataset.forEach((h) => {
      const mgr = (h.managedBy || h.recommendedMarketManager || '').trim();
      if (mgr) set.add(mgr);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [currentDataset]);

  const availableStatuses = PORTFOLIO_HOTEL_STATUS_OPTIONS;

  const topCountries = useMemo(() => {
    const counts = new Map<string, number>();
    currentDataset.forEach((h) => {
      counts.set(h.country, (counts.get(h.country) || 0) + 1);
    });
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  }, [currentDataset]);

  const myManagedCount = currentDataset.length;

  const statusSummaryCounts = useMemo(() => {
    let active = 0;
    let inactive = 0;
    let underLoading = 0;
    currentDataset.forEach((h) => {
      if (h.contractStatus === 'Inactive') inactive += 1;
      else if (h.contractStatus === 'Under Loading') underLoading += 1;
      else active += 1;
    });
    return { active, inactive, underLoading };
  }, [currentDataset]);

  const editCountryOptions = useMemo(
    () => getEditHotelCountryOptions(editingHotel?.country || editCountry),
    [editingHotel?.country, editCountry]
  );

  const editCityOptions = useMemo(() => {
    const preserved =
      editingHotel && editingHotel.country.trim().toLowerCase() === editCountry.trim().toLowerCase()
        ? editingHotel.city
        : undefined;
    return getEditHotelCityOptions(editCountry, currentDataset, preserved);
  }, [editCountry, currentDataset, editingHotel]);

  const editChainOptions = useMemo(
    () => getGlobalHotelChainOptions(currentDataset, editingHotel?.chain || editChain),
    [currentDataset, editingHotel?.chain, editChain]
  );

  // Cascade handlers
  const handleCountryChange = (newCountry: string) => {
    setSelectedCountry(newCountry);
    setCurrentPage(1);
    if (newCountry !== 'all') {
      const validCities = getAvailableCities(currentDataset, newCountry);
      if (!validCities.map((c) => c.toLowerCase()).includes(selectedCity.toLowerCase())) {
        setSelectedCity('all');
      }
    } else {
      setSelectedCity('all');
    }
    setSelectedHotelId('all');
  };

  const handleCityChange = (newCity: string) => {
    setSelectedCity(newCity);
    setCurrentPage(1);
    setSelectedHotelId('all');
  };

  const handleHotelChange = (newHotelId: string) => {
    setSelectedHotelId(newHotelId);
    setCurrentPage(1);
  };

  const handleResetFilters = () => {
    setSelectedCountry('all');
    setSelectedCity('all');
    setSelectedHotelId('all');
    setSelectedStar('all');
    setSelectedRegion('all');
    setSelectedManager('all');
    setSelectedStatus('all');
    setLocalSearch('');
    setCurrentPage(1);
  };

  const handleQuickUpdateHotelStatus = (
    hotel: HotelAccount,
    nextStatus: PortfolioHotelStatus
  ) => {
    if (!canToggleStatus) return;
    if (hotel.contractStatus === nextStatus) return;
    const res = setHotelActiveStatus(hotel.id, nextStatus);
    if (res.success) {
      showToast(`"${hotel.name}" status updated to ${nextStatus}.`);
    } else if (res.error) {
      showToast(res.error);
    }
  };

  // Edit Hotel Handlers
  const handleOpenEditHotel = (hotel: HotelAccount, autoLookupOnMaps: boolean = false) => {
    if (!canManageHotelProperty(hotel)) return;
    const rawHotel = hotels.find((h) => h.id === hotel.id) || hotel;
    setEditingHotel(rawHotel);
    setEditHotelCode(rawHotel.hotelCode || '');
    setEditCountryCode(rawHotel.countryCode || '');
    setEditName(rawHotel.name);
    setEditCity(rawHotel.city);
    setEditCountry(rawHotel.country);
    setEditAddress(rawHotel.address || '');
    setEditContactPerson(rawHotel.contacts?.[0]?.name || '');
    setEditDesignation(rawHotel.contacts?.[0]?.role || '');
    setEditContactEmail(rawHotel.contacts?.[0]?.email || '');
    setEditContactPhone(rawHotel.contacts?.[0]?.phone || '');
    setEditContactDetailsRaw(
      rawHotel.contactDetailsRaw ||
        rawHotel.contacts?.map((c) => (c.name ? `${c.name} <${c.email}>` : c.email)).filter(Boolean).join('; ') ||
        ''
    );
    setEditStarRating(rawHotel.starRating || 4);
    setEditChain(rawHotel.chain || 'Independent Hotel');
    setEditContractStartDate(rawHotel.contractStartDate || '');
    setEditContractEndDate(rawHotel.contractEndDate || '');
    setEditContractStatus(resolveHotelPortfolioStatus(rawHotel, contracts));
    setEditManagedBy(rawHotel.managedBy || rawHotel.recommendedMarketManager || 'Khaled Farouk');
    setEditContractType(rawHotel.contractType || 'New');
    setEditCustomCity(false);
    setEditCustomChain(false);
    setEditFormError(null);
    setEditGooglePlaceId(rawHotel.googlePlaceId || '');
    setEditGoogleMapsUri(rawHotel.googleMapsUri || '');
    setEditMapsVerifiedAt(rawHotel.mapsVerifiedAt || '');
    setEditAutoLookupKey(autoLookupOnMaps ? `${rawHotel.id}-${Date.now()}` : undefined);
  };

  const handleEditCountryChange = (newCountry: string) => {
    setEditCountry(newCountry);
    const citiesForCountry = getEditHotelCityOptions(newCountry, currentDataset);
    if (citiesForCountry.length > 0) {
      const stillValid = citiesForCountry.some(
        (c) => c.toLowerCase() === editCity.trim().toLowerCase()
      );
      if (!stillValid) {
        setEditCity(citiesForCountry[0]);
      }
      setEditCustomCity(false);
    } else {
      setEditCity('');
      setEditCustomCity(true);
    }
  };

  const handleSaveEditHotel = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingHotel || !canManageHotelProperty(editingHotel)) return;
    if (!editName.trim() || !editCity.trim() || !editCountry.trim()) {
      setEditFormError('Hotel Name, City Destination, and Country are mandatory.');
      return;
    }
    setEditFormError(null);

    const updatedContacts = parseAdditionalEmailsToContacts(
      editContactPerson,
      editDesignation,
      editContactEmail,
      editContactPhone,
      editContactDetailsRaw,
      editingHotel.contacts
    );

    const nextContactDetailsRaw =
      editContactDetailsRaw.trim() ||
      updatedContacts.map((c) => (c.email ? `${c.name} <${c.email}>` : c.name)).join('; ');

    updateHotel(editingHotel.id, {
      hotelCode: editHotelCode.trim().toUpperCase(),
      countryCode: editCountryCode.trim().toUpperCase(),
      name: editName.trim(),
      city: editCity.trim(),
      country: editCountry.trim(),
      address: editAddress.trim() || `${editCity.trim()}, ${editCountry.trim()}`,
      starRating: editStarRating,
      chain: editChain.trim() || 'Independent Hotel',
      contractStartDate: editContractStartDate.trim(),
      contractEndDate: editContractEndDate.trim(),
      contractStatus: editContractStatus.trim() || 'Active',
      managedBy: editManagedBy.trim(),
      recommendedMarketManager: editManagedBy.trim(),
      contractType: editContractType.trim() || 'New',
      contactDetailsRaw: nextContactDetailsRaw,
      contacts: updatedContacts,
      googlePlaceId: editGooglePlaceId.trim() || undefined,
      googleMapsUri: editGoogleMapsUri.trim() || undefined,
      mapsVerifiedAt: editMapsVerifiedAt.trim() || undefined,
    });

    showToast(`Updated property details for "${editName.trim()}"`);
    setEditingHotel(null);
  };

  // Export filtered / active contracted hotels to Excel with all new columns
  const handleExportHotelsToExcel = () => {
    const headers = [
      'Hotel Code',
      'Country Code',
      'Chain',
      'Hotel Name',
      'Star Rating',
      'Country',
      'City',
      'Address',
      'Contact Person',
      'Designation',
      'Contact Details',
      'Phone',
      'From (Start Date)',
      'End Date (Expiry)',
      'Status',
      'Managed By',
      'Contract Type',
      'Active CRM Deals',
    ];
    const rows = displayedHotels.map((h) => {
      const matchedContract = scopedContracts.find(
        (c) => c.hotelId === h.id || c.hotelName.toLowerCase() === h.name.toLowerCase()
      );
      const phone = h.contacts?.[0]?.phone || '';
      const startingDate = h.contractStartDate || matchedContract?.validFrom || '';
      const expiryDate = h.contractEndDate || matchedContract?.validTo || '';
      const contactDetails =
        h.contactDetailsRaw ||
        h.contacts?.map((c) => c.email).filter(Boolean).join('; ') ||
        '';

      return [
        h.hotelCode || '',
        h.countryCode || '',
        h.chain || 'Independent Hotel',
        h.name,
        h.starRating,
        h.country,
        h.city,
        h.address,
        h.contacts?.[0]?.name || '',
        h.contacts?.[0]?.role || '',
        contactDetails,
        phone,
        startingDate,
        expiryDate,
        h.contractStatus || 'Active',
        h.managedBy || h.recommendedMarketManager || '',
        h.contractType || 'New',
        scopedContracts.filter(
          (c) => c.hotelId === h.id || c.hotelName.toLowerCase() === h.name.toLowerCase()
        ).length,
      ];
    });
    const filename = `Hotels_Product_List_${new Date().toISOString().slice(0, 10)}`;
    exportToExcelFile(filename, headers, rows);
    showToast(`Exported ${displayedHotels.length} properties with full contract & contact details.`);
  };

  // Execute Cascading Filter
  const effectiveSearch = (localSearch || searchQuery).trim();
  const displayedHotels = useMemo(() => {
    return filterHotelsCascade(currentDataset, {
      country: selectedCountry,
      city: selectedCity,
      hotelId: selectedHotelId,
      starRating: selectedStar,
      region: selectedRegion,
      managedBy: selectedManager,
      contractStatus: selectedStatus,
      searchQuery: effectiveSearch,
    });
  }, [
    currentDataset,
    selectedCountry,
    selectedCity,
    selectedHotelId,
    selectedStar,
    selectedRegion,
    selectedManager,
    selectedStatus,
    effectiveSearch,
  ]);

  // Pagination
  const totalPages = Math.max(1, Math.ceil(displayedHotels.length / PAGE_SIZE));
  const safeCurrentPage = Math.min(Math.max(1, currentPage), totalPages);
  const paginatedHotels = useMemo(() => {
    const startIndex = (safeCurrentPage - 1) * PAGE_SIZE;
    return displayedHotels.slice(startIndex, startIndex + PAGE_SIZE);
  }, [displayedHotels, safeCurrentPage, PAGE_SIZE]);

  // Add custom hotel submit
  const handleAddCustomHotel = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canEditProperties) return;
    if (!newHotelName.trim() || !newHotelCity.trim() || !newHotelCountry.trim()) {
      setAddFormError('Hotel Name, Country, and City are required.');
      return;
    }
    setAddFormError(null);

    const contacts = parseAdditionalEmailsToContacts(
      newContactName,
      newContactRole,
      newContactEmail,
      newContactPhone,
      newContactDetailsRaw || newContactEmail
    );

    const res = addHotel({
      hotelCode: newHotelCode.trim().toUpperCase(),
      countryCode: newCountryCode.trim().toUpperCase(),
      name: newHotelName.trim(),
      city: newHotelCity.trim(),
      country: newHotelCountry.trim(),
      chain: newHotelChain.trim() || 'Independent Hotel',
      starRating: newHotelStars,
      region: 'EMEA',
      address: newHotelAddress.trim() || `${newHotelCity.trim()}, ${newHotelCountry.trim()}`,
      contractStartDate: newContractStartDate.trim(),
      contractEndDate: newContractEndDate.trim(),
      contractStatus: newContractStatus.trim() || 'Active',
      managedBy:
        isMarketManager && currentUser?.name ? currentUser.name : newManagedBy.trim(),
      recommendedMarketManager:
        isMarketManager && currentUser?.name ? currentUser.name : newManagedBy.trim(),
      contractType: newContractType.trim() || 'New',
      contactDetailsRaw:
        newContactDetailsRaw.trim() ||
        contacts.map((c) => (c.email ? `${c.name} <${c.email}>` : c.name)).join('; '),
      contacts,
      googlePlaceId: newGooglePlaceId.trim() || undefined,
      googleMapsUri: newGoogleMapsUri.trim() || undefined,
      mapsVerifiedAt: newMapsVerifiedAt.trim() || undefined,
    });

    if (res.success) {
      showToast(`Added "${newHotelName.trim()}" to Hotels & Properties.`);
      setShowAddModal(false);
      setNewHotelCode('');
      setNewCountryCode('');
      setNewHotelName('');
      setNewHotelCity('');
      setNewHotelAddress('');
      setNewContactName('');
      setNewContactEmail('');
      setNewContactPhone('');
      setNewContactDetailsRaw('');
      setNewGooglePlaceId('');
      setNewGoogleMapsUri('');
      setNewMapsVerifiedAt('');
    } else {
      setAddFormError(res.error || 'Failed to add hotel.');
    }
  };

  const hasActiveFilters =
    selectedCountry !== 'all' ||
    selectedCity !== 'all' ||
    selectedHotelId !== 'all' ||
    selectedStar !== 'all' ||
    selectedRegion !== 'all' ||
    selectedManager !== 'all' ||
    selectedStatus !== 'all' ||
    localSearch.trim() !== '';

  return (
    <div className="space-y-5 animate-in fade-in duration-200">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed bottom-5 right-5 z-50 bg-slate-900 text-white border border-emerald-500/50 shadow-2xl rounded-xl px-4 py-3 flex items-center gap-3 text-sm">
          <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
          <span>{toastMessage}</span>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            aria-label="Dismiss notification"
            className="ml-2 text-slate-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header Banner */}
      <div className="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 border border-slate-800 rounded-2xl p-5 text-white shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2 text-xs text-slate-300 mb-1.5">
            <Globe2 className="w-3.5 h-3.5 text-emerald-400" />
            <span className="font-semibold uppercase tracking-wider text-emerald-300">
              Product List Directory · Nov 2026
            </span>
            <span className="text-slate-500">·</span>
            <span className="text-slate-400 tabular-nums">
              {availableCountries.length} Countries
            </span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight">
            Hotels &amp; Properties Directory
          </h1>
          <p className="text-xs text-slate-300 max-w-2xl mt-1 leading-relaxed">
            Master contracted hotel product list with hotel codes, contract validity windows, assigned market managers, status, and full contact records.
          </p>
        </div>

        {/* Summary Metrics & Primary Action */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="bg-slate-800/80 border border-slate-700/80 rounded-xl px-3.5 py-2 text-center min-w-[96px]">
            <span className="text-[11px] text-slate-400 block font-medium">Total Properties</span>
            <span className="text-lg font-bold text-white tabular-nums">{currentDataset.length.toLocaleString()}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              setSelectedStatus(selectedStatus === 'Active' ? 'all' : 'Active');
              setCurrentPage(1);
            }}
            data-testid="status-summary-active"
            className={`rounded-xl px-3.5 py-2 text-center min-w-[88px] border transition cursor-pointer ${
              selectedStatus === 'Active'
                ? 'bg-emerald-600/30 border-emerald-400'
                : 'bg-emerald-950/60 border-emerald-800/80 hover:border-emerald-600'
            }`}
            title="Filter portfolio to Active hotels (active and live)"
          >
            <span className="text-[11px] text-emerald-300 block font-medium">Active</span>
            <span className="text-lg font-bold text-emerald-300 tabular-nums">{statusSummaryCounts.active.toLocaleString()}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedStatus(selectedStatus === 'Under Loading' ? 'all' : 'Under Loading');
              setCurrentPage(1);
            }}
            data-testid="status-summary-under-loading"
            className={`rounded-xl px-3.5 py-2 text-center min-w-[104px] border transition cursor-pointer ${
              selectedStatus === 'Under Loading'
                ? 'bg-amber-600/30 border-amber-400'
                : 'bg-amber-950/50 border-amber-800/70 hover:border-amber-600'
            }`}
            title="Filter portfolio to hotels with an open ticket in Sourcing Team"
          >
            <span className="text-[11px] text-amber-300 block font-medium">Under Loading</span>
            <span className="text-lg font-bold text-amber-300 tabular-nums">{statusSummaryCounts.underLoading.toLocaleString()}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSelectedStatus(selectedStatus === 'Inactive' ? 'all' : 'Inactive');
              setCurrentPage(1);
            }}
            data-testid="status-summary-inactive"
            className={`rounded-xl px-3.5 py-2 text-center min-w-[88px] border transition cursor-pointer ${
              selectedStatus === 'Inactive'
                ? 'bg-rose-600/30 border-rose-400'
                : 'bg-rose-950/50 border-rose-800/70 hover:border-rose-600'
            }`}
            title="Filter portfolio to Inactive hotels"
          >
            <span className="text-[11px] text-rose-300 block font-medium">Inactive</span>
            <span className="text-lg font-bold text-rose-300 tabular-nums">{statusSummaryCounts.inactive.toLocaleString()}</span>
          </button>
          <div className="bg-slate-800/80 border border-slate-700/80 rounded-xl px-3.5 py-2 text-center min-w-[86px]">
            <span className="text-[11px] text-slate-400 block font-medium">Countries</span>
            <span className="text-lg font-bold text-white tabular-nums">{availableCountries.length}</span>
          </div>
          {canEditProperties ? (
            <button
              type="button"
              onClick={() => {
                setAddFormError(null);
                if (isMarketManager && currentUser?.name) {
                  setNewManagedBy(currentUser.name);
                }
                setShowAddModal(true);
              }}
              className="flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white px-3.5 py-2.5 rounded-xl text-xs font-semibold shadow-sm transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Property
            </button>
          ) : (
            <span className="bg-slate-800/80 border border-slate-700 text-slate-300 px-3 py-2 rounded-xl text-[11px] font-semibold">
              Read-Only Access
            </span>
          )}
        </div>
      </div>

      {/* Top Markets Quick Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-2.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200">
          <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
          <span>Contracted Properties Portfolio ({scopedHotels.length.toLocaleString()})</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
          <span className="font-medium mr-1">Top Markets:</span>
          {topCountries.map(([countryName, count]) => (
            <button
              key={countryName}
              type="button"
              onClick={() => handleCountryChange(selectedCountry === countryName ? 'all' : countryName)}
              className={`px-2.5 py-1 rounded-lg border font-medium text-xs transition cursor-pointer tabular-nums ${
                selectedCountry === countryName
                  ? 'bg-blue-600 text-white border-blue-600'
                  : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-slate-400'
              }`}
            >
              {countryName} ({count})
            </button>
          ))}
        </div>
      </div>

      {/* ======================================================== */}
      {/* 3-TIER CASCADE & ATTRIBUTE FILTER PANEL */}
      {/* ======================================================== */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-xs space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-2.5 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-2">
            <Filter className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <span className="text-xs font-bold uppercase tracking-wider text-slate-900 dark:text-white">
              Cascading Directory Filters
            </span>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span>
              1. <strong className="text-slate-800 dark:text-slate-200">{selectedCountry === 'all' ? 'All Countries' : selectedCountry}</strong>
            </span>
            <ChevronRight className="w-3.5 h-3.5" />
            <span>
              2. <strong className="text-slate-800 dark:text-slate-200">{selectedCity === 'all' ? 'All Cities' : selectedCity}</strong>
            </span>
            <ChevronRight className="w-3.5 h-3.5" />
            <span>
              3. <strong className="text-slate-800 dark:text-slate-200">{selectedHotelId === 'all' ? 'All Hotels' : availableHotelsInTier.find((h) => h.id === selectedHotelId)?.name || 'Selected'}</strong>
            </span>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="ml-2 flex items-center gap-1 text-xs text-rose-600 dark:text-rose-400 hover:underline font-semibold cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Reset All
              </button>
            )}
          </div>
        </div>

        {/* 3 Tier Dropdown Selectors */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {/* 1st Filter: Country */}
          <div className="space-y-1">
            <label htmlFor="filter-country" className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200">
              <span>1. Country</span>
              <span className="text-[11px] text-slate-400 font-normal tabular-nums">
                {availableCountries.length} countries
              </span>
            </label>
            <select
              id="filter-country"
              value={selectedCountry}
              onChange={(e) => handleCountryChange(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
            >
              <option value="all">All Countries ({currentDataset.length})</option>
              {availableCountries.map((c) => {
                const countInCountry = currentDataset.filter(
                  (h) => h.country.toLowerCase() === c.toLowerCase()
                ).length;
                return (
                  <option key={c} value={c}>
                    {c} ({countInCountry})
                  </option>
                );
              })}
            </select>
          </div>

          {/* 2nd Filter: City */}
          <div className="space-y-1">
            <label htmlFor="filter-city" className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200">
              <span>2. City</span>
              <span className="text-[11px] text-slate-400 font-normal tabular-nums">
                {availableCities.length} {availableCities.length === 1 ? 'city' : 'cities'}
              </span>
            </label>
            <select
              id="filter-city"
              value={selectedCity}
              onChange={(e) => handleCityChange(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
            >
              <option value="all">
                {selectedCountry === 'all'
                  ? `All Cities (${availableCities.length})`
                  : `All Cities in ${selectedCountry} (${availableCities.length})`}
              </option>
              {availableCities.map((city) => {
                const countInCity = currentDataset.filter((h) => {
                  const matchCountry =
                    selectedCountry === 'all' ||
                    h.country.toLowerCase() === selectedCountry.toLowerCase();
                  return matchCountry && h.city.toLowerCase() === city.toLowerCase();
                }).length;
                return (
                  <option key={city} value={city}>
                    {city} ({countInCity})
                  </option>
                );
              })}
            </select>
          </div>

          {/* 3rd Filter: Hotel */}
          <div className="space-y-1">
            <label htmlFor="filter-hotel" className="flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-slate-200">
              <span>3. Property</span>
              <span className="text-[11px] text-slate-400 font-normal tabular-nums">
                {availableHotelsInTier.length} {availableHotelsInTier.length === 1 ? 'hotel' : 'hotels'}
              </span>
            </label>
            <select
              id="filter-hotel"
              value={selectedHotelId}
              onChange={(e) => handleHotelChange(e.target.value)}
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-indigo-500 cursor-pointer"
            >
              <option value="all">
                {selectedCity !== 'all'
                  ? `All Properties in ${selectedCity}`
                  : selectedCountry !== 'all'
                  ? `All Properties in ${selectedCountry}`
                  : 'All Properties'}
              </option>
              {availableHotelsInTier.map((h) => (
                <option key={h.id} value={h.id}>
                  {h.hotelCode ? `[${h.hotelCode}] ` : ''}{h.name} ({h.city}) · {h.starRating}★
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Search + Managed By + Status + Star Rating + Region */}
        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 lg:grid-cols-12 gap-3 items-center">
          <div className={isMarketManager ? 'lg:col-span-7 relative' : 'lg:col-span-5 relative'}>
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              type="text"
              value={localSearch}
              onChange={(e) => {
                setLocalSearch(e.target.value);
                setCurrentPage(1);
              }}
              aria-label="Search hotels by name, hotel code, manager, email, phone, or address"
              placeholder="Search name, hotel code (e.g. S000001459), chain, manager, email, phone..."
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl pl-9 pr-8 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            {localSearch && (
              <button
                type="button"
                onClick={() => {
                  setLocalSearch('');
                  setCurrentPage(1);
                }}
                aria-label="Clear hotel search"
                className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {!isMarketManager && (
            <div className="lg:col-span-2">
              <select
                aria-label="Filter by Managed by"
                value={selectedManager}
                onChange={(e) => {
                  setSelectedManager(e.target.value);
                  setCurrentPage(1);
                }}
                className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer"
              >
                <option value="all">Managed by: All</option>
                {availableManagers.map((mgr) => (
                  <option key={mgr} value={mgr}>
                    {mgr}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div className="lg:col-span-2">
            <select
              aria-label="Filter by Contract Status"
              value={selectedStatus}
              onChange={(e) => {
                setSelectedStatus(e.target.value);
                setCurrentPage(1);
              }}
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <option value="all">Status: All</option>
              {availableStatuses.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-3 flex flex-wrap items-center justify-end gap-1.5">
            {[
              { id: 'all', label: 'All ★' },
              { id: 5, label: '5★' },
              { id: 4, label: '4★' },
              { id: 3, label: '3★' },
              { id: 2, label: '2★' },
              { id: 1, label: '1★' },
            ].map((starOption) => (
              <button
                key={starOption.id}
                type="button"
                onClick={() => {
                  setSelectedStar(starOption.id as number | 'all');
                  setCurrentPage(1);
                }}
                className={`px-2 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  selectedStar === starOption.id
                    ? 'bg-amber-100 dark:bg-amber-950/80 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                }`}
              >
                {starOption.label}
              </button>
            ))}

            <select
              aria-label="Filter by Region"
              value={selectedRegion}
              onChange={(e) => {
                setSelectedRegion(e.target.value);
                setCurrentPage(1);
              }}
              className="bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg px-2 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <option value="all">All Regions</option>
              <option value="EMEA">EMEA</option>
              <option value="APAC">APAC</option>
              <option value="Americas">Americas</option>
            </select>
          </div>
        </div>
      </div>

      {/* Results Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex items-center gap-2.5">
          <span className="font-bold text-slate-900 dark:text-white text-sm">
            Contracted Properties
          </span>
          <span className="text-slate-600 dark:text-slate-300 font-semibold tabular-nums">
            {displayedHotels.length.toLocaleString()} {displayedHotels.length === 1 ? 'property' : 'properties'}
          </span>
          {hasActiveFilters && (
            <span className="text-slate-500">
              (filtered from {scopedHotels.length.toLocaleString()})
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isMarketManager && currentUser?.name && (
            <span
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800/80 bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 font-bold text-xs tabular-nums whitespace-nowrap shrink-0"
              title={`Showing properties managed by ${currentUser.name}`}
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>My Managed Properties ({myManagedCount.toLocaleString()})</span>
            </span>
          )}

          {canEditProperties && (
            <button
              type="button"
              onClick={() => setShowBatchMapsModal(true)}
              data-testid="verify-hotels-gmaps-btn"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-bold text-xs transition shadow-xs cursor-pointer whitespace-nowrap shrink-0"
              title="Verify and correct hotel names and addresses on the current page from Google Maps"
            >
              <MapPin className="w-3.5 h-3.5" />
              <span>Verify via Google Maps</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowDirectoryUpdatesModal(true)}
            data-testid="open-directory-updates-btn"
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-indigo-200 dark:border-indigo-800/80 bg-indigo-50 dark:bg-indigo-950/50 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 font-bold text-xs transition shadow-xs cursor-pointer tabular-nums whitespace-nowrap shrink-0"
            title="Track newly added & removed hotels monthly, quarterly, and yearly vs. Beginning of Year by destination and Market Manager"
          >
            <ArrowRightLeft className="w-3.5 h-3.5" />
            <span>Directory Updates &amp; YoY (+{currentYearAddedCount})</span>
          </button>

          {onOpenLostHotelsReport && (
            <button
              type="button"
              onClick={onOpenLostHotelsReport}
              data-testid="open-lost-hotels-report-btn"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-rose-200 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/50 hover:bg-rose-100 dark:hover:bg-rose-900/60 text-rose-700 dark:text-rose-300 font-bold text-xs transition shadow-xs cursor-pointer tabular-nums whitespace-nowrap shrink-0"
              title={`Open Monthly Lost Hotels Report (${currentMonthLostCount} this month · ${scopedLostHotels.length} total in lost list)`}
            >
              <FileMinus2 className="w-3.5 h-3.5" />
              <span>Lost Hotels Report ({scopedLostHotels.length})</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleExportHotelsToExcel}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs transition shadow-xs cursor-pointer tabular-nums whitespace-nowrap shrink-0"
            title="Export filtered properties with all contract and contact columns to Excel"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Export to Excel ({displayedHotels.length.toLocaleString()})</span>
          </button>
        </div>
      </div>

      {/* Hotel Cards Grid */}
      {displayedHotels.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-12 text-center space-y-3">
          <Building2 className="w-12 h-12 text-slate-400 mx-auto" />
          <h3 className="text-base font-bold text-slate-900 dark:text-white">
            No properties match the selected filters
          </h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Try adjusting the country, city, manager, status, or search term to see more properties.
          </p>
          <button
            type="button"
            onClick={handleResetFilters}
            className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Clear All Filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {paginatedHotels.map((hotel) => {
            const hotelContracts = scopedContracts.filter(
              (c) => c.hotelId === hotel.id || c.hotelName.toLowerCase() === hotel.name.toLowerCase()
            );
            const openSourcingTickets = getOpenSourcingTicketsForHotel(hotel, contracts);
            const primaryContact = hotel.contacts?.[0];
            const extraContactCount = Math.max(0, (hotel.contacts?.length || 0) - 1);
            const displayManager = hotel.managedBy || hotel.recommendedMarketManager || 'Unassigned';
            const resolvedStatus = normalizePortfolioHotelStatus(hotel.contractStatus);

            return (
              <div
                key={hotel.id}
                data-testid="hotel-card"
                className="bg-white dark:bg-slate-800/95 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 shadow-xs hover:shadow-md transition flex flex-col justify-between gap-3"
              >
                <div className="space-y-3">
                  {/* Top Metadata Strip (Zero-pill clean hairline hierarchy) */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-mono tabular-nums font-bold text-slate-700 dark:text-slate-200">
                          {hotel.hotelCode || 'NO CODE'}
                        </span>
                        <span>·</span>
                        <span className="font-medium truncate">
                          {hotel.chain || 'Independent Hotel'}
                        </span>
                        {hotel.contractType && (
                          <>
                            <span>·</span>
                            <span>{hotel.contractType}</span>
                          </>
                        )}
                      </div>
                      <h3 className="text-base font-bold text-slate-900 dark:text-white leading-snug">
                        {hotel.name}
                      </h3>
                    </div>

                    <div className="flex flex-col items-end gap-1.5 shrink-0">
                      <span
                        data-testid="hotel-status-badge"
                        title={
                          hotel.contractStatus === 'Under Loading'
                            ? `${openSourcingTickets.length} open ticket${openSourcingTickets.length === 1 ? '' : 's'} with Sourcing Team`
                            : hotel.contractStatus
                        }
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-md border whitespace-nowrap inline-flex items-center gap-1 ${getStatusBadgeClasses(
                          hotel.contractStatus
                        )}`}
                      >
                        {hotel.contractStatus === 'Under Loading' && <Clock className="w-2.5 h-2.5 shrink-0" />}
                        <span>{hotel.contractStatus || 'Active'}</span>
                      </span>
                      <div className="flex items-center gap-0.5 text-amber-400" title={`${hotel.starRating} Stars`}>
                        {Array.from({ length: hotel.starRating || 4 }).map((_, i) => (
                          <Star key={i} className="w-3 h-3 fill-current" />
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Location & Full Address */}
                  <div className="flex items-start gap-2 text-xs text-slate-600 dark:text-slate-300">
                    <MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-1 font-semibold text-slate-800 dark:text-slate-100">
                        <span>
                          {hotel.city}, {hotel.country}
                          {hotel.countryCode && (
                            <span className="ml-1.5 font-mono text-[10px] text-slate-400">
                              ({hotel.countryCode})
                            </span>
                          )}
                        </span>
                        {hotel.googlePlaceId && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                            <CheckCircle2 className="w-3 h-3" />
                            Maps Verified
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 line-clamp-2">
                        {hotel.address}
                      </p>
                    </div>
                  </div>

                  {/* Contract Dates & Managed By (Hairline grid, tabular-nums) */}
                  <div className="grid grid-cols-3 gap-2 py-2.5 border-y border-slate-100 dark:border-slate-700/80 text-[11px]">
                    <div>
                      <span className="text-slate-400 block">From</span>
                      <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                        {hotel.contractStartDate || '—'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">End Date</span>
                      <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                        {hotel.contractEndDate || '—'}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <span className="text-slate-400 block">Managed By</span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200 truncate block" title={displayManager}>
                        {displayManager}
                      </span>
                    </div>
                  </div>

                  {/* Contact Details */}
                  <div className="text-xs space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                        {primaryContact?.name || 'No contact name'}
                      </span>
                      <span className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-[55%] text-right" title={primaryContact?.role}>
                        {primaryContact?.role || 'Contracting Contact'}
                      </span>
                    </div>

                    <div className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                      {(primaryContact?.email || hotel.contactDetailsRaw) && (
                        <div className="flex items-start gap-1.5 min-w-0">
                          <Mail className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                          <div className="min-w-0 flex-1">
                            {primaryContact?.email ? (
                              <a
                                href={`mailto:${primaryContact.email}`}
                                className="hover:text-blue-500 transition truncate block"
                                title={hotel.contactDetailsRaw || primaryContact.email}
                              >
                                {primaryContact.email}
                              </a>
                            ) : (
                              <span className="truncate block">{hotel.contactDetailsRaw}</span>
                            )}
                            {extraContactCount > 0 && (
                              <span className="text-[10px] text-blue-600 dark:text-blue-400 font-medium">
                                +{extraContactCount} additional contact {extraContactCount === 1 ? 'email' : 'emails'}
                              </span>
                            )}
                          </div>
                        </div>
                      )}
                      {primaryContact?.phone && (
                        <div className="flex items-center gap-1.5">
                          <Phone className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="font-mono tabular-nums truncate">{primaryContact.phone}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>

                {/* Quick Update Status Toggle (Sourcing Supervision / Head of Contracting) */}
                {canToggleStatus && (
                  <div
                    data-testid="quick-update-status-row"
                    className="pt-2.5 border-t border-slate-100 dark:border-slate-700/80 flex items-center justify-between gap-2"
                  >
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400 whitespace-nowrap">
                      Quick Update
                    </span>
                    <div
                      role="group"
                      aria-label={`Quick Update status for ${hotel.name}`}
                      className="inline-flex items-center rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 p-0.5 gap-0.5"
                    >
                      {PORTFOLIO_HOTEL_STATUS_OPTIONS.map((statusOpt) => {
                        const isCurrent = resolvedStatus === statusOpt;
                        const activeStyle =
                          statusOpt === 'Active'
                            ? 'bg-emerald-600 text-white shadow-2xs'
                            : statusOpt === 'Under Loading'
                            ? 'bg-amber-500 text-white shadow-2xs'
                            : 'bg-rose-600 text-white shadow-2xs';
                        return (
                          <button
                            key={statusOpt}
                            type="button"
                            data-testid={`quick-update-btn-${statusOpt.toLowerCase().replace(/\s+/g, '-')}`}
                            aria-pressed={isCurrent}
                            aria-label={`Quick Update ${hotel.name} to ${statusOpt}`}
                            onClick={() => handleQuickUpdateHotelStatus(hotel, statusOpt)}
                            className={`px-2 py-1 rounded-md text-[11px] font-semibold transition cursor-pointer whitespace-nowrap ${
                              isCurrent
                                ? activeStyle
                                : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-800'
                            }`}
                          >
                            {statusOpt}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Bottom Card Actions */}
                <div className="pt-2.5 border-t border-slate-100 dark:border-slate-700/80 flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setViewingHotel(hotel)}
                    className="flex items-center gap-1.5 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:text-indigo-500 cursor-pointer whitespace-nowrap"
                  >
                    <Eye className="w-3.5 h-3.5" />
                    <span>View Full Details</span>
                    {hotelContracts.length > 0 && (
                      <span className="text-[10px] text-slate-400 font-normal">
                        ({hotelContracts.length} {hotelContracts.length === 1 ? 'deal' : 'deals'})
                      </span>
                    )}
                  </button>

                  {canManageHotelProperty(hotel) ? (
                    <div className="flex items-center gap-1.5 flex-wrap justify-end">
                      <button
                        type="button"
                        onClick={() => handleOpenEditHotel(hotel)}
                        aria-label={`Edit ${hotel.name}`}
                        className="flex items-center gap-1 bg-amber-600 hover:bg-amber-500 text-white px-2.5 h-7 rounded-lg text-[11px] font-semibold shadow-xs transition cursor-pointer whitespace-nowrap"
                        title={`Edit ${hotel.name}`}
                      >
                        <Edit3 className="w-3 h-3" />
                        <span>Edit</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setRemovingHotel(hotel)}
                        aria-label={`Remove ${hotel.name}`}
                        className="flex items-center gap-1 bg-rose-600 hover:bg-rose-500 text-white px-2.5 h-7 rounded-lg text-[11px] font-semibold shadow-xs transition cursor-pointer whitespace-nowrap"
                        title={`Remove ${hotel.name} from contracted list`}
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Remove</span>
                      </button>
                    </div>
                  ) : (
                    isMarketManager && (
                      <span
                        className="text-[11px] font-medium text-slate-400 dark:text-slate-500 truncate max-w-[50%] text-right"
                        title={`View only — managed by ${displayManager}`}
                      >
                        Managed by {displayManager}
                      </span>
                    )
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Pagination Controls */}
      {displayedHotels.length > PAGE_SIZE && (
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-slate-800/80 p-4 rounded-2xl border border-slate-200 dark:border-slate-700/80 text-xs shadow-xs">
          <div className="text-slate-500 font-medium tabular-nums">
            Showing <strong className="text-slate-900 dark:text-white">{(safeCurrentPage - 1) * PAGE_SIZE + 1}</strong> -{' '}
            <strong className="text-slate-900 dark:text-white">{Math.min(safeCurrentPage * PAGE_SIZE, displayedHotels.length)}</strong> of{' '}
            <strong className="text-slate-900 dark:text-white">{displayedHotels.length.toLocaleString()}</strong> properties
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={safeCurrentPage <= 1}
              className={`px-3 py-1.5 rounded-xl border flex items-center gap-1 font-semibold transition ${
                safeCurrentPage <= 1
                  ? 'border-slate-200 dark:border-slate-700 text-slate-300 dark:text-slate-600 cursor-not-allowed'
                  : 'border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer'
              }`}
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              <span>Previous</span>
            </button>

            <span className="px-3 py-1 font-bold text-slate-800 dark:text-slate-200 bg-slate-100 dark:bg-slate-700/60 rounded-xl tabular-nums">
              Page {safeCurrentPage} of {totalPages}
            </span>

            <button
              type="button"
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={safeCurrentPage >= totalPages}
              className={`px-3 py-1.5 rounded-xl border flex items-center gap-1 font-semibold transition ${
                safeCurrentPage >= totalPages
                  ? 'border-slate-200 dark:border-slate-700 text-slate-300 dark:text-slate-600 cursor-not-allowed'
                  : 'border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 cursor-pointer'
              }`}
            >
              <span>Next</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Full Hotel Details Modal */}
      {(() => {
        const activeViewingHotel = viewingHotel
          ? currentDataset.find((h) => h.id === viewingHotel.id) || viewingHotel
          : null;
        if (!activeViewingHotel) return null;
        const activeOpenTickets = getOpenSourcingTicketsForHotel(activeViewingHotel, contracts);
        const viewingStatus = normalizePortfolioHotelStatus(activeViewingHotel.contractStatus);
        return (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="hotel-details-modal-title"
          className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4 bg-slate-50 dark:bg-slate-900/90">
              <div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mb-1">
                  <span className="font-mono font-bold text-slate-800 dark:text-slate-200">
                    {activeViewingHotel.hotelCode || 'No Hotel Code'}
                  </span>
                  <span>·</span>
                  <span>{activeViewingHotel.chain || 'Independent Hotel'}</span>
                  <span>·</span>
                  <span className={`px-2 py-0.5 rounded-md border font-bold text-[10px] ${getStatusBadgeClasses(activeViewingHotel.contractStatus)}`}>
                    {activeViewingHotel.contractStatus || 'Active'}
                  </span>
                  {activeOpenTickets.length > 0 && activeViewingHotel.contractStatus === 'Under Loading' && (
                    <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400">
                      ({activeOpenTickets.length} open sourcing {activeOpenTickets.length === 1 ? 'ticket' : 'tickets'})
                    </span>
                  )}
                </div>
                <h2 id="hotel-details-modal-title" className="text-lg font-bold text-slate-900 dark:text-white">
                  {activeViewingHotel.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setViewingHotel(null)}
                aria-label="Close hotel details"
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 text-xs">
              {/* Contract & Classification Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div>
                  <span className="text-slate-400 block mb-0.5">Hotel Code</span>
                  <span className="font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                    {activeViewingHotel.hotelCode || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block mb-0.5">Country &amp; Code</span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {activeViewingHotel.country} ({activeViewingHotel.countryCode || '—'})
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block mb-0.5">City</span>
                  <span className="font-semibold text-slate-900 dark:text-white">{activeViewingHotel.city}</span>
                </div>
                <div>
                  <span className="text-slate-400 block mb-0.5">Managed By</span>
                  <span className="font-semibold text-slate-900 dark:text-white flex items-center gap-1">
                    <UserCheck className="w-3.5 h-3.5 text-emerald-500" />
                    {activeViewingHotel.managedBy || activeViewingHotel.recommendedMarketManager || 'Unassigned'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block mb-0.5">Contract Starting Date</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-blue-500" />
                    {activeViewingHotel.contractStartDate || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block mb-0.5">Contract Expiry Date</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white flex items-center gap-1">
                    <Calendar className="w-3.5 h-3.5 text-amber-500" />
                    {activeViewingHotel.contractEndDate || '—'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block mb-0.5">Contract Type</span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {activeViewingHotel.contractType || 'New'}
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block mb-0.5">Star Rating</span>
                  <span className="font-semibold text-amber-500">
                    {activeViewingHotel.starRating} ★ ({activeViewingHotel.region})
                  </span>
                </div>
                <div>
                  <span className="text-slate-400 block mb-0.5">Chain</span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {activeViewingHotel.chain || 'Independent Hotel'}
                  </span>
                </div>
              </div>

              {/* Address & Google Maps Verification */}
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <span className="text-slate-400">Full Address</span>
                  <div className="flex items-center gap-2">
                    {activeViewingHotel.googlePlaceId && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Verified on Google Maps
                      </span>
                    )}
                    {activeViewingHotel.googleMapsUri && (
                      <a
                        href={activeViewingHotel.googleMapsUri}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 hover:underline"
                      >
                        <span>Open in Google Maps</span>
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                  </div>
                </div>
                <p className="text-slate-800 dark:text-slate-200 font-medium">
                  {activeViewingHotel.address}
                </p>
              </div>

              {/* All Contact Details */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 dark:text-white">
                    All Contact Details ({activeViewingHotel.contacts?.length || 0})
                  </span>
                  {activeViewingHotel.contacts?.[0]?.phone && (
                    <span className="font-mono text-slate-600 dark:text-slate-300 flex items-center gap-1">
                      <Phone className="w-3.5 h-3.5 text-slate-400" />
                      {activeViewingHotel.contacts[0].phone}
                    </span>
                  )}
                </div>

                {activeViewingHotel.contactDetailsRaw && (
                  <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-700 dark:text-slate-300 break-words">
                    <span className="font-semibold text-slate-500 dark:text-slate-400 block mb-0.5">
                      Raw Contact Directory Line:
                    </span>
                    {activeViewingHotel.contactDetailsRaw}
                  </div>
                )}

                <div className="divide-y divide-slate-100 dark:divide-slate-800 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
                  {activeViewingHotel.contacts.map((c) => (
                    <div key={c.id} className="p-3 bg-white dark:bg-slate-900/50 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="font-bold text-slate-900 dark:text-white">{c.name}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1">
                          <Briefcase className="w-3 h-3" />
                          {c.role}
                        </div>
                      </div>
                      <div className="text-right space-y-0.5">
                        {c.email && (
                          <a
                            href={`mailto:${c.email}`}
                            className="text-blue-600 dark:text-blue-400 hover:underline block font-medium"
                          >
                            {c.email}
                          </a>
                        )}
                        {c.phone && (
                          <span className="font-mono text-[11px] text-slate-500 block">{c.phone}</span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50 dark:bg-slate-900/80">
              <button
                type="button"
                onClick={() => {
                  const id = activeViewingHotel.id;
                  setViewingHotel(null);
                  onApproachContractForHotel(id);
                }}
                className="bg-blue-600 hover:bg-blue-500 text-white px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer"
              >
                New Contract for Property
              </button>

              <div className="flex flex-wrap items-center gap-2">
                {canToggleStatus && (
                  <div
                    role="group"
                    aria-label={`Quick Update status for ${activeViewingHotel.name}`}
                    className="inline-flex items-center rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-0.5 gap-0.5"
                  >
                    {PORTFOLIO_HOTEL_STATUS_OPTIONS.map((statusOpt) => {
                      const isCurrent = viewingStatus === statusOpt;
                      const activeStyle =
                        statusOpt === 'Active'
                          ? 'bg-emerald-600 text-white'
                          : statusOpt === 'Under Loading'
                          ? 'bg-amber-500 text-white'
                          : 'bg-rose-600 text-white';
                      return (
                        <button
                          key={statusOpt}
                          type="button"
                          aria-pressed={isCurrent}
                          onClick={() => handleQuickUpdateHotelStatus(activeViewingHotel, statusOpt)}
                          className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                            isCurrent
                              ? activeStyle
                              : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700'
                          }`}
                        >
                          {statusOpt}
                        </button>
                      );
                    })}
                  </div>
                )}
                {canManageHotelProperty(activeViewingHotel) && (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        const target = activeViewingHotel;
                        setViewingHotel(null);
                        handleOpenEditHotel(target, true);
                      }}
                      className="bg-indigo-600 hover:bg-indigo-500 text-white px-3.5 py-2 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1.5"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      Verify / Correct on Google Maps
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const target = activeViewingHotel;
                        setViewingHotel(null);
                        handleOpenEditHotel(target);
                      }}
                      className="bg-amber-600 hover:bg-amber-500 text-white px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Edit Property
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const target = activeViewingHotel;
                        setViewingHotel(null);
                        setRemovingHotel(target);
                      }}
                      className="bg-rose-600 hover:bg-rose-500 text-white px-4 py-2 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Remove Property
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => setViewingHotel(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-200 dark:text-slate-300 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
        );
      })()}

      {/* Add Custom Hotel Modal */}
      {showAddModal && canEditProperties && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-hotel-modal-title"
          className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
        >
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl my-6">
            <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-900/80">
              <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-blue-600" />
                <h3 id="add-hotel-modal-title" className="font-bold text-base text-slate-900 dark:text-white">
                  Add New Property to Portfolio
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                aria-label="Close add property modal"
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddCustomHotel} className="p-6 space-y-4">
              {addFormError && (
                <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-medium">
                  {addFormError}
                </div>
              )}

              <GoogleMapsHotelLookupPanel
                hotelId="new-hotel-draft"
                currentName={newHotelName}
                currentAddress={newHotelAddress}
                currentCity={newHotelCity}
                currentCountry={newHotelCountry}
                mode="add"
                onApplyCorrection={(payload) => {
                  if (payload.name) setNewHotelName(payload.name);
                  if (payload.address) setNewHotelAddress(payload.address);
                  if (payload.city) setNewHotelCity(payload.city);
                  if (payload.country) setNewHotelCountry(payload.country);
                  if (payload.countryCode) setNewCountryCode(payload.countryCode);
                  if (payload.googlePlaceId) setNewGooglePlaceId(payload.googlePlaceId);
                  if (payload.googleMapsUri) setNewGoogleMapsUri(payload.googleMapsUri);
                  setNewMapsVerifiedAt(new Date().toISOString());
                }}
              />

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Hotel Code
                  </label>
                  <input
                    type="text"
                    value={newHotelCode}
                    onChange={(e) => setNewHotelCode(e.target.value)}
                    placeholder="e.g. S000012345"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Hotel Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={newHotelName}
                    onChange={(e) => setNewHotelName(e.target.value)}
                    placeholder="e.g. DoubleTree by Hilton Yerevan"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Country Code
                  </label>
                  <input
                    type="text"
                    maxLength={4}
                    value={newCountryCode}
                    onChange={(e) => setNewCountryCode(e.target.value)}
                    placeholder="e.g. SA, EG, AM"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-mono uppercase text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Country <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={newHotelCountry}
                    onChange={(e) => setNewHotelCountry(e.target.value)}
                    placeholder="e.g. Saudi Arabia"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    City <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={newHotelCity}
                    onChange={(e) => setNewHotelCity(e.target.value)}
                    placeholder="e.g. Riyadh"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Chain
                  </label>
                  <input
                    type="text"
                    value={newHotelChain}
                    onChange={(e) => setNewHotelChain(e.target.value)}
                    placeholder="e.g. Hilton"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Star Rating
                  </label>
                  <select
                    value={newHotelStars}
                    onChange={(e) => setNewHotelStars(Number(e.target.value) as 1 | 2 | 3 | 4 | 5)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    <option value={5}>5 Stars</option>
                    <option value={4}>4 Stars</option>
                    <option value={3}>3 Stars</option>
                    <option value={2}>2 Stars</option>
                    <option value={1}>1 Star</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    From (Start)
                  </label>
                  <input
                    type="date"
                    value={newContractStartDate}
                    onChange={(e) => setNewContractStartDate(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-2 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    End Date (Expiry)
                  </label>
                  <input
                    type="date"
                    value={newContractEndDate}
                    onChange={(e) => setNewContractEndDate(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-2 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Managed By
                  </label>
                  <select
                    value={isMarketManager && currentUser?.name ? currentUser.name : newManagedBy}
                    disabled={isMarketManager}
                    onChange={(e) => setNewManagedBy(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-2 text-xs text-slate-900 dark:text-white disabled:opacity-75 disabled:cursor-not-allowed"
                  >
                    {availableManagers.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Status
                  </label>
                  <select
                    value={canToggleStatus ? newContractStatus : 'Active'}
                    disabled={!canToggleStatus}
                    onChange={(e) => setNewContractStatus(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-2 text-xs text-slate-900 dark:text-white disabled:opacity-75 disabled:cursor-not-allowed"
                  >
                    {EDITABLE_HOTEL_STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Contract Type
                  </label>
                  <select
                    value={newContractType}
                    onChange={(e) => setNewContractType(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="New">New</option>
                    <option value="Renewal">Renewal</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Full Address
                </label>
                <input
                  type="text"
                  value={newHotelAddress}
                  onChange={(e) => setNewHotelAddress(e.target.value)}
                  placeholder="Street, District, City, Country"
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="border-t border-slate-200 dark:border-slate-700 pt-3 space-y-2.5">
                <span className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                  Contact Details
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    value={newContactName}
                    onChange={(e) => setNewContactName(e.target.value)}
                    placeholder="Contact Person"
                    className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    value={newContactRole}
                    onChange={(e) => setNewContactRole(e.target.value)}
                    placeholder="Designation"
                    className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                  />
                  <input
                    type="email"
                    value={newContactEmail}
                    onChange={(e) => setNewContactEmail(e.target.value)}
                    placeholder="Primary Contact Email"
                    className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                  />
                  <input
                    type="text"
                    value={newContactPhone}
                    onChange={(e) => setNewContactPhone(e.target.value)}
                    placeholder="Phone Number"
                    className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                  />
                </div>
                <input
                  type="text"
                  value={newContactDetailsRaw}
                  onChange={(e) => setNewContactDetailsRaw(e.target.value)}
                  placeholder="All Contact Details (e.g. Name <email1@hotel.com>; reservations@hotel.com)"
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bg-blue-600 hover:bg-blue-500 text-white px-5 py-2 rounded-xl text-xs font-bold transition shadow-xs cursor-pointer"
                >
                  Save Property
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Hotel Modal */}
      {editingHotel && canEditProperties && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-hotel-modal-title"
          className="fixed inset-0 z-50 overflow-y-auto flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs"
        >
          <div className="bg-white dark:bg-slate-900 border border-amber-500/40 rounded-2xl w-full max-w-2xl shadow-2xl overflow-hidden my-6">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-amber-500/10">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-amber-500/20 text-amber-500 flex items-center justify-center">
                  <Edit3 className="w-4 h-4" />
                </div>
                <div>
                  <h3 id="edit-hotel-modal-title" className="text-sm font-bold text-slate-900 dark:text-white">
                    Edit Property Details
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Update hotel code, dates, manager, status, location, and contact details
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setEditingHotel(null)}
                aria-label="Close edit property modal"
                className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveEditHotel} className="p-5 space-y-4">
              {editFormError && (
                <div className="p-2.5 rounded-lg bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-300 text-xs font-medium">
                  {editFormError}
                </div>
              )}

              <GoogleMapsHotelLookupPanel
                hotelId={editingHotel.id}
                currentName={editName}
                currentAddress={editAddress}
                currentCity={editCity}
                currentCountry={editCountry}
                autoSearchKey={editAutoLookupKey}
                mode="edit"
                onApplyCorrection={(payload) => {
                  if (payload.name) setEditName(payload.name);
                  if (payload.address) setEditAddress(payload.address);
                  if (payload.country && editCountryOptions.includes(payload.country)) {
                    setEditCountry(payload.country);
                  }
                  if (payload.city) {
                    const targetCountry =
                      payload.country && editCountryOptions.includes(payload.country)
                        ? payload.country
                        : editCountry;
                    const cityList = getEditHotelCityOptions(targetCountry, currentDataset);
                    if (cityList.includes(payload.city)) {
                      setEditCustomCity(false);
                      setEditCity(payload.city);
                    } else {
                      setEditCustomCity(true);
                      setEditCity(payload.city);
                    }
                  }
                  if (payload.countryCode && !editCountryCode) {
                    setEditCountryCode(payload.countryCode);
                  }
                  if (payload.googlePlaceId) setEditGooglePlaceId(payload.googlePlaceId);
                  if (payload.googleMapsUri) setEditGoogleMapsUri(payload.googleMapsUri);
                  setEditMapsVerifiedAt(new Date().toISOString());
                }}
              />

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label htmlFor="edit-hotel-code" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1">
                    <Hash className="w-3 h-3" />
                    Hotel Code
                  </label>
                  <input
                    id="edit-hotel-code"
                    type="text"
                    value={editHotelCode}
                    onChange={(e) => setEditHotelCode(e.target.value)}
                    placeholder="S000001459"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="edit-hotel-name" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Hotel Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="edit-hotel-name"
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white font-bold"
                  />
                </div>
                <div>
                  <label htmlFor="edit-country-code" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Country Code
                  </label>
                  <input
                    id="edit-country-code"
                    type="text"
                    maxLength={4}
                    value={editCountryCode}
                    onChange={(e) => setEditCountryCode(e.target.value)}
                    placeholder="AM"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs font-mono uppercase text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="edit-hotel-country" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Country <span className="text-rose-500">*</span>
                  </label>
                  <select
                    id="edit-hotel-country"
                    required
                    value={editCountry}
                    onChange={(e) => handleEditCountryChange(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white cursor-pointer"
                  >
                    {editCountryOptions.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="edit-hotel-city" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1 flex items-center justify-between">
                    <span>City Destination <span className="text-rose-500">*</span></span>
                    <span className="text-[10px] text-amber-600 dark:text-amber-400 font-medium">
                      {editCityOptions.length} in {editCountry || 'Country'}
                    </span>
                  </label>
                  {!editCustomCity && editCityOptions.length > 0 ? (
                    <select
                      id="edit-hotel-city"
                      required
                      value={editCityOptions.includes(editCity) ? editCity : editCityOptions[0]}
                      onChange={(e) => {
                        if (e.target.value === CUSTOM_CITY_OPTION) {
                          setEditCustomCity(true);
                          setEditCity('');
                        } else {
                          setEditCity(e.target.value);
                        }
                      }}
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white font-semibold cursor-pointer"
                    >
                      {editCityOptions.map((cityName) => (
                        <option key={cityName} value={cityName}>
                          {cityName}
                        </option>
                      ))}
                      <option value={CUSTOM_CITY_OPTION}>+ Other City Destination...</option>
                    </select>
                  ) : (
                    <div className="flex gap-1.5">
                      <input
                        id="edit-hotel-city"
                        type="text"
                        required
                        value={editCity}
                        onChange={(e) => setEditCity(e.target.value)}
                        placeholder={`Enter city in ${editCountry || 'country'}...`}
                        className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white font-semibold"
                      />
                      {editCityOptions.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditCustomCity(false);
                            setEditCity(editCityOptions[0]);
                          }}
                          className="px-2 py-1 text-[10px] font-semibold bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg shrink-0 cursor-pointer"
                        >
                          List
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="edit-hotel-chain" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Chain / Brand
                  </label>
                  {!editCustomChain ? (
                    <select
                      id="edit-hotel-chain"
                      value={editChainOptions.includes(editChain) ? editChain : 'Independent Hotel'}
                      onChange={(e) => {
                        if (e.target.value === CUSTOM_CHAIN_OPTION) {
                          setEditCustomChain(true);
                          setEditChain('');
                        } else {
                          setEditChain(e.target.value);
                        }
                      }}
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white cursor-pointer"
                    >
                      {editChainOptions.map((brand) => (
                        <option key={brand} value={brand}>
                          {brand}
                        </option>
                      ))}
                      <option value={CUSTOM_CHAIN_OPTION}>+ Other Chain / Brand...</option>
                    </select>
                  ) : (
                    <div className="flex gap-1.5">
                      <input
                        id="edit-hotel-chain"
                        type="text"
                        value={editChain}
                        onChange={(e) => setEditChain(e.target.value)}
                        placeholder="Enter custom hotel chain..."
                        className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setEditCustomChain(false);
                          setEditChain(editChainOptions[0] || 'Independent Hotel');
                        }}
                        className="px-2 py-1 text-[10px] font-semibold bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 rounded-lg shrink-0 cursor-pointer"
                      >
                        List
                      </button>
                    </div>
                  )}
                </div>
                <div>
                  <label htmlFor="edit-star-rating" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Star Rating
                  </label>
                  <select
                    id="edit-star-rating"
                    value={editStarRating}
                    onChange={(e) => setEditStarRating(Number(e.target.value) as 1 | 2 | 3 | 4 | 5)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    <option value={5}>5 Stars</option>
                    <option value={4}>4 Stars</option>
                    <option value={3}>3 Stars</option>
                    <option value={2}>2 Stars</option>
                    <option value={1}>1 Star</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div>
                  <label htmlFor="edit-start-date" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    From (Start)
                  </label>
                  <input
                    id="edit-start-date"
                    type="text"
                    value={editContractStartDate}
                    onChange={(e) => setEditContractStartDate(e.target.value)}
                    placeholder="YYYY-MM-DD"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-2 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label htmlFor="edit-end-date" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    End Date
                  </label>
                  <input
                    id="edit-end-date"
                    type="text"
                    value={editContractEndDate}
                    onChange={(e) => setEditContractEndDate(e.target.value)}
                    placeholder="YYYY-MM-DD"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-2 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label htmlFor="edit-managed-by" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Managed By
                  </label>
                  <select
                    id="edit-managed-by"
                    value={editManagedBy}
                    disabled={isMarketManager}
                    onChange={(e) => setEditManagedBy(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-2 text-xs text-slate-900 dark:text-white disabled:opacity-75 disabled:cursor-not-allowed"
                  >
                    {availableManagers.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="edit-contract-status" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Status
                  </label>
                  <select
                    id="edit-contract-status"
                    value={editContractStatus}
                    disabled={!canToggleStatus}
                    title={!canToggleStatus ? 'Only Sourcing Supervision or Head of Contracting can set Active/Inactive' : undefined}
                    onChange={(e) => setEditContractStatus(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-2 text-xs text-slate-900 dark:text-white disabled:opacity-75 disabled:cursor-not-allowed"
                  >
                    {EDITABLE_HOTEL_STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>{st}</option>
                    ))}
                  </select>
                  {!canToggleStatus && (
                    <span className="text-[10px] text-slate-400 mt-0.5 block">
                      Controlled by Sourcing Supervision
                    </span>
                  )}
                </div>
                <div>
                  <label htmlFor="edit-contract-type" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Contract Type
                  </label>
                  <select
                    id="edit-contract-type"
                    value={editContractType}
                    onChange={(e) => setEditContractType(e.target.value)}
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-2 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="New">New</option>
                    <option value="Renewal">Renewal</option>
                  </select>
                </div>
              </div>

              <div>
                <label htmlFor="edit-hotel-address" className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Full Street Address
                </label>
                <input
                  id="edit-hotel-address"
                  type="text"
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                  className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-900 dark:text-white"
                />
              </div>

              {/* Contact Information */}
              <div className="border-t border-slate-200 dark:border-slate-700 pt-3 space-y-3">
                <span className="block text-xs font-bold text-slate-800 dark:text-slate-200">
                  Contact Information
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="edit-contact-person" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Contact Person
                    </label>
                    <input
                      id="edit-contact-person"
                      type="text"
                      value={editContactPerson}
                      onChange={(e) => setEditContactPerson(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white font-medium"
                    />
                  </div>
                  <div>
                    <label htmlFor="edit-contact-role" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Designation / Role
                    </label>
                    <input
                      id="edit-contact-role"
                      type="text"
                      value={editDesignation}
                      onChange={(e) => setEditDesignation(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white font-medium"
                    />
                  </div>
                  <div>
                    <label htmlFor="edit-contact-email" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Primary Contact Email
                    </label>
                    <input
                      id="edit-contact-email"
                      type="email"
                      value={editContactEmail}
                      onChange={(e) => setEditContactEmail(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white font-medium"
                    />
                  </div>
                  <div>
                    <label htmlFor="edit-contact-phone" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Phone Number
                    </label>
                    <input
                      id="edit-contact-phone"
                      type="text"
                      value={editContactPhone}
                      onChange={(e) => setEditContactPhone(e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white font-medium"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="edit-contact-raw" className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    All Contact Details / Additional Emails
                  </label>
                  <input
                    id="edit-contact-raw"
                    type="text"
                    value={editContactDetailsRaw}
                    onChange={(e) => setEditContactDetailsRaw(e.target.value)}
                    placeholder="e.g. Primary <a@hotel.com>; Reservations <res@hotel.com>"
                    className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingHotel(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 dark:text-slate-400 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="bg-amber-600 hover:bg-amber-500 text-white px-5 py-2 rounded-xl text-xs font-bold transition shadow-xs cursor-pointer flex items-center gap-1.5"
                >
                  <Check className="w-4 h-4" />
                  Save Changes
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Remove Property Confirmation Modal (Mandatory Reason) */}
      <RemoveHotelModal
        hotel={removingHotel}
        onClose={() => setRemovingHotel(null)}
        onConfirmRemove={(hotelId, reason) => {
          const targetName = removingHotel?.name || 'Property';
          const res = removeHotel(hotelId, reason);
          if (res.success) {
            showToast(`Removed "${targetName}" and logged it in Monthly Lost Hotels Report.`);
          }
          return res;
        }}
      />

      {/* Batch Google Maps Verification & Correction Modal */}
      <GoogleMapsBatchVerifyModal
        isOpen={showBatchMapsModal}
        hotelsToCheck={paginatedHotels}
        canManageHotel={(hotel) => canManageHotelProperty(hotel)}
        onClose={() => setShowBatchMapsModal(false)}
        onInspectHotelInEditor={(hotel) => {
          setShowBatchMapsModal(false);
          handleOpenEditHotel(hotel, true);
        }}
        onApplyCorrections={(updates) => {
          updates.forEach(({ hotelId, patch }) => {
            updateHotel(hotelId, patch);
          });
          showToast(
            `Applied Google Maps corrections to ${updates.length} ${
              updates.length === 1 ? 'property' : 'properties'
            }.`
          );
        }}
      />

      {/* Directory Updates & Year-over-Year Comparison Modal */}
      <HotelDirectoryUpdatesModal
        isOpen={showDirectoryUpdatesModal}
        onClose={() => setShowDirectoryUpdatesModal(false)}
      />
    </div>
  );
};
