import React, { useState, useRef } from 'react';
import {
  Upload,
  Download,
  FileSpreadsheet,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Sparkles,
  RefreshCw,
} from 'lucide-react';
import Modal from '../ui/Modal';
import LoadingSpinner from '../ui/LoadingSpinner';
import {
  Organization,
  DriverEmployee,
  Vehicle,
  Trip,
} from '../../types';
import {
  bulkTripImportService,
  ParsedTripRow,
  BulkParseResult,
  BulkImportSummary,
} from '../../services/bulkTripImportService';
import { formatDate, formatINR } from '../../utils/formatters';
import { useAuth } from '../../context/AuthContext';

interface BulkTripUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: () => void;
  organizations: Organization[];
  drivers: DriverEmployee[];
  vehicles: Vehicle[];
  existingTrips: Trip[];
}

const BulkTripUploadModal: React.FC<BulkTripUploadModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  organizations,
  drivers,
  vehicles,
  existingTrips,
}) => {
  const { user, profile } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [downloadingTemplate, setDownloadingTemplate] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [parseError, setParseError] = useState<string | null>(null);
  const [selectedFileName, setSelectedFileName] = useState<string | null>(null);
  const [parseResult, setParseResult] = useState<BulkParseResult | null>(null);
  const [rows, setRows] = useState<ParsedTripRow[]>([]);

  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState({ done: 0, total: 0 });
  const [importSummary, setImportSummary] = useState<BulkImportSummary | null>(null);

  const resetState = () => {
    setParseError(null);
    setSelectedFileName(null);
    setParseResult(null);
    setRows([]);
    setImporting(false);
    setImportProgress({ done: 0, total: 0 });
    setImportSummary(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleClose = () => {
    if (importing) return;
    resetState();
    onClose();
  };

  const handleDownloadTemplate = async () => {
    try {
      setDownloadingTemplate(true);
      await bulkTripImportService.downloadTemplate(organizations, drivers, vehicles);
    } catch (err: any) {
      alert(err?.message || 'Failed to generate Excel template');
    } finally {
      setDownloadingTemplate(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await processFile(file);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file) await processFile(file);
  };

  const processFile = async (file: File) => {
    try {
      setParsing(true);
      setParseError(null);
      setImportSummary(null);
      setSelectedFileName(file.name);

      const res = await bulkTripImportService.parseFile(file, {
        organizations,
        drivers,
        vehicles,
        existingTrips,
      });

      setParseResult(res);
      setRows(res.rows);
    } catch (err: any) {
      setParseError(err?.message || 'Failed to read the uploaded file.');
      setParseResult(null);
      setRows([]);
    } finally {
      setParsing(false);
    }
  };

  const toggleRowSelection = (rowNumber: number) => {
    setRows(prev =>
      prev.map(r =>
        r.rowNumber === rowNumber && r.status !== 'error' && !r.isDuplicate
          ? { ...r, selected: !r.selected }
          : r
      )
    );
  };

  const handleSelectAllValid = (checked: boolean) => {
    setRows(prev =>
      prev.map(r =>
        r.status !== 'error' && !r.isDuplicate
          ? { ...r, selected: checked }
          : r
      )
    );
  };

  const selectedCount = rows.filter(r => r.selected && r.status !== 'error' && !r.isDuplicate).length;

  const handleImport = async () => {
    if (selectedCount === 0) return;
    try {
      setImporting(true);
      setImportProgress({ done: 0, total: selectedCount });
      const createdBy = user?.id || profile?.id || 'admin';

      const summary = await bulkTripImportService.importRows(rows, createdBy, (done, total) => {
        setImportProgress({ done, total });
      });

      setImportSummary(summary);
      if (summary.successCount > 0) {
        onSuccess();
      }
    } catch (err: any) {
      alert(err?.message || 'Bulk import failed');
    } finally {
      setImporting(false);
    }
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={handleClose}
      title="Bulk Upload Trips (Excel / CSV)"
      size="xl"
    >
      <div className="space-y-5 text-xs">
        {/* Step 1 & Step 2 Banner */}
        {!importSummary && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Step 1: Download Template */}
            <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center gap-2 mb-1">
                  <span className="w-5 h-5 rounded-full bg-navy-primary text-white text-[10px] font-black flex items-center justify-center">
                    1
                  </span>
                  <h3 className="font-bold text-slate-900">Download Excel Template</h3>
                </div>
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  Clean empty template with Excel dropdowns for clients, categories, terminals, cabs, and drivers, plus a{' '}
                  <strong>Reference Guide</strong> sheet. Safe to append new rows and re-upload anytime.
                </p>
              </div>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                disabled={downloadingTemplate}
                className="w-full py-2.5 px-3 rounded-xl bg-white border border-slate-300 hover:bg-slate-100 text-slate-800 font-bold flex items-center justify-center gap-2 shadow-2xs transition-colors cursor-pointer"
              >
                {downloadingTemplate ? (
                  <LoadingSpinner size="sm" />
                ) : (
                  <Download className="w-4 h-4 text-emerald-700" />
                )}
                <span>
                  {downloadingTemplate ? 'Generating Template...' : 'Download Template (.xlsx)'}
                </span>
              </button>
            </div>

            {/* Step 2: Upload Filled File */}
            <div
              onDragOver={e => e.preventDefault()}
              onDrop={handleDrop}
              onClick={() => !importing && fileInputRef.current?.click()}
              className="p-4 rounded-2xl bg-blue-50/50 border-2 border-dashed border-blue-300 hover:border-blue-500 hover:bg-blue-50 transition-all flex flex-col items-center justify-center text-center gap-2 cursor-pointer"
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx,.csv"
                onChange={handleFileChange}
                className="hidden"
              />
              {parsing ? (
                <>
                  <LoadingSpinner size="md" />
                  <span className="font-bold text-blue-900">Parsing & Validating Rows...</span>
                </>
              ) : (
                <>
                  <div className="w-10 h-10 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center">
                    <Upload className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="font-bold text-slate-900">
                      {selectedFileName ? selectedFileName : 'Step 2: Click or Drop Filled .xlsx / .csv'}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Supports Excel (.xlsx) and CSV (.csv) files
                    </p>
                  </div>
                </>
              )}
            </div>
          </div>
        )}

        {/* Parse Error Alert */}
        {parseError && (
          <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-800 flex items-start gap-2.5">
            <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
            <div>
              <p className="font-bold">Could not parse file</p>
              <p className="text-[11px] mt-0.5">{parseError}</p>
            </div>
          </div>
        )}

        {/* Preview Table */}
        {parseResult && !importSummary && (
          <div className="space-y-3">
            {/* Summary Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-900 text-white">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-1 rounded-lg bg-white/10 font-bold">
                  Total Rows: {parseResult.totalRows}
                </span>
                <span className="px-2.5 py-1 rounded-lg bg-emerald-500/20 text-emerald-300 font-bold">
                  Valid: {parseResult.validCount}
                </span>
                {parseResult.warningCount > 0 && (
                  <span className="px-2.5 py-1 rounded-lg bg-amber-500/20 text-amber-300 font-bold">
                    Warnings: {parseResult.warningCount}
                  </span>
                )}
                {parseResult.duplicateCount > 0 && (
                  <span className="px-2.5 py-1 rounded-lg bg-orange-500/20 text-orange-300 font-bold">
                    Duplicates Skipped: {parseResult.duplicateCount}
                  </span>
                )}
                {parseResult.errorCount > 0 && (
                  <span className="px-2.5 py-1 rounded-lg bg-red-500/20 text-red-300 font-bold">
                    Errors: {parseResult.errorCount}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSelectAllValid(true)}
                  className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold"
                >
                  Select All Valid
                </button>
                <button
                  type="button"
                  onClick={resetState}
                  className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[11px] font-semibold flex items-center gap-1"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Reset</span>
                </button>
              </div>
            </div>

            {/* Duplicate Protection Banner */}
            {parseResult.duplicateCount > 0 && (
              <div className="p-3 rounded-xl bg-orange-50 border border-orange-200 text-orange-900 flex items-start gap-2 text-[11px]">
                <AlertTriangle className="w-4 h-4 text-orange-600 shrink-0 mt-0.5" />
                <div>
                  <span className="font-bold">Duplicate Protection Active:</span>{' '}
                  {parseResult.duplicateCount} row(s) already exist in the system (or appear earlier in this sheet) and are automatically locked &amp; skipped. Only the{' '}
                  <span className="font-bold">{selectedCount}</span> new row(s) will be imported.
                </div>
              </div>
            )}

            {/* Table */}
            <div className="border border-slate-200 rounded-xl overflow-hidden max-h-[42vh] overflow-y-auto">
              <table className="w-full text-left border-collapse text-[11px]">
                <thead className="bg-slate-100 text-slate-600 sticky top-0 z-10 border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-2.5 w-8 text-center">Import</th>
                    <th className="py-2 px-2.5">Row</th>
                    <th className="py-2 px-2.5">Status</th>
                    <th className="py-2 px-2.5">Date / Time</th>
                    <th className="py-2 px-2.5">Client / Category</th>
                    <th className="py-2 px-2.5">Guest & Route</th>
                    <th className="py-2 px-2.5">Driver / Cab</th>
                    <th className="py-2 px-2.5 text-right">Price / Collect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map(row => {
                    const isErr = row.status === 'error';
                    return (
                      <tr
                        key={row.rowNumber}
                        className={
                          isErr
                            ? 'bg-red-50/70'
                            : row.isDuplicate
                            ? 'bg-orange-50/60 opacity-80'
                            : row.status === 'warning'
                            ? 'bg-amber-50/40'
                            : 'bg-white hover:bg-slate-50'
                        }
                      >
                        <td className="py-2 px-2.5 text-center align-top">
                          <input
                            type="checkbox"
                            checked={row.selected}
                            disabled={isErr || row.isDuplicate}
                            onChange={() => toggleRowSelection(row.rowNumber)}
                            title={row.isDuplicate ? 'Already imported — skipped to prevent duplicate' : 'Include row in import'}
                            className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer disabled:opacity-40"
                          />
                        </td>
                        <td className="py-2 px-2.5 font-mono text-slate-500 align-top">
                          #{row.rowNumber}
                        </td>
                        <td className="py-2 px-2.5 align-top">
                          {row.isDuplicate ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-orange-100 text-orange-800 font-bold text-[10px]">
                              <AlertTriangle className="w-3 h-3" /> Skipped ({row.duplicateRef || 'Dup'})
                            </span>
                          ) : row.status === 'valid' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                              <CheckCircle2 className="w-3 h-3" /> Ready
                            </span>
                          ) : row.status === 'warning' ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-bold text-[10px]">
                              <AlertTriangle className="w-3 h-3" /> Check
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-100 text-red-800 font-bold text-[10px]">
                              <XCircle className="w-3 h-3" /> Error
                            </span>
                          )}
                        </td>
                        <td className="py-2 px-2.5 align-top whitespace-nowrap">
                          <div className="font-bold text-slate-800">
                            {row.input.trip_date ? formatDate(row.input.trip_date) : row.raw.trip_date || '-'}
                          </div>
                          <div className="font-mono text-slate-500">
                            {row.input.pickup_time ? `${row.input.pickup_time} hrs` : row.raw.pickup_time || '-'}
                          </div>
                        </td>
                        <td className="py-2 px-2.5 align-top">
                          <div className="font-bold text-slate-800">{row.resolvedOrgName}</div>
                          <div className="text-[10px] text-blue-700 font-semibold">{row.input.trip_category}</div>
                        </td>
                        <td className="py-2 px-2.5 align-top">
                          <div className="font-bold text-slate-900">
                            {row.input.guest_names || <span className="text-red-500">Missing</span>}
                            <span className="text-slate-400 font-normal ml-1">
                              ({row.input.total_people} pax)
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-600 truncate max-w-[240px]">
                            {row.input.pickup_location || '?'} → {row.input.dropoff_location || '?'}
                          </div>
                          {(row.errors.length > 0 || row.warnings.length > 0) && (
                            <div className="mt-1 space-y-0.5">
                              {row.errors.map((er, i) => (
                                <p key={i} className="text-[10px] text-red-700 font-semibold">
                                  • {er}
                                </p>
                              ))}
                              {row.warnings.map((wn, i) => (
                                <p key={i} className="text-[10px] text-amber-800">
                                  • {wn}
                                </p>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-2.5 align-top">
                          <div className="font-semibold text-slate-800">{row.resolvedDriverName}</div>
                          <div className="text-[10px] text-slate-500">
                            {row.input.required_cab_type} ({row.resolvedVehicleReg})
                          </div>
                        </td>
                        <td className="py-2 px-2.5 align-top text-right font-mono">
                          <div className="font-bold text-slate-900">
                            {formatINR(row.input.trip_selling_price || 0)}
                          </div>
                          <div className="text-[10px] text-emerald-700">
                            Col: {formatINR(row.input.amount_driver_must_collect || 0)}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Import Progress */}
        {importing && (
          <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 space-y-2">
            <div className="flex items-center justify-between font-bold text-blue-900">
              <span className="flex items-center gap-2">
                <LoadingSpinner size="sm" />
                <span>Creating Trips Sequentially...</span>
              </span>
              <span className="font-mono">
                {importProgress.done} / {importProgress.total}
              </span>
            </div>
            <div className="w-full h-2 bg-blue-200 rounded-full overflow-hidden">
              <div
                className="h-full bg-blue-600 transition-all duration-200"
                style={{
                  width: `${importProgress.total > 0 ? Math.round((importProgress.done / importProgress.total) * 100) : 0}%`,
                }}
              />
            </div>
          </div>
        )}

        {/* Import Result Summary */}
        {importSummary && (
          <div className="space-y-4">
            <div
              className={`p-4 rounded-2xl border flex items-start gap-3 ${
                importSummary.failedCount === 0
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-amber-50 border-amber-200 text-amber-900'
              }`}
            >
              <CheckCircle2 className="w-6 h-6 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <h4 className="font-black text-sm">
                  Bulk Upload Complete: {importSummary.successCount} New Trip{importSummary.successCount === 1 ? '' : 's'} Created
                  {importSummary.skippedDuplicateCount > 0 && (
                    <span className="ml-2 text-xs font-semibold text-orange-700">
                      ({importSummary.skippedDuplicateCount} duplicate{importSummary.skippedDuplicateCount === 1 ? '' : 's'} skipped)
                    </span>
                  )}
                </h4>
                <p className="text-xs mt-1">
                  All created trips have been assigned sequential VH trip numbers and are live on the Trip Sheet.
                </p>
              </div>
            </div>

            {importSummary.createdTrips.length > 0 && (
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 max-h-44 overflow-y-auto">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 block mb-2">
                  Newly Created Trip Numbers:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {importSummary.createdTrips.map(t => (
                    <span
                      key={t.id}
                      className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-mono font-bold text-slate-800 shadow-2xs"
                    >
                      {t.trip_number} • {t.guest_names}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {importSummary.failures.length > 0 && (
              <div className="p-3 bg-red-50 rounded-xl border border-red-200 space-y-1">
                <span className="text-[11px] font-bold text-red-800 block">
                  Failed Rows ({importSummary.failures.length}):
                </span>
                {importSummary.failures.map((f, idx) => (
                  <p key={idx} className="text-[11px] text-red-700">
                    Row #{f.rowNumber} ({f.guest}): {f.reason}
                  </p>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Footer Buttons */}
        <div className="pt-3 border-t border-slate-200 flex items-center justify-between">
          <div className="text-[11px] text-slate-400 flex items-center gap-1.5">
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            <span>Sequential VH-XXXX trip numbering preserved automatically</span>
          </div>

          <div className="flex items-center gap-2">
            {importSummary ? (
              <button
                type="button"
                onClick={handleClose}
                className="btn-primary text-xs px-5 py-2"
              >
                Done & View Trips
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleClose}
                  disabled={importing}
                  className="btn-secondary text-xs"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleImport}
                  disabled={importing || selectedCount === 0}
                  className="btn-primary text-xs flex items-center gap-1.5 disabled:opacity-50"
                >
                  {importing ? <LoadingSpinner size="sm" /> : <Sparkles className="w-3.5 h-3.5" />}
                  <span>
                    {importing
                      ? `Importing (${importProgress.done}/${importProgress.total})...`
                      : `Import ${selectedCount} Selected Trip${selectedCount === 1 ? '' : 's'}`}
                  </span>
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </Modal>
  );
};

export default BulkTripUploadModal;
