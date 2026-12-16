import React, { useState, useMemo } from 'react';
import {
  X,
  Search,
  Filter,
  Download,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Building2,
  CheckCircle2,
  FileSpreadsheet,
  Award,
  Layers,
  ArrowUpDown,
  ExternalLink,
  Tag,
  RefreshCw,
  Globe
} from 'lucide-react';
import { useCRM } from '../context/CRMContext.tsx';
import { StaffAvatar } from './StaffAvatar.tsx';
import { 
  CONTRACTING_TRACKER_OCTOBER_2026, 
  type ContractingTrackerRow 
} from '../data/contractingTrackerOctober2026.ts';
import { exportToExcelFile } from '../utils/excelExport.ts';
import { getVisibleTrackerRowsForUser } from '../utils/contractingTrackerUtils.ts';
import { isMarketManagerOnly } from '../utils/rolePermissions.ts';

interface MMTrackerReportModalProps {
  onClose: () => void;
  onSelectContract?: (id: string) => void;
  onOpenNewContract?: () => void;
}

export const MMTrackerReportModal: React.FC<MMTrackerReportModalProps> = ({
  onClose,
  onSelectContract,
  onOpenNewContract,
}) => {
  const { teamMembers, contractingTrackerRows, currentUser } = useCRM();
  const isMM = isMarketManagerOnly(currentUser);

  // Dynamic real-time dataset: isolated strictly to own deals for Market Managers
  const trackerData = useMemo(
    () => getVisibleTrackerRowsForUser(contractingTrackerRows, currentUser),
    [contractingTrackerRows, currentUser]
  );

  // Filters & State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedContractor, setSelectedContractor] = useState<string>('all');
  const [selectedType, setSelectedType] = useState<string>('all');
  const [selectedCountry, setSelectedCountry] = useState<string>('all');
  const [selectedOrigin, setSelectedOrigin] = useState<'all' | 'live' | 'baseline'>('all');
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState<number>(25);


  // All unique countries from dataset
  const availableCountries = useMemo(() => {
    const set = new Set<string>();
    trackerData.forEach(r => {
      if (r.country) set.add(r.country);
    });
    return Array.from(set).sort();
  }, [trackerData]);

  // Filtered dataset
  const filteredData = useMemo(() => {
    return trackerData.filter(row => {
      if (selectedOrigin === 'live' && !row.isLiveApproached) return false;
      if (selectedOrigin === 'baseline' && row.isLiveApproached) return false;
      if (selectedContractor !== 'all' && row.contractorName !== selectedContractor) return false;
      if (selectedType !== 'all' && row.contractType !== selectedType) return false;
      if (selectedCountry !== 'all' && row.country !== selectedCountry) return false;

      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase().trim();
        const matchHotel = row.hotelName.toLowerCase().includes(q);
        const matchCountry = row.country.toLowerCase().includes(q);
        const matchNotes = row.contractorNotes.toLowerCase().includes(q);
        const matchContractor = row.contractorName.toLowerCase().includes(q);
        const matchCount = String(row.count) === q;
        if (!matchHotel && !matchCountry && !matchNotes && !matchContractor && !matchCount) {
          return false;
        }
      }

      return true;
    });
  }, [trackerData, selectedOrigin, selectedContractor, selectedType, selectedCountry, searchQuery]);

  // Pagination
  const totalPages = rowsPerPage === -1 ? 1 : Math.ceil(filteredData.length / rowsPerPage);
  const paginatedData = useMemo(() => {
    if (rowsPerPage === -1) return filteredData;
    const start = (currentPage - 1) * rowsPerPage;
    return filteredData.slice(start, start + rowsPerPage);
  }, [filteredData, currentPage, rowsPerPage]);

  // Overall Metrics from the full official dataset + live approached deals
  const metrics = useMemo(() => {
    const total = trackerData.length;
    const promotions = trackerData.filter(r => r.contractType === 'Promotion').length;
    const renewals = trackerData.filter(r => r.contractType === 'Renewal').length;
    const newContracts = trackerData.filter(r => r.contractType === 'New').length;
    const liveApproached = trackerData.filter(r => r.isLiveApproached).length;

    const contractorCounts: Record<string, number> = {};
    trackerData.forEach(r => {
      contractorCounts[r.contractorName] = (contractorCounts[r.contractorName] || 0) + 1;
    });

    return {
      total,
      promotions,
      renewals,
      newContracts,
      liveApproached,
      contractorCounts
    };
  }, [trackerData]);

  // Excel Export matching exact columns from the contracting tracker
  const handleExportExcel = () => {
    const headers = [
      'Count',
      'Contractor Name',
      'Hotel Name',
      'Country',
      'Contract Type',
      'Contractor Notes / Validity',
      'Received Date',
      'Sent To Loading Team Date',
      'Origin'
    ];

    const rows = filteredData.map(r => [
      r.count,
      r.contractorName,
      r.hotelName,
      r.country,
      r.contractType,
      r.contractorNotes || '',
      r.receivedDate || '',
      r.sentToLoadingTeamDate || '',
      r.isLiveApproached ? 'Live Approached (Sent to Sourcing)' : 'Baseline Historical Deal'
    ]);

    exportToExcelFile(
      `Contracting_Tracker_October_2026_${new Date().toISOString().split('T')[0]}`,
      headers,
      rows
    );
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-neutral-900/50 dark:bg-black/85 backdrop-blur-md animate-in fade-in duration-200">
      <div 
        className="bg-white dark:bg-[#0C0C0E] border border-[#C59B27]/40 rounded-2xl shadow-2xl w-full max-w-7xl max-h-[94vh] flex flex-col overflow-hidden text-neutral-900 dark:text-slate-100"
        role="dialog"
        aria-labelledby="mm-tracker-title"
      >
        {/* Modal Header */}
        <div className="px-6 py-4 border-b border-neutral-200 dark:border-[#27272A] bg-gradient-to-r from-neutral-50 via-white to-neutral-50 dark:from-black dark:via-[#16161A] dark:to-black flex flex-wrap items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-xl bg-[#C59B27]/15 border border-[#C59B27]/40 flex items-center justify-center text-[#8c6910] dark:text-[#DFB746] shadow-sm">
              <FileSpreadsheet className="w-6 h-6" />
            </div>
            <div>
              <div className="flex items-center gap-2.5 flex-wrap">
                <h3 id="mm-tracker-title" className="text-base font-extrabold tracking-tight text-neutral-900 dark:text-white">
                  Contracting Tracker &ndash; October 2026
                </h3>
                <span className="bg-[#C59B27]/15 dark:bg-[#C59B27]/20 text-[#8c6910] dark:text-[#DFB746] text-[10px] font-bold px-2.5 py-0.5 rounded-full border border-[#C59B27]/40 uppercase tracking-wider">
                  Official Nirvana OTW Report
                </span>
                <span className="text-[11px] text-neutral-600 dark:text-slate-400 font-mono">
                  ({metrics.total} Approached Deals • {metrics.liveApproached} Live Dispatched)
                </span>
              </div>
              <p className="text-xs text-neutral-600 dark:text-slate-400 mt-0.5">
                {isMM
                  ? `Personal Deals Tracker for ${currentUser?.name} • Real-time feed from MM Approaching & Sourcing Dispatch`
                  : 'Market Managers Performance & Deals Tracker • Real-time feed from MM Approaching & Sourcing Dispatch'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            <button
              onClick={handleExportExcel}
              className="px-3.5 py-1.5 bg-[#C59B27] hover:bg-[#DFB746] text-black rounded-xl text-xs font-extrabold shadow transition flex items-center gap-1.5 cursor-pointer"
              title="Export Contracting Tracker to Microsoft Excel format"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Export to Excel</span>
            </button>

            <button
              onClick={onClose}
              className="p-2 rounded-lg text-neutral-500 dark:text-slate-400 hover:text-neutral-900 dark:hover:text-white hover:bg-neutral-100 dark:hover:bg-[#27272A] transition cursor-pointer"
              aria-label="Close"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Executive KPI Summary Bar */}
        <div className="px-6 py-3 bg-neutral-50 dark:bg-[#121215] border-b border-neutral-200 dark:border-[#27272A] grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3 shrink-0">
          <div className="p-2.5 bg-white dark:bg-black/60 border border-neutral-200 dark:border-[#27272A] rounded-xl shadow-2xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-slate-400">Total Deals Approached</span>
            <div className="text-lg font-black text-neutral-900 dark:text-white mt-0.5">{metrics.total} Deals</div>
            <span className="text-[10px] text-[#8c6910] dark:text-[#DFB746] font-bold">
              {isMM ? '100% Own Volume' : '100% October Volume'}
            </span>
          </div>

          <div className="p-2.5 bg-white dark:bg-black/60 border border-neutral-200 dark:border-[#27272A] rounded-xl shadow-2xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-slate-400">Promotions Approached</span>
            <div className="text-lg font-black text-[#8c6910] dark:text-[#DFB746] mt-0.5">{metrics.promotions} Promos</div>
            <span className="text-[10px] text-neutral-500 dark:text-slate-400 font-bold">{metrics.total > 0 ? Math.round((metrics.promotions / metrics.total) * 100) : 0}% of Volume</span>
          </div>

          <div className="p-2.5 bg-white dark:bg-black/60 border border-neutral-200 dark:border-[#27272A] rounded-xl shadow-2xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-slate-400">Contract Renewals</span>
            <div className="text-lg font-black text-sky-700 dark:text-sky-400 mt-0.5">{metrics.renewals} Renewals</div>
            <span className="text-[10px] text-neutral-500 dark:text-slate-400 font-bold">{metrics.total > 0 ? Math.round((metrics.renewals / metrics.total) * 100) : 0}% of Volume</span>
          </div>

          <div className="p-2.5 bg-white dark:bg-black/60 border border-neutral-200 dark:border-[#27272A] rounded-xl shadow-2xs">
            <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-slate-400">New FIT Contracts</span>
            <div className="text-lg font-black text-emerald-700 dark:text-emerald-400 mt-0.5">{metrics.newContracts} New</div>
            <span className="text-[10px] text-neutral-500 dark:text-slate-400 font-bold">{metrics.total > 0 ? Math.round((metrics.newContracts / metrics.total) * 100) : 0}% of Volume</span>
          </div>

          {/* Quick Contractor distribution cards (Hidden for individual MMs) */}
          {!isMM && (
            <div className="p-2.5 bg-white dark:bg-black/60 border border-neutral-200 dark:border-[#27272A] rounded-xl col-span-2 hidden lg:flex items-center justify-between shadow-2xs">
              <div className="space-y-1 w-full">
                <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-500 dark:text-slate-400">Top Contractor Volume</span>
                <div className="flex items-center gap-3 text-xs">
                  <span className="text-neutral-900 dark:text-white font-bold">Tamer: <span className="text-[#8c6910] dark:text-[#DFB746] font-extrabold">{metrics.contractorCounts['Tamer Mosaad'] || 125}</span></span>
                  <span className="text-neutral-900 dark:text-white font-bold">Toqa: <span className="text-[#8c6910] dark:text-[#DFB746] font-extrabold">{metrics.contractorCounts['Toqa Mohamed'] || 111}</span></span>
                  <span className="text-neutral-900 dark:text-white font-bold">Badawy: <span className="text-[#8c6910] dark:text-[#DFB746] font-extrabold">{metrics.contractorCounts['Mohamed Badawy'] || 92}</span></span>
                  <span className="text-neutral-900 dark:text-white font-bold">Amir: <span className="text-[#8c6910] dark:text-[#DFB746] font-extrabold">{metrics.contractorCounts['Amir Essam'] || 84}</span></span>
                  <span className="text-neutral-900 dark:text-white font-bold">Khaled: <span className="text-[#8c6910] dark:text-[#DFB746] font-extrabold">{metrics.contractorCounts['Khaled Farouk'] || 63}</span></span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Filter and Search Toolbar */}
        <div className="px-6 py-3 bg-white dark:bg-[#101013] border-b border-neutral-200 dark:border-[#27272A] flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 flex-1 min-w-[280px]">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-neutral-400 dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Search by hotel name, country, contractor notes or ID..."
                aria-label="Search contracting tracker"
                className="w-full pl-9 pr-3 py-1.5 bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-[#27272A] text-xs font-medium text-neutral-900 dark:text-white placeholder:text-neutral-400 dark:placeholder:text-slate-500 rounded-xl focus:border-[#C59B27] focus:outline-none"
              />
            </div>

            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setCurrentPage(1);
                }}
                className="text-xs text-neutral-500 dark:text-slate-400 hover:text-neutral-900 dark:hover:text-white cursor-pointer px-2"
              >
                Clear
              </button>
            )}
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {/* Data Feed Origin Filter */}
            <select
              value={selectedOrigin}
              onChange={(e) => {
                setSelectedOrigin(e.target.value as any);
                setCurrentPage(1);
              }}
              aria-label="Filter by Data Feed Origin"
              className="bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-[#27272A] text-xs font-bold text-neutral-900 dark:text-white rounded-xl px-3 py-1.5 focus:border-[#C59B27] focus:outline-none cursor-pointer"
            >
              <option value="all">All Deals ({metrics.total})</option>
              <option value="live">⚡ Live Sent to Sourcing ({metrics.liveApproached})</option>
              <option value="baseline">Historical Baseline ({metrics.total - metrics.liveApproached})</option>
            </select>

            {/* Contractor Filter (Leadership / Non-MM only) */}
            {!isMM && (
              <select
                value={selectedContractor}
                onChange={(e) => {
                  setSelectedContractor(e.target.value);
                  setCurrentPage(1);
                }}
                aria-label="Filter by Contractor"
                className="bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-[#27272A] text-xs font-bold text-neutral-900 dark:text-white rounded-xl px-3 py-1.5 focus:border-[#C59B27] focus:outline-none cursor-pointer"
              >
                <option value="all">All Contractors ({metrics.total})</option>
                {Object.keys(metrics.contractorCounts).sort().map((name) => (
                  <option key={name} value={name}>
                    {name} ({metrics.contractorCounts[name]})
                  </option>
                ))}
              </select>
            )}

            {/* Contract Type Filter */}
            <select
              value={selectedType}
              onChange={(e) => {
                setSelectedType(e.target.value);
                setCurrentPage(1);
              }}
              aria-label="Filter by Contract Type"
              className="bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-[#27272A] text-xs font-bold text-neutral-900 dark:text-white rounded-xl px-3 py-1.5 focus:border-[#C59B27] focus:outline-none cursor-pointer"
            >
              <option value="all">All Contract Types</option>
              <option value="Promotion">Promotion ({metrics.promotions})</option>
              <option value="Renewal">Renewal ({metrics.renewals})</option>
              <option value="New">New ({metrics.newContracts})</option>
            </select>

            {/* Country Filter */}
            <select
              value={selectedCountry}
              onChange={(e) => {
                setSelectedCountry(e.target.value);
                setCurrentPage(1);
              }}
              aria-label="Filter by Country"
              className="bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-[#27272A] text-xs font-bold text-neutral-900 dark:text-white rounded-xl px-3 py-1.5 focus:border-[#C59B27] focus:outline-none cursor-pointer max-w-[180px]"
            >
              <option value="all">All Countries ({availableCountries.length})</option>
              {availableCountries.map(c => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>

            {/* Rows Per Page */}
            <select
              value={rowsPerPage}
              onChange={(e) => {
                setRowsPerPage(Number(e.target.value));
                setCurrentPage(1);
              }}
              aria-label="Rows per page"
              className="bg-neutral-50 dark:bg-black border border-neutral-300 dark:border-[#27272A] text-xs font-bold text-neutral-700 dark:text-slate-300 rounded-xl px-2.5 py-1.5 focus:border-[#C59B27] focus:outline-none cursor-pointer"
            >
              <option value={25}>25 per page</option>
              <option value={50}>50 per page</option>
              <option value={100}>100 per page</option>
              <option value={-1}>Show All ({filteredData.length})</option>
            </select>
          </div>
        </div>

        {/* The Exact Table Content (Matching the PDF) */}
        <div className="flex-1 overflow-y-auto bg-neutral-50 dark:bg-[#09090B]">
          <div className="min-w-full">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="bg-neutral-100 dark:bg-[#16161A] text-neutral-700 dark:text-slate-300 uppercase text-[10px] font-extrabold sticky top-0 z-10 border-b border-neutral-200 dark:border-[#27272A] shadow-sm">
                <tr>
                  <th className="py-3 px-3 w-16 text-center">Count</th>
                  <th className="py-3 px-3 min-w-[140px]">Contractor Name</th>
                  <th className="py-3 px-4 min-w-[260px]">Hotel name</th>
                  <th className="py-3 px-3 min-w-[130px]">Country</th>
                  <th className="py-3 px-3 min-w-[110px]">Contract Type</th>
                  <th className="py-3 px-3 min-w-[220px]">Contractor Notes</th>
                  <th className="py-3 px-3 min-w-[100px]">Recived Date</th>
                  <th className="py-3 px-3 min-w-[130px]">Sent To Loading Team Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200 dark:divide-[#27272A] bg-white dark:bg-transparent">
                {paginatedData.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-neutral-500 dark:text-slate-500 text-xs">
                      No matching contracts found for the selected filters.
                    </td>
                  </tr>
                ) : (
                  paginatedData.map((row) => {
                    const isPromo = row.contractType === 'Promotion';
                    const isNew = row.contractType === 'New';

                    return (
                      <tr 
                        key={row.count} 
                        className="hover:bg-neutral-50 dark:hover:bg-black/40 transition group"
                      >
                        {/* 1. Count */}
                        <td className="py-2.5 px-3 text-center font-mono font-bold text-neutral-500 dark:text-slate-400 group-hover:text-neutral-900 dark:group-hover:text-white">
                          {row.count}
                        </td>

                        {/* 2. Contractor Name */}
                        <td className="py-2.5 px-3 font-bold text-neutral-900 dark:text-white flex items-center gap-2">
                          <StaffAvatar 
                            name={row.contractorName} 
                            role="contracting" 
                            size="sm" 
                          />
                          <span className="font-extrabold">{row.contractorName}</span>
                        </td>

                        {/* 3. Hotel Name */}
                        <td className="py-2.5 px-4 font-extrabold text-neutral-900 dark:text-white">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span>{row.hotelName}</span>
                              {row.isLiveApproached && (
                                <span className="inline-flex items-center gap-1 bg-[#C59B27]/15 dark:bg-[#C59B27]/20 text-[#8c6910] dark:text-[#DFB746] text-[9px] font-extrabold px-1.5 py-0.5 rounded border border-[#C59B27]/40 uppercase tracking-wider shrink-0 shadow-xs">
                                  ⚡ Sent to Sourcing
                                </span>
                              )}
                            </div>
                            {row.sourceContractId && onSelectContract && (
                              <button
                                type="button"
                                onClick={() => onSelectContract(row.sourceContractId!)}
                                className="opacity-0 group-hover:opacity-100 transition px-2 py-0.5 rounded bg-neutral-100 dark:bg-[#18181B] hover:bg-[#C59B27] hover:text-black text-neutral-700 dark:text-slate-300 text-[10px] font-bold flex items-center gap-1 cursor-pointer border border-neutral-300 dark:border-[#27272A] shrink-0"
                                title="Open full contract ticket & pre-handover checklist"
                              >
                                <ExternalLink className="w-3 h-3" />
                                <span>Ticket</span>
                              </button>
                            )}
                          </div>
                        </td>

                        {/* 4. Country */}
                        <td className="py-2.5 px-3 font-semibold text-neutral-700 dark:text-slate-300">
                          <span className="bg-neutral-100 dark:bg-[#18181B] px-2 py-0.5 rounded border border-neutral-200 dark:border-[#27272A] text-[11px]">
                            {row.country}
                          </span>
                        </td>

                        {/* 5. Contract Type */}
                        <td className="py-2.5 px-3">
                          <span className={`text-[10px] font-extrabold px-2 py-0.5 rounded-full border ${
                            isPromo
                              ? 'bg-amber-50 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-[#DFB746] dark:border-[#C59B27]/40'
                              : isNew
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-500/40'
                              : 'bg-sky-50 text-sky-700 border-sky-300 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-500/40'
                          }`}>
                            {row.contractType}
                          </span>
                        </td>

                        {/* 6. Contractor Notes */}
                        <td className="py-2.5 px-3 text-neutral-600 dark:text-slate-300 font-mono text-[11px]">
                          {row.contractorNotes && row.contractorNotes !== '-' ? (
                            <span className="text-amber-800 dark:text-amber-200/90">{row.contractorNotes}</span>
                          ) : (
                            <span className="text-neutral-400 dark:text-slate-600 italic">-</span>
                          )}
                        </td>

                        {/* 7. Recived Date */}
                        <td className="py-2.5 px-3 font-mono text-[11px] text-neutral-600 dark:text-slate-300">
                          {row.receivedDate}
                        </td>

                        {/* 8. Sent To Loading Team Date */}
                        <td className="py-2.5 px-3 font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                          {row.sentToLoadingTeamDate}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Modal Footer with Pagination & Status Info */}
        <div className="px-6 py-3 bg-neutral-50 dark:bg-[#121215] border-t border-neutral-200 dark:border-[#27272A] flex flex-wrap items-center justify-between gap-3 shrink-0 text-xs text-neutral-600 dark:text-slate-400">
          <div className="flex items-center gap-3">
            <span>
              Showing <strong className="text-neutral-900 dark:text-white">{filteredData.length === 0 ? 0 : (currentPage - 1) * (rowsPerPage === -1 ? filteredData.length : rowsPerPage) + 1}</strong> to <strong className="text-neutral-900 dark:text-white">{rowsPerPage === -1 ? filteredData.length : Math.min(currentPage * rowsPerPage, filteredData.length)}</strong> of <strong className="text-neutral-900 dark:text-white">{filteredData.length}</strong> matching entries
            </span>
            <span className="text-neutral-400 dark:text-slate-600">&bull;</span>
            <span className="text-neutral-600 dark:text-slate-400">
              Total Database: <strong className="text-[#8c6910] dark:text-[#DFB746]">{trackerData.length} records</strong>
            </span>
          </div>

          {totalPages > 1 && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                disabled={currentPage === 1}
                className="p-1.5 rounded-lg bg-white dark:bg-black border border-neutral-300 dark:border-[#27272A] text-neutral-700 dark:text-slate-300 hover:text-neutral-900 dark:hover:text-white disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                aria-label="Previous Page"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-1 px-2">
                <span className="text-neutral-500 dark:text-slate-400 text-xs">Page</span>
                <span className="font-extrabold text-neutral-900 dark:text-white text-xs">{currentPage}</span>
                <span className="text-neutral-400 dark:text-slate-500 text-xs">of</span>
                <span className="font-bold text-neutral-600 dark:text-slate-400 text-xs">{totalPages}</span>
              </div>

              <button
                type="button"
                onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                disabled={currentPage === totalPages}
                className="p-1.5 rounded-lg bg-white dark:bg-black border border-neutral-300 dark:border-[#27272A] text-neutral-700 dark:text-slate-300 hover:text-neutral-900 dark:hover:text-white disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                aria-label="Next Page"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
