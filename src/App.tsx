/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { 
  CRMProvider, 
  useCRM 
} from './context/CRMContext.tsx';
import type { ContractType } from './types/crm.ts';
import { Header } from './components/Header.tsx';
import { KPISummaryBar } from './components/KPISummaryBar.tsx';
import { PipelineView } from './components/PipelineView.tsx';
import { SourcingTwoLevelHub } from './components/SourcingTwoLevelHub.tsx';
import { HotelsView } from './components/HotelsView.tsx';
import { AnalyticsView } from './components/AnalyticsView.tsx';
import { ContractDrawerModal } from './components/ContractDrawerModal.tsx';
import { NewContractModal } from './components/NewContractModal.tsx';
import { HeadOfContractingDashboard } from './components/HeadOfContractingDashboard.tsx';
import { SidebarNavigation } from './components/SidebarNavigation.tsx';
import { StaffLoginModal } from './components/StaffLoginModal.tsx';
import { DirectSupervisionPoolModal } from './components/DirectSupervisionPoolModal.tsx';
import { ChangePasswordModal } from './components/ChangePasswordModal.tsx';
import { AttendanceDutyModal } from './components/AttendanceDutyModal.tsx';
import { MMTrackerReportModal } from './components/MMTrackerReportModal.tsx';
import { MMShiftingReportModal } from './components/MMShiftingReportModal.tsx';
import { BookingIssuesReportModal } from './components/BookingIssuesReportModal.tsx';
import { AssignPenaltyModal } from './components/AssignPenaltyModal.tsx';
import { LiveContractsReportModal } from './components/LiveContractsReportModal.tsx';
import { StaffChatDrawer } from './components/StaffChatDrawer.tsx';
import { StaffChatProvider, useStaffChat } from './context/StaffChatContext.tsx';
import { MonthlyContractExpiryModal } from './components/MonthlyContractExpiryModal.tsx';
import { ReturnedTicketMMAlarmBanner } from './components/ReturnedTicketMMAlarmBanner.tsx';
import { MMReturnedTicketAlertModal } from './components/MMReturnedTicketAlertModal.tsx';
import { TeamLeaveSummaryModal } from './components/TeamLeaveSummaryModal.tsx';
import { MonthlyLostHotelsReportModal } from './components/MonthlyLostHotelsReportModal.tsx';
import { LocalVaultModal } from './components/LocalVaultModal.tsx';
import { DashboardWorkstationClockInBar } from './components/DashboardWorkstationClockInBar.tsx';
import {
  canViewAttendanceLog,
  canViewTeamLeaveSummary,
  canViewLostHotelsReport,
  canViewPipelinePulseMetrics,
} from './utils/rolePermissions.ts';
import { GoogleMapsProvider, useGoogleMapsConfig } from './components/GoogleMapsProvider.tsx';
import { ThemeProvider } from './context/ThemeContext.tsx';
import { 
  Kanban, 
  Workflow, 
  Building2, 
  BarChart3,
  Users2,
  MessageSquare
} from 'lucide-react';

type MainTab = 'staff_performance' | 'pipeline' | 'sourcing_hub' | 'hotels' | 'analytics';

function CRMApp() {
  const { 
    selectedContractId, 
    setSelectedContractId,
    activeRoleFilter,
    currentUser,
    teamMembers,
    contracts,
    penalties,
    emailTasks,
    showMonthlyExpiryModal,
    setShowMonthlyExpiryModal,
    showMMReturnAlertModal,
    setShowMMReturnAlertModal,
    canAccessAnalytics,
    canAccessMMTracker,
    canAccessHotels,
    canAccessLocalVault,
  } = useCRM();
  const { setIsChatOpen, setDrawerView, totalUnreadCount, quickNotesActiveCount } = useStaffChat();
  const { isQuotaExceeded } = useGoogleMapsConfig();

  const isMM = currentUser?.role === 'contracting';
  const showAnalyticsTab = canAccessAnalytics();
  const showMMTrackerAccess = canAccessMMTracker();
  const showHotelsTab = canAccessHotels();
  const showLocalVaultAccess = canAccessLocalVault();

  const [activeTab, setActiveTab] = useState<MainTab>('staff_performance');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [showNewContractModal, setShowNewContractModal] = useState(false);
  const [targetHotelIdForNewContract, setTargetHotelIdForNewContract] = useState<string | null>(null);
  const [targetContractTypeForNewContract, setTargetContractTypeForNewContract] = useState<ContractType | undefined>(undefined);
  const [targetOwnerForNewContract, setTargetOwnerForNewContract] = useState<string | undefined>(undefined);
  const [targetFallbackHotelForNewContract, setTargetFallbackHotelForNewContract] = useState<{
    name: string;
    city: string;
    country: string;
    currency?: string;
    contactName?: string;
    contactEmail?: string;
    contactPhone?: string;
  } | null>(null);
  const [showStaffLoginModal, setShowStaffLoginModal] = useState(false);
  const [showSupervisionPoolModal, setShowSupervisionPoolModal] = useState(false);
  const [showChangePasswordModal, setShowChangePasswordModal] = useState(false);
  const [showAttendanceModal, setShowAttendanceModal] = useState(false);
  const [attendanceModalInitialTab, setAttendanceModalInitialTab] = useState<'schedule' | 'swaps' | 'leave' | 'clockin'>('schedule');
  const [showMMTrackerModal, setShowMMTrackerModal] = useState(false);
  const [showShiftingModal, setShowShiftingModal] = useState(false);
  const [showBookingIssuesModal, setShowBookingIssuesModal] = useState(false);
  const [showPenaltyModal, setShowPenaltyModal] = useState(false);
  const [showLiveContractsModal, setShowLiveContractsModal] = useState(false);
  const [showTeamLeaveSummaryModal, setShowTeamLeaveSummaryModal] = useState(false);
  const [showLostHotelsReportModal, setShowLostHotelsReportModal] = useState(false);
  const [showLocalVaultModal, setShowLocalVaultModal] = useState(false);

  const canSeeTeamLeaveSummary = canViewTeamLeaveSummary(currentUser);
  const canSeeAttendanceLog = canViewAttendanceLog(currentUser);
  const canSeeLostHotelsReport = canViewLostHotelsReport(currentUser);
  const canSeePipelinePulseMetrics = canViewPipelinePulseMetrics(currentUser);

  // Sync tab with active role perspective if clicked in header (except MM stays on own dashboard/pipeline)
  React.useEffect(() => {
    if (isMM) return;
    if (activeRoleFilter === 'sourcing_data_entry' || activeRoleFilter === 'sourcing_qc') {
      setActiveTab('sourcing_hub');
    } else if (activeRoleFilter === 'contracting') {
      setActiveTab('pipeline');
    }
  }, [activeRoleFilter, isMM]);

  // Whenever user switches role/account, keep activeTab within their authorized views
  React.useEffect(() => {
    if (isMM && (activeTab === 'sourcing_hub' || activeTab === 'analytics')) {
      setActiveTab('staff_performance');
    } else if (activeTab === 'hotels' && !showHotelsTab) {
      setActiveTab('staff_performance');
    } else if (activeTab === 'analytics' && !showAnalyticsTab) {
      setActiveTab('staff_performance');
    }
    if (!canSeeTeamLeaveSummary) {
      setShowTeamLeaveSummaryModal(false);
    }
    if (!canSeeLostHotelsReport) {
      setShowLostHotelsReportModal(false);
    }
    if (!canSeeAttendanceLog && attendanceModalInitialTab === 'clockin') {
      setAttendanceModalInitialTab('schedule');
    }
    if (!showLocalVaultAccess) {
      setShowLocalVaultModal(false);
    }
  }, [currentUser?.id, isMM, showAnalyticsTab, showHotelsTab, activeTab, canSeeTeamLeaveSummary, canSeeLostHotelsReport, canSeeAttendanceLog, attendanceModalInitialTab, showLocalVaultAccess]);

  const navTabs: { id: MainTab; label: string; icon: React.ReactNode; badge?: string }[] = [
    { 
      id: 'staff_performance', 
      label: isMM ? 'My Deals Dashboard' : 'Staff Performance & Loading Follow-Up', 
      icon: <Users2 className="w-4 h-4 text-[#dfb746]" />,
      badge: isMM ? 'My Process' : 'Team View'
    },
    { 
      id: 'pipeline', 
      label: isMM ? 'My Pipeline' : 'Pipeline & Lifecycle', 
      icon: <Kanban className="w-4 h-4" /> 
    },
    ...(!isMM
      ? [
          { 
            id: 'sourcing_hub' as MainTab, 
            label: 'Two-Level Sourcing Hub', 
            icon: <Workflow className="w-4 h-4" />,
            badge: 'L1 & L2'
          },
        ]
      : []),
    ...(showHotelsTab
      ? [
          { 
            id: 'hotels' as MainTab, 
            label: 'Hotels & Properties (Worldwide & UAE)', 
            icon: <Building2 className="w-4 h-4 text-[#dfb746]" /> 
          },
        ]
      : []),
    ...(showAnalyticsTab
      ? [
          { 
            id: 'analytics' as MainTab, 
            label: 'SLA & Turnaround Analytics', 
            icon: <BarChart3 className="w-4 h-4" /> 
          },
        ]
      : []),
  ];

  const combinedBadgeCount = totalUnreadCount + quickNotesActiveCount;

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-[#070709] text-slate-900 dark:text-neutral-100 flex font-sans antialiased transition-colors duration-200">
      {/* Left Sidebar Navigation Bar */}
      <SidebarNavigation
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onOpenNewContract={() => setShowNewContractModal(true)}
        onOpenStaffLogin={() => setShowStaffLoginModal(true)}
        onOpenSupervisionPool={() => setShowSupervisionPoolModal(true)}
        onOpenChangePassword={() => setShowChangePasswordModal(true)}
        onOpenAttendance={() => {
          setAttendanceModalInitialTab('schedule');
          setShowAttendanceModal(true);
        }}
        onOpenMMTracker={() => setShowMMTrackerModal(true)}
        onOpenShifting={() => setShowShiftingModal(true)}
        onOpenBookingIssues={() => setShowBookingIssuesModal(true)}
        onOpenPenalty={() => setShowPenaltyModal(true)}
        onOpenLiveContracts={() => setShowLiveContractsModal(true)}
        onOpenTeamLeaveSummary={() => setShowTeamLeaveSummaryModal(true)}
        onOpenLostHotelsReport={() => setShowLostHotelsReportModal(true)}
        onOpenLocalVault={showLocalVaultAccess ? () => setShowLocalVaultModal(true) : undefined}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed(!sidebarCollapsed)}
      />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-y-auto min-h-screen bg-slate-50/80 dark:bg-[#08080b] transition-colors duration-200">
        {isQuotaExceeded && (
          <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
            <span>
              Google Maps Platform quota reached. If you are the app owner, visit{' '}
              <a
                href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
                target="_blank"
                rel="noopener noreferrer"
                className="underline font-semibold text-amber-950 hover:text-amber-800"
              >
                maps developer site
              </a>{' '}
              for instructions to update your account.
            </span>
          </div>
        )}
        {/* Header (Top Navigation Bar) */}
        <Header
          onOpenNewContract={() => setShowNewContractModal(true)}
          onOpenStaffLogin={() => setShowStaffLoginModal(true)}
          onOpenChangePassword={() => setShowChangePasswordModal(true)}
          onOpenAttendance={() => {
            setAttendanceModalInitialTab('schedule');
            setShowAttendanceModal(true);
          }}
          onOpenMMTracker={() => setShowMMTrackerModal(true)}
          onOpenShifting={() => setShowShiftingModal(true)}
          onOpenBookingIssues={() => setShowBookingIssuesModal(true)}
          onOpenSupervisionPool={() => setShowSupervisionPoolModal(true)}
          onOpenPenalty={() => setShowPenaltyModal(true)}
          onOpenLocalVault={showLocalVaultAccess ? () => setShowLocalVaultModal(true) : undefined}
          onNavigateToHotels={() => setActiveTab('hotels')}
          onNavigateToPipeline={() => setActiveTab('pipeline')}
        />

        {/* Main Container */}
        <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-5 space-y-4">
          {/* Office Desktop Clock-In Bar (Top of Dashboard) */}
          <DashboardWorkstationClockInBar
            onOpenAttendanceLog={
              canSeeAttendanceLog
                ? () => {
                    setAttendanceModalInitialTab('clockin');
                    setShowAttendanceModal(true);
                  }
                : undefined
            }
          />

          {/* Global Market Manager Returned Ticket Alarm Banner (Supervision-Approved Only) */}
          <ReturnedTicketMMAlarmBanner onSelectContract={(id) => setSelectedContractId(id)} />

          {/* Top KPI Metrics Bar (Hidden on Sourcing Team dashboard) */}
          {canSeePipelinePulseMetrics && <KPISummaryBar />}

        {/* Navigation Tabs Bar / Tape */}
        <div className="flex flex-wrap items-center justify-between border-b border-slate-200 dark:border-neutral-800 pb-2 mb-5 gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {navTabs.map((tab) => {
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                    isActive
                      ? 'bg-white dark:bg-black text-[#8c6910] dark:text-[#dfb746] border border-[#c59b27]/60 shadow-xs'
                      : 'text-slate-600 dark:text-neutral-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-[#151518]'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                  {tab.badge && (
                    <span
                      className={`text-[10px] px-1.5 py-0.2 rounded font-extrabold ${
                        isActive
                          ? 'bg-[#c59b27]/15 dark:bg-[#c59b27]/20 text-[#8c6910] dark:text-[#dfb746] border border-[#c59b27]/40'
                          : 'bg-slate-200 dark:bg-neutral-800 text-slate-600 dark:text-neutral-300'
                      }`}
                    >
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Unified Staff Chat & Quick Notes Trigger Tape in Navigation Bar */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                setDrawerView('chat');
                setIsChatOpen(true);
              }}
              className="flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-bold text-[#8c6910] dark:text-[#dfb746] bg-white dark:bg-black border border-[#c59b27]/60 dark:border-[#c59b27]/70 hover:bg-amber-50/70 dark:hover:brightness-110 shadow-xs transition shrink-0 cursor-pointer"
              title="Open Unified Staff Chat, Private Groups & Quick Notes"
            >
              <MessageSquare className="w-4 h-4 text-[#a9801a] dark:text-[#dfb746]" />
              <span>Chat &amp; Quick Notes</span>
              {combinedBadgeCount > 0 ? (
                <span className="text-[10px] bg-[#c59b27] text-black font-black px-1.5 py-0.2 rounded-full">
                  {combinedBadgeCount}
                </span>
              ) : (
                <span className="text-[10px] bg-emerald-50 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 font-black px-1.5 py-0.2 rounded-md">
                  Live
                </span>
              )}
            </button>
          </div>
        </div>

        {/* Tab Content Views */}
        {activeTab === 'staff_performance' && (
          <HeadOfContractingDashboard
            onSelectContract={(id) => setSelectedContractId(id)}
            onOpenNewContract={() => setShowNewContractModal(true)}
          />
        )}

        {activeTab === 'pipeline' && (
          <PipelineView
            onSelectContract={(id) => setSelectedContractId(id)}
            onOpenNewContract={() => setShowNewContractModal(true)}
          />
        )}

        {activeTab === 'sourcing_hub' && (
          <SourcingTwoLevelHub
            onSelectContract={(id) => setSelectedContractId(id)}
          />
        )}

        {activeTab === 'hotels' && showHotelsTab && (
          <HotelsView
            onApproachContractForHotel={(hotelId) => {
              setTargetHotelIdForNewContract(hotelId);
              setShowNewContractModal(true);
            }}
            onOpenLostHotelsReport={() => setShowLostHotelsReportModal(true)}
          />
        )}

        {activeTab === 'analytics' && showAnalyticsTab && (
          <AnalyticsView />
        )}
      </main>

      {/* Slide-in Contract Details & QC Audit Drawer */}
      {selectedContractId && (
        <ContractDrawerModal
          contractId={selectedContractId}
          onClose={() => setSelectedContractId(null)}
        />
      )}

      {/* Modals */}
      {showNewContractModal && (
        <NewContractModal 
          initialHotelId={targetHotelIdForNewContract}
          initialContractType={targetContractTypeForNewContract}
          initialOwner={targetOwnerForNewContract}
          initialFallbackHotel={targetFallbackHotelForNewContract}
          onClose={() => {
            setShowNewContractModal(false);
            setTargetHotelIdForNewContract(null);
            setTargetContractTypeForNewContract(undefined);
            setTargetOwnerForNewContract(undefined);
            setTargetFallbackHotelForNewContract(null);
          }} 
        />
      )}

      {/* Staff Login & Account Switcher Modal */}
      {showStaffLoginModal && (
        <StaffLoginModal onClose={() => setShowStaffLoginModal(false)} />
      )}

      {/* Yousef Ahmed & Karim Khamis Direct Supervision Pool Modal */}
      {showSupervisionPoolModal && (
        <DirectSupervisionPoolModal 
          onClose={() => setShowSupervisionPoolModal(false)}
          onSelectContract={(id) => setSelectedContractId(id)}
        />
      )}

      {/* Staff Password Control Modal */}
      {showChangePasswordModal && (
        <ChangePasswordModal onClose={() => setShowChangePasswordModal(false)} />
      )}

      {/* Attendance & Duty Shifts Modal */}
      {showAttendanceModal && (
        <AttendanceDutyModal
          initialTab={attendanceModalInitialTab}
          onClose={() => setShowAttendanceModal(false)}
        />
      )}

      {/* MM Contracting Tracker Report Modal (Hidden from Sourcing Team members) */}
      {showMMTrackerModal && showMMTrackerAccess && (
        <MMTrackerReportModal 
          onClose={() => setShowMMTrackerModal(false)}
          onSelectContract={(id) => setSelectedContractId(id)}
          onOpenNewContract={() => setShowNewContractModal(true)}
        />
      )}

      {/* MM Dispatch: Shifting Report Modal */}
      {showShiftingModal && (
        <MMShiftingReportModal onClose={() => setShowShiftingModal(false)} />
      )}

      {/* Booking Issues Report Modal */}
      {showBookingIssuesModal && (
        <BookingIssuesReportModal onClose={() => setShowBookingIssuesModal(false)} />
      )}

      {/* Minus Points Penalty Modal */}
      {showPenaltyModal && (
        <AssignPenaltyModal onClose={() => setShowPenaltyModal(false)} />
      )}

      {/* Live Contracts & Promotions Modal (Head of Contracting & Leadership) */}
      {showLiveContractsModal && (
        <LiveContractsReportModal 
          onClose={() => setShowLiveContractsModal(false)}
          onSelectContract={(id) => setSelectedContractId(id)}
        />
      )}

      {/* Team Leave Summary Modal (Head of Contracting Only) */}
      {showTeamLeaveSummaryModal && canSeeTeamLeaveSummary && (
        <TeamLeaveSummaryModal
          isOpen={showTeamLeaveSummaryModal}
          onClose={() => setShowTeamLeaveSummaryModal(false)}
        />
      )}

      {/* Monthly Lost Hotels Report Modal */}
      {showLostHotelsReportModal && canSeeLostHotelsReport && (
        <MonthlyLostHotelsReportModal
          isOpen={showLostHotelsReportModal}
          onClose={() => setShowLostHotelsReportModal(false)}
          onRecallAndStartContract={(recalledHotel) => {
            setShowLostHotelsReportModal(false);
            setActiveTab('hotels');
            setTargetHotelIdForNewContract(recalledHotel.id);
            setTargetContractTypeForNewContract('new_contract');
            setTargetOwnerForNewContract(recalledHotel.managedBy || currentUser?.name);
            setShowNewContractModal(true);
          }}
        />
      )}

      {/* Local Vault & Document Storage Modal (Head of Contracting Only) */}
      {showLocalVaultModal && showLocalVaultAccess && (
        <LocalVaultModal
          isOpen={showLocalVaultModal}
          onClose={() => setShowLocalVaultModal(false)}
        />
      )}

      {/* Unified Real-time Staff Chat, Private Groups & Quick Notes Drawer */}
      <StaffChatDrawer />

      {/* Monthly Contract Expiry Alarm Popup (1st of each month) */}
      <MonthlyContractExpiryModal
        isOpen={showMonthlyExpiryModal}
        onClose={() => setShowMonthlyExpiryModal(false)}
        onSelectContract={(id) => setSelectedContractId(id)}
        onApproachRenewal={(hotelId, ownerName, notice) => {
          setTargetHotelIdForNewContract(hotelId);
          setTargetFallbackHotelForNewContract(
            hotelId
              ? null
              : {
                  name: notice.hotelName,
                  city: notice.city,
                  country: notice.country,
                  currency: notice.currency,
                  contactName: notice.contactName,
                  contactEmail: notice.contactEmail,
                  contactPhone: notice.contactPhone,
                }
          );
          setTargetContractTypeForNewContract('renewal_contract');
          setTargetOwnerForNewContract(ownerName);
          setShowMonthlyExpiryModal(false);
          setShowNewContractModal(true);
        }}
      />

      {/* Market Manager Returned Ticket Alert Popup (Supervision-Approved Only) */}
      <MMReturnedTicketAlertModal
        isOpen={showMMReturnAlertModal}
        onClose={() => setShowMMReturnAlertModal(false)}
        onSelectContract={(id) => setSelectedContractId(id)}
      />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <GoogleMapsProvider>
        <CRMProvider>
          <StaffChatProvider>
            <CRMApp />
          </StaffChatProvider>
        </CRMProvider>
      </GoogleMapsProvider>
    </ThemeProvider>
  );
}
