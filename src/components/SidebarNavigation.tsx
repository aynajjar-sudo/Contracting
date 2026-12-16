import React, { useEffect, useMemo, useRef, useState } from 'react';
import { 
  Users2, 
  Layers, 
  Workflow, 
  ShieldAlert, 
  Building2, 
  BarChart3, 
  Search, 
  ChevronDown, 
  Bell, 
  CheckSquare, 
  Settings, 
  HelpCircle, 
  ChevronLeft, 
  ChevronRight,
  Sparkles,
  Plus,
  Shield,
  Activity,
  Globe,
  Radio,
  Key,
  Clock,
  Briefcase,
  ArrowRightLeft,
  AlertTriangle,
  MessageSquare,
  ClipboardList,
  FileMinus2,
  X,
  UserCheck,
  FileText,
  ArrowRight,
  HardDrive
} from 'lucide-react';
import { useCRM } from '../context/CRMContext.tsx';
import { useStaffChat } from '../context/StaffChatContext.tsx';
import { StaffAvatar } from './StaffAvatar.tsx';
import { filterContractsForUser } from '../utils/sourcingAccess.ts';
import { canViewTeamLeaveSummary, canViewLostHotelsReport, getVisibleLostHotelsForUser } from '../utils/rolePermissions.ts';
import { getVisibleTrackerRowsForUser } from '../utils/contractingTrackerUtils.ts';
import { getCurrentMonthKey } from '../utils/lostHotels.ts';
import { searchNavigationItems } from '../utils/globalNavigationSearch.ts';

type MainTab = 'staff_performance' | 'pipeline' | 'sourcing_hub' | 'hotels' | 'analytics';

interface SidebarNavigationProps {
  activeTab: MainTab;
  setActiveTab: (tab: MainTab) => void;
  onOpenNewContract: () => void;
  onOpenStaffLogin?: () => void;
  onOpenSupervisionPool?: () => void;
  onOpenChangePassword?: () => void;
  onOpenAttendance?: () => void;
  onOpenMMTracker?: () => void;
  onOpenShifting?: () => void;
  onOpenBookingIssues?: () => void;
  onOpenPenalty?: () => void;
  onOpenLiveContracts?: () => void;
  onOpenTeamLeaveSummary?: () => void;
  onOpenLostHotelsReport?: () => void;
  onOpenLocalVault?: () => void;
  collapsed?: boolean;
  onToggleCollapse?: () => void;
}

export const SidebarNavigation: React.FC<SidebarNavigationProps> = ({
  activeTab,
  setActiveTab,
  onOpenNewContract,
  onOpenStaffLogin,
  onOpenSupervisionPool,
  onOpenChangePassword,
  onOpenAttendance,
  onOpenMMTracker,
  onOpenShifting,
  onOpenBookingIssues,
  onOpenPenalty,
  onOpenLiveContracts,
  onOpenTeamLeaveSummary,
  onOpenLostHotelsReport,
  onOpenLocalVault,
  collapsed = false,
  onToggleCollapse
}) => {
  const { 
    contracts, 
    contractingTrackerRows,
    hotels,
    lostHotels,
    searchQuery, 
    setSearchQuery, 
    setSelectedContractId,
    currentUser,
    canCreateContract,
    canAccessSupervisionPool,
    canAccessMinusPoints,
    canAccessShifting,
    canAccessBookingIssues,
    canAccessLiveContracts,
    canChangePassword,
    canAccessAnalytics,
    canAccessMMTracker,
    canAccessHotels,
    canAccessLocalVault,
  } = useCRM();
  const { setIsChatOpen, setDrawerView, totalUnreadCount, quickNotesActiveCount } = useStaffChat();
  const showLocalVaultButton = Boolean(onOpenLocalVault && canAccessLocalVault());

  const [isSearchDropdownOpen, setIsSearchDropdownOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const searchContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (searchContainerRef.current && !searchContainerRef.current.contains(e.target as Node)) {
        setIsSearchDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  useEffect(() => {
    const handleGlobalKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (collapsed && onToggleCollapse) {
          onToggleCollapse();
          window.setTimeout(() => {
            searchInputRef.current?.focus();
            searchInputRef.current?.select();
          }, 80);
        } else {
          searchInputRef.current?.focus();
          searchInputRef.current?.select();
        }
        if (searchQuery.trim().length > 0) {
          setIsSearchDropdownOpen(true);
        }
      }
    };
    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [collapsed, onToggleCollapse, searchQuery]);

  const searchResults = useMemo(
    () =>
      searchNavigationItems(searchQuery, {
        contracts,
        hotels,
        currentUser,
        maxContracts: 6,
        maxHotels: 5,
      }),
    [searchQuery, contracts, hotels, currentUser]
  );

  const visibleLostHotels = getVisibleLostHotelsForUser(lostHotels, currentUser);
  const currentMonthLostCount = visibleLostHotels.filter((r) => r.monthKey === getCurrentMonthKey()).length;
  const visibleTrackerCount = getVisibleTrackerRowsForUser(contractingTrackerRows, currentUser).length;
  const isMM = currentUser?.role === 'contracting';
  const visibleContracts = filterContractsForUser(contracts, currentUser);

  const inSourcingCount = visibleContracts.filter(
    (c) => c.stage === 'assigned_to_sourcing' || c.stage === 'sourcing_data_entry' || c.stage === 'assigned_to_qc'
  ).length;

  const navItems: {
    id: MainTab;
    label: string;
    icon: React.ReactNode;
    badge?: string | number;
    badgeColor?: string;
  }[] = [
    {
      id: 'staff_performance',
      label: isMM ? 'My Dashboard' : 'Dashboard',
      icon: <Users2 className="w-4 h-4" />,
    },
    {
      id: 'pipeline',
      label: isMM ? 'My Pipeline' : 'Pipeline & Lifecycle',
      icon: <Layers className="w-4 h-4" />,
      badge: visibleContracts.length,
      badgeColor: 'bg-[#c59b27]/20 text-[#dfb746] border border-[#c59b27]/30 font-bold',
    },
    ...(!isMM
      ? [
          {
            id: 'sourcing_hub' as MainTab,
            label: 'Two-Level Sourcing Hub',
            icon: <Workflow className="w-4 h-4" />,
            badge: inSourcingCount > 0 ? inSourcingCount : undefined,
            badgeColor: 'bg-black text-[#dfb746] border border-[#c59b27]/40 font-bold',
          },
        ]
      : []),
    ...(canAccessHotels()
      ? [
          {
            id: 'hotels' as MainTab,
            label: 'Hotels & Properties',
            icon: <Building2 className="w-4 h-4" />,
          },
        ]
      : []),
    ...(canAccessAnalytics()
      ? [
          {
            id: 'analytics' as MainTab,
            label: 'SLA & Analytics',
            icon: <BarChart3 className="w-4 h-4" />,
          },
        ]
      : []),
  ];

  return (
    <aside 
      className={`${
        collapsed ? 'w-18' : 'w-64'
      } bg-white dark:bg-[#0c0c0e] border-r border-neutral-200 dark:border-neutral-800 flex flex-col justify-between transition-all duration-300 shrink-0 select-none z-40 min-h-screen`}
    >
      {/* Top Part: Brand Logo & User Profile & Search & Navigation */}
      <div className="p-3.5 space-y-3.5">
        {/* Brand Banner with Official Nirvana Over The World Logo */}
        <div className="flex items-center gap-2.5 p-2 rounded-2xl bg-slate-100 dark:bg-gradient-to-r dark:from-black dark:via-[#14120e] dark:to-black border border-slate-200 dark:border-[#c59b27]/40 shadow-xs dark:shadow-md">
          <div className="bg-white p-1 rounded-xl shadow-2xs border border-slate-200/70 dark:border-transparent shrink-0 flex items-center justify-center">
            <img 
              src="/assets/aistudio/Logo_ab96a892.png" 
              alt="NOW - Nirvana Over The World" 
              className="h-7 w-auto object-contain"
            />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <div className="text-[11px] font-black tracking-tight text-[#8c6910] dark:text-[#dfb746] uppercase truncate leading-tight">
                Nirvana Over The World
              </div>
              <div className="text-[9px] font-semibold text-slate-500 dark:text-neutral-400 truncate">
                Part of Nirvana Holding
              </div>
            </div>
          )}
        </div>

        {/* User Account Bar (Interactive Staff Switcher) */}
        <div className="rounded-xl bg-neutral-50 dark:bg-[#141416] border border-neutral-200/80 dark:border-neutral-800 p-2 space-y-2">
          <div 
            onClick={onOpenStaffLogin}
            className="flex items-center justify-between transition cursor-pointer group"
            title="Click to switch staff account or log in"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <StaffAvatar
                name={currentUser?.name}
                role={currentUser?.role}
                staffColorHex={currentUser?.staffColorHex}
                size="md"
                showOnlineDot
              />
              {!collapsed && (
                <div className="min-w-0">
                  <div className="flex items-center gap-1">
                    <h4 className="text-xs font-bold text-neutral-900 dark:text-white truncate">
                      {currentUser?.name || 'Staff Login'}
                    </h4>
                    <span className="text-[8px] bg-[#c59b27]/20 text-[#dfb746] border border-[#c59b27]/40 font-extrabold px-1 rounded">
                      Switch
                    </span>
                  </div>
                  <p className="text-[10px] text-neutral-500 dark:text-neutral-400 truncate">
                    {currentUser?.title || 'Team Member'}
                  </p>
                </div>
              )}
            </div>
            {!collapsed && onToggleCollapse && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleCollapse();
                }}
                className="p-1 rounded-lg hover:bg-neutral-200 dark:hover:bg-neutral-800 text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 transition"
                title="Collapse navigation"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Quick Staff Tools: Attendance & Change Password (RBAC) */}
          {!collapsed && (
            <div className="flex items-center gap-1.5 pt-1.5 border-t border-neutral-200/60 dark:border-neutral-800 text-[10px]">
              {onOpenAttendance && (
                <button
                  type="button"
                  onClick={onOpenAttendance}
                  className="flex-1 py-1 px-1.5 rounded-md bg-neutral-100 hover:bg-neutral-200 dark:bg-black dark:hover:bg-[#1a1a1d] text-neutral-700 dark:text-neutral-200 border border-transparent dark:border-neutral-800 font-semibold flex items-center justify-center gap-1 transition"
                  title="View duty roster and attendance records"
                >
                  <Clock className="w-3 h-3 text-[#c59b27]" />
                  <span>Duty &amp; Attendance</span>
                </button>
              )}
              {canChangePassword() && onOpenChangePassword && (
                <button
                  type="button"
                  onClick={onOpenChangePassword}
                  className="py-1 px-1.5 rounded-md bg-neutral-100 hover:bg-neutral-200 dark:bg-black dark:hover:bg-[#1a1a1d] text-neutral-700 dark:text-neutral-200 border border-transparent dark:border-neutral-800 font-semibold flex items-center justify-center gap-1 transition"
                  title="Change your access password"
                >
                  <Key className="w-3 h-3 text-[#dfb746]" />
                  <span>Password</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Quick Search Input */}
        {!collapsed ? (
          <div ref={searchContainerRef} className="relative">
            <Search className="w-3.5 h-3.5 text-neutral-400 absolute left-2.5 top-2.5 pointer-events-none" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => {
                const val = e.target.value;
                setSearchQuery(val);
                setIsSearchDropdownOpen(val.trim().length > 0);
              }}
              onFocus={() => {
                if (searchQuery.trim().length > 0) setIsSearchDropdownOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setIsSearchDropdownOpen(false);
                  searchInputRef.current?.blur();
                } else if (e.key === 'Enter' && searchQuery.trim().length > 0) {
                  e.preventDefault();
                  if (searchResults.contracts.length > 0) {
                    setSelectedContractId(searchResults.contracts[0].id);
                    setIsSearchDropdownOpen(false);
                  } else if (searchResults.hotels.length > 0 && canAccessHotels()) {
                    setSearchQuery(searchResults.hotels[0].name);
                    setActiveTab('hotels');
                    setIsSearchDropdownOpen(false);
                  } else {
                    setActiveTab('pipeline');
                    setIsSearchDropdownOpen(false);
                  }
                }
              }}
              aria-label="Search deals, hotels"
              placeholder="Search deals, hotels..."
              className="w-full bg-neutral-50 dark:bg-black border border-neutral-200 dark:border-neutral-700 rounded-xl pl-8 pr-12 py-1.5 text-xs text-neutral-800 dark:text-neutral-100 placeholder-neutral-400 focus:outline-hidden focus:ring-1 focus:ring-[#c59b27] focus:border-[#c59b27] shadow-2xs"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setIsSearchDropdownOpen(false);
                  searchInputRef.current?.focus();
                }}
                aria-label="Clear sidebar search"
                className="absolute right-2 top-1.5 p-0.5 rounded text-neutral-400 hover:text-neutral-800 dark:hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : (
              <button
                type="button"
                onClick={() => searchInputRef.current?.focus()}
                title="Focus search (⌘K)"
                className="absolute right-2 top-1.5 text-[9px] font-mono text-neutral-400 hover:text-neutral-700 dark:hover:text-neutral-200 border border-neutral-300 dark:border-neutral-700 rounded px-1 py-0.2 cursor-pointer"
              >
                ⌘K
              </button>
            )}

            {isSearchDropdownOpen && searchQuery.trim().length > 0 && (
              <div
                role="region"
                aria-label="Navigation search results"
                className="absolute left-0 top-full mt-1.5 w-80 sm:w-96 max-w-[90vw] bg-white dark:bg-[#0f0f12] text-slate-900 dark:text-white border border-slate-200 dark:border-[#c59b27]/50 rounded-2xl shadow-2xl overflow-hidden z-50"
              >
                <div className="px-3 py-2 bg-slate-50 dark:bg-black border-b border-slate-200 dark:border-neutral-800 flex items-center justify-between text-[11px]">
                  <span className="font-bold text-[#8c6910] dark:text-[#dfb746]">
                    Search Results ({searchResults.totalCount})
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsSearchDropdownOpen(false)}
                    className="text-slate-500 hover:text-slate-900 dark:text-neutral-400 dark:hover:text-white text-[10px] font-semibold cursor-pointer"
                  >
                    Close
                  </button>
                </div>

                {searchResults.totalCount === 0 ? (
                  <div className="px-3 py-4 text-center text-xs text-neutral-400">
                    No deals or hotels found for "{searchQuery}"
                  </div>
                ) : (
                  <div className="max-h-80 overflow-y-auto divide-y divide-neutral-800/80">
                    {searchResults.contracts.length > 0 && (
                      <div>
                        <div className="px-3 py-1.5 bg-neutral-950/90 text-[10px] font-extrabold uppercase tracking-wider text-neutral-400 flex items-center gap-1.5">
                          <FileText className="w-3 h-3 text-[#dfb746]" />
                          <span>Deals &amp; Contracts ({searchResults.contracts.length})</span>
                        </div>
                        {searchResults.contracts.map((contract) => (
                          <button
                            key={contract.id}
                            type="button"
                            onClick={() => {
                              setSelectedContractId(contract.id);
                              setIsSearchDropdownOpen(false);
                            }}
                            className="w-full text-left px-3 py-2 hover:bg-[#1a1814] transition flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-bold text-white truncate">
                                  {contract.hotelName}
                                </span>
                                <span className="text-[10px] font-mono text-[#dfb746] bg-[#c59b27]/15 border border-[#c59b27]/30 px-1.5 rounded shrink-0">
                                  {contract.id}
                                </span>
                              </div>
                              <div className="text-[10px] text-neutral-400 mt-0.5 flex items-center gap-1.5 truncate">
                                <UserCheck className="w-3 h-3 text-emerald-400 shrink-0" />
                                <span className="truncate">MM: {contract.contractingOwner}</span>
                                <span>&bull;</span>
                                <span className="truncate">{contract.destinationCity}, {contract.destinationCountry}</span>
                              </div>
                            </div>
                            <span className="text-[9px] font-bold uppercase px-1.5 py-0.5 rounded bg-neutral-900 border border-neutral-700 text-neutral-300 shrink-0">
                              {contract.stage.replace(/_/g, ' ')}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

                    {canAccessHotels() && searchResults.hotels.length > 0 && (
                      <div>
                        <div className="px-3 py-1.5 bg-neutral-950/90 text-[10px] font-extrabold uppercase tracking-wider text-neutral-400 flex items-center gap-1.5">
                          <Building2 className="w-3 h-3 text-[#dfb746]" />
                          <span>Contracted Hotels ({searchResults.hotels.length})</span>
                        </div>
                        {searchResults.hotels.map((hotel) => (
                          <button
                            key={hotel.id}
                            type="button"
                            onClick={() => {
                              setSelectedContractId(null);
                              setSearchQuery(hotel.name);
                              setActiveTab('hotels');
                              setIsSearchDropdownOpen(false);
                            }}
                            className="w-full text-left px-3 py-2 hover:bg-[#1a1814] transition flex items-center justify-between gap-2 cursor-pointer"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5">
                                <span className="text-xs font-bold text-white truncate">
                                  {hotel.name}
                                </span>
                                {hotel.hotelCode && (
                                  <span className="text-[10px] font-mono text-neutral-300 bg-neutral-800 border border-neutral-700 px-1.5 rounded shrink-0">
                                    {hotel.hotelCode}
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-neutral-400 mt-0.5 truncate">
                                {hotel.city}, {hotel.country}
                                {hotel.managedBy ? ` • MM: ${hotel.managedBy}` : ''}
                              </div>
                            </div>
                            <span
                              className={`text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                                hotel.portfolioStatus === 'Active'
                                  ? 'bg-emerald-950 text-emerald-300 border border-emerald-800'
                                  : hotel.portfolioStatus === 'Under Loading'
                                  ? 'bg-amber-950 text-amber-300 border border-amber-800'
                                  : 'bg-neutral-900 text-neutral-400 border border-neutral-700'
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

                <div className="px-3 py-2 bg-black/95 border-t border-neutral-800 flex items-center justify-between gap-2 text-[10px]">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedContractId(null);
                      setActiveTab('pipeline');
                      setIsSearchDropdownOpen(false);
                    }}
                    className="inline-flex items-center gap-1 font-bold text-[#dfb746] hover:underline cursor-pointer"
                  >
                    <span>Filter in Pipeline</span>
                    <ArrowRight className="w-3 h-3" />
                  </button>
                  {canAccessHotels() && (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedContractId(null);
                        setActiveTab('hotels');
                        setIsSearchDropdownOpen(false);
                      }}
                      className="inline-flex items-center gap-1 font-bold text-neutral-300 hover:text-white hover:underline cursor-pointer"
                    >
                      <span>Filter in Hotels</span>
                      <ArrowRight className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        ) : (
          onToggleCollapse && (
            <button
              type="button"
              onClick={() => {
                onToggleCollapse();
                window.setTimeout(() => {
                  searchInputRef.current?.focus();
                }, 80);
              }}
              className="w-full flex items-center justify-center p-2 rounded-xl bg-neutral-100 dark:bg-neutral-900 text-neutral-500 hover:text-[#dfb746] border border-neutral-200 dark:border-neutral-800 transition cursor-pointer"
              title="Search deals & hotels (⌘K)"
              aria-label="Search deals and hotels"
            >
              <Search className="w-4 h-4" />
            </button>
          )
        )}

        {/* Primary Action Button (Amer, Market Managers & Weekend QC only) */}
        {canCreateContract() && (
          <button
            onClick={onOpenNewContract}
            className={`w-full bg-gradient-to-r from-[#a9801a] via-[#c59b27] to-[#dfb746] hover:brightness-110 text-black font-black rounded-xl shadow-sm transition flex items-center justify-center text-xs active:scale-98 ${
              collapsed ? 'p-2.5' : 'py-2 px-3 gap-2'
            }`}
            title="Send Contract / Promotion to Sourcing"
          >
            <Sparkles className="w-4 h-4 shrink-0" />
            {!collapsed && <span>+ New Contract / Promo</span>}
          </button>
        )}

        {/* Section: MAIN MENU */}
        <div className="space-y-1">
          {!collapsed && (
            <div className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider text-neutral-400">
              Main Menu
            </div>
          )}

          <nav className="space-y-1">
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center justify-between rounded-xl px-2.5 py-2 text-xs font-bold transition cursor-pointer ${
                    isActive
                      ? 'bg-amber-50 dark:bg-black text-[#8c6910] dark:text-[#dfb746] border border-[#c59b27]/45 shadow-2xs'
                      : 'text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-neutral-800/60'
                  }`}
                  title={item.label}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className={isActive ? 'text-[#a9801a] dark:text-[#dfb746]' : 'text-slate-400 dark:text-neutral-400'}>
                      {item.icon}
                    </span>
                    {!collapsed && <span className="truncate">{item.label}</span>}
                  </div>

                  {!collapsed && item.badge && (
                    <span className={`text-[10px] font-bold px-1.5 py-0.2 rounded-full ${item.badgeColor || 'bg-slate-100 text-slate-600 dark:bg-black dark:text-neutral-300'}`}>
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Section: EXECUTIVE REPORTS & TRACKERS (Moved to Navigation Bar) */}
        {!collapsed ? (
          <div className="space-y-1.5 pt-2 border-t border-neutral-100 dark:border-neutral-800">
            <div className="px-2 text-[10px] font-bold uppercase tracking-wider text-neutral-400 flex items-center justify-between">
              <span>Executive Reports & Desks</span>
              <span className="w-1.5 h-1.5 rounded-full bg-[#c59b27]" />
            </div>

            <div className="space-y-1 text-xs">
              {/* Unified Staff Chat, Private Groups & Quick Notes */}
              <button
                type="button"
                onClick={() => {
                  setDrawerView('chat');
                  setIsChatOpen(true);
                }}
                className="w-full flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-bold transition text-neutral-700 dark:text-neutral-300 hover:text-black dark:hover:text-white hover:bg-[#c59b27]/15 border border-transparent hover:border-[#c59b27]/40 cursor-pointer"
                title="Unified Staff Chat, Private Groups & Quick Notes"
              >
                <div className="flex items-center gap-2.5 truncate">
                  <MessageSquare className="w-4 h-4 text-[#dfb746] shrink-0" />
                  <span className="truncate">Chat &amp; Quick Notes</span>
                </div>
                {totalUnreadCount + quickNotesActiveCount > 0 ? (
                  <span className="text-[9px] bg-[#c59b27] text-black font-black px-1.5 py-0.2 rounded-full shrink-0">
                    {totalUnreadCount + quickNotesActiveCount}
                  </span>
                ) : (
                  <span className="text-[9px] bg-emerald-950 text-emerald-300 border border-emerald-800 font-bold px-1.5 py-0.2 rounded shrink-0">
                    Live
                  </span>
                )}
              </button>

              {/* MM Tracker Report (Hidden from non-supervisory sourcing team members) */}
              {canAccessMMTracker() && onOpenMMTracker && (
                <button
                  type="button"
                  onClick={onOpenMMTracker}
                  className="w-full flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-bold transition text-neutral-700 dark:text-neutral-300 hover:text-black dark:hover:text-white hover:bg-[#c59b27]/15 border border-transparent hover:border-[#c59b27]/40 cursor-pointer"
                  title={`MM Contracting Tracker Report (${visibleTrackerCount} Deals)`}
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <Briefcase className="w-4 h-4 text-[#dfb746] shrink-0" />
                    <span className="truncate">MM Tracker Report</span>
                  </div>
                  <span
                    data-testid="sidebar-mm-tracker-count"
                    className="text-[9px] bg-[#c59b27]/25 text-[#dfb746] border border-[#c59b27]/40 font-black px-1.5 py-0.2 rounded shrink-0 tabular-nums"
                  >
                    {visibleTrackerCount}
                  </span>
                </button>
              )}

              {/* Duty & Attendance Shifts */}
              {onOpenAttendance && (
                <button
                  type="button"
                  onClick={onOpenAttendance}
                  className="w-full flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-bold transition text-neutral-700 dark:text-neutral-300 hover:text-black dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800/60 cursor-pointer"
                  title="Duty Shifts Roster, Group Assignments & Remaining Hours"
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <Clock className="w-4 h-4 text-[#dfb746] shrink-0" />
                    <span className="truncate">Duty & Attendance</span>
                  </div>
                  <span className="text-[9px] bg-emerald-950 text-emerald-300 border border-emerald-800 font-bold px-1.5 py-0.2 rounded shrink-0">
                    Roster
                  </span>
                </button>
              )}

              {/* Team Leave Summary Report (Head of Contracting Only) */}
              {canViewTeamLeaveSummary(currentUser) && onOpenTeamLeaveSummary && (
                <button
                  type="button"
                  onClick={onOpenTeamLeaveSummary}
                  className="w-full flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-bold transition text-neutral-700 dark:text-neutral-300 hover:text-black dark:hover:text-white hover:bg-[#c59b27]/15 border border-transparent hover:border-[#c59b27]/40 cursor-pointer"
                  title="Comprehensive Team Leave Summary Report (Head of Contracting Only)"
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <ClipboardList className="w-4 h-4 text-[#dfb746] shrink-0" />
                    <span className="truncate">Team Leave Summary</span>
                  </div>
                  <span className="text-[9px] bg-[#c59b27]/25 text-[#dfb746] border border-[#c59b27]/40 font-black px-1.5 py-0.2 rounded shrink-0">
                    Head
                  </span>
                </button>
              )}

              {/* Monthly Lost Hotels Report */}
              {canViewLostHotelsReport(currentUser) && onOpenLostHotelsReport && (
                <button
                  type="button"
                  onClick={onOpenLostHotelsReport}
                  className="w-full flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-bold transition text-neutral-700 dark:text-neutral-300 hover:text-black dark:hover:text-white hover:bg-rose-500/10 border border-transparent hover:border-rose-500/40 cursor-pointer"
                  title="Monthly Report of Hotels Removed from Contracted Properties"
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <FileMinus2 className="w-4 h-4 text-rose-500 shrink-0" />
                    <span className="truncate">Lost Hotels Report</span>
                  </div>
                  <span
                    className="text-[9px] bg-rose-950/80 text-rose-300 border border-rose-800/80 font-black px-1.5 py-0.2 rounded shrink-0 tabular-nums"
                    title={`${currentMonthLostCount} this month · ${visibleLostHotels.length} total in lost list`}
                  >
                    {visibleLostHotels.length}
                  </span>
                </button>
              )}

              {/* MM Shifting Report (Amer & MMs only) */}
              {canAccessShifting() && onOpenShifting && (
                <button
                  type="button"
                  onClick={onOpenShifting}
                  className="w-full flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-bold transition text-neutral-700 dark:text-neutral-300 hover:text-black dark:hover:text-white hover:bg-[#c59b27]/15 border border-transparent hover:border-[#c59b27]/40 cursor-pointer"
                  title="MM Dispatch: Shifting Report"
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <ArrowRightLeft className="w-4 h-4 text-[#dfb746] shrink-0" />
                    <span className="truncate">MM Shifting Report</span>
                  </div>
                  <span className="text-[9px] bg-[#c59b27]/20 text-[#dfb746] font-bold px-1.5 py-0.2 rounded shrink-0">
                    Dispatch
                  </span>
                </button>
              )}

              {/* Booking Issues Report (Amer & MMs only) */}
              {canAccessBookingIssues() && onOpenBookingIssues && (
                <button
                  type="button"
                  onClick={onOpenBookingIssues}
                  className="w-full flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-bold transition text-neutral-700 dark:text-neutral-300 hover:text-black dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-neutral-800/60 cursor-pointer"
                  title="Booking Issues & Discrepancies Report"
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <AlertTriangle className="w-4 h-4 text-[#dfb746] shrink-0" />
                    <span className="truncate">Booking Issues Report</span>
                  </div>
                </button>
              )}

              {/* Live Contracts & Promotions Tape (Head of Contracting & Leadership) */}
              {canAccessLiveContracts() && onOpenLiveContracts && (
                <button
                  type="button"
                  onClick={onOpenLiveContracts}
                  className="w-full flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-bold transition text-neutral-700 dark:text-neutral-300 hover:text-black dark:hover:text-white hover:bg-[#c59b27]/15 border border-transparent hover:border-[#c59b27]/40 cursor-pointer"
                  title="Live Contracts & Promotions: Active Bookable Inventory"
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <Radio className="w-4 h-4 text-[#dfb746] shrink-0 animate-pulse" />
                    <span className="truncate">Live Contracts & Promos</span>
                  </div>
                  <span className="text-[9px] bg-[#c59b27] text-black font-extrabold px-1.5 py-0.2 rounded shrink-0">
                    LIVE
                  </span>
                </button>
              )}

              {/* Supervision Pool (Amer, Yousef, Karim only) */}
              {canAccessSupervisionPool() && onOpenSupervisionPool && (
                <button
                  type="button"
                  onClick={onOpenSupervisionPool}
                  className="w-full flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-bold transition text-neutral-700 dark:text-neutral-300 hover:text-black dark:hover:text-white hover:bg-[#c59b27]/15 border border-transparent hover:border-[#c59b27]/40 cursor-pointer"
                  title="Direct Supervision Pool: Sourcing team management"
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <Shield className="w-4 h-4 text-[#dfb746] shrink-0" />
                    <span className="truncate">Supervision Pool</span>
                  </div>
                  <span className="text-[9px] bg-[#c59b27]/20 text-[#dfb746] border border-[#c59b27]/30 font-bold px-1.5 py-0.2 rounded shrink-0">
                    1-10 Scale
                  </span>
                </button>
              )}

              {/* Minus Points Action Button (Amer, Yousef, Karim only) */}
              {canAccessMinusPoints() && onOpenPenalty && (
                <button
                  type="button"
                  onClick={onOpenPenalty}
                  className="w-full flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-bold transition bg-rose-50 hover:bg-rose-100 dark:bg-black dark:hover:bg-neutral-900 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-900/50 cursor-pointer"
                  title="Assign Mistake Minus Points (-1 to -30)"
                >
                  <div className="flex items-center gap-2 truncate">
                    <ShieldAlert className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
                    <span>Minus Points</span>
                  </div>
                  <span className="text-[9px] bg-rose-100 dark:bg-rose-950 text-rose-700 dark:text-rose-300 px-1.5 py-0.2 rounded font-extrabold">
                    -1 to -30
                  </span>
                </button>
              )}

              {/* Local Vault & Documents (Head of Contracting ONLY) */}
              {showLocalVaultButton && (
                <button
                  type="button"
                  data-testid="sidebar-local-vault-btn"
                  onClick={onOpenLocalVault}
                  className="w-full flex items-center justify-between rounded-xl px-2.5 py-1.5 text-xs font-bold transition text-slate-700 dark:text-neutral-300 hover:text-slate-950 dark:hover:text-white hover:bg-emerald-50 dark:hover:bg-emerald-500/10 border border-transparent hover:border-emerald-300 dark:hover:border-emerald-600/40 cursor-pointer"
                  title="Open Local Vault backups and document storage (Head of Contracting Only)"
                >
                  <div className="flex items-center gap-2.5 truncate">
                    <HardDrive className="w-4 h-4 text-emerald-600 dark:text-emerald-500 shrink-0" />
                    <span className="truncate">Local Vault</span>
                  </div>
                  <span className="text-[9px] bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 font-bold px-1.5 py-0.2 rounded shrink-0">
                    Head
                  </span>
                </button>
              )}
            </div>
          </div>
        ) : (
          /* Collapsed Icons for Quick Navigation */
          <div className="pt-2 border-t border-neutral-100 dark:border-neutral-800 space-y-1">
            <button
              type="button"
              onClick={() => {
                setDrawerView('chat');
                setIsChatOpen(true);
              }}
              className="w-full flex items-center justify-center p-2 rounded-xl text-neutral-400 hover:text-white hover:bg-neutral-800 relative"
              title="Staff Chat & Quick Notes"
            >
              <MessageSquare className="w-4 h-4 text-[#dfb746]" />
              {totalUnreadCount + quickNotesActiveCount > 0 && (
                <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-[#c59b27]" />
              )}
            </button>
            {canAccessMMTracker() && onOpenMMTracker && (
              <button
                type="button"
                onClick={onOpenMMTracker}
                className="w-full flex items-center justify-center p-2 rounded-xl text-neutral-400 hover:text-white hover:bg-neutral-800"
                title="MM Tracker Report"
              >
                <Briefcase className="w-4 h-4 text-[#dfb746]" />
              </button>
            )}
            {onOpenAttendance && (
              <button
                type="button"
                onClick={onOpenAttendance}
                className="w-full flex items-center justify-center p-2 rounded-xl text-neutral-400 hover:text-white hover:bg-neutral-800"
                title="Duty & Attendance"
              >
                <Clock className="w-4 h-4 text-[#dfb746]" />
              </button>
            )}
            {canViewTeamLeaveSummary(currentUser) && onOpenTeamLeaveSummary && (
              <button
                type="button"
                onClick={onOpenTeamLeaveSummary}
                className="w-full flex items-center justify-center p-2 rounded-xl text-neutral-400 hover:text-white hover:bg-[#c59b27]/20"
                title="Team Leave Summary Report"
              >
                <ClipboardList className="w-4 h-4 text-[#dfb746]" />
              </button>
            )}
            {canViewLostHotelsReport(currentUser) && onOpenLostHotelsReport && (
              <button
                type="button"
                onClick={onOpenLostHotelsReport}
                className="w-full flex items-center justify-center p-2 rounded-xl text-neutral-400 hover:text-white hover:bg-rose-950/60"
                title="Monthly Lost Hotels Report"
              >
                <FileMinus2 className="w-4 h-4 text-rose-500" />
              </button>
            )}
            {canAccessLiveContracts() && onOpenLiveContracts && (
              <button
                type="button"
                onClick={onOpenLiveContracts}
                className="w-full flex items-center justify-center p-2 rounded-xl text-neutral-400 hover:text-white hover:bg-[#c59b27]/20"
                title="Live Contracts & Promos"
              >
                <Radio className="w-4 h-4 text-[#dfb746] animate-pulse" />
              </button>
            )}
            {canAccessSupervisionPool() && onOpenSupervisionPool && (
              <button
                type="button"
                onClick={onOpenSupervisionPool}
                className="w-full flex items-center justify-center p-2 rounded-xl text-neutral-400 hover:text-white hover:bg-neutral-800"
                title="Supervision Pool"
              >
                <Shield className="w-4 h-4 text-[#dfb746]" />
              </button>
            )}
            {showLocalVaultButton && (
              <button
                type="button"
                data-testid="sidebar-collapsed-local-vault-btn"
                onClick={onOpenLocalVault}
                className="w-full flex items-center justify-center p-2 rounded-xl text-slate-500 dark:text-neutral-400 hover:text-emerald-700 dark:hover:text-white hover:bg-emerald-50 dark:hover:bg-emerald-950/60"
                title="Local Vault & Documents (Head of Contracting Only)"
              >
                <HardDrive className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              </button>
            )}
          </div>
        )}
      </div>

      {/* Bottom Part: Quick System Status & Collapse Button */}
      <div className="p-3 border-t border-slate-100 dark:border-slate-800 space-y-2">
        {!collapsed ? (
          <>
            <div className="flex items-center justify-between text-[11px] text-slate-500 px-1">
              <span className="flex items-center gap-1.5">
                <Radio className="w-3 h-3 text-emerald-500 animate-pulse" />
                <span>Nirvana World Network</span>
              </span>
              <span className="font-bold text-slate-700 dark:text-slate-300">UAE & Global</span>
            </div>
            <div className="text-[10px] text-slate-400 px-1">
              v2.6 • 6-Stage Sourcing Architecture
            </div>
          </>
        ) : (
          onToggleCollapse && (
            <button
              onClick={onToggleCollapse}
              className="w-full flex items-center justify-center p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400"
              title="Expand navigation"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          )
        )}
      </div>
    </aside>
  );
};
