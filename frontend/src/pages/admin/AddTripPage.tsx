import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import {
  Car,
  Calendar,
  Clock,
  Phone,
  User,
  MapPin,
  Plane,
  IndianRupee,
  Users,
  Copy,
  Check,
  ArrowLeft,
  Sparkles,
  Building2,
  Truck,
  MessageSquare,
  ShieldCheck,
  UserCheck,
  UserPlus,
  Eye,
  EyeOff,
  Share2,
  CheckCircle2,
  PlusCircle,
  FileText,
  Plus,
  Trash2,
  Layers,
  Split,
  AlertCircle,
  Upload,
} from 'lucide-react';
import { tripService } from '../../services/tripService';
import { driverService } from '../../services/driverService';
import { organizationService, vehicleService } from '../../services/adminOperationsService';
import BulkTripUploadModal from '../../components/admin/BulkTripUploadModal';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import {
  Driver,
  Organization,
  Vehicle,
  TripCategory,
  VehicleType,
  AirportTerminal,
  CollectionRule,
  Trip,
} from '../../types';
import {
  generatePlacardText,
  formatINR,
  formatDate,
  formatTime,
  generateDriverDispatchMessage,
  formatWhatsAppShareUrl,
  embedTripBilling,
} from '../../utils/formatters';
import LoadingSpinner from '../../components/ui/LoadingSpinner';
import Modal from '../../components/ui/Modal';
import TimePicker24h from '../../components/ui/TimePicker24h';

export interface GuestItem {
  id: string;
  name: string;
  phone: string;
  flightNoAndTime?: string;
  terminal?: AirportTerminal | '';
}

export interface FlightItem {
  id: string;
  flightNoAndTime: string;
  terminal?: AirportTerminal | '';
}

export interface MultiCabItem {
  id: string;
  cabLabel: string;
  vehicleType: VehicleType;
  assignedVehicleId: string;
  assignmentMode: 'registered' | 'outside';
  assignedDriverId: string;
  driverTripPay: number | '';
  driverPayMode?: 'set_now' | 'settle_later';
  amountToCollect: number | '';
  sellingPriceShare: number | '';
  outsideDriverName: string;
  outsideDriverPhone: string;
  outsideVehicleReg: string;
  outsideVehicleType: VehicleType;
}

export interface CreatedTripResultItem {
  trip: Trip;
  cabLabel: string;
  dispatchMessage: string;
  driverPhone?: string;
  driverName?: string;
}

interface CategoryOption {
  id: TripCategory;
  label: string;
  desc: string;
  badge?: string;
}

const PRIMARY_CATEGORIES: CategoryOption[] = [
  {
    id: 'Airport Pick-up',
    label: 'Airport Pick-up',
    desc: 'Arrival pickup with airport name board',
    badge: 'Placard Enabled',
  },
  {
    id: 'Airport Drop',
    label: 'Airport Drop',
    desc: 'Departure drop to airport terminal',
  },
  {
    id: 'Sightseeing',
    label: 'Sightseeing',
    desc: 'Day tour, cliff, beaches & attractions',
  },
  {
    id: 'Others',
    label: 'Others',
    desc: 'Point-to-point transfer or custom duty',
  },
];

const VEHICLE_TYPES: VehicleType[] = [
  'Sedan',
  'SUV',
  'Innova',
  'Ertiga',
  'Tempo Traveller 17-seater',
  'Tempo Traveller 26-seater',
  'Other',
];

const SIGHTSEEING_SUGGESTIONS = [
  'Jatayu Earth Center',
  'Golden Island',
  'Munroe Island',
  'Varkala Cliff',
  'Kappil Beach',
  'Kanyakumari',
  'Neyyar Dam',
  'Kovalam',
  'Padmanabhaswamy Temple',
];

const AddTripPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, profile } = useAuth();

  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(false);
  const [copiedPlacard, setCopiedPlacard] = useState(false);

  // Form State
  const today = new Date().toISOString().split('T')[0];
  const [organizationId, setOrganizationId] = useState('');
  const [orderedBy, setOrderedBy] = useState('Front Desk');
  const [tripCategory, setTripCategory] = useState<TripCategory>('Airport Pick-up');
  const [tripDate, setTripDate] = useState(today);
  const [pickupTime, setPickupTime] = useState('');

  // Guest Details
  const [guestNames, setGuestNames] = useState('');
  const [guestContact, setGuestContact] = useState('');
  const [totalPeople, setTotalPeople] = useState(1);
  const [specialInstructions, setSpecialInstructions] = useState('');

  // Multiple Guests State
  const [isMultiGuest, setIsMultiGuest] = useState(false);
  const [guestList, setGuestList] = useState<GuestItem[]>([
    { id: 'g-1', name: '', phone: '', flightNoAndTime: '', terminal: '' },
  ]);

  // Routing
  const [pickupLocation, setPickupLocation] = useState('Trivandrum Airport (TRV)');
  const [dropoffLocation, setDropoffLocation] = useState('');
  const [finalDropoff, setFinalDropoff] = useState('');
  const [flightNumberAndTime, setFlightNumberAndTime] = useState('');
  const [airportTerminal, setAirportTerminal] = useState<AirportTerminal | ''>('');
  const [requiredCabType, setRequiredCabType] = useState<VehicleType>('Sedan');

  // Multiple Flights State
  const [isMultiFlight, setIsMultiFlight] = useState(false);
  const [flightList, setFlightList] = useState<FlightItem[]>([
    { id: 'f-1', flightNoAndTime: '', terminal: '' },
  ]);

  // Fleet Mode: 'single' | 'multi' (Convoy)
  const [fleetMode, setFleetMode] = useState<'single' | 'multi'>('single');
  const [multiCabs, setMultiCabs] = useState<MultiCabItem[]>([
    {
      id: 'c-1',
      cabLabel: 'Cab 1 (Lead Vehicle)',
      vehicleType: 'Sedan',
      assignedVehicleId: '',
      assignmentMode: 'registered',
      assignedDriverId: '',
      driverTripPay: 500,
      driverPayMode: 'set_now',
      amountToCollect: 2500,
      sellingPriceShare: 1500,
      outsideDriverName: '',
      outsideDriverPhone: '',
      outsideVehicleReg: '',
      outsideVehicleType: 'Sedan',
    },
    {
      id: 'c-2',
      cabLabel: 'Cab 2 (Second Vehicle)',
      vehicleType: 'Ertiga',
      assignedVehicleId: '',
      assignmentMode: 'registered',
      assignedDriverId: '',
      driverTripPay: 500,
      driverPayMode: 'set_now',
      amountToCollect: 0,
      sellingPriceShare: 1500,
      outsideDriverName: '',
      outsideDriverPhone: '',
      outsideVehicleReg: '',
      outsideVehicleType: 'Ertiga',
    },
  ]);
  const [multiCabPriceSplit, setMultiCabPriceSplit] = useState<'equal' | 'lead_only'>('equal');

  // Crew & Fleet Assignment Mode: 'registered' | 'outside'
  const [assignmentMode, setAssignmentMode] = useState<'registered' | 'outside'>('registered');
  const [assignedDriverId, setAssignedDriverId] = useState('');
  const [assignedVehicleId, setAssignedVehicleId] = useState('');

  // Outside Driver Manual Inputs
  const [outsideDriverName, setOutsideDriverName] = useState('');
  const [outsideDriverPhone, setOutsideDriverPhone] = useState('');
  const [outsideVehicleReg, setOutsideVehicleReg] = useState('');
  const [outsideVehicleType, setOutsideVehicleType] = useState<VehicleType>('Sedan');

  // Financials: Trip Cost (Confidential Admin) vs Amount Driver Collects (Driver View)
  const [tripSellingPrice, setTripSellingPrice] = useState<number | ''>(2500);
  const [collectionRule, setCollectionRule] = useState<CollectionRule>('Collect');
  const [amountDriverMustCollect, setAmountDriverMustCollect] = useState<number | ''>(2500);
  const [driverTripPay, setDriverTripPay] = useState<number | ''>(800);
  const [driverPayMode, setDriverPayMode] = useState<'set_now' | 'settle_later'>('set_now');
  const [advancePaid, setAdvancePaid] = useState<number | ''>(0);
  const [billingStatus, setBillingStatus] = useState<'Pending' | 'Paid'>('Pending');

  // Placard text (Manually entered for Airport Pickup)
  const [placardText, setPlacardText] = useState('');
  const [isPlacardCustomized, setIsPlacardCustomized] = useState(false);

  // Success Dispatch Modal State (Single or Multi-Cab)
  const [createdTripResult, setCreatedTripResult] = useState<CreatedTripResultItem | null>(null);
  const [createdTripResults, setCreatedTripResults] = useState<CreatedTripResultItem[]>([]);
  const [activeDispatchTab, setActiveDispatchTab] = useState(0);
  const [copiedDispatch, setCopiedDispatch] = useState(false);

  // Bulk Upload Modal
  const [isBulkUploadOpen, setIsBulkUploadOpen] = useState(false);
  const [existingTrips, setExistingTrips] = useState<Trip[]>([]);

  const isAirportPickup = tripCategory === 'Airport Pick-up';
  const isAirport = tripCategory === 'Airport Pick-up' || tripCategory === 'Airport Drop';
  const isRoundTrip = tripCategory === 'Sightseeing';

  useEffect(() => {
    Promise.all([
      organizationService.getAll(),
      driverService.getAll(),
      vehicleService.getAll(),
      tripService.getAll(),
    ]).then(([orgList, drvList, vehList, trpList]) => {
      setOrganizations(orgList);
      // No default client/hotel/org - user selects from dropdown

      const activeDrivers = drvList.filter(d => d.status === 'Active' || d.employment_status === 'active');
      setDrivers(activeDrivers);
      // No default driver - user selects from dropdown

      const activeVehicles = vehList.filter(v => v.status === 'Available');
      setVehicles(activeVehicles);
      setExistingTrips(trpList);
    });
  }, []);

  // Update placard when guest name changes ONLY IF admin hasn't customized it manually
  useEffect(() => {
    if (guestNames.trim() && !isPlacardCustomized && isAirportPickup) {
      setPlacardText(guestNames.trim().toUpperCase());
    }
  }, [guestNames, isAirportPickup, isPlacardCustomized]);

  // Adjust routing presets based on category selection
  const handleCategoryChange = (cat: TripCategory) => {
    setTripCategory(cat);
    if (cat === 'Airport Pick-up') {
      setPickupLocation('Trivandrum Airport (TRV)');
      setDropoffLocation('');
      if (guestNames.trim()) {
        setPlacardText(guestNames.trim().toUpperCase());
      }
    } else if (cat === 'Airport Drop') {
      setPickupLocation('');
      setDropoffLocation('Trivandrum Airport (TRV)');
    } else if (cat === 'Sightseeing') {
      setPickupLocation('');
      setDropoffLocation('');
      setFinalDropoff('');
    } else {
      setPickupLocation('');
      setDropoffLocation('');
      setFinalDropoff('');
    }
  };

  const toggleSightseeingLocation = (loc: string) => {
    const currentList = dropoffLocation
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);

    const lower = loc.toLowerCase();
    const existsIndex = currentList.findIndex(s => s.toLowerCase() === lower);

    let updatedList: string[];
    if (existsIndex >= 0) {
      updatedList = currentList.filter((_, idx) => idx !== existsIndex);
    } else {
      updatedList = [...currentList, loc];
    }

    setDropoffLocation(updatedList.join(', '));
  };

  const isSightseeingSpotSelected = (loc: string) => {
    const currentList = dropoffLocation
      .split(',')
      .map(s => s.trim().toLowerCase())
      .filter(Boolean);
    return currentList.includes(loc.toLowerCase());
  };

  // Sync collection amount with collection rule
  useEffect(() => {
    if (collectionRule === 'Do not collect') {
      setAmountDriverMustCollect(0);
    } else if (collectionRule === 'Collect' && amountDriverMustCollect === 0) {
      setAmountDriverMustCollect(tripSellingPrice || 0);
    }
  }, [collectionRule, tripSellingPrice]);

  const handleCopyPlacard = () => {
    navigator.clipboard.writeText(placardText);
    setCopiedPlacard(true);
    setTimeout(() => setCopiedPlacard(false), 2000);
  };

  const handleCopyDispatch = (textToCopy?: string) => {
    const text = textToCopy || createdTripResults[activeDispatchTab]?.dispatchMessage;
    if (!text) return;
    navigator.clipboard.writeText(text);
    setCopiedDispatch(true);
    setTimeout(() => setCopiedDispatch(false), 2500);
  };

  const handleAddGuest = () => {
    setGuestList(prev => [
      ...prev,
      { id: `g-${Date.now()}`, name: '', phone: '', flightNoAndTime: '', terminal: airportTerminal || '' },
    ]);
  };

  const handleRemoveGuest = (id: string) => {
    if (guestList.length <= 1) return;
    const next = guestList.filter(g => g.id !== id);
    setGuestList(next);
    const validNames = next.map(g => g.name.trim()).filter(Boolean);
    const validContacts = next.map(g => `${g.name.trim() ? `${g.name.trim()}: ` : ''}${g.phone.trim()}`).filter(g => g.replace(/:\s*$/, '').trim());
    setGuestNames(validNames.join(', '));
    setGuestContact(validContacts.join(' | '));
    setTotalPeople(Math.max(1, next.length));

    // Update flight summary from remaining guests
    const validFlights = next
      .filter(g => (g.flightNoAndTime || '').trim())
      .map(g => `${g.name.trim() ? `${g.name.trim()}: ` : ''}${g.flightNoAndTime?.trim()}${g.terminal ? ` (${g.terminal})` : ''}`);
    if (validFlights.length > 0) {
      setFlightNumberAndTime(validFlights.join(' / '));
    }
  };

  const handleGuestChange = (id: string, field: 'name' | 'phone' | 'flightNoAndTime' | 'terminal', val: string) => {
    setGuestList(prev => {
      const next = prev.map(g => (g.id === id ? { ...g, [field]: val } : g));
      const validNames = next.map(g => g.name.trim()).filter(Boolean);
      const validContacts = next.map(g => `${g.name.trim() ? `${g.name.trim()}: ` : ''}${g.phone.trim()}`).filter(g => g.replace(/:\s*$/, '').trim());
      setGuestNames(validNames.join(', '));
      setGuestContact(validContacts.join(' | '));
      setTotalPeople(Math.max(1, next.length));

      // Derive flight summary
      const validFlights = next
        .filter(g => (g.flightNoAndTime || '').trim())
        .map(g => `${g.name.trim() ? `${g.name.trim()}: ` : ''}${g.flightNoAndTime?.trim()}${g.terminal ? ` (${g.terminal})` : ''}`);
      if (validFlights.length > 0) {
        setFlightNumberAndTime(validFlights.join(' / '));
      }
      return next;
    });
  };

  const handleAddFlight = () => {
    setFlightList(prev => [...prev, { id: `f-${Date.now()}`, flightNoAndTime: '', terminal: 'Terminal 2' }]);
  };

  const handleRemoveFlight = (id: string) => {
    if (flightList.length <= 1) return;
    const next = flightList.filter(f => f.id !== id);
    setFlightList(next);
    const validFlights = next.map(f => `${f.flightNoAndTime.trim()}${f.terminal ? ` (${f.terminal})` : ''}`).filter(Boolean);
    setFlightNumberAndTime(validFlights.join(' / '));
  };

  const handleFlightChange = (id: string, field: 'flightNoAndTime' | 'terminal', val: string) => {
    setFlightList(prev => {
      const next = prev.map(f => (f.id === id ? { ...f, [field]: val } : f));
      const validFlights = next.map(f => `${f.flightNoAndTime.trim()}${f.terminal ? ` (${f.terminal})` : ''}`).filter(Boolean);
      setFlightNumberAndTime(validFlights.join(' / '));
      return next;
    });
  };

  const handleAddCab = () => {
    const nextIdx = multiCabs.length + 1;
    const newCab: MultiCabItem = {
      id: `c-${Date.now()}`,
      cabLabel: `Cab ${nextIdx}`,
      vehicleType: 'Sedan',
      assignedVehicleId: vehicles[0]?.id || '',
      assignmentMode: 'registered',
      assignedDriverId: '',
      driverTripPay: 500,
      driverPayMode: 'set_now',
      amountToCollect: 0,
      sellingPriceShare: 1500,
      outsideDriverName: '',
      outsideDriverPhone: '',
      outsideVehicleReg: '',
      outsideVehicleType: 'Sedan',
    };
    setMultiCabs(prev => [...prev, newCab]);
  };

  const handleRemoveCab = (id: string) => {
    if (multiCabs.length <= 2) {
      alert('A convoy booking requires at least 2 vehicles. Otherwise, switch back to Single Vehicle mode.');
      return;
    }
    setMultiCabs(prev => prev.filter(c => c.id !== id));
  };

  const handleCabUpdate = (id: string, updates: Partial<MultiCabItem>) => {
    setMultiCabs(prev => prev.map(c => (c.id === id ? { ...c, ...updates } : c)));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!guestNames.trim()) {
      alert('Please enter guest name(s)');
      return;
    }

    if (!organizationId) {
      alert('Please select a Client / Hotel / Organization');
      return;
    }

    const effectiveOrgId = organizationId;

    // Derive passenger-level or single flight info
    const effectiveFlightList = isMultiGuest
      ? guestList
        .filter(g => (g.flightNoAndTime || '').trim())
        .map(g => ({
          flightNoAndTime: `${g.name.trim() ? `${g.name.trim()}: ` : ''}${g.flightNoAndTime?.trim()}`,
          terminal: (g.terminal || airportTerminal || undefined) as AirportTerminal | undefined,
        }))
      : flightNumberAndTime
        ? [{ flightNoAndTime: flightNumberAndTime, terminal: (airportTerminal || undefined) as AirportTerminal | undefined }]
        : undefined;

    const effectiveFlightNumberAndTime = isMultiGuest
      ? guestList
        .filter(g => (g.flightNoAndTime || '').trim())
        .map(g => `${g.name.trim() ? `${g.name.trim()}: ` : ''}${g.flightNoAndTime?.trim()}${g.terminal ? ` (${g.terminal})` : ''}`)
        .join(' / ') || flightNumberAndTime || undefined
      : flightNumberAndTime || undefined;

    // ─────────────────────────────────────────────────────────────
    // MULTI-CAB / CONVOY CREATION MODE
    // ─────────────────────────────────────────────────────────────
    if (fleetMode === 'multi') {
      for (let i = 0; i < multiCabs.length; i++) {
        const c = multiCabs[i];
        if (c.assignmentMode === 'outside') {
          if (!c.outsideDriverName.trim()) {
            alert(`Please enter outside driver name for ${c.cabLabel}`);
            return;
          }
          if (!c.outsideVehicleReg.trim()) {
            alert(`Please enter vehicle registration number for ${c.cabLabel}`);
            return;
          }
        }
      }

      setLoading(true);
      try {
        const results: CreatedTripResultItem[] = [];

        // 1. Calculate base trip number (e.g. VH-0010)
        let baseNum = 'VH-0001';
        try {
          const { data: latestTrips } = await supabase
            .from('trips')
            .select('trip_number')
            .order('trip_number', { ascending: false })
            .limit(100);

          let maxNum = 0;
          if (latestTrips && latestTrips.length > 0) {
            for (const t of latestTrips) {
              const m = (t.trip_number || '').match(/(\d+)/);
              if (m) {
                const n = parseInt(m[1], 10);
                if (n > maxNum) maxNum = n;
              }
            }
          }
          baseNum = `VH-${String(maxNum + 1).padStart(4, '0')}`;
        } catch (err) {
          console.warn('Trip number detection error:', err);
        }

        const totalClientPrice = Number(tripSellingPrice) || 0;

        for (let i = 0; i < multiCabs.length; i++) {
          const c = multiCabs[i];
          const suffix = String.fromCharCode(65 + i); // 'A', 'B', 'C'
          const tripNumber = `${baseNum}-${suffix}`;

          const selectedDriver = drivers.find(d => d.id === c.assignedDriverId);
          const selectedVehicle = vehicles.find(v => v.id === c.assignedVehicleId);

          const effectiveDriverName = c.assignmentMode === 'outside'
            ? c.outsideDriverName.trim()
            : (selectedDriver?.full_name || 'Driver');

          const effectiveDriverPhone = c.assignmentMode === 'outside'
            ? c.outsideDriverPhone.trim()
            : selectedDriver?.phone;

          const effectiveVehicleReg = c.assignmentMode === 'outside'
            ? c.outsideVehicleReg.trim()
            : selectedVehicle?.registration_number;

          const cabSellingPrice = multiCabPriceSplit === 'equal'
            ? Math.round(totalClientPrice / multiCabs.length)
            : (i === 0 ? totalClientPrice : 0);

          const isCabSettleLater = c.driverPayMode === 'settle_later';
          const effectiveCabPay = isCabSettleLater ? 0 : (Number(c.driverTripPay) || 0);
          const cabPayNote = isCabSettleLater ? '[DRIVER_PAY_STATUS: Settle Later]' : '';
          const convoyTag = `[Convoy: Cab ${i + 1} of ${multiCabs.length} (${c.vehicleType})]`;
          const combinedInstructions = [convoyTag, specialInstructions, cabPayNote].filter(Boolean).join(' ');

          const createdTrip = await tripService.create(
            {
              trip_number: tripNumber,
              organization_id: effectiveOrgId,
              ordered_by: orderedBy,
              trip_category: tripCategory,
              trip_date: tripDate,
              pickup_time: pickupTime,
              guest_names: guestNames,
              guest_contact_number: guestContact,
              total_people: Number(totalPeople),
              pickup_location: pickupLocation,
              dropoff_location: dropoffLocation,
              final_dropoff: finalDropoff || undefined,
              flight_number_and_time: effectiveFlightNumberAndTime,
              airport_terminal: isAirport && airportTerminal ? airportTerminal : undefined,
              required_cab_type: c.assignmentMode === 'outside' ? c.outsideVehicleType : c.vehicleType,
              special_instructions: embedTripBilling(combinedInstructions, {
                advanceAmount: Number(advancePaid) || 0,
                billingStatus: billingStatus,
              }),
              placard_text: isAirportPickup ? placardText : undefined,
              assigned_driver_id: c.assignmentMode === 'registered' ? c.assignedDriverId : undefined,
              assigned_vehicle_id: c.assignmentMode === 'registered' ? c.assignedVehicleId : undefined,
              outside_driver_name: c.assignmentMode === 'outside' ? c.outsideDriverName.trim() : undefined,
              outside_driver_phone: c.assignmentMode === 'outside' ? c.outsideDriverPhone.trim() : undefined,
              outside_vehicle_reg: c.assignmentMode === 'outside' ? c.outsideVehicleReg.trim() : undefined,
              outside_vehicle_type: c.assignmentMode === 'outside' ? c.outsideVehicleType : undefined,
              trip_selling_price: cabSellingPrice,
              collection_rule: Number(c.amountToCollect) > 0 ? 'Collect' : 'Do not collect',
              amount_driver_must_collect: Number(c.amountToCollect) || 0,
              driver_trip_pay_override: isCabSettleLater ? 0 : (c.driverTripPay ? Number(c.driverTripPay) : undefined),
              is_published_for_enrollment: false,
              trip_status: 'Assigned',
              customer_name: guestNames,
              customer_phone: guestContact,
              amount_to_collect: Number(c.amountToCollect) || 0,
              driver_charge: effectiveCabPay,
            },
            user?.id || profile?.id
          );

          const dispatchMsg = generateDriverDispatchMessage({
            tripNumber: tripNumber,
            tripCategory: tripCategory,
            tripDate: tripDate,
            pickupTime: pickupTime,
            pickupLocation: pickupLocation,
            dropoffLocation: dropoffLocation,
            finalDropoff: finalDropoff,
            guestNames: guestNames,
            guestContact: guestContact,
            guestList: isMultiGuest ? guestList.filter(g => g.name.trim()) : undefined,
            totalPeople: isMultiGuest ? guestList.length : Number(totalPeople),
            flightNumberAndTime: effectiveFlightNumberAndTime,
            flightList: effectiveFlightList,
            airportTerminal: isAirport && airportTerminal ? airportTerminal : undefined,
            placardText: isAirportPickup ? placardText : undefined,
            requiredCabType: c.assignmentMode === 'outside' ? c.outsideVehicleType : c.vehicleType,
            vehicleReg: effectiveVehicleReg,
            driverName: effectiveDriverName,
            specialInstructions: combinedInstructions,
            amountToCollect: Number(c.amountToCollect) || 0,
            convoyBadge: `Convoy: Cab ${i + 1} of ${multiCabs.length}`,
          });

          results.push({
            trip: createdTrip,
            cabLabel: `Cab ${i + 1}: ${c.vehicleType} (${effectiveDriverName})`,
            dispatchMessage: dispatchMsg,
            driverPhone: effectiveDriverPhone,
            driverName: effectiveDriverName,
          });
        }

        setCreatedTripResults(results);
        setActiveDispatchTab(0);
      } catch (err: any) {
        console.error(err);
        alert(err.message || 'Failed to create convoy trips');
      } finally {
        setLoading(false);
      }
      return;
    }

    // ─────────────────────────────────────────────────────────────
    // SINGLE CAB CREATION MODE
    // ─────────────────────────────────────────────────────────────
    if (assignmentMode === 'outside') {
      if (!outsideDriverName.trim()) {
        alert('Please enter outside driver name');
        return;
      }
      if (!outsideVehicleReg.trim()) {
        alert('Please enter outside vehicle registration number');
        return;
      }
    }

    setLoading(true);

    const selectedDriver = drivers.find(d => d.id === assignedDriverId);
    const selectedVehicle = vehicles.find(v => v.id === assignedVehicleId);

    const effectiveDriverName = assignmentMode === 'outside'
      ? outsideDriverName.trim()
      : assignmentMode === 'registered'
        ? (selectedDriver?.full_name || 'Driver')
        : undefined;

    const effectiveDriverPhone = assignmentMode === 'outside'
      ? outsideDriverPhone.trim()
      : assignmentMode === 'registered'
        ? selectedDriver?.phone
        : undefined;

    const effectiveVehicleReg = assignmentMode === 'outside'
      ? outsideVehicleReg.trim()
      : assignmentMode === 'registered'
        ? selectedVehicle?.registration_number
        : undefined;

    try {
      const createdTrip = await tripService.create(
        {
          organization_id: effectiveOrgId,
          ordered_by: orderedBy,
          trip_category: tripCategory,
          trip_date: tripDate,
          pickup_time: pickupTime,
          guest_names: guestNames,
          guest_contact_number: guestContact,
          total_people: Number(totalPeople),
          pickup_location: pickupLocation,
          dropoff_location: dropoffLocation,
          final_dropoff: finalDropoff || undefined,
          flight_number_and_time: effectiveFlightNumberAndTime,
          airport_terminal: isAirport && airportTerminal ? airportTerminal : undefined,
          required_cab_type: requiredCabType,
          special_instructions: [
            embedTripBilling(specialInstructions, {
              advanceAmount: Number(advancePaid) || 0,
              billingStatus: billingStatus,
            }),
            driverPayMode === 'settle_later' ? '[DRIVER_PAY_STATUS: Settle Later]' : '',
          ].filter(Boolean).join('\n'),
          placard_text: isAirportPickup ? placardText : undefined,
          assigned_driver_id: assignmentMode === 'registered' ? assignedDriverId : undefined,
          assigned_vehicle_id: assignmentMode === 'registered' ? assignedVehicleId : undefined,
          // Outside Driver Manual Properties
          outside_driver_name: assignmentMode === 'outside' ? outsideDriverName.trim() : undefined,
          outside_driver_phone: assignmentMode === 'outside' ? outsideDriverPhone.trim() : undefined,
          outside_vehicle_reg: assignmentMode === 'outside' ? outsideVehicleReg.trim() : undefined,
          outside_vehicle_type: assignmentMode === 'outside' ? outsideVehicleType : undefined,
          // Financials
          trip_selling_price: Number(tripSellingPrice) || 0,
          collection_rule: collectionRule,
          amount_driver_must_collect: Number(amountDriverMustCollect) || 0,
          driver_trip_pay_override: driverPayMode === 'settle_later' ? 0 : (driverTripPay ? Number(driverTripPay) : undefined),
          is_published_for_enrollment: false,
          trip_status: (assignmentMode === 'registered' || assignmentMode === 'outside') ? 'Assigned' : 'Confirmed',
          // Backward compatibility
          customer_name: guestNames,
          customer_phone: guestContact,
          amount_to_collect: Number(amountDriverMustCollect) || 0,
          driver_charge: driverPayMode === 'settle_later' ? 0 : (Number(driverTripPay) || 0),
        },
        user?.id || profile?.id
      );

      // Generate driver dispatch message (Strictly NO price/cost mentioned)
      const dispatchMsg = generateDriverDispatchMessage({
        tripNumber: createdTrip.trip_number,
        tripCategory: tripCategory,
        tripDate: tripDate,
        pickupTime: pickupTime,
        pickupLocation: pickupLocation,
        dropoffLocation: dropoffLocation,
        finalDropoff: finalDropoff,
        guestNames: guestNames,
        guestContact: guestContact,
        guestList: isMultiGuest ? guestList.filter(g => g.name.trim()) : undefined,
        totalPeople: isMultiGuest ? guestList.length : Number(totalPeople),
        flightNumberAndTime: effectiveFlightNumberAndTime,
        flightList: effectiveFlightList,
        airportTerminal: isAirport && airportTerminal ? airportTerminal : undefined,
        placardText: isAirportPickup ? placardText : undefined,
        requiredCabType: assignmentMode === 'outside' ? outsideVehicleType : requiredCabType,
        vehicleReg: effectiveVehicleReg,
        driverName: effectiveDriverName,
        specialInstructions: specialInstructions,
        amountToCollect: Number(amountDriverMustCollect) || 0,
      });

      // Show the Success Dispatch Modal with Copy/WhatsApp buttons
      setCreatedTripResults([{
        trip: createdTrip,
        cabLabel: `Cab: ${requiredCabType} (${effectiveDriverName || 'Driver'})`,
        dispatchMessage: dispatchMsg,
        driverPhone: effectiveDriverPhone,
        driverName: effectiveDriverName,
      }]);
      setActiveDispatchTab(0);
    } catch (err: any) {
      console.error(err);
      alert(err.message || 'Failed to create trip');
    } finally {
      setLoading(false);
    }
  };

  const selectedDriverProfile = drivers.find(d => d.id === assignedDriverId);

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Top Breadcrumb */}
      <div className="flex items-center justify-between gap-3">
        <Link
          to="/admin/trips"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-slate-800 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to All Trips</span>
        </Link>

        <button
          type="button"
          onClick={() => setIsBulkUploadOpen(true)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-sm transition-colors cursor-pointer"
        >
          <Upload className="w-3.5 h-3.5" />
          <span>Bulk Upload Trips (.xlsx / .csv)</span>
        </button>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-6">
        {/* Header */}
        <div className="border-b border-slate-100 pb-4">
          <div className="flex items-center gap-2 mb-1.5">
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-navy-primary text-white uppercase tracking-wider">
              Duty Dispatch Engine
            </span>
            <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
              Varkala Holidays Standard
            </span>
          </div>
          <h1 className="text-xl font-black text-slate-900 tracking-tight">Create & Dispatch New Transport Duty</h1>
          <p className="text-xs text-slate-500 mt-1">
            Choose trip category, configure confidential client price & driver collection, assign registered or outside driver, and share duty message.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-6 text-xs">
          {/* Section 1: Trip Category Selector */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold uppercase tracking-wider text-slate-500 text-[11px] flex items-center gap-1.5">
                <span>1. Service Category & Client</span>
              </h2>
            </div>

            {/* Visual Category Selection Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {PRIMARY_CATEGORIES.map(cat => {
                const isSelected = tripCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleCategoryChange(cat.id)}
                    className={`p-3.5 rounded-xl border text-left transition-all relative overflow-hidden flex flex-col justify-between ${isSelected
                        ? 'border-navy-primary bg-navy-primary/5 text-navy-primary ring-2 ring-navy-primary/20 shadow-sm'
                        : 'border-slate-200 hover:border-slate-300 bg-white text-slate-700'
                      }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-bold text-xs">{cat.label}</span>
                        {cat.badge && (
                          <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-extrabold">
                            {cat.badge}
                          </span>
                        )}
                      </div>
                      <p className="text-[10px] text-slate-500 leading-snug">{cat.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Client / Hotel / Org *</label>
                <select
                  value={organizationId}
                  onChange={e => {
                    setOrganizationId(e.target.value);
                    const org = organizations.find(o => o.id === e.target.value);
                    if (org) {
                      setOrderedBy(org.contact_person || 'Front Desk');
                    } else {
                      setOrderedBy('Front Desk');
                    }
                  }}
                  className="w-full h-[42px] px-3 py-2 rounded-xl border border-slate-200 font-semibold focus:ring-2 focus:ring-navy-primary/20 bg-white"
                  required
                >
                  <option value="">-- Select Client / Hotel / Org --</option>
                  {organizations.map(o => (
                    <option key={o.id} value={o.id}>{o.name} ({o.type})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Ordered By / Front Desk</label>
                <input
                  type="text"
                  value={orderedBy}
                  onChange={e => setOrderedBy(e.target.value)}
                  placeholder="Manager / Front Desk agent"
                  className="w-full h-[42px] px-3 py-2 rounded-xl border border-slate-200 focus:ring-2 focus:ring-navy-primary/20 bg-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1 flex items-center justify-between">
                  <span>Trip Date *</span>
                  <span className="text-[10px] text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                    {formatDate(tripDate)} (DD/MM/YYYY)
                  </span>
                </label>
                <input
                  type="date"
                  value={tripDate}
                  onChange={e => setTripDate(e.target.value)}
                  required
                  className="w-full h-[42px] px-3 py-2 rounded-xl border border-slate-200 focus:ring-2 focus:ring-navy-primary/20 font-medium bg-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1 flex items-center justify-between">
                  <span>Pickup Time * (24 Hrs)</span>
                  <span className="text-[10px] text-blue-700 font-bold bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200 font-mono">
                    {pickupTime ? `${formatTime(pickupTime)} hrs` : '--:--'}
                  </span>
                </label>
                <TimePicker24h
                  value={pickupTime}
                  onChange={setPickupTime}
                  required
                />
                <span className="text-[10px] text-slate-400 mt-0.5 block">24-hour railway time (e.g. 14:30 for 2:30 PM, 02:15 for night pickup)</span>
              </div>
            </div>
          </div>

          {/* Section 2: Guest Details & Flight Info */}
          <div className="pt-4 border-t border-slate-100 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold uppercase tracking-wider text-slate-500 text-[11px] flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-navy-primary" />
                <span>2. Guest & Passenger Information</span>
              </h2>
              <button
                type="button"
                onClick={() => {
                  const next = !isMultiGuest;
                  setIsMultiGuest(next);
                  if (next && guestList.length === 1 && !guestList[0].name) {
                    setGuestList([{
                      id: 'g-1',
                      name: guestNames,
                      phone: guestContact,
                      flightNoAndTime: flightNumberAndTime,
                      terminal: airportTerminal || '',
                    }]);
                  }
                }}
                className="text-xs text-blue-600 hover:text-blue-800 font-semibold flex items-center gap-1 transition-colors"
              >
                {isMultiGuest ? '← Switch to Single Guest Form' : '+ Add Multiple Passenger Contacts'}
              </button>
            </div>

            {!isMultiGuest ? (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Guest Name(s) *</label>
                    <input
                      type="text"
                      value={guestNames}
                      onChange={e => setGuestNames(e.target.value)}
                      required
                      placeholder="e.g. Alexander Ivanov, Elena"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 font-semibold focus:ring-2 focus:ring-navy-primary/20"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Guest WhatsApp / Phone</label>
                    <input
                      type="tel"
                      value={guestContact}
                      onChange={e => setGuestContact(e.target.value)}
                      placeholder="+91 / International number"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:ring-2 focus:ring-navy-primary/20"
                    />
                  </div>

                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Number of Passengers *</label>
                    <input
                      type="number"
                      min="1"
                      max="60"
                      value={totalPeople}
                      onChange={e => setTotalPeople(parseInt(e.target.value, 10) || 1)}
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:ring-2 focus:ring-navy-primary/20"
                      required
                    />
                  </div>
                </div>

                {/* Flight Number & Terminal integrated directly with passenger details */}
                {isAirport ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-sky-50/60 rounded-xl border border-sky-200">
                    <div>
                      <label className="block font-semibold text-slate-700 mb-1 flex items-center gap-1.5">
                        <Plane className="w-3.5 h-3.5 text-sky-600" />
                        <span>Flight Number & Arrival Details</span>
                      </label>
                      <input
                        type="text"
                        value={flightNumberAndTime}
                        onChange={e => setFlightNumberAndTime(e.target.value)}
                        placeholder="e.g. AI-506 at 09:45"
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-medium focus:ring-2 focus:ring-navy-primary/20"
                      />
                    </div>

                    <div>
                      <label className="block font-semibold text-slate-700 mb-1">Airport Terminal</label>
                      <select
                        value={airportTerminal}
                        onChange={e => setAirportTerminal(e.target.value as AirportTerminal)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-medium focus:ring-2 focus:ring-navy-primary/20"
                      >
                        <option value="">-- Select Terminal --</option>
                        <option value="Terminal 1">Terminal 1 (Domestic / Shankhumukham)</option>
                        <option value="Terminal 2">Terminal 2 (International / Chakai)</option>
                      </select>
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="block font-semibold text-slate-700 mb-1">Train / Reference Info (Optional)</label>
                    <input
                      type="text"
                      value={flightNumberAndTime}
                      onChange={e => setFlightNumberAndTime(e.target.value)}
                      placeholder="e.g. Train 16346 / Coach B2"
                      className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:ring-2 focus:ring-navy-primary/20"
                    />
                  </div>
                )}
              </div>
            ) : (
              <div className="space-y-3 p-3.5 bg-blue-50/50 rounded-2xl border border-blue-200">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-slate-800">
                    Passenger Roster & Individual Flight Details
                  </span>
                  <span className="text-slate-500 text-[11px]">
                    Each passenger can have their own flight & terminal
                  </span>
                </div>

                <div className="space-y-2.5">
                  {guestList.map((g, idx) => (
                    <div key={g.id} className="p-3 bg-white rounded-xl border border-blue-100 shadow-2xs space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-slate-700 text-xs flex items-center gap-1.5">
                          <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-800 text-[11px] font-black flex items-center justify-center">
                            {idx + 1}
                          </span>
                          <span>Passenger #{idx + 1}</span>
                        </span>
                        {guestList.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveGuest(g.id)}
                            className="p-1 text-slate-400 hover:text-red-600 rounded-md transition-colors flex items-center gap-1 text-xs"
                            title="Remove Passenger"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Remove</span>
                          </button>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Name *</label>
                          <input
                            type="text"
                            value={g.name}
                            onChange={e => handleGuestChange(g.id, 'name', e.target.value)}
                            placeholder={`Passenger ${idx + 1} Name`}
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-medium focus:ring-2 focus:ring-navy-primary/20"
                            required
                          />
                        </div>

                        <div>
                          <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">WhatsApp / Phone</label>
                          <input
                            type="tel"
                            value={g.phone}
                            onChange={e => handleGuestChange(g.id, 'phone', e.target.value)}
                            placeholder="Phone number"
                            className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs focus:ring-2 focus:ring-navy-primary/20"
                          />
                        </div>

                        {isAirport ? (
                          <>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Flight No & Time</label>
                              <input
                                type="text"
                                value={g.flightNoAndTime || ''}
                                onChange={e => handleGuestChange(g.id, 'flightNoAndTime', e.target.value)}
                                placeholder="e.g. EK 522 at 03:00"
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs focus:ring-2 focus:ring-navy-primary/20"
                              />
                            </div>

                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Terminal</label>
                              <select
                                value={g.terminal || ''}
                                onChange={e => handleGuestChange(g.id, 'terminal', e.target.value)}
                                className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs focus:ring-2 focus:ring-navy-primary/20"
                              >
                                <option value="">-- Select --</option>
                                <option value="Terminal 1">Terminal 1 (Dom)</option>
                                <option value="Terminal 2">Terminal 2 (Intl)</option>
                              </select>
                            </div>
                          </>
                        ) : (
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Train / Ref</label>
                            <input
                              type="text"
                              value={g.flightNoAndTime || ''}
                              onChange={e => handleGuestChange(g.id, 'flightNoAndTime', e.target.value)}
                              placeholder="Train / Coach info"
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs focus:ring-2 focus:ring-navy-primary/20"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={handleAddGuest}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-blue-300 text-blue-700 font-bold hover:bg-blue-50 transition-colors shadow-2xs text-xs"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Another Passenger</span>
                  </button>

                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-semibold text-slate-700">Total Pax Count:</span>
                    <span className="px-2 py-0.5 bg-blue-100 text-blue-900 font-black rounded-md">
                      {guestList.length}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Section 3: Route & Vehicle Details */}
          <div className="pt-4 border-t border-slate-100 space-y-3">
            <h2 className="font-bold uppercase tracking-wider text-slate-500 text-[11px] flex items-center gap-1.5">
              <MapPin className="w-3.5 h-3.5 text-navy-primary" />
              <span>3. Route & Vehicle Details</span>
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold text-slate-700 mb-1">Pickup Location *</label>
                <input
                  type="text"
                  value={pickupLocation}
                  onChange={e => setPickupLocation(e.target.value)}
                  required
                  placeholder="e.g. Trivandrum Airport (TRV) or VillaLemon Homestay"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:ring-2 focus:ring-navy-primary/20"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 mb-1">
                  {isRoundTrip ? 'Sightseeing Locations *' : 'Drop-off Location *'}
                </label>
                <input
                  type="text"
                  value={dropoffLocation}
                  onChange={e => setDropoffLocation(e.target.value)}
                  required
                  placeholder={
                    isRoundTrip
                      ? 'e.g. Varkala Cliff, Golden Island, Jatayu Earth Center'
                      : 'e.g. VillaLemon Homestay or Trivandrum Airport'
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:ring-2 focus:ring-navy-primary/20"
                />

                {isRoundTrip && (
                  <div className="mt-2 space-y-1.5">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Quick Add / Remove Attractions:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {SIGHTSEEING_SUGGESTIONS.map(spot => {
                        const selected = isSightseeingSpotSelected(spot);
                        return (
                          <button
                            key={spot}
                            type="button"
                            onClick={() => toggleSightseeingLocation(spot)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition-all ${
                              selected
                                ? 'bg-emerald-600 text-white shadow-xs hover:bg-emerald-700'
                                : 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200'
                            }`}
                          >
                            <span>{selected ? '✓' : '+'}</span>
                            <span>{spot}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {isRoundTrip && (
                <div>
                  <label className="block font-semibold text-slate-700 mb-1">Final Drop-off / Return</label>
                  <input
                    type="text"
                    value={finalDropoff}
                    onChange={e => setFinalDropoff(e.target.value)}
                    placeholder="e.g. Return to VillaLemon at evening"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:ring-2 focus:ring-navy-primary/20"
                  />
                </div>
              )}

              <div>
                <label className="block font-semibold text-slate-700 mb-1">Primary Cab Type *</label>
                <select
                  value={requiredCabType}
                  onChange={e => setRequiredCabType(e.target.value as VehicleType)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:ring-2 focus:ring-navy-primary/20"
                >
                  {VEHICLE_TYPES.map(vt => (
                    <option key={vt} value={vt}>{vt}</option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Section 4: Placard / Name Board (ONLY for Airport Pickup) */}
          {isAirportPickup && (
            <div className="pt-4 border-t border-slate-100 space-y-3 p-4 bg-amber-50/50 rounded-2xl border border-amber-200/80">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-bold uppercase tracking-wider text-amber-900 text-[11px] flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                    <span>4. Airport Arrival Placard / Name Board</span>
                  </h2>
                  <p className="text-[11px] text-amber-700 mt-0.5">
                    Only required for Airport Arrivals. Enter or edit the placard name manually as required.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleCopyPlacard}
                  className="px-2.5 py-1 rounded-lg bg-white border border-amber-300 text-amber-900 font-semibold text-[11px] flex items-center gap-1 hover:bg-amber-100/50 transition-colors"
                >
                  {copiedPlacard ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedPlacard ? 'Copied' : 'Copy Placard'}</span>
                </button>
              </div>

              {/* Placard Manual Input */}
              <div>
                <label className="block font-semibold text-slate-800 mb-1">
                  Placard Text (Manually Editable) *
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={placardText}
                    onChange={e => {
                      setPlacardText(e.target.value);
                      setIsPlacardCustomized(true);
                    }}
                    placeholder="e.g. MR. ALEXANDER IVANOV"
                    className="flex-1 px-3 py-2 rounded-xl border border-amber-300 bg-white font-mono font-bold text-slate-900 uppercase tracking-wide focus:ring-2 focus:ring-amber-400"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      if (guestNames.trim()) {
                        setPlacardText(guestNames.trim().toUpperCase());
                        setIsPlacardCustomized(false);
                      }
                    }}
                    className="px-3 py-2 rounded-xl bg-amber-200/70 hover:bg-amber-200 text-amber-900 font-semibold text-xs transition-colors shrink-0"
                    title="Reset to Guest Name"
                  >
                    Auto-Fill
                  </button>
                </div>
              </div>

              {/* Live Dark Board Preview */}
              <div className="p-4 bg-[#0F1E36] text-white rounded-xl text-center border-2 border-dashed border-amber-400/60 shadow-inner font-mono font-bold tracking-widest text-sm">
                <span className="text-amber-400 mr-2 font-black">🚖</span>
                <span>{placardText || 'ENTER GUEST / PLACARD NAME'}</span>
              </div>
            </div>
          )}

          {/* Section 5: Fleet & Driver Assignment (Single Vehicle OR Multi-Cab Convoy) */}
          <div className="pt-4 border-t border-slate-100 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="font-bold uppercase tracking-wider text-slate-500 text-[11px]">
                  5. Fleet Requirement & Driver Assignment
                </h2>
                <p className="text-[11px] text-slate-500">
                  Choose single vehicle or multi-vehicle convoy for large groups & multiple drivers
                </p>
              </div>

              {/* Fleet Mode Selector */}
              <div className="inline-flex p-1 bg-slate-100 rounded-xl border border-slate-200">
                <button
                  type="button"
                  onClick={() => setFleetMode('single')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${fleetMode === 'single'
                      ? 'bg-navy-primary text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                    }`}
                >
                  Single Vehicle & Driver
                </button>
                <button
                  type="button"
                  onClick={() => setFleetMode('multi')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${fleetMode === 'multi'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                    }`}
                >
                  Multiple Vehicles & Drivers (Convoy)
                </button>
              </div>
            </div>

            {/* SINGLE FLEET MODE */}
            {fleetMode === 'single' ? (
              <div className="space-y-3">
                {/* Assignment Mode Buttons */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-1.5 bg-slate-100 rounded-xl border border-slate-200">
                  <button
                    type="button"
                    onClick={() => setAssignmentMode('registered')}
                    className={`py-2 px-3 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition-all ${assignmentMode === 'registered'
                        ? 'bg-navy-primary text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                      }`}
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Registered Fleet Driver</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setAssignmentMode('outside')}
                    className={`py-2 px-3 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition-all ${assignmentMode === 'outside'
                        ? 'bg-amber-600 text-white shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                      }`}
                  >
                    <Truck className="w-3.5 h-3.5" />
                    <span>Outside / External Driver</span>
                  </button>
                </div>

                {/* Mode 1: Registered Driver */}
                {assignmentMode === 'registered' && (
                  <div className="space-y-3 p-4 bg-slate-50 rounded-2xl border border-slate-200">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">
                          Choose Registered Driver (With Profile) *
                        </label>
                        <select
                          value={assignedDriverId}
                          onChange={e => {
                            setAssignedDriverId(e.target.value);
                            const drv = drivers.find(d => d.id === e.target.value);
                            if (drv?.per_trip_payment) {
                              setDriverTripPay(drv.per_trip_payment);
                            }
                          }}
                          className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white font-semibold text-slate-900 focus:ring-2 focus:ring-navy-primary/20"
                          required={assignmentMode === 'registered'}
                        >
                          <option value="">-- Select Driver --</option>
                          {drivers.map(d => (
                            <option key={d.id} value={d.id}>
                              {d.full_name} • {d.phone} • {d.employment_type} {d.vehicle_number ? `(${d.vehicle_number})` : ''}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-700 mb-1">Assign Fleet Vehicle</label>
                        <select
                          value={assignedVehicleId}
                          onChange={e => setAssignedVehicleId(e.target.value)}
                          className="w-full px-3 py-2.5 rounded-xl border border-slate-200 bg-white font-semibold text-slate-900 focus:ring-2 focus:ring-navy-primary/20"
                        >
                          <option value="">-- Auto-assign or Driver's Default Cab --</option>
                          {vehicles.map(v => (
                            <option key={v.id} value={v.id}>
                              {v.registration_number} • {v.vehicle_type} ({v.ownership})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {selectedDriverProfile && (
                      <div className="p-3 bg-white rounded-xl border border-slate-200/80 flex items-center justify-between text-xs">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold uppercase">
                            {selectedDriverProfile.full_name.slice(0, 2)}
                          </div>
                          <div>
                            <p className="font-bold text-slate-900">{selectedDriverProfile.full_name}</p>
                            <p className="text-[11px] text-slate-500">
                              📞 {selectedDriverProfile.phone} • DL: {selectedDriverProfile.driving_licence_no || 'Pending'}
                            </p>
                          </div>
                        </div>
                        <span className="px-2 py-1 rounded-md bg-emerald-50 text-emerald-700 font-bold text-[10px] uppercase">
                          Fleet Driver Active
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {/* Mode 2: Outside Driver */}
                {assignmentMode === 'outside' && (
                  <div className="p-4 bg-amber-50/70 rounded-2xl border border-amber-200 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                        <h3 className="font-bold text-amber-900 text-xs">Outside / External Taxi Driver Details</h3>
                      </div>
                      <span className="text-[10px] text-amber-700 font-semibold">
                        Manually enter driver name & vehicle number
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-800 mb-1">
                          Outside Driver Name *
                        </label>
                        <input
                          type="text"
                          value={outsideDriverName}
                          onChange={e => setOutsideDriverName(e.target.value)}
                          placeholder="e.g. Ramesh Kumar (Outside Taxi)"
                          required={assignmentMode === 'outside'}
                          className="w-full px-3 py-2 rounded-xl border border-amber-300 bg-white font-semibold text-slate-900 focus:ring-2 focus:ring-amber-400"
                        />
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-800 mb-1">
                          Driver Phone / WhatsApp (For Dispatch)
                        </label>
                        <input
                          type="tel"
                          value={outsideDriverPhone}
                          onChange={e => setOutsideDriverPhone(e.target.value)}
                          placeholder="e.g. 9847123456"
                          className="w-full px-3 py-2 rounded-xl border border-amber-300 bg-white font-semibold text-slate-900 focus:ring-2 focus:ring-amber-400"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block font-semibold text-slate-800 mb-1">
                          Outside Vehicle Registration Number *
                        </label>
                        <input
                          type="text"
                          value={outsideVehicleReg}
                          onChange={e => setOutsideVehicleReg(e.target.value.toUpperCase())}
                          placeholder="e.g. KL 16 Q 7965"
                          required={assignmentMode === 'outside'}
                          className="w-full px-3 py-2 rounded-xl border border-amber-300 bg-white font-mono font-bold text-slate-900 uppercase focus:ring-2 focus:ring-amber-400"
                        />
                      </div>

                      <div>
                        <label className="block font-semibold text-slate-800 mb-1">
                          Outside Vehicle Model / Type
                        </label>
                        <select
                          value={outsideVehicleType}
                          onChange={e => setOutsideVehicleType(e.target.value as VehicleType)}
                          className="w-full px-3 py-2 rounded-xl border border-amber-300 bg-white font-semibold text-slate-900 focus:ring-2 focus:ring-amber-400"
                        >
                          {VEHICLE_TYPES.map(vt => (
                            <option key={vt} value={vt}>{vt}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* MULTI FLEET / CONVOY MODE */
              <div className="space-y-4">
                <div className="p-3 bg-emerald-50/80 border border-emerald-200 rounded-xl text-emerald-900 text-xs flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Car className="w-4 h-4 text-emerald-600" />
                    <span>
                      <strong>Convoy Mode Active:</strong> Creating linked sub-trips for each vehicle & driver with independent payouts and guest collection duties.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleAddCab}
                    className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg font-bold text-xs flex items-center gap-1 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Another Vehicle</span>
                  </button>
                </div>

                <div className="space-y-4">
                  {multiCabs.map((cab, index) => {
                    const charCode = String.fromCharCode(65 + index);
                    return (
                      <div
                        key={cab.id}
                        className="p-4 bg-white rounded-2xl border-2 border-emerald-100 shadow-xs space-y-3 relative"
                      >
                        {/* Cab Header */}
                        <div className="flex items-center justify-between pb-2 border-b border-slate-100">
                          <div className="flex items-center gap-2">
                            <span className="w-6 h-6 rounded-lg bg-emerald-600 text-white font-black text-xs flex items-center justify-center">
                              {charCode}
                            </span>
                            <span className="font-bold text-slate-900 text-xs">
                              Vehicle {index + 1} of {multiCabs.length} (Cab {charCode})
                            </span>
                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 border">
                              {cab.vehicleType}
                            </span>
                          </div>

                          <div className="flex items-center gap-2">
                            {multiCabs.length > 2 && (
                              <button
                                type="button"
                                onClick={() => handleRemoveCab(cab.id)}
                                className="p-1 rounded-md text-red-500 hover:bg-red-50 hover:text-red-700 transition-colors"
                                title="Remove Cab"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Cab Type & Assignment Mode */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                          <div>
                            <label className="block text-[11px] font-bold text-slate-600 mb-1">
                              Cab Model / Type
                            </label>
                            <select
                              value={cab.vehicleType}
                              onChange={e => handleCabUpdate(cab.id, { vehicleType: e.target.value as VehicleType })}
                              className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-800"
                            >
                              {VEHICLE_TYPES.map(vt => (
                                <option key={vt} value={vt}>{vt}</option>
                              ))}
                            </select>
                          </div>

                          <div className="sm:col-span-2">
                            <label className="block text-[11px] font-bold text-slate-600 mb-1">
                              Driver Assignment Mode
                            </label>
                            <div className="grid grid-cols-2 gap-2">
                              <button
                                type="button"
                                onClick={() => handleCabUpdate(cab.id, { assignmentMode: 'registered' })}
                                className={`py-1.5 px-3 rounded-lg text-xs font-bold transition-all ${cab.assignmentMode === 'registered'
                                    ? 'bg-navy-primary text-white shadow-xs'
                                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                  }`}
                              >
                                Registered Fleet Driver
                              </button>
                              <button
                                type="button"
                                onClick={() => handleCabUpdate(cab.id, { assignmentMode: 'outside' })}
                                className={`py-1.5 px-3 rounded-lg text-xs font-bold transition-all ${cab.assignmentMode === 'outside'
                                    ? 'bg-amber-600 text-white shadow-xs'
                                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                  }`}
                              >
                                Outside / External Driver
                              </button>
                            </div>
                          </div>
                        </div>

                        {/* Driver Selector based on Assignment Mode */}
                        {cab.assignmentMode === 'registered' ? (
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-slate-50 rounded-xl border border-slate-200">
                            <div>
                              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                                Assigned Registered Driver *
                              </label>
                              <select
                                value={cab.assignedDriverId}
                                onChange={e => {
                                  const did = e.target.value;
                                  const drv = drivers.find(d => d.id === did);
                                  handleCabUpdate(cab.id, {
                                    assignedDriverId: did,
                                    ...(drv?.per_trip_payment ? { driverTripPay: drv.per_trip_payment } : {}),
                                  });
                                }}
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white text-slate-900"
                              >
                                <option value="">-- Select Driver --</option>
                                {drivers.map(d => (
                                  <option key={d.id} value={d.id}>
                                    {d.full_name} • {d.phone} • {d.employment_type} {d.vehicle_number ? `(${d.vehicle_number})` : ''}
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div>
                              <label className="block text-[11px] font-bold text-slate-700 mb-1">
                                Assigned Vehicle (Optional)
                              </label>
                              <select
                                value={cab.assignedVehicleId}
                                onChange={e => handleCabUpdate(cab.id, { assignedVehicleId: e.target.value })}
                                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold bg-white text-slate-900"
                              >
                                <option value="">-- Driver's Default Cab --</option>
                                {vehicles.map(v => (
                                  <option key={v.id} value={v.id}>
                                    {v.registration_number} • {v.vehicle_type} ({v.ownership})
                                  </option>
                                ))}
                              </select>
                            </div>
                          </div>
                        ) : (
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 bg-amber-50/60 rounded-xl border border-amber-200">
                            <div>
                              <label className="block text-[11px] font-bold text-amber-900 mb-1">
                                Outside Driver Name *
                              </label>
                              <input
                                type="text"
                                value={cab.outsideDriverName}
                                onChange={e => handleCabUpdate(cab.id, { outsideDriverName: e.target.value })}
                                placeholder="e.g. Anand (Outside Taxi)"
                                className="w-full px-3 py-2 rounded-xl border border-amber-300 bg-white text-xs font-semibold text-slate-900"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold text-amber-900 mb-1">
                                Phone / WhatsApp
                              </label>
                              <input
                                type="tel"
                                value={cab.outsideDriverPhone}
                                onChange={e => handleCabUpdate(cab.id, { outsideDriverPhone: e.target.value })}
                                placeholder="e.g. 9847123456"
                                className="w-full px-3 py-2 rounded-xl border border-amber-300 bg-white text-xs font-semibold text-slate-900"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-bold text-amber-900 mb-1">
                                Vehicle Reg Number *
                              </label>
                              <input
                                type="text"
                                value={cab.outsideVehicleReg}
                                onChange={e => handleCabUpdate(cab.id, { outsideVehicleReg: e.target.value.toUpperCase() })}
                                placeholder="e.g. KL 01 CB 1234"
                                className="w-full px-3 py-2 rounded-xl border border-amber-300 bg-white text-xs font-mono font-bold uppercase text-slate-900"
                              />
                            </div>
                          </div>
                        )}

                        {/* Financials for this specific cab */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                          <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200">
                            <span className="text-[10px] uppercase font-bold text-slate-400 block mb-1">
                              Selling Price Share (₹)
                            </span>
                            <input
                              type="number"
                              min="0"
                              step="50"
                              value={cab.sellingPriceShare}
                              onChange={e => handleCabUpdate(cab.id, { sellingPriceShare: parseFloat(e.target.value) || 0 })}
                              className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-mono font-bold text-slate-900 bg-white"
                            />
                            <span className="text-[9px] text-slate-400 block mt-0.5">Billed to client</span>
                          </div>

                          <div className="p-2.5 bg-blue-50/60 rounded-xl border border-blue-200 space-y-1">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] uppercase font-bold text-blue-700 block">
                                Driver Pay (₹)
                              </span>
                              <button
                                type="button"
                                onClick={() => handleCabUpdate(cab.id, {
                                  driverPayMode: cab.driverPayMode === 'settle_later' ? 'set_now' : 'settle_later',
                                  driverTripPay: cab.driverPayMode === 'settle_later' ? 800 : 0
                                })}
                                className="text-[9px] font-bold text-blue-700 underline"
                              >
                                {cab.driverPayMode === 'settle_later' ? 'Set Amount Now' : 'Settle After Trip'}
                              </button>
                            </div>
                            {cab.driverPayMode === 'settle_later' ? (
                              <div className="p-1.5 bg-amber-100/70 border border-amber-300 rounded-lg text-[10px] font-bold text-amber-900">
                                ⏳ Settle After Trip
                              </div>
                            ) : (
                              <input
                                type="number"
                                min="0"
                                step="50"
                                value={cab.driverTripPay}
                                onChange={e => handleCabUpdate(cab.id, { driverTripPay: parseFloat(e.target.value) || 0 })}
                                className="w-full px-2.5 py-1.5 rounded-lg border border-blue-200 text-xs font-mono font-bold text-blue-900 bg-white"
                              />
                            )}
                            <span className="text-[9px] text-blue-500 block mt-0.5">
                              {cab.driverPayMode === 'settle_later' ? 'Enter during settlement' : 'Pay for this driver'}
                            </span>
                          </div>

                          <div className="p-2.5 bg-emerald-50/60 rounded-xl border border-emerald-200">
                            <span className="text-[10px] uppercase font-bold text-emerald-700 block mb-1">
                              Guest Cash to Collect (₹)
                            </span>
                            <input
                              type="number"
                              min="0"
                              step="50"
                              value={cab.amountToCollect}
                              onChange={e => handleCabUpdate(cab.id, { amountToCollect: parseFloat(e.target.value) || 0 })}
                              className="w-full px-2.5 py-1.5 rounded-lg border border-emerald-200 text-xs font-mono font-bold text-emerald-900 bg-white"
                            />
                            <span className="text-[9px] text-emerald-600 block mt-0.5">Shown in driver dispatch</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Section 6: Financials, Client Rates & Driver Collection */}
          <div className="pt-4 border-t border-slate-100 space-y-3">
            <h2 className="font-bold uppercase tracking-wider text-slate-500 text-[11px]">
              6. Financials, Client Rates & Profit Calculation
            </h2>

            {fleetMode === 'single' ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {/* Field 1: Trip Cost / Client Selling Price (Admin Only) */}
                <div className="p-3.5 bg-slate-50 rounded-2xl border border-slate-200 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block font-bold text-slate-900 text-xs">
                      Trip Cost / Client Price (₹) *
                    </label>
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-rose-100 text-rose-800 border border-rose-200">
                      <EyeOff className="w-2.5 h-2.5" />
                      <span>Admin Only</span>
                    </span>
                  </div>
                  <input
                    type="number"
                    min="0"
                    step="50"
                    value={tripSellingPrice}
                    onChange={e => setTripSellingPrice(parseFloat(e.target.value) || '')}
                    required
                    placeholder="2500"
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white font-mono font-bold text-base text-slate-900 focus:ring-2 focus:ring-navy-primary/20"
                  />
                  <p className="text-[10px] text-slate-500">
                    Total charged to client. <strong>Strictly hidden</strong> from driver view & dispatch message.
                  </p>
                </div>

                {/* Field 2: Collection Rule & Amount Driver Must Collect (Shown to Driver) */}
                <div className="p-3.5 bg-emerald-50/60 rounded-2xl border border-emerald-200 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block font-bold text-emerald-950 text-xs">
                      Amount Driver Must Collect (₹) *
                    </label>
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-emerald-100 text-emerald-800 border border-emerald-300">
                      <Eye className="w-2.5 h-2.5" />
                      <span>Shown to Driver</span>
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={collectionRule}
                      onChange={e => setCollectionRule(e.target.value as CollectionRule)}
                      className="w-full px-2 py-2 rounded-xl border border-emerald-300 bg-white font-semibold text-[11px] text-emerald-900"
                    >
                      <option value="Collect">Collect from guest</option>
                      <option value="Do not collect">Do not collect (Office bill)</option>
                      <option value="Ask office">Ask office</option>
                    </select>

                    <input
                      type="number"
                      min="0"
                      step="50"
                      value={amountDriverMustCollect}
                      onChange={e => setAmountDriverMustCollect(parseFloat(e.target.value) || 0)}
                      disabled={collectionRule === 'Do not collect'}
                      placeholder="2500"
                      className="w-full px-3 py-2 rounded-xl border border-emerald-300 bg-white font-mono font-bold text-base text-emerald-900 disabled:bg-slate-100 disabled:text-slate-400"
                    />
                  </div>
                  <p className="text-[10px] text-emerald-700">
                    Exact cash/UPI the driver must collect from guest upon arrival.
                  </p>
                </div>

                {/* Field 3: Driver Pay / Allowance */}
                <div className="p-3.5 bg-blue-50/60 rounded-2xl border border-blue-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="block font-bold text-blue-950 text-xs">
                      Driver Pay / Allowance (₹)
                    </label>
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-blue-100 text-blue-800 border border-blue-300">
                      Driver Pay
                    </span>
                  </div>

                  {/* Choice: Set Amount Now vs Settle After Trip */}
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setDriverPayMode('set_now')}
                      className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold transition-all flex items-center justify-center gap-1.5 ${driverPayMode === 'set_now'
                          ? 'bg-blue-600 text-white border-blue-600 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                    >
                      <span className={`w-3 h-3 rounded-full border-2 flex items-center justify-center shrink-0 ${driverPayMode === 'set_now' ? 'border-white' : 'border-slate-400'
                        }`}>
                        {driverPayMode === 'set_now' && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </span>
                      <span>Enter Amount Now</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setDriverPayMode('settle_later')}
                      className={`px-2.5 py-1.5 rounded-xl border text-[11px] font-bold transition-all flex items-center justify-center gap-1.5 ${driverPayMode === 'settle_later'
                          ? 'bg-amber-600 text-white border-amber-600 shadow-xs'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-100'
                        }`}
                    >
                      <span className={`w-3 h-3 rounded-full border-2 flex items-center justify-center shrink-0 ${driverPayMode === 'settle_later' ? 'border-white' : 'border-slate-400'
                        }`}>
                        {driverPayMode === 'settle_later' && <span className="w-1.5 h-1.5 rounded-full bg-white" />}
                      </span>
                      <span>Settle After Trip</span>
                    </button>
                  </div>

                  {driverPayMode === 'set_now' ? (
                    <div>
                      <input
                        type="number"
                        min="0"
                        step="50"
                        value={driverTripPay}
                        onChange={e => setDriverTripPay(parseFloat(e.target.value) || 0)}
                        placeholder="800"
                        className="w-full px-3 py-2 rounded-xl border border-blue-200 bg-white font-mono font-bold text-base text-blue-900 focus:ring-2 focus:ring-blue-400"
                      />
                      <p className="text-[10px] text-blue-700 mt-1">
                        Agreed driver wage for this duty trip.
                      </p>
                    </div>
                  ) : (
                    <div className="p-2.5 bg-amber-50 rounded-xl border border-amber-200 text-xs text-amber-900 space-y-1">
                      <p className="font-bold flex items-center gap-1 text-amber-800">
                        <span>⏳ Enter Information After Settlement</span>
                      </p>
                      <p className="text-[10px] text-amber-700">
                        Will add driver payment after the trip and driver settlement. You can enter the amount during settlement or from Trips page.
                      </p>
                    </div>
                  )}
                </div>

                {/* Field 4: Organization Billing & Advance (for Invoicing & Pending Bills) */}
                <div className="p-3.5 bg-amber-50/80 rounded-2xl border border-amber-200 space-y-2 md:col-span-3">
                  <div className="flex items-center justify-between">
                    <label className="block font-bold text-amber-950 text-xs">
                      Client Organization Billing & Advance (Invoicing from Date to Date)
                    </label>
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-extrabold bg-amber-200/80 text-amber-900 border border-amber-300">
                      Org Pending Bills & Invoice
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                    <div>
                      <span className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Advance Received from Client (₹)
                      </span>
                      <input
                        type="number"
                        min="0"
                        step="50"
                        value={advancePaid}
                        onChange={e => setAdvancePaid(e.target.value === '' ? '' : parseFloat(e.target.value) || 0)}
                        placeholder="0"
                        className="w-full px-3 py-2 rounded-xl border border-amber-300 bg-white font-mono font-bold text-sm text-slate-900 focus:ring-2 focus:ring-amber-500/20"
                      />
                      <p className="text-[10px] text-slate-500 mt-0.5">
                        Advance already given by organization (deducted from pending bill).
                      </p>
                    </div>

                    <div>
                      <span className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Pending Balance to Collect
                      </span>
                      <div className="px-3 py-2 rounded-xl border border-amber-200 bg-white font-mono font-black text-sm text-amber-900 flex items-center justify-between">
                        <span>{formatINR(Math.max(0, (Number(tripSellingPrice) || 0) - (Number(advancePaid) || 0)))}</span>
                        <span className="text-[10px] text-amber-700 font-sans font-semibold">Remaining Due</span>
                      </div>
                      <p className="text-[10px] text-slate-500 mt-0.5">
                        Amount remaining on client bill after deducting advance.
                      </p>
                    </div>

                    <div>
                      <span className="block text-[11px] font-semibold text-slate-700 mb-1">
                        Initial Payment / Bill Status
                      </span>
                      <select
                        value={billingStatus}
                        onChange={e => setBillingStatus(e.target.value as 'Pending' | 'Paid')}
                        className="w-full px-3 py-2 rounded-xl border border-amber-300 bg-white font-semibold text-xs text-slate-800"
                      >
                        <option value="Pending">Pending (Unpaid Bill)</option>
                        <option value="Paid">Paid in Full</option>
                      </select>
                      <p className="text-[10px] text-slate-500 mt-0.5">
                        Can be updated anytime from Trip Sheet or Invoices.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              /* MULTI-CAB FINANCIAL BREAKDOWN & PROFIT CALCULATION */
              <div className="space-y-3">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3.5 bg-slate-900 text-white rounded-2xl shadow-sm">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 block">
                      Total Client Bill
                    </span>
                    <p className="text-xl font-black font-mono text-emerald-400">
                      {formatINR(multiCabs.reduce((s, c) => s + (Number(c.sellingPriceShare) || 0), 0))}
                    </p>
                    <span className="text-[10px] text-slate-400">Sum of {multiCabs.length} cabs</span>
                  </div>

                  <div className="p-3.5 bg-blue-50 rounded-2xl border border-blue-200">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-blue-600 block">
                      Total Driver Payouts
                    </span>
                    <p className="text-xl font-black font-mono text-blue-900">
                      {formatINR(multiCabs.reduce((s, c) => s + (Number(c.driverTripPay) || 0), 0))}
                    </p>
                    <span className="text-[10px] text-blue-600">{multiCabs.length} drivers total</span>
                  </div>

                  <div className="p-3.5 bg-emerald-50 rounded-2xl border border-emerald-200">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 block">
                      Guest Cash Collections
                    </span>
                    <p className="text-xl font-black font-mono text-emerald-900">
                      {formatINR(multiCabs.reduce((s, c) => s + (Number(c.amountToCollect) || 0), 0))}
                    </p>
                    <span className="text-[10px] text-emerald-600">Collected by drivers</span>
                  </div>

                  <div className="p-3.5 bg-gradient-to-br from-[#0F1E36] to-[#1E3A8A] text-white rounded-2xl shadow-sm">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-amber-400 block">
                      Estimated Net Margin
                    </span>
                    <p className="text-xl font-black font-mono text-amber-300">
                      {formatINR(
                        multiCabs.reduce((s, c) => s + (Number(c.sellingPriceShare) || 0), 0) -
                        multiCabs.reduce((s, c) => s + (Number(c.driverTripPay) || 0), 0)
                      )}
                    </p>
                    <span className="text-[10px] text-slate-300">Total Bill - Driver Pays</span>
                  </div>
                </div>

                {/* Convoy Financial Table Summary */}
                <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs overflow-x-auto">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-400 font-bold text-[10px] uppercase">
                        <th className="pb-1.5">Vehicle</th>
                        <th className="pb-1.5">Driver</th>
                        <th className="pb-1.5">Client Rate</th>
                        <th className="pb-1.5">Driver Pay</th>
                        <th className="pb-1.5">Guest Collect</th>
                        <th className="pb-1.5 text-right">Net Margin</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 font-mono text-slate-800">
                      {multiCabs.map((c, i) => {
                        const drvName = c.assignmentMode === 'registered'
                          ? drivers.find(d => d.id === c.assignedDriverId)?.full_name || 'Driver'
                          : c.outsideDriverName || 'Outside Driver';
                        const rate = Number(c.sellingPriceShare) || 0;
                        const pay = Number(c.driverTripPay) || 0;
                        const collect = Number(c.amountToCollect) || 0;
                        const margin = rate - pay;
                        return (
                          <tr key={c.id}>
                            <td className="py-1.5 font-bold font-sans">
                              Cab {String.fromCharCode(65 + i)} ({c.vehicleType})
                            </td>
                            <td className="py-1.5 font-sans">{drvName}</td>
                            <td className="py-1.5">{formatINR(rate)}</td>
                            <td className="py-1.5 text-blue-700">{formatINR(pay)}</td>
                            <td className="py-1.5 text-emerald-700">{formatINR(collect)}</td>
                            <td className="py-1.5 text-right font-bold text-slate-900">
                              {margin >= 0 ? `+${formatINR(margin)}` : `-${formatINR(Math.abs(margin))}`}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>

          {/* Section 7: Special Instructions & Driver Notes */}
          <div className="pt-4 border-t border-slate-100 space-y-2">
            <label className="block font-semibold text-slate-700">
              Special Instructions & Driver Notes
            </label>
            <textarea
              rows={2}
              value={specialInstructions}
              onChange={e => setSpecialInstructions(e.target.value)}
              placeholder="e.g. Extra luggage, AC on high, meet guest at Gate 3 exit..."
              className="w-full px-3 py-2 rounded-xl border border-slate-200 focus:ring-2 focus:ring-navy-primary/20 text-xs"
            />
          </div>

          {/* Form Actions */}
          <div className="pt-6 border-t border-slate-200 flex items-center justify-end gap-3">
            <Link
              to="/admin/trips"
              className="px-5 py-2.5 rounded-xl border border-slate-300 text-slate-700 font-semibold hover:bg-slate-50 transition-colors"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={loading}
              className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-navy-primary hover:bg-navy-light text-white font-bold shadow-md transition-all disabled:opacity-50"
            >
              {loading && <LoadingSpinner size="sm" />}
              <span>Create & Dispatch Trip</span>
            </button>
          </div>
        </form>
      </div>

      {/* Post-Creation Success Modal with Copy Message for Driver (NO PRICE) */}
      {(createdTripResult || createdTripResults.length > 0) && (
        <Modal
          isOpen={Boolean(createdTripResult || createdTripResults.length > 0)}
          onClose={() => navigate('/admin/trips')}
          title={
            createdTripResults.length > 1
              ? `Convoy Scheduled: ${createdTripResults.length} Cabs Dispatched`
              : `Trip Scheduled: ${createdTripResult?.trip.trip_number || createdTripResults[0]?.trip.trip_number}`
          }
          size="lg"
        >
          {(() => {
            const activeResult = createdTripResults.length > 0
              ? createdTripResults[activeDispatchTab] || createdTripResults[0]
              : createdTripResult!;

            return (
              <div className="space-y-4 text-xs">
                {/* Status Alert Banner */}
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between gap-2.5 text-emerald-900">
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                    <div>
                      <p className="font-bold text-sm">
                        {createdTripResults.length > 1
                          ? `Convoy of ${createdTripResults.length} Vehicles Created!`
                          : 'Trip Created & Dispatched!'}
                      </p>
                      <p className="text-[11px] text-emerald-700">
                        {createdTripResults.length > 1
                          ? 'Each vehicle has its own trip record, driver payout & dispatch duty.'
                          : `Assigned to: ${activeResult.driverName || 'Driver'}`}
                      </p>
                    </div>
                  </div>
                  {createdTripResults.length > 1 && (
                    <span className="px-2.5 py-1 rounded-lg bg-emerald-200 text-emerald-950 font-black text-xs font-mono">
                      {createdTripResults.length} CABS
                    </span>
                  )}
                </div>

                {/* Convoy Tabs if Multiple Cabs */}
                {createdTripResults.length > 1 && (
                  <div className="flex items-center gap-1.5 p-1.5 bg-slate-100 rounded-xl border border-slate-200 overflow-x-auto">
                    {createdTripResults.map((r, idx) => (
                      <button
                        key={r.trip.id || idx}
                        type="button"
                        onClick={() => {
                          setActiveDispatchTab(idx);
                          setCopiedDispatch(false);
                        }}
                        className={`px-3 py-1.5 rounded-lg font-bold text-xs flex items-center gap-1.5 transition-all whitespace-nowrap ${activeDispatchTab === idx
                            ? 'bg-navy-primary text-white shadow-sm'
                            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/60'
                          }`}
                      >
                        <Car className="w-3.5 h-3.5" />
                        <span>Cab {String.fromCharCode(65 + idx)}: {r.driverName}</span>
                      </button>
                    ))}
                  </div>
                )}

                {/* Driver Message Preview */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="font-bold text-slate-800">
                      Copy Message for Driver ({activeResult.driverName}) — No Total Selling Price:
                    </span>
                    <span className="text-[10px] text-slate-500 uppercase font-semibold">
                      WhatsApp Ready
                    </span>
                  </div>
                  <pre className="p-4 bg-slate-900 text-emerald-400 font-mono rounded-xl whitespace-pre-wrap leading-relaxed text-[11px] select-all max-h-72 overflow-y-auto border border-slate-800 shadow-inner">
                    {activeResult.dispatchMessage}
                  </pre>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-col sm:flex-row items-center justify-between gap-2.5 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(activeResult.dispatchMessage);
                      setCopiedDispatch(true);
                      setTimeout(() => setCopiedDispatch(false), 2500);
                    }}
                    className="w-full sm:w-auto px-4 py-2.5 rounded-xl border border-slate-300 text-slate-800 font-bold hover:bg-slate-50 flex items-center justify-center gap-1.5 shadow-sm transition-colors"
                  >
                    {copiedDispatch ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedDispatch ? 'Copied to Clipboard!' : `Copy Message for ${activeResult.driverName}`}</span>
                  </button>

                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    <a
                      href={formatWhatsAppShareUrl(
                        activeResult.driverPhone,
                        activeResult.dispatchMessage
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 sm:flex-none px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center justify-center gap-1.5 shadow-md transition-colors"
                    >
                      <MessageSquare className="w-4 h-4" />
                      <span>Send to {activeResult.driverName}</span>
                    </a>

                    <button
                      type="button"
                      onClick={() => navigate('/admin/trips')}
                      className="px-4 py-2.5 rounded-xl bg-navy-primary hover:bg-navy-light text-white font-bold transition-colors"
                    >
                      Done
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}
        </Modal>
      )}

      {/* Bulk Upload Trips Modal */}
      <BulkTripUploadModal
        isOpen={isBulkUploadOpen}
        onClose={() => setIsBulkUploadOpen(false)}
        onSuccess={() => {
          tripService.getAll().then(setExistingTrips).catch(() => {});
        }}
        organizations={organizations}
        drivers={drivers}
        vehicles={vehicles}
        existingTrips={existingTrips}
      />
    </div>
  );
};

export default AddTripPage;
