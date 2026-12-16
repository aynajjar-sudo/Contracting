import React from 'react';
import {
  Search,
  Plus,
  Users,
  Globe2,
  Key,
  RotateCcw,
  CalendarClock,
  BellRing,
  X,
  Building2,
  UserCheck,
  MessageSquare,
  FileText,
  HardDrive,
  Sun,
  Moon,
} from 'lucide-react';
import { useCRM } from '../context/CRMContext.tsx';
import { useStaffChat } from '../context/StaffChatContext.tsx';
import { useTheme } from '../context/ThemeContext.tsx';
import type { TeamRole } from '../types/crm.ts';
import { StaffAvatar } from './StaffAvatar.tsx';
import { getMarketManagerAlerts } from '../utils/missingPointsUtils.ts';
import { isSourcingTeamMemberOnly } from '../utils/rolePermissions.ts';
import { searchNavigationItems } from '../utils/globalNavigationSearch.ts';
import {
  getThemeDisplayLabel,
  getThemeToggleAriaLabel,
} from '../utils/themePreferences.ts';

interface HeaderProps {
  onOpenNewContract: () => void;
  onOpenStaffLogin?: () => void;
  onOpenChangePassword?: () => void;
  onOpenAttendance?: () => void;
  onOpenMMTracker?: () => void;
  onOpenShifting?: () => void;
  onOpenBookingIssues?: () => void;
  onOpenSupervisionPool?: () => void;
  onOpenPenalty?: () => void;
  onOpenLocalVault?: () => void;
  onNavigateToHotels?: () => void;
  onNavigateToPipeline?: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  onOpenNewContract,
  onOpenStaffLogin,
  onOpenChangePassword,
  onOpenAttendance,
  onOpenMMTracker,
  onOpenShifting,
  onOpenBookingIssues,
  onOpenSupervisionPool,
  onOpenPenalty,
  onOpenLocalVault,
  onNavigateToHotels,
  onNavigateToPipeline,
}) => {
  const {
    searchQuery,
    setSearchQuery,
    activeRoleFilter,
    setActiveRoleFilter,
    currentUser,
    canCreateContract,
    canChangePassword,
    canAccessHotels,
    canAccessLocalVault,
    resetToDemoData,
    contracts,
    hotels,
    setSelectedContractId,
    getExpiringRenewalNotices,
    setShowMonthlyExpiryModal,
    setShowMMReturnAlertModal,
  } = useCRM();
  const { setIsChatOpen, setDrawerView, totalUnreadCount, quickNotesActiveCount } = useStaffChat();
  const { theme, isDark, toggleTheme } = useTheme();

  const [isSearchDropdownOpen, setIsSearchDropdownOpen] = React.useState(false);
  const searchContainerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setIsSearchDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const headerSearchResults = React.useMemo(
    () =>
      searchNavigationItems(searchQuery, {
        contracts,
        hotels,
        currentUser,
        maxContracts: 6,
        maxHotels: 5,
      }),
    [contracts, hotels, currentUser, searchQuery]
  );

  const expiringThisMonthCount = React.useMemo(() => {
    const scopedOwner = currentUser?.role === 'contracting' ? currentUser.name : undefined;
    return getExpiringRenewalNotices(scopedOwner).length;
  }, [getExpiringRenewalNotices, currentUser]);
  const returnedToMMCount = getMarketManagerAlerts(contracts, currentUser).length;

  const roles: { id: TeamRole | 'all'; label: string; countBadge?: string }[] = [
    { id: 'all', label: 'All Operations' },
    { id: 'contracting', label: '1. Contracting' },
    { id: 'sourcing_data_entry', label: '2. Data Entry (L1)' },
    { id: 'sourcing_qc', label: '3. Quality Control (L2)' },
  ];

  const showLocalVaultButton = Boolean(onOpenLocalVault && canAccessLocalVault());

  return (
    <header className="bg-white/95 dark:bg-[#08080a]/95 backdrop-blur-md border-b border-slate-200 dark:border-[#c59b27]/30 text-slate-900 dark:text-white sticky top-0 z-30 shadow-xs dark:shadow-md transition-colors duration-200">
      {/* Top Banner with Scope & Shift Alert */}
      <div className="bg-slate-50/95 dark:bg-gradient-to-r dark:from-black dark:via-[#14120e] dark:to-black px-4 py-1.5 text-xs border-b border-slate-200/80 dark:border-[#c59b27]/25 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-slate-600 dark:text-neutral-300">
          <Globe2 className="w-3.5 h-3.5 text-[#a9801a] dark:text-[#dfb746] shrink-0" />
          <span className="font-bold text-slate-900 dark:text-white">Nirvana Over The World (NOW):</span>
          <span>
            Worldwide contracting &amp; sourcing scope (All destinations worldwide{' '}
            <strong className="text-[#8c6910] dark:text-[#dfb746] font-bold">including UAE</strong>)
          </span>
        </div>

        {/* Live alerts & expiry indicators */}
        <div className="flex items-center gap-3">
          {returnedToMMCount > 0 && (
            <button
              type="button"
              onClick={() => setShowMMReturnAlertModal(true)}
              className="flex items-center gap-1.5 bg-rose-50 hover:bg-rose-100 dark:bg-rose-600/35 dark:hover:bg-rose-600 border border-rose-300 dark:border-rose-500 text-rose-800 dark:text-rose-100 px-2.5 py-0.5 rounded-full text-[11px] font-bold transition cursor-pointer shadow-2xs whitespace-nowrap shrink-0"
              title="Open supervision-approved returned tickets awaiting Market Manager feedback"
            >
              <BellRing className="w-3 h-3 text-rose-600 dark:text-rose-300" />
              <span>
                {returnedToMMCount} MM Returned Alert{returnedToMMCount > 1 ? 's' : ''}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowMonthlyExpiryModal(true)}
            className="flex items-center gap-1.5 bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/80 dark:hover:bg-amber-900 border border-amber-300 dark:border-amber-600/60 text-amber-800 dark:text-amber-300 px-2.5 py-0.5 rounded-full text-[11px] font-bold transition cursor-pointer whitespace-nowrap shrink-0"
            title="View 1st of Month Contract Expiry Alarm"
          >
            <CalendarClock className="w-3 h-3 text-amber-600 dark:text-amber-400" />
            <span>1st-of-Month Expiry ({expiringThisMonthCount})</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (confirm('Reset CRM to clean default demo state?')) {
                resetToDemoData();
              }
            }}
            className="text-slate-500 hover:text-slate-900 dark:text-neutral-400 dark:hover:text-white flex items-center gap-1 text-[11px] font-medium transition cursor-pointer whitespace-nowrap shrink-0"
            title="Reset to demo data"
          >
            <RotateCcw className="w-3 h-3" />
            <span>Reset Data</span>
          </button>
        </div>
      </div>

      {/* Main Header bar */}
      <div className="max-w-7xl mx-auto px-4 sm:px-5 py-3 flex flex-wrap xl:flex-nowrap items-center justify-between gap-2">
        {/* Brand with Official Nirvana Logo */}
        <div className="flex items-center gap-2 min-w-0 shrink-0">
          <div className="h-9 px-2 py-1 rounded-xl bg-white border border-slate-200 dark:border-[#c59b27]/50 flex items-center justify-center shadow-2xs shrink-0">
            <img
              src="/assets/aistudio/Logo_ab96a892.png"
              alt="NOW Nirvana Over The World Logo"
              className="h-6 w-auto object-contain"
            />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-sm sm:text-base font-black text-slate-900 dark:text-white tracking-tight whitespace-nowrap">
                Nirvana Over The World
              </h1>
              <span className="hidden 2xl:inline-flex bg-amber-50 dark:bg-[#c59b27]/20 text-[#8c6910] dark:text-[#dfb746] text-[10px] font-bold px-2 py-0.5 rounded-full border border-amber-200 dark:border-[#c59b27]/40 shrink-0">
                Contracting &amp; Sourcing
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-neutral-400 hidden 2xl:block truncate max-w-[260px]">
              Part of Nirvana Holding &bull; Worldwide Contracting &bull; 6-Stage Sourcing
            </p>
          </div>
        </div>

        {/* Global Search (Hotel Name, Contract ID, or Market Manager across all views) */}
        <div
          ref={searchContainerRef}
          className="relative w-full xl:w-auto xl:flex-1 min-w-[130px] max-w-[230px] 2xl:max-w-xs order-last xl:order-none"
        >
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[#a9801a] dark:text-[#dfb746] pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setIsSearchDropdownOpen(e.target.value.trim().length > 0);
            }}
            onFocus={() => {
              if (searchQuery.trim().length > 0) setIsSearchDropdownOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setIsSearchDropdownOpen(false);
              } else if (e.key === 'Enter' && searchQuery.trim().length > 0) {
                e.preventDefault();
                if (headerSearchResults.contracts.length > 0) {
                  setSelectedContractId(headerSearchResults.contracts[0].id);
                  setIsSearchDropdownOpen(false);
                } else if (headerSearchResults.hotels.length > 0 && canAccessHotels() && onNavigateToHotels) {
                  setSearchQuery(headerSearchResults.hotels[0].name);
                  onNavigateToHotels();
                  setIsSearchDropdownOpen(false);
                } else if (onNavigateToPipeline) {
                  onNavigateToPipeline();
                  setIsSearchDropdownOpen(false);
                }
              }
            }}
            aria-label="Search contracts by Hotel Name, Contract ID, or Market Manager"
            placeholder="Search by Hotel Name, Contract ID, or Market Manager..."
            className="w-full bg-slate-50 dark:bg-[#141416] border border-slate-200 dark:border-neutral-700 hover:border-[#c59b27]/70 rounded-xl pl-9 pr-8 py-1.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-neutral-400 focus:outline-none focus:ring-2 focus:ring-[#c59b27] focus:border-transparent transition"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setIsSearchDropdownOpen(false);
              }}
              aria-label="Clear global contract search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-900 dark:text-neutral-400 dark:hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}

          {isSearchDropdownOpen && searchQuery.trim().length > 0 && (
            <div className="absolute left-0 mt-1.5 w-full min-w-[360px] sm:min-w-[440px] max-w-[92vw] bg-white dark:bg-[#0f0f12] border border-slate-200 dark:border-[#c59b27]/50 rounded-xl shadow-2xl overflow-hidden z-50 text-slate-900 dark:text-white">
              <div className="px-3 py-2 bg-slate-50 dark:bg-black border-b border-slate-200 dark:border-neutral-800 flex items-center justify-between text-[11px]">
                <span className="font-bold text-[#8c6910] dark:text-[#dfb746]">
                  Matching Results ({headerSearchResults.totalCount})
                </span>
                <button
                  type="button"
                  onClick={() => setIsSearchDropdownOpen(false)}
                  className="text-slate-500 hover:text-slate-900 dark:text-neutral-400 dark:hover:text-white text-[10px] font-semibold cursor-pointer"
                >
                  Close
                </button>
              </div>
              {headerSearchResults.totalCount === 0 ? (
                <div className="px-3 py-4 text-center text-xs text-slate-500 dark:text-neutral-400">
                  No contracts or hotels found for "{searchQuery}"
                </div>
              ) : (
                <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-neutral-800/80">
                  {headerSearchResults.contracts.length > 0 && (
                    <div>
                      <div className="px-3 py-1.5 bg-slate-50/90 dark:bg-neutral-950 text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-neutral-400 flex items-center gap-1.5">
                        <FileText className="w-3 h-3 text-[#a9801a] dark:text-[#dfb746]" />
                        <span>Contracts &amp; Deals ({headerSearchResults.contracts.length})</span>
                      </div>
                      {headerSearchResults.contracts.map((contract) => (
                        <button
                          key={contract.id}
                          type="button"
                          onClick={() => {
                            setSelectedContractId(contract.id);
                            setIsSearchDropdownOpen(false);
                          }}
                          className="w-full text-left px-3 py-2.5 hover:bg-slate-50 dark:hover:bg-[#1a1814] transition flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <Building2 className="w-3.5 h-3.5 text-[#a9801a] dark:text-[#dfb746] shrink-0" />
                              <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                {contract.hotelName}
                              </span>
                              <span className="text-[10px] font-mono text-[#8c6910] dark:text-[#dfb746] bg-amber-50 dark:bg-[#c59b27]/15 border border-amber-200 dark:border-[#c59b27]/30 px-1.5 rounded shrink-0">
                                {contract.id}
                              </span>
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-neutral-400 mt-0.5 flex items-center gap-2 truncate">
                              <span className="inline-flex items-center gap-1">
                                <UserCheck className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                <span>MM: {contract.contractingOwner}</span>
                              </span>
                              <span>&bull;</span>
                              <span>
                                {contract.destinationCity}, {contract.destinationCountry}
                              </span>
                            </div>
                          </div>
                          <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded bg-slate-100 dark:bg-neutral-900 border border-slate-200 dark:border-neutral-700 text-slate-700 dark:text-neutral-300 shrink-0">
                            {contract.stage.replace(/_/g, ' ')}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {canAccessHotels() && headerSearchResults.hotels.length > 0 && (
                    <div>
                      <div className="px-3 py-1.5 bg-slate-50/90 dark:bg-neutral-950 text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-neutral-400 flex items-center gap-1.5">
                        <Building2 className="w-3 h-3 text-[#a9801a] dark:text-[#dfb746]" />
                        <span>Contracted Hotels ({headerSearchResults.hotels.length})</span>
                      </div>
                      {headerSearchResults.hotels.map((hotel) => (
                        <button
                          key={hotel.id}
                          type="button"
                          onClick={() => {
                            setSelectedContractId(null);
                            setSearchQuery(hotel.name);
                            onNavigateToHotels?.();
                            setIsSearchDropdownOpen(false);
                          }}
                          className="w-full text-left px-3 py-2.5 hover:bg-slate-50 dark:hover:bg-[#1a1814] transition flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <Building2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                              <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                {hotel.name}
                              </span>
                              {hotel.hotelCode && (
                                <span className="text-[10px] font-mono text-slate-600 dark:text-neutral-300 bg-slate-100 dark:bg-neutral-800 border border-slate-200 dark:border-neutral-700 px-1.5 rounded shrink-0">
                                  {hotel.hotelCode}
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-neutral-400 mt-0.5 truncate">
                              {hotel.city}, {hotel.country}
                              {hotel.managedBy ? ` • MM: ${hotel.managedBy}` : ''}
                            </div>
                          </div>
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded shrink-0 ${
                              hotel.portfolioStatus === 'Active'
                                ? 'bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800'
                                : hotel.portfolioStatus === 'Under Loading'
                                ? 'bg-amber-50 dark:bg-amber-950 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800'
                                : 'bg-slate-100 dark:bg-neutral-900 text-slate-600 dark:text-neutral-400 border border-slate-200 dark:border-neutral-700'
                            }`}
                          >
                            {hotel.portfolioStatus}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Quick action buttons & Executive Desks */}
        <div className="flex flex-wrap xl:flex-nowrap items-center gap-1.5 shrink-0">
          {/* Dedicated Theme Switcher (Dark Obsidian <-> Sleek Light) */}
          <button
            type="button"
            data-testid="theme-switcher-btn"
            onClick={toggleTheme}
            aria-label={getThemeToggleAriaLabel(theme)}
            aria-pressed={isDark}
            title={getThemeToggleAriaLabel(theme)}
            className="flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 dark:bg-[#141416] dark:hover:bg-[#1e1e24] border border-slate-200 dark:border-[#c59b27]/45 text-slate-800 dark:text-[#dfb746] hover:text-slate-950 dark:hover:text-white px-2.5 py-1.5 rounded-xl text-xs font-bold shadow-2xs transition cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c59b27]"
          >
            {isDark ? (
              <Moon className="w-3.5 h-3.5 text-[#dfb746] shrink-0" aria-hidden="true" />
            ) : (
              <Sun className="w-3.5 h-3.5 text-[#a9801a] shrink-0" aria-hidden="true" />
            )}
            <span>{getThemeDisplayLabel(theme)}</span>
          </button>

          {/* Unified Staff Chat, Private Groups & Quick Notes */}
          <button
            type="button"
            onClick={() => {
              setDrawerView('chat');
              setIsChatOpen(true);
            }}
            className="flex items-center gap-1.5 bg-slate-50 hover:bg-slate-100 dark:bg-[#141416] dark:hover:bg-[#1e1e24] border border-[#c59b27]/50 dark:border-[#c59b27]/60 text-[#8c6910] dark:text-[#dfb746] hover:text-slate-950 dark:hover:text-white px-2.5 py-1.5 rounded-xl text-xs font-bold shadow-2xs transition cursor-pointer whitespace-nowrap shrink-0"
            title="Open Unified Staff Chat, Private Groups & Quick Notes"
          >
            <MessageSquare className="w-3.5 h-3.5 text-[#a9801a] dark:text-[#dfb746] shrink-0" />
            <span className="hidden sm:inline">Chat &amp; Notes</span>
            {totalUnreadCount + quickNotesActiveCount > 0 ? (
              <span className="text-[10px] bg-[#c59b27] text-black px-1.5 py-0.2 rounded-full font-black">
                {totalUnreadCount + quickNotesActiveCount}
              </span>
            ) : (
              <span className="text-[10px] bg-emerald-50 dark:bg-emerald-950/80 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-700/60 px-1.5 py-0.2 rounded font-bold">
                Live
              </span>
            )}
          </button>

          {/* Local Vault & Documents Manager (Head of Contracting ONLY) */}
          {showLocalVaultButton && (
            <button
              type="button"
              data-testid="header-local-vault-btn"
              onClick={onOpenLocalVault}
              className="flex items-center gap-1.5 bg-emerald-50 hover:bg-emerald-100 dark:bg-[#141416] dark:hover:bg-[#1e1e24] border border-emerald-200 dark:border-emerald-700/60 text-emerald-800 dark:text-emerald-300 hover:text-emerald-950 dark:hover:text-white px-2.5 py-1.5 rounded-xl text-xs font-bold shadow-2xs transition cursor-pointer whitespace-nowrap shrink-0"
              title="Open Local Vault backups and document references (Head of Contracting Only)"
            >
              <HardDrive className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span className="hidden lg:inline">Local Vault</span>
            </button>
          )}

          {/* Change Password Trigger (All staff except shared sourcing) */}
          {canChangePassword() && onOpenChangePassword && (
            <button
              type="button"
              onClick={onOpenChangePassword}
              className="flex items-center gap-1 bg-slate-50 hover:bg-slate-100 dark:bg-[#141416] dark:hover:bg-[#1e1e24] border border-slate-200 dark:border-neutral-800 text-slate-700 dark:text-neutral-300 hover:text-slate-950 dark:hover:text-white px-2 py-1.5 rounded-xl text-xs font-semibold shadow-2xs transition cursor-pointer whitespace-nowrap shrink-0"
              title="Change your individual access password"
            >
              <Key className="w-3.5 h-3.5 text-[#a9801a] dark:text-[#dfb746] shrink-0" />
              <span className="hidden lg:inline">Password</span>
            </button>
          )}

          {onOpenStaffLogin && (
            <button
              type="button"
              onClick={onOpenStaffLogin}
              className="flex items-center gap-1.5 bg-slate-50 hover:bg-slate-100 dark:bg-[#141416] dark:hover:bg-[#1e1e24] border border-slate-200 dark:border-[#c59b27]/40 text-slate-800 dark:text-neutral-200 px-2.5 py-1.5 rounded-xl text-xs font-semibold shadow-2xs transition cursor-pointer whitespace-nowrap shrink-0"
              title="Staff Login & Role Switcher"
            >
              <StaffAvatar
                name={currentUser?.name}
                role={currentUser?.role}
                staffColorHex={currentUser?.staffColorHex}
                size="sm"
              />
              <span className="hidden md:inline font-bold text-slate-900 dark:text-white truncate max-w-[110px]">
                {currentUser?.name || 'Staff Login'}
              </span>
              <span className="text-[10px] bg-[#c59b27] text-black font-extrabold px-1.5 py-0.2 rounded-md hidden 2xl:inline">
                Login / Switch
              </span>
            </button>
          )}

          {canCreateContract() && (
            <button
              type="button"
              onClick={onOpenNewContract}
              className="flex items-center gap-1 bg-gradient-to-r from-[#a9801a] via-[#c59b27] to-[#dfb746] hover:brightness-110 text-black px-2.5 py-1.5 rounded-xl text-xs font-black shadow-sm dark:shadow-md transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5 shrink-0" />
              <span>New Contract / Promo</span>
            </button>
          )}
        </div>
      </div>

      {/* Role Perspective Filter Switcher (Hidden for individual MMs and non-supervisory sourcing team members) */}
      {currentUser?.role !== 'contracting' && !isSourcingTeamMemberOnly(currentUser) && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pb-2.5 flex items-center gap-2 overflow-x-auto text-xs">
          <span className="text-slate-500 dark:text-neutral-400 font-medium whitespace-nowrap text-[11px] flex items-center gap-1">
            <Users className="w-3.5 h-3.5 text-[#a9801a] dark:text-[#dfb746]" />
            Perspective:
          </span>
          <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-[#141416] p-1 rounded-xl border border-slate-200 dark:border-neutral-800">
            {roles.map((r) => {
              const isActive = activeRoleFilter === r.id;
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => setActiveRoleFilter(r.id)}
                  className={`px-2.5 py-1 rounded-lg font-bold transition text-[11px] whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'bg-[#c59b27] text-black shadow-2xs font-black'
                      : 'text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-neutral-800'
                  }`}
                >
                  {r.label}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </header>
  );
};
