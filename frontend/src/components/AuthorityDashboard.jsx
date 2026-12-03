import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  Bell,
  CheckCircle2,
  Wrench,
  AlertTriangle,
  FileCheck,
  XCircle,
  MailCheck,
  MapPin,
  RefreshCw,
  Search,
  Download,
  FileText,
  Image as ImageIcon,
  FileDown,
} from 'lucide-react';
import { apiFetch } from '../api/client';
import { useAuth } from '../context/AuthContext';
import LabReportModal from './LabReportModal';

export default function AuthorityDashboard({
  sources,
  onRefreshData,
  onSelectSourceOnMap,
}) {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [alerts, setAlerts] = useState([]);
  const [reports, setReports] = useState([]);
  const [files, setFiles] = useState([]);
  const initialSubTab = new URLSearchParams(window.location.search).get('subtab') || 'reports';
  const [subTab, setSubTab] = useState(initialSubTab); // 'alerts' | 'sources' | 'reports' | 'files'
  const [statusFilter, setStatusFilter] = useState('all');
  const [reportSearch, setReportSearch] = useState('');
  const [reportStatusFilter, setReportStatusFilter] = useState('all');
  const [remarkInputs, setRemarkInputs] = useState({});
  const [actionMessage, setActionMessage] = useState('');
  const [selectedLabReport, setSelectedLabReport] = useState(null);

  const canAct = user && (user.role === 'authority' || user.role === 'admin');

  const getLabReportMeta = (report) => {
    try {
      const params =
        typeof report.test_parameters === 'string'
          ? JSON.parse(report.test_parameters || '{}')
          : report.test_parameters || {};
      return params.lab_report || null;
    } catch {
      return null;
    }
  };

  const loadDashboard = async () => {
    try {
      const [st, al, rp, fl] = await Promise.all([
        apiFetch('/authority/stats'),
        apiFetch('/authority/alerts'),
        apiFetch('/reports'),
        apiFetch('/authority/files'),
      ]);
      setStats(st);
      setAlerts(al.alerts || []);
      setReports(rp.reports || []);
      setFiles(fl.files || []);
    } catch (err) {
      console.error('Failed to load dashboard data:', err);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, [sources]);

  const handleAlertStatus = async (alertId, status) => {
    try {
      await apiFetch(`/authority/alerts/${alertId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      setActionMessage(`Alert #${alertId} marked as ${status}.`);
      await loadDashboard();
      onRefreshData();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleSourceStatus = async (sourceId, status) => {
    try {
      const authority_notes = remarkInputs[`src_${sourceId}`] || undefined;
      await apiFetch(`/authority/sources/${sourceId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status, authority_notes }),
      });
      setActionMessage(`Water Source #${sourceId} updated to "${status.replace('_', ' ')}".`);
      await loadDashboard();
      onRefreshData();
    } catch (err) {
      alert(err.message);
    }
  };

  const handleVerifyReport = async (reportId, verification_status, is_false_report = false) => {
    try {
      const authority_remark = remarkInputs[`rep_${reportId}`] || undefined;
      const data = await apiFetch(`/authority/reports/${reportId}/verify`, {
        method: 'PATCH',
        body: JSON.stringify({ verification_status, authority_remark, is_false_report }),
      });
      const standing = data.user_ban_status?.message ? ` ${data.user_ban_status.message}` : '';
      setActionMessage(`Report #${reportId} marked as ${verification_status}.${standing}`);
      await loadDashboard();
      onRefreshData();
    } catch (err) {
      alert(err.message);
    }
  };

  const downloadEvidence = async (file) => {
    try {
      const token = localStorage.getItem('jalsuraksha_token');
      const res = await fetch(`/api/authority/files/${file.id}/download`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) {
        throw new Error('Download failed. The file may be missing on the server.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      const ext = (file.photo_url || '').split('.').pop() || 'jpg';
      a.href = url;
      a.download = `${file.source_code || 'source'}-report-${file.id}.${ext}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      alert(err.message);
    }
  };

  const downloadEvidenceIndex = async () => {
    try {
      const token = localStorage.getItem('jalsuraksha_token');
      const res = await fetch('/api/authority/files/export', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!res.ok) throw new Error('CSV export failed.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'jalsuraksha-evidence-index.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      alert(err.message);
    }
  };

  const filteredSources = sources.filter(
    (s) => statusFilter === 'all' || s.status === statusFilter
  );

  const filteredReports = reports.filter((r) => {
    const matchesStatus =
      reportStatusFilter === 'all' || r.verification_status === reportStatusFilter;
    if (!matchesStatus) return false;

    const q = reportSearch.trim().toLowerCase();
    if (!q) return true;

    const searchableText = [
      `#${r.id}`,
      r.source_code,
      r.source_name,
      r.locality,
      r.reporter_name,
      r.report_type,
      r.notes,
      r.verification_status,
    ]
      .filter(Boolean)
      .join(' ')
      .toLowerCase();

    return searchableText.includes(q);
  });

  return (
    <div className="max-w-[1500px] mx-auto p-5 space-y-6">
      {actionMessage && (
        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center justify-between">
          <span>{actionMessage}</span>
          <button onClick={() => setActionMessage('')} className="text-emerald-700 underline">
            Dismiss
          </button>
        </div>
      )}

      {/* KPI Summary Cards (FR6) */}
      {stats && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
          <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm">
            <div className="text-[11px] font-bold uppercase text-slate-500">Monitored Sources</div>
            <div className="text-2xl font-extrabold text-slate-900 mt-1">{stats.sources.total_sources}</div>
            <div className="text-[11px] text-slate-500 mt-0.5">Gautam Buddha Nagar</div>
          </div>

          <div className="p-4 rounded-2xl bg-red-50 border border-red-200 shadow-sm">
            <div className="text-[11px] font-bold uppercase text-red-700">High-Risk Unsafe</div>
            <div className="text-2xl font-extrabold text-red-900 mt-1">{stats.sources.high_risk_sources}</div>
            <div className="text-[11px] text-red-700 mt-0.5">Immediate Action Needed</div>
          </div>

          <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 shadow-sm">
            <div className="text-[11px] font-bold uppercase text-amber-800">Unread PHED Alerts</div>
            <div className="text-2xl font-extrabold text-amber-900 mt-1">{stats.alerts.unread_alerts}</div>
            <div className="text-[11px] text-amber-700 mt-0.5">{stats.alerts.active_critical_alerts} Critical Severity</div>
          </div>

          <div className="p-4 rounded-2xl bg-blue-50 border border-blue-200 shadow-sm">
            <div className="text-[11px] font-bold uppercase text-blue-800">Pending Reports</div>
            <div className="text-2xl font-extrabold text-blue-900 mt-1">{stats.reports.pending_reports}</div>
            <div className="text-[11px] text-blue-700 mt-0.5">Awaiting Verification</div>
          </div>

          <div className="p-4 rounded-2xl bg-purple-50 border border-purple-200 shadow-sm">
            <div className="text-[11px] font-bold uppercase text-purple-800">Under Treatment</div>
            <div className="text-2xl font-extrabold text-purple-900 mt-1">{stats.sources.under_treatment_sources}</div>
            <div className="text-[11px] text-purple-700 mt-0.5">Field Crew Dispatched</div>
          </div>

          <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 shadow-sm">
            <div className="text-[11px] font-bold uppercase text-emerald-800">Safe / Resolved</div>
            <div className="text-2xl font-extrabold text-emerald-900 mt-1">{stats.sources.safe_sources}</div>
            <div className="text-[11px] text-emerald-700 mt-0.5">BIS IS 10500 Compliant</div>
          </div>
        </div>
      )}

      {/* Sub-navigation Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
        <div className="flex gap-2">
          <button
            onClick={() => setSubTab('alerts')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
              subTab === 'alerts'
                ? 'bg-slate-900 text-white shadow'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            1. Automated Alert Center ({alerts.length})
          </button>
          <button
            onClick={() => setSubTab('sources')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
              subTab === 'sources'
                ? 'bg-slate-900 text-white shadow'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            2. Source Treatment Status Workflow ({sources.length})
          </button>
          <button
            onClick={() => setSubTab('reports')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
              subTab === 'reports'
                ? 'bg-slate-900 text-white shadow'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            3. Reports & Lab Records ({reports.length})
          </button>
          <button
            onClick={() => setSubTab('files')}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition ${
              subTab === 'files'
                ? 'bg-slate-900 text-white shadow'
                : 'bg-white text-slate-700 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            4. Test Files & Evidence ({files.length})
          </button>
        </div>

        <button
          onClick={loadDashboard}
          className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          Refresh Data
        </button>
      </div>

      {/* Tab 1: Automated Alert Center (FR5) */}
      {subTab === 'alerts' && (
        <div className="space-y-3">
          {alerts.map((al) => (
            <div
              key={al.id}
              className={`p-4 rounded-2xl border shadow-sm flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4 ${
                al.status === 'resolved'
                  ? 'bg-slate-50 border-slate-200 opacity-75'
                  : al.severity === 'critical'
                  ? 'bg-red-50/60 border-red-200'
                  : 'bg-amber-50/60 border-amber-200'
              }`}
            >
              <div className="space-y-1.5 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`text-[10px] font-extrabold uppercase px-2 py-0.5 rounded-full ${
                      al.severity === 'critical'
                        ? 'bg-red-600 text-white'
                        : 'bg-amber-500 text-white'
                    }`}
                  >
                    {al.severity} ALERT
                  </span>
                  <span className="font-mono font-bold text-slate-700">[{al.source_code}]</span>
                  <span className="font-bold text-slate-900 text-sm">{al.title}</span>
                  <span className="text-[11px] px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-600 flex items-center gap-1">
                    <MailCheck className="w-3 h-3 text-emerald-600" />
                    {al.notification_channel}
                  </span>
                </div>
                <p className="text-slate-700 leading-relaxed">{al.message}</p>
                <div className="text-[11px] text-slate-500 flex items-center gap-3">
                  <span>Jurisdiction: {al.assigned_jurisdiction}</span>
                  <span>•</span>
                  <span>Triggered: {new Date(al.created_at).toLocaleString()}</span>
                  <span>•</span>
                  <span className="uppercase font-bold">Alert Status: {al.status}</span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0 text-xs">
                <button
                  onClick={() => onSelectSourceOnMap(al.source_id)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 font-semibold text-slate-700"
                >
                  Locate on Map
                </button>
                {canAct && al.status === 'unread' && (
                  <button
                    onClick={() => handleAlertStatus(al.id, 'acknowledged')}
                    className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-500 text-white font-bold"
                  >
                    Acknowledge Alert
                  </button>
                )}
                {canAct && al.status !== 'resolved' && (
                  <button
                    onClick={() => handleAlertStatus(al.id, 'resolved')}
                    className="px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold"
                  >
                    Mark Alert Resolved
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Tab 2: Source Treatment Status Workflow (FR6) */}
      {subTab === 'sources' && (
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-bold text-slate-700">Filter by Treatment Status:</span>
            {['all', 'reported', 'verified', 'under_treatment', 'resolved'].map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1 rounded-lg font-semibold capitalize ${
                  statusFilter === st
                    ? 'bg-sky-600 text-white'
                    : 'bg-white border border-slate-300 text-slate-700'
                }`}
              >
                {st.replace('_', ' ')}
              </button>
            ))}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px]">
                  <th className="p-3.5">Source</th>
                  <th className="p-3.5">Risk Score & Confidence</th>
                  <th className="p-3.5">Current Status</th>
                  <th className="p-3.5">PHED Treatment Notes</th>
                  <th className="p-3.5">Update Workflow Status (FR6)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSources.map((src) => (
                  <tr key={src.id} className="hover:bg-slate-50/80">
                    <td className="p-3.5">
                      <div className="font-mono text-[10px] font-bold text-slate-500">{src.code} • {src.source_type.toUpperCase()}</div>
                      <div className="font-bold text-slate-900 text-sm">{src.name}</div>
                      <div className="text-slate-500">{src.locality}</div>
                    </td>
                    <td className="p-3.5">
                      <span
                        className={`inline-block font-extrabold px-2.5 py-0.5 rounded-full uppercase text-[11px] ${
                          src.risk_level === 'high'
                            ? 'bg-red-100 text-red-800'
                            : src.risk_level === 'medium'
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        {src.risk_score}/100 ({src.risk_level})
                      </span>
                      <div className="text-[11px] text-slate-500 mt-1 capitalize">
                        {src.confidence_level} confidence • {src.report_count || 0} reports
                      </div>
                    </td>
                    <td className="p-3.5">
                      <span className="px-2.5 py-1 rounded-lg font-bold capitalize bg-slate-100 text-slate-800 border border-slate-200">
                        {src.status.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="p-3.5 max-w-xs">
                      <input
                        type="text"
                        disabled={!canAct}
                        placeholder={src.authority_notes || 'Add treatment/chlorination remark...'}
                        value={remarkInputs[`src_${src.id}`] ?? ''}
                        onChange={(e) =>
                          setRemarkInputs({ ...remarkInputs, [`src_${src.id}`]: e.target.value })
                        }
                        className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs"
                      />
                      {src.authority_notes && (
                        <div className="text-[11px] text-slate-500 mt-1 line-clamp-2">
                          Current: {src.authority_notes}
                        </div>
                      )}
                    </td>
                    <td className="p-3.5">
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          disabled={!canAct}
                          onClick={() => handleSourceStatus(src.id, 'verified')}
                          className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold disabled:opacity-40"
                        >
                          Verify
                        </button>
                        <button
                          disabled={!canAct}
                          onClick={() => handleSourceStatus(src.id, 'under_treatment')}
                          className="px-2.5 py-1 rounded-lg bg-purple-600 hover:bg-purple-500 text-white font-semibold disabled:opacity-40"
                        >
                          Dispatch Treatment
                        </button>
                        <button
                          disabled={!canAct}
                          onClick={() => handleSourceStatus(src.id, 'resolved')}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold disabled:opacity-40"
                        >
                          Mark Resolved (Safe)
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 3: Citizen & Tester Report Verification & Moderation Queue */}
      {subTab === 'reports' && (
        <div className="space-y-4">
          <div className="flex items-start gap-2.5 p-3.5 rounded-2xl bg-sky-50 border border-sky-200 text-xs text-sky-950">
            <FileText className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">Official laboratory reports are available here.</div>
              <div className="text-sky-800 mt-0.5">
                Reports marked with a <strong>View Lab Report</strong> action include the accredited
                laboratory format, sample chain-of-custody details, IS 10500:2012 test methods,
                parameter limits, conclusions and authorised signatories. Field evidence is shown in
                the <strong>Geotagged Evidence</strong> column with its GPS coordinates and source.
              </div>
            </div>
          </div>

          {/* Search Bar & Status Filter Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-slate-200 shadow-sm">
            <div className="relative flex-1 min-w-[260px]">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search reports by ID (#1), source code (GN-WS-101), locality, reporter name, or findings..."
                value={reportSearch}
                onChange={(e) => setReportSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl border border-slate-300 bg-slate-50 focus:bg-white focus:outline-none focus:border-sky-500"
              />
            </div>

            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="font-bold text-slate-600 mr-1">Verification Status:</span>
              {['all', 'pending', 'verified', 'resolved', 'rejected'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setReportStatusFilter(st)}
                  className={`px-3 py-1.5 rounded-lg font-semibold capitalize transition ${
                    reportStatusFilter === st
                      ? 'bg-sky-600 text-white shadow-sm'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px]">
                  <th className="p-3.5">Report & Source</th>
                  <th className="p-3.5">Reporter & Type</th>
                  <th className="p-3.5">Findings / Notes</th>
                  <th className="p-3.5">Geotagged Evidence</th>
                  <th className="p-3.5">Impact Score</th>
                  <th className="p-3.5">Verification Status</th>
                  <th className="p-3.5">Actions / Lab Report</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredReports.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-500 font-medium">
                      No reports match your search query "{reportSearch}".
                    </td>
                  </tr>
                ) : (
                  filteredReports.map((r) => (
                    <tr key={r.id} className="hover:bg-slate-50/80">
                      <td className="p-3.5">
                        <div className="font-mono text-[10px] font-bold text-slate-500">
                          Report #{r.id} • {r.source_code}
                        </div>
                        <div className="font-bold text-slate-900">{r.source_name}</div>
                        <div className="text-slate-500">{r.locality}</div>
                      </td>
                      <td className="p-3.5">
                        <div className="font-semibold text-slate-800">{r.reporter_name}</div>
                        <span className="inline-block mt-0.5 text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                          {r.report_type.replace('_', ' ')}
                        </span>
                      </td>
                      <td className="p-3.5 max-w-md">
                        {getLabReportMeta(r) && (
                          <span className="inline-flex items-center gap-1 mb-1 text-[10px] uppercase font-extrabold px-2 py-0.5 rounded bg-emerald-50 text-emerald-800 border border-emerald-200">
                            <FileText className="w-3 h-3" />
                            Laboratory report
                          </span>
                        )}
                        <p className="text-slate-700">{r.notes}</p>
                      </td>
                      <td className="p-3.5">
                        {r.photo_url ? (
                          <div className="space-y-1.5">
                            <a
                              href={r.photo_url}
                              target="_blank"
                              rel="noreferrer"
                              title="Open full-size geotagged evidence"
                            >
                              <img
                                src={r.photo_url}
                                alt={`Geotagged evidence for report ${r.id}`}
                                className="h-20 w-28 rounded-lg border border-slate-200 object-cover shadow-sm hover:ring-2 hover:ring-sky-400"
                              />
                            </a>
                            {r.photo_latitude && r.photo_longitude ? (
                              <div className="space-y-1">
                                <a
                                  href={`https://www.google.com/maps?q=${r.photo_latitude},${r.photo_longitude}`}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="block font-mono text-[10px] font-bold text-sky-700 underline"
                                >
                                  {Number(r.photo_latitude).toFixed(5)},{' '}
                                  {Number(r.photo_longitude).toFixed(5)}
                                </a>
                                <span
                                  className={`inline-block text-[9px] font-bold uppercase px-1.5 py-0.5 rounded border ${
                                    r.photo_geotag_source === 'exif'
                                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                      : r.photo_geotag_source === 'client'
                                      ? 'bg-sky-50 text-sky-700 border-sky-200'
                                      : 'bg-amber-50 text-amber-800 border-amber-200'
                                  }`}
                                >
                                  {r.photo_geotag_source === 'source_fallback'
                                    ? 'source fallback'
                                    : r.photo_geotag_source || 'geotag'}
                                </span>
                              </div>
                            ) : (
                              <span className="text-[10px] text-slate-400">No GPS tag</span>
                            )}
                            <div className="text-[10px] font-semibold text-sky-700">
                              Click image to enlarge
                            </div>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            {getLabReportMeta(r)
                              ? 'Lab report — no field photo'
                              : 'No photo attached'}
                          </span>
                        )}
                      </td>
                      <td className="p-3.5 font-extrabold text-slate-900">
                        {r.calculated_report_risk}/100
                      </td>
                      <td className="p-3.5">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase ${
                            r.verification_status === 'verified'
                              ? 'bg-blue-100 text-blue-800'
                              : r.verification_status === 'resolved'
                              ? 'bg-emerald-100 text-emerald-800'
                              : r.verification_status === 'rejected'
                              ? 'bg-red-100 text-red-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {r.verification_status}
                        </span>
                      </td>
                      <td className="p-3.5">
                        <div className="flex flex-wrap gap-1.5">
                          {getLabReportMeta(r) && (
                            <button
                              onClick={() => setSelectedLabReport(r)}
                              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-700 hover:bg-sky-600 text-white font-semibold"
                            >
                              <FileText className="w-3.5 h-3.5" />
                              View Lab Report
                            </button>
                          )}
                          <button
                            disabled={!canAct}
                            onClick={() => handleVerifyReport(r.id, 'verified')}
                            className="px-2.5 py-1 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold disabled:opacity-40"
                          >
                            Verify
                          </button>
                          <button
                            disabled={!canAct}
                            onClick={() => handleVerifyReport(r.id, 'rejected', false)}
                            className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold disabled:opacity-40"
                          >
                            Reject
                          </button>
                          {r.reporter_role !== 'authority' && r.reporter_role !== 'admin' && (
                            <button
                              disabled={!canAct}
                              onClick={() => handleVerifyReport(r.id, 'rejected', true)}
                              className="px-2.5 py-1 rounded-lg bg-red-800 hover:bg-red-700 text-white font-semibold disabled:opacity-40"
                              title="Counts as a confirmed false report. 3 strikes restricts this contributor."
                            >
                              Mark False + Reject
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tab 4: Water-testing evidence files uploaded by citizens, testers and NGOs */}
      {subTab === 'files' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-3.5 rounded-2xl border border-slate-200 shadow-sm">
            <div>
              <div className="font-bold text-slate-800 flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-sky-600" />
                Water Testing Files & Evidence
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                Every photo uploaded by a citizen, field tester or NGO partner. Officers can download
                individual files or the full CSV index to their local machine.
              </div>
            </div>
            <button
              onClick={downloadEvidenceIndex}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold"
            >
              <FileDown className="w-3.5 h-3.5" />
              Export CSV Index
            </button>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase text-[11px]">
                  <th className="p-3.5">Report & Source</th>
                  <th className="p-3.5">Uploaded By</th>
                  <th className="p-3.5">Type / Findings</th>
                  <th className="p-3.5">Photo Geotag</th>
                  <th className="p-3.5">Date</th>
                  <th className="p-3.5">Status</th>
                  <th className="p-3.5">Download</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {files.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="p-8 text-center text-slate-500 font-medium">
                      No evidence files uploaded yet. Submit a report with a photo to see it here.
                    </td>
                  </tr>
                ) : (
                  files.map((f) => (
                    <tr key={f.id} className="hover:bg-slate-50/80">
                      <td className="p-3.5">
                        <div className="font-mono text-[10px] font-bold text-slate-500">
                          Report #{f.id} · {f.source_code}
                        </div>
                        <div className="font-bold text-slate-900">{f.source_name}</div>
                        <div className="text-slate-500">{f.locality}</div>
                      </td>
                      <td className="p-3.5">
                        <div className="font-semibold text-slate-800">{f.reporter_name}</div>
                        <span className="inline-block mt-0.5 text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-slate-100 text-slate-600">
                          {f.reporter_role}
                        </span>
                      </td>
                      <td className="p-3.5 max-w-md">
                        <span className="inline-block text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200">
                          {String(f.report_type || '').replace('_', ' ')}
                        </span>
                        <p className="text-slate-700 mt-1 line-clamp-3">{f.notes || '—'}</p>
                      </td>
                      <td className="p-3.5">
                        {f.photo_latitude && f.photo_longitude ? (
                          <div className="space-y-1">
                            <a
                              href={`https://www.google.com/maps?q=${f.photo_latitude},${f.photo_longitude}`}
                              target="_blank"
                              rel="noreferrer"
                              className="font-mono text-[11px] text-sky-700 font-bold underline"
                            >
                              {Number(f.photo_latitude).toFixed(5)}, {Number(f.photo_longitude).toFixed(5)}
                            </a>
                            <div>
                              <span
                                className={`text-[10px] font-bold uppercase px-1.5 py-0.5 rounded border ${
                                  f.photo_geotag_source === 'exif'
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : f.photo_geotag_source === 'client'
                                    ? 'bg-sky-50 text-sky-700 border-sky-200'
                                    : 'bg-amber-50 text-amber-800 border-amber-200'
                                }`}
                              >
                                {f.photo_geotag_source === 'source_fallback'
                                  ? 'source fallback'
                                  : f.photo_geotag_source}
                              </span>
                            </div>
                          </div>
                        ) : (
                          <span className="text-slate-400">No geotag</span>
                        )}
                      </td>
                      <td className="p-3.5 text-slate-600">
                        {new Date(f.created_at).toLocaleString()}
                      </td>
                      <td className="p-3.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                            f.verification_status === 'verified'
                              ? 'bg-blue-100 text-blue-800'
                              : f.verification_status === 'resolved'
                              ? 'bg-emerald-100 text-emerald-800'
                              : f.verification_status === 'rejected'
                              ? 'bg-red-100 text-red-800'
                              : 'bg-amber-100 text-amber-800'
                          }`}
                        >
                          {f.verification_status}
                        </span>
                      </td>
                      <td className="p-3.5">
                        <button
                          onClick={() => downloadEvidence(f)}
                          className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold"
                        >
                          <Download className="w-3.5 h-3.5" />
                          Download
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <LabReportModal report={selectedLabReport} onClose={() => setSelectedLabReport(null)} />
    </div>
  );
}
