import ExcelJS from 'exceljs';
import {
  Organization,
  DriverEmployee,
  Vehicle,
  Trip,
  TripCategory,
  VehicleType,
  AirportTerminal,
  CreateTripInput,
} from '../types';
import { tripService } from './tripService';
import { formatTime, normalizeToYMD } from '../utils/formatters';

export interface ParsedTripRow {
  rowNumber: number;
  status: 'valid' | 'warning' | 'error';
  selected: boolean;
  isDuplicate: boolean;
  errors: string[];
  warnings: string[];
  raw: Record<string, string>;
  resolvedOrgName: string;
  resolvedDriverName: string;
  resolvedVehicleReg: string;
  input: CreateTripInput;
}

export interface BulkParseResult {
  rows: ParsedTripRow[];
  totalRows: number;
  validCount: number;
  warningCount: number;
  errorCount: number;
  duplicateCount: number;
}

export interface BulkImportSummary {
  totalAttempted: number;
  successCount: number;
  failedCount: number;
  createdTrips: Trip[];
  failures: { rowNumber: number; guest: string; reason: string }[];
}

const VALID_CATEGORIES: TripCategory[] = [
  'Airport Pick-up',
  'Airport Drop',
  'Sightseeing',
  'Others',
  'Pick-up from Location',
  'Drop Only at Location',
];

const VALID_CAB_TYPES: VehicleType[] = [
  'Sedan',
  'SUV',
  'Innova',
  'Ertiga',
  'Tempo Traveller 17-seater',
  'Tempo Traveller 26-seater',
  'Other',
];

const TEMPLATE_COLUMNS = [
  { key: 'organization', header: 'Client / Organisation *', width: 26 },
  { key: 'ordered_by', header: 'Ordered By', width: 18 },
  { key: 'trip_date', header: 'Trip Date *', width: 15 },
  { key: 'pickup_time', header: 'Pickup Time *', width: 14 },
  { key: 'trip_category', header: 'Trip Category *', width: 22 },
  { key: 'guest_names', header: 'Guest Name(s) *', width: 24 },
  { key: 'guest_phone', header: 'Guest Phone', width: 18 },
  { key: 'total_people', header: 'Total People', width: 13 },
  { key: 'pickup_location', header: 'Pickup Location *', width: 28 },
  { key: 'dropoff_location', header: 'Drop-off Location *', width: 28 },
  { key: 'final_dropoff', header: 'Final Drop-off (Sightseeing)', width: 26 },
  { key: 'flight_info', header: 'Flight Number & Time', width: 22 },
  { key: 'airport_terminal', header: 'Airport Terminal', width: 16 },
  { key: 'cab_type', header: 'Required Cab Type', width: 22 },
  { key: 'assigned_driver', header: 'Assigned Driver', width: 20 },
  { key: 'assigned_vehicle', header: 'Assigned Vehicle', width: 18 },
  { key: 'outside_driver_name', header: 'Outside Driver Name', width: 20 },
  { key: 'outside_driver_phone', header: 'Outside Driver Phone', width: 18 },
  { key: 'outside_vehicle_reg', header: 'Outside Vehicle Reg', width: 18 },
  { key: 'selling_price', header: 'Client Price (INR)', width: 18 },
  { key: 'driver_collect', header: 'Amount Driver Must Collect (INR)', width: 26 },
  { key: 'driver_pay_override', header: 'Driver Pay Override (INR)', width: 22 },
  { key: 'trip_status', header: 'Trip Status', width: 16 },
  { key: 'placard_text', header: 'Placard Text', width: 24 },
  { key: 'special_instructions', header: 'Special Instructions', width: 32 },
];

const normalizeHeader = (h: string): string =>
  h
    .toLowerCase()
    .replace(/\*/g, '')
    .replace(/\(.*?\)/g, '')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');

const HEADER_ALIASES: Record<string, string> = {
  client_organisation: 'organization',
  client_organization: 'organization',
  client: 'organization',
  organisation: 'organization',
  organization: 'organization',
  client_hotel_org: 'organization',
  ordered_by: 'ordered_by',
  ordered_by_contact_person: 'ordered_by',
  ordered_by_front_desk: 'ordered_by',
  trip_date: 'trip_date',
  date: 'trip_date',
  duty_date: 'trip_date',
  pickup_date: 'trip_date',
  pickup_time: 'pickup_time',
  time: 'pickup_time',
  trip_category: 'trip_category',
  category: 'trip_category',
  service_category: 'trip_category',
  guest_name_s: 'guest_names',
  guest_names: 'guest_names',
  guest_name: 'guest_names',
  passenger_name: 'guest_names',
  guest_phone: 'guest_phone',
  guest_contact_number: 'guest_phone',
  guest_whatsapp_phone: 'guest_phone',
  phone: 'guest_phone',
  total_people: 'total_people',
  passengers: 'total_people',
  num_passengers: 'total_people',
  pax: 'total_people',
  pickup_location: 'pickup_location',
  pickup: 'pickup_location',
  drop_off_location: 'dropoff_location',
  dropoff_location: 'dropoff_location',
  sightseeing_locations: 'dropoff_location',
  destination: 'dropoff_location',
  final_drop_off: 'final_dropoff',
  final_dropoff: 'final_dropoff',
  final_drop_off_return: 'final_dropoff',
  flight_number_and_time: 'flight_info',
  flight_number_time: 'flight_info',
  flight_number: 'flight_info',
  flight_info: 'flight_info',
  airport_terminal: 'airport_terminal',
  terminal: 'airport_terminal',
  required_cab_type: 'cab_type',
  cab_type: 'cab_type',
  vehicle_type: 'cab_type',
  assigned_driver: 'assigned_driver',
  driver: 'assigned_driver',
  driver_name: 'assigned_driver',
  assigned_vehicle: 'assigned_vehicle',
  vehicle: 'assigned_vehicle',
  vehicle_number: 'assigned_vehicle',
  outside_driver_name: 'outside_driver_name',
  outside_driver_phone: 'outside_driver_phone',
  outside_vehicle_reg: 'outside_vehicle_reg',
  client_price: 'selling_price',
  trip_selling_price: 'selling_price',
  selling_price: 'selling_price',
  amount_driver_must_collect: 'driver_collect',
  collect_from_guest: 'driver_collect',
  driver_collect: 'driver_collect',
  driver_pay_override: 'driver_pay_override',
  driver_pay_for_this_trip: 'driver_pay_override',
  driver_pay: 'driver_pay_override',
  trip_status: 'trip_status',
  status: 'trip_status',
  placard_text: 'placard_text',
  placard: 'placard_text',
  special_instructions: 'special_instructions',
  notes: 'special_instructions',
  note: 'special_instructions',
};

const parseExcelCellToString = (val: ExcelJS.CellValue, fieldKey?: string): string => {
  if (val === null || val === undefined) return '';
  if (val instanceof Date) {
    if (fieldKey === 'pickup_time') {
      // Excel stores times as Date starting 1899-12-30 UTC
      const hh = String(val.getUTCHours()).padStart(2, '0');
      const mm = String(val.getUTCMinutes()).padStart(2, '0');
      return `${hh}:${mm}`;
    }
    const y = val.getUTCFullYear();
    const m = String(val.getUTCMonth() + 1).padStart(2, '0');
    const d = String(val.getUTCDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  if (typeof val === 'object') {
    if ('result' in val && val.result !== undefined) return String(val.result);
    if ('text' in val && val.text !== undefined) return String(val.text);
    if ('richText' in val && Array.isArray(val.richText)) {
      return val.richText.map(r => r.text).join('');
    }
    return '';
  }
  if (typeof val === 'number' && fieldKey === 'pickup_time' && val >= 0 && val < 1) {
    // Fractional day in Excel (e.g. 0.5 -> 12:00)
    const totalMinutes = Math.round(val * 24 * 60);
    const hh = String(Math.floor(totalMinutes / 60) % 24).padStart(2, '0');
    const mm = String(totalMinutes % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  }
  return String(val).trim();
};

const parseCSVLine = (line: string): string[] => {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
};

const parseCSVText = (text: string): string[][] => {
  const rows: string[][] = [];
  const normalized = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  let current = '';
  let inQuotes = false;
  const lines: string[] = [];

  for (let i = 0; i < normalized.length; i++) {
    const ch = normalized[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
      current += ch;
    } else if (ch === '\n' && !inQuotes) {
      if (current.trim().length > 0) lines.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim().length > 0) lines.push(current);

  for (const line of lines) {
    rows.push(parseCSVLine(line));
  }
  return rows;
};

const normalizeCategory = (rawCat: string): { category: TripCategory; isFallback: boolean } => {
  const c = rawCat.trim().toLowerCase();
  if (!c) return { category: 'Airport Pick-up', isFallback: true };
  if (c.includes('airport') && (c.includes('pick') || c.includes('arrival'))) {
    return { category: 'Airport Pick-up', isFallback: false };
  }
  if (c.includes('airport') && (c.includes('drop') || c.includes('depart'))) {
    return { category: 'Airport Drop', isFallback: false };
  }
  if (c.includes('sight') || c.includes('tour')) {
    return { category: 'Sightseeing', isFallback: false };
  }
  if (c === 'others' || c === 'other' || c.includes('transfer') || c.includes('custom')) {
    return { category: 'Others', isFallback: false };
  }
  if (c.includes('drop only')) {
    return { category: 'Drop Only at Location', isFallback: false };
  }
  if (c.includes('pick-up from') || c.includes('pickup from')) {
    return { category: 'Pick-up from Location', isFallback: false };
  }
  const exact = VALID_CATEGORIES.find(v => v.toLowerCase() === c);
  if (exact) return { category: exact, isFallback: false };
  return { category: 'Others', isFallback: true };
};

const normalizeCabType = (rawCab: string): VehicleType => {
  const c = rawCab.trim().toLowerCase();
  if (!c) return 'Sedan';
  const exact = VALID_CAB_TYPES.find(v => v.toLowerCase() === c);
  if (exact) return exact;
  if (c.includes('innova')) return 'Innova';
  if (c.includes('ertiga')) return 'Ertiga';
  if (c.includes('suv')) return 'SUV';
  if (c.includes('26')) return 'Tempo Traveller 26-seater';
  if (c.includes('17') || c.includes('tempo') || c.includes('traveller')) return 'Tempo Traveller 17-seater';
  if (c.includes('sedan') || c.includes('dzire') || c.includes('etios')) return 'Sedan';
  return 'Other';
};

const normalizeTerminal = (rawTerm: string): AirportTerminal | undefined => {
  const t = rawTerm.trim().toLowerCase();
  if (!t) return undefined;
  if (t.includes('1') || t.includes('dom')) return 'Terminal 1';
  if (t.includes('2') || t.includes('int')) return 'Terminal 2';
  return undefined;
};

const normalizeTime24h = (rawTime: string): string => {
  const trimmed = rawTime.trim();
  if (!trimmed) return '';
  // Compact digits like "930" or "1430"
  if (/^\d{3,4}$/.test(trimmed)) {
    const padded = trimmed.padStart(4, '0');
    const hh = parseInt(padded.slice(0, 2), 10);
    const mm = parseInt(padded.slice(2, 4), 10);
    if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
      return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
    }
  }
  const formatted = formatTime(trimmed);
  if (/^\d{2}:\d{2}$/.test(formatted)) {
    const [hh, mm] = formatted.split(':').map(n => parseInt(n, 10));
    if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59) {
      return formatted;
    }
  }
  return '';
};

const parseMoney = (raw: string): number => {
  if (!raw) return 0;
  const cleaned = raw.replace(/[₹,\s]/g, '');
  const n = parseFloat(cleaned);
  return isNaN(n) || n < 0 ? 0 : n;
};

export const bulkTripImportService = {
  async downloadTemplate(
    organizations: Organization[],
    drivers: DriverEmployee[],
    vehicles: Vehicle[]
  ): Promise<void> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'Varkala Holidays';
    workbook.created = new Date();

    const ws = workbook.addWorksheet('Bulk Upload Trips', {
      properties: { tabColor: { argb: 'FF1E3A8A' } },
      views: [{ state: 'frozen', ySplit: 1 }],
    });

    ws.columns = TEMPLATE_COLUMNS.map(col => ({
      header: col.header,
      key: col.key,
      width: col.width,
    }));

    // Style header row
    const headerRow = ws.getRow(1);
    headerRow.height = 28;
    headerRow.eachCell((cell, colNumber) => {
      const isRequired = TEMPLATE_COLUMNS[colNumber - 1]?.header.includes('*');
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10, name: 'Arial' };
      cell.fill = {
        type: 'pattern',
        pattern: 'solid',
        fgColor: { argb: isRequired ? 'FF1E3A8A' : 'FF334155' },
      };
      cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        left: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        right: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      };
    });

    const sampleOrg = organizations[0]?.name || 'Cliff Stories Resort';
    const sampleDriver = drivers[0]?.full_name || '';
    const sampleVeh = vehicles[0]?.registration_number || '';
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    const tomorrowYmd = tomorrow.toISOString().split('T')[0];

    // Add 2 clear example rows
    ws.addRow({
      organization: sampleOrg,
      ordered_by: 'Front Desk',
      trip_date: tomorrowYmd,
      pickup_time: '09:30',
      trip_category: 'Airport Pick-up',
      guest_names: 'John Doe, Sarah Smith',
      guest_phone: '+44 7700900077',
      total_people: 2,
      pickup_location: 'Trivandrum Airport (TRV)',
      dropoff_location: sampleOrg,
      final_dropoff: '',
      flight_info: 'EK 522 at 09:00',
      airport_terminal: 'Terminal 2',
      cab_type: 'Sedan',
      assigned_driver: sampleDriver,
      assigned_vehicle: sampleVeh,
      outside_driver_name: '',
      outside_driver_phone: '',
      outside_vehicle_reg: '',
      selling_price: 2500,
      driver_collect: 2500,
      driver_pay_override: 500,
      trip_status: sampleDriver ? 'Assigned' : 'Confirmed',
      placard_text: `${sampleOrg.toUpperCase()} - JOHN DOE`,
      special_instructions: 'Flight arrival pickup with placard',
    });

    ws.addRow({
      organization: sampleOrg,
      ordered_by: 'Manager',
      trip_date: tomorrowYmd,
      pickup_time: '14:00',
      trip_category: 'Sightseeing',
      guest_names: 'Maria Schmidt',
      guest_phone: '+49 1512345678',
      total_people: 3,
      pickup_location: sampleOrg,
      dropoff_location: 'Jatayu Earth Center, Varkala Cliff, Munroe Island',
      final_dropoff: `Return to ${sampleOrg}`,
      flight_info: '',
      airport_terminal: '',
      cab_type: 'Innova',
      assigned_driver: '',
      assigned_vehicle: '',
      outside_driver_name: '',
      outside_driver_phone: '',
      outside_vehicle_reg: '',
      selling_price: 4000,
      driver_collect: 0,
      driver_pay_override: '',
      trip_status: 'Confirmed',
      placard_text: '',
      special_instructions: 'No collection - Hotel monthly billing',
    });

    // Apply clean formatting & dropdown data validation on rows 2..200
    for (let r = 2; r <= 200; r++) {
      // Category dropdown (col 5)
      ws.getCell(r, 5).dataValidation = {
        type: 'list',
        allowBlank: true,
        formulae: ['"Airport Pick-up,Airport Drop,Sightseeing,Others,Pick-up from Location,Drop Only at Location"'],
      };
      // Terminal dropdown (col 13)
      ws.getCell(r, 13).dataValidation = {
        type: 'list',
        allowBlank: true,
        formulae: ['"Terminal 1,Terminal 2"'],
      };
      // Cab Type dropdown (col 14)
      ws.getCell(r, 14).dataValidation = {
        type: 'list',
        allowBlank: true,
        formulae: ['"Sedan,SUV,Innova,Ertiga,Tempo Traveller 17-seater,Tempo Traveller 26-seater,Other"'],
      };
      // Status dropdown (col 23)
      ws.getCell(r, 23).dataValidation = {
        type: 'list',
        allowBlank: true,
        formulae: ['"Confirmed,Assigned,Pending Approval,Completed,Cancelled"'],
      };
    }

    // Sheet 2: Reference lists for exact matching
    const wsRef = workbook.addWorksheet('Reference Guide', {
      properties: { tabColor: { argb: 'FF059669' } },
    });

    wsRef.columns = [
      { header: 'Active Clients / Organisations', width: 32 },
      { header: 'Active Drivers (Name)', width: 26 },
      { header: 'Driver Phone', width: 18 },
      { header: 'Vehicles (Reg Number)', width: 22 },
      { header: 'Vehicle Type', width: 22 },
    ];

    const refHeader = wsRef.getRow(1);
    refHeader.eachCell(cell => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF059669' } };
    });

    const maxRefRows = Math.max(organizations.length, drivers.length, vehicles.length, 1);
    for (let i = 0; i < maxRefRows; i++) {
      wsRef.addRow([
        organizations[i]?.name || '',
        drivers[i]?.full_name || '',
        drivers[i]?.phone || '',
        vehicles[i]?.registration_number || '',
        vehicles[i]?.vehicle_type || '',
      ]);
    }

    const buffer = await workbook.xlsx.writeBuffer();
    const blob = new Blob([buffer], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Varkala_Holidays_Bulk_Trips_Template.xlsx`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  },

  async parseFile(
    file: File,
    context: {
      organizations: Organization[];
      drivers: DriverEmployee[];
      vehicles: Vehicle[];
      existingTrips: Trip[];
    }
  ): Promise<BulkParseResult> {
    const ext = file.name.split('.').pop()?.toLowerCase();
    let headerKeys: string[] = [];
    let rawRecords: { rowNumber: number; values: Record<string, string> }[] = [];

    if (ext === 'csv' || ext === 'txt') {
      const text = await file.text();
      const matrix = parseCSVText(text);
      if (matrix.length < 2) {
        throw new Error('CSV file must have a header row and at least one trip row.');
      }
      headerKeys = matrix[0].map(h => HEADER_ALIASES[normalizeHeader(h)] || normalizeHeader(h));
      for (let i = 1; i < matrix.length; i++) {
        const lineVals = matrix[i];
        if (!lineVals.some(v => v.trim() !== '')) continue;
        const rec: Record<string, string> = {};
        headerKeys.forEach((k, idx) => {
          if (k) rec[k] = (lineVals[idx] || '').trim();
        });
        rawRecords.push({ rowNumber: i + 1, values: rec });
      }
    } else {
      const buffer = await file.arrayBuffer();
      const workbook = new ExcelJS.Workbook();
      await workbook.xlsx.load(buffer);

      // Prefer sheet named 'Bulk Upload Trips' or 'Trips', otherwise first sheet
      const ws =
        workbook.getWorksheet('Bulk Upload Trips') ||
        workbook.getWorksheet('Trips') ||
        workbook.worksheets[0];

      if (!ws) {
        throw new Error('No readable worksheet found in the Excel file.');
      }

      const headerRow = ws.getRow(1);
      const colCount = ws.columnCount || headerRow.cellCount;
      headerKeys = [];
      for (let c = 1; c <= colCount; c++) {
        const rawH = parseExcelCellToString(headerRow.getCell(c).value);
        const norm = normalizeHeader(rawH);
        headerKeys[c] = HEADER_ALIASES[norm] || norm;
      }

      ws.eachRow((row, rowNumber) => {
        if (rowNumber === 1) return;
        const rec: Record<string, string> = {};
        let hasAnyValue = false;
        for (let c = 1; c < headerKeys.length; c++) {
          const key = headerKeys[c];
          if (!key) continue;
          const strVal = parseExcelCellToString(row.getCell(c).value, key);
          if (strVal) hasAnyValue = true;
          rec[key] = strVal;
        }
        if (hasAnyValue) {
          rawRecords.push({ rowNumber, values: rec });
        }
      });
    }

    if (rawRecords.length === 0) {
      throw new Error('No trip rows found in the uploaded file.');
    }

    const existingFingerprints = new Set(
      context.existingTrips.map(t => {
        const d = normalizeToYMD(t.trip_date || t.pickup_date);
        const tm = normalizeTime24h(t.pickup_time || '');
        const g = (t.guest_names || t.customer_name || '').trim().toLowerCase();
        return `${d}|${tm}|${g}`;
      })
    );
    const seenInFile = new Set<string>();

    const parsedRows: ParsedTripRow[] = rawRecords.map(({ rowNumber, values }) => {
      const errors: string[] = [];
      const warnings: string[] = [];

      // 1. Date & Time
      const tripDate = normalizeToYMD(values.trip_date || '');
      if (!tripDate) {
        errors.push(`Invalid or missing Trip Date ("${values.trip_date || ''}"). Use YYYY-MM-DD or DD/MM/YYYY.`);
      }

      const pickupTime = normalizeTime24h(values.pickup_time || '');
      if (!pickupTime) {
        errors.push(`Invalid or missing Pickup Time ("${values.pickup_time || ''}"). Use 24-hr HH:MM (e.g. 14:30).`);
      }

      // 2. Category
      const { category: tripCategory, isFallback: catFallback } = normalizeCategory(values.trip_category || '');
      if (catFallback && values.trip_category) {
        warnings.push(`Unknown category "${values.trip_category}" mapped to "${tripCategory}".`);
      }

      // 3. Guest & Route
      const guestNames = (values.guest_names || '').trim();
      if (!guestNames) errors.push('Missing Guest Name(s).');

      const pickupLocation = (values.pickup_location || '').trim();
      if (!pickupLocation) errors.push('Missing Pickup Location.');

      const dropoffLocation = (values.dropoff_location || '').trim();
      if (!dropoffLocation) errors.push('Missing Drop-off / Sightseeing Location.');

      // 4. Organization lookup
      const rawOrg = (values.organization || '').trim();
      let matchedOrg: Organization | undefined;
      if (rawOrg) {
        const lowerOrg = rawOrg.toLowerCase();
        matchedOrg =
          context.organizations.find(o => o.name.trim().toLowerCase() === lowerOrg) ||
          context.organizations.find(o => o.name.trim().toLowerCase().includes(lowerOrg));
        if (!matchedOrg) {
          warnings.push(`Client "${rawOrg}" not found; will default to first active organization.`);
        }
      } else {
        warnings.push('No Client specified; will default to first active organization.');
      }

      // 5. Driver & Vehicle lookup
      const rawDriver = (values.assigned_driver || '').trim();
      let matchedDriver: DriverEmployee | undefined;
      if (rawDriver) {
        const lowerDrv = rawDriver.toLowerCase();
        const drvDigits = rawDriver.replace(/[^0-9]/g, '');
        matchedDriver = context.drivers.find(
          d =>
            d.full_name.trim().toLowerCase() === lowerDrv ||
            (d.username && d.username.trim().toLowerCase() === lowerDrv) ||
            (drvDigits.length >= 8 && (d.phone || '').replace(/[^0-9]/g, '').includes(drvDigits))
        );
        if (!matchedDriver) {
          warnings.push(`Registered driver "${rawDriver}" not found; trip will remain unassigned.`);
        }
      }

      const rawVeh = (values.assigned_vehicle || '').trim();
      let matchedVehicle: Vehicle | undefined;
      if (rawVeh) {
        const cleanVeh = rawVeh.replace(/[^a-zA-Z0-9]/g, '').toLowerCase();
        matchedVehicle = context.vehicles.find(
          v => v.registration_number.replace(/[^a-zA-Z0-9]/g, '').toLowerCase() === cleanVeh
        );
        if (!matchedVehicle) {
          warnings.push(`Vehicle "${rawVeh}" not found in fleet.`);
        }
      }

      // 6. Airport & Cab details
      const terminal = normalizeTerminal(values.airport_terminal || '');
      const cabType = normalizeCabType(values.cab_type || '');
      const totalPeople = Math.max(1, parseInt(values.total_people || '1', 10) || 1);

      // 7. Financials
      const sellingPrice = parseMoney(values.selling_price || '');
      const driverCollect = parseMoney(values.driver_collect || '');
      const driverPayOverride = values.driver_pay_override ? parseMoney(values.driver_pay_override) : undefined;
      const collectionRule = driverCollect > 0 ? 'Collect' : 'Do not collect';

      const outsideName = (values.outside_driver_name || '').trim();
      const outsidePhone = (values.outside_driver_phone || '').trim();
      const outsideVeh = (values.outside_vehicle_reg || '').trim();

      let tripStatus = (values.trip_status || '').trim();
      if (!tripStatus) {
        tripStatus = matchedDriver || outsideName ? 'Assigned' : 'Confirmed';
      }

      // 8. Duplicate detection
      const fingerprint = `${tripDate}|${pickupTime}|${guestNames.toLowerCase()}`;
      const isDuplicate = Boolean(
        tripDate && pickupTime && guestNames && (existingFingerprints.has(fingerprint) || seenInFile.has(fingerprint))
      );
      if (isDuplicate) {
        warnings.push('Possible duplicate: matching Date + Time + Guest already exists.');
      }
      if (tripDate && pickupTime && guestNames) {
        seenInFile.add(fingerprint);
      }

      const status: 'valid' | 'warning' | 'error' =
        errors.length > 0 ? 'error' : warnings.length > 0 ? 'warning' : 'valid';

      const input: CreateTripInput = {
        organization_id: matchedOrg?.id || context.organizations[0]?.id,
        ordered_by: (values.ordered_by || '').trim() || matchedOrg?.contact_person || 'Front Desk',
        trip_date: tripDate,
        pickup_date: tripDate,
        pickup_time: pickupTime,
        trip_category: tripCategory,
        guest_names: guestNames,
        customer_name: guestNames,
        guest_contact_number: (values.guest_phone || '').trim() || undefined,
        customer_phone: (values.guest_phone || '').trim() || undefined,
        total_people: totalPeople,
        num_passengers: totalPeople,
        pickup_location: pickupLocation,
        dropoff_location: dropoffLocation,
        destination: dropoffLocation,
        final_dropoff: (values.final_dropoff || '').trim() || undefined,
        flight_number_and_time: (values.flight_info || '').trim() || undefined,
        airport_terminal: terminal,
        required_cab_type: cabType,
        assigned_driver_id: matchedDriver?.id,
        assigned_vehicle_id: matchedVehicle?.id,
        outside_driver_name: outsideName || undefined,
        outside_driver_phone: outsidePhone || undefined,
        outside_vehicle_reg: outsideVeh || undefined,
        trip_selling_price: sellingPrice,
        amount_driver_must_collect: driverCollect,
        amount_to_collect: driverCollect,
        collection_rule: collectionRule,
        driver_trip_pay_override: driverPayOverride,
        driver_charge: driverPayOverride,
        trip_status: tripStatus as any,
        placard_text: (values.placard_text || '').trim() || undefined,
        special_instructions: (values.special_instructions || '').trim() || undefined,
      };

      return {
        rowNumber,
        status,
        selected: status !== 'error' && !isDuplicate,
        isDuplicate,
        errors,
        warnings,
        raw: values,
        resolvedOrgName: matchedOrg?.name || context.organizations[0]?.name || 'Default Org',
        resolvedDriverName: matchedDriver?.full_name || (outsideName ? `${outsideName} (Outside)` : 'Unassigned'),
        resolvedVehicleReg: matchedVehicle?.registration_number || outsideVeh || '-',
        input,
      };
    });

    return {
      rows: parsedRows,
      totalRows: parsedRows.length,
      validCount: parsedRows.filter(r => r.status === 'valid').length,
      warningCount: parsedRows.filter(r => r.status === 'warning').length,
      errorCount: parsedRows.filter(r => r.status === 'error').length,
      duplicateCount: parsedRows.filter(r => r.isDuplicate).length,
    };
  },

  async importRows(
    rows: ParsedTripRow[],
    createdBy: string,
    onProgress?: (done: number, total: number) => void
  ): Promise<BulkImportSummary> {
    const selectedRows = rows.filter(r => r.selected && r.status !== 'error');
    const createdTrips: Trip[] = [];
    const failures: { rowNumber: number; guest: string; reason: string }[] = [];

    for (let i = 0; i < selectedRows.length; i++) {
      const row = selectedRows[i];
      try {
        // Sequential insert guarantees sequential VH-XXXX numbering without race conditions
        const created = await tripService.create(row.input, createdBy);
        createdTrips.push(created);
      } catch (err: any) {
        failures.push({
          rowNumber: row.rowNumber,
          guest: row.input.guest_names || 'Unknown',
          reason: err?.message || 'Database insert error',
        });
      }
      onProgress?.(i + 1, selectedRows.length);
    }

    return {
      totalAttempted: selectedRows.length,
      successCount: createdTrips.length,
      failedCount: failures.length,
      createdTrips,
      failures,
    };
  },
};
