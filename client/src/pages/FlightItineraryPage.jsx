import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import {
  PlaneTakeoff,
  Plane,
  Wallet,
  LogOut,
  UserCircle,
  Ticket,
  Pencil,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ArrowRight,
  ArrowLeftRight,
  Calendar,
  Tag,
  Luggage,
  Utensils,
  Wifi,
  Usb,
  Sparkles,
  Clock,
  CheckCircle2,
  Search,
  AlertCircle,
  X,
  PlusCircle,
  Sun,
  Sunset,
  Moon,
  Sunrise,
  ShieldCheck,
  Zap,
  ThumbsUp,
  BadgePercent,
  Users
} from 'lucide-react';
import { setJourneyDetails } from '../store/bookingSlice';
import ThemeToggle from '../components/ThemeToggle';
import UserProfileMenuButton from '../components/UserProfileMenuButton';
import AirlineLogo from '../components/AirlineLogo';
import { USER_ENDPOINTS } from '../services/api';
import {
  Card,
  Button,
  Badge,
  Input,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogClose
} from '../components/ui';

const DEFAULT_AIRPORTS = {
  DEL: { code: 'DEL', city: 'Delhi', airport: 'Indira Gandhi Int\'l Airport, India', terminal: 'T3' },
  BLR: { code: 'BLR', city: 'Bengaluru', airport: 'Kempegowda Int\'l Airport, India', terminal: 'T2' },
  BOM: { code: 'BOM', city: 'Mumbai', airport: 'Chhatrapati Shivaji Maharaj Int\'l, India', terminal: 'T2' },
  MAA: { code: 'MAA', city: 'Chennai', airport: 'Chennai International Airport, India', terminal: 'T1' },
  CCU: { code: 'CCU', city: 'Kolkata', airport: 'Netaji Subhash Chandra Bose Int\'l, India', terminal: 'T2' },
  HYD: { code: 'HYD', city: 'Hyderabad', airport: 'Rajiv Gandhi Int\'l Airport, India', terminal: 'T1' },
  GOI: { code: 'GOI', city: 'Goa (Dabolim)', airport: 'Dabolim Airport, India', terminal: 'T1' },
  GOX: { code: 'GOX', city: 'Goa (Mopa)', airport: 'Manohar International Airport, India', terminal: 'T1' },
  PNQ: { code: 'PNQ', city: 'Pune', airport: 'Pune International Airport, India', terminal: 'T1' },
  AMD: { code: 'AMD', city: 'Ahmedabad', airport: 'Sardar Vallabhbhai Patel Int\'l, India', terminal: 'T1' },
  COK: { code: 'COK', city: 'Kochi', airport: 'Cochin International Airport, India', terminal: 'T3' },
  JAI: { code: 'JAI', city: 'Jaipur', airport: 'Jaipur International Airport, India', terminal: 'T2' },
  LKO: { code: 'LKO', city: 'Lucknow', airport: 'Chaudhary Charan Singh Int\'l, India', terminal: 'T3' },
  GAU: { code: 'GAU', city: 'Guwahati', airport: 'Lokpriya Gopinath Bordoloi Int\'l, India', terminal: 'T1' }
};

const SPECIAL_FARES = [
  { id: 'REGULAR', label: 'Regular', note: 'Regular fares' },
  { id: 'STUDENT', label: 'Student', note: 'Extra baggage' },
  { id: 'ARMED_FORCES', label: 'Armed Forces', note: 'Up to ₹600 off' },
  { id: 'SENIOR_CITIZEN', label: 'Senior Citizen', note: 'Up to ₹600 off' },
  { id: 'DOCTORS_NURSES', label: 'Doctors & Nurses', note: 'Medical savings' }
];

// Fallback high-fidelity sample flights matching the prototype specification
const MOCK_FALLBACK_FLIGHTS = [
  {
    id: 'HX-402',
    isDirect: true,
    totalDuration: 165,
    departureTime: '2026-11-14T06:15:00.000Z',
    arrivalTime: '2026-11-14T09:00:00.000Z',
    isRecommended: true,
    refundableType: 'Partially Refundable',
    ecoBadge: 'Eco-saver • Carbon Offset Included',
    layovers: [],
    segments: [
      {
        flightId: 'HX402',
        flightNumber: 'HX-402',
        airline: { code: 'IX', name: 'Horizon-X Wings' },
        aircraft: 'Airbus A321neo',
        origin: 'DEL',
        destination: 'BLR',
        departureTime: '2026-11-14T06:15:00.000Z',
        arrivalTime: '2026-11-14T09:00:00.000Z',
        originTerminal: 'Terminal 3',
        destinationTerminal: 'Terminal 2',
        originGate: 'Gate 14B',
        destinationBelt: 'Belt 04',
        durationMinutes: 165,
        cabinClass: 'ECONOMY',
        baggage: '15 KG'
      }
    ],
    pricing: {
      baseFare: 4250,
      tax: 640,
      totalFare: 4890,
      currency: 'INR'
    },
    features: {
      meal: true,
      baggage: true,
      usb: true,
      wifi: true
    }
  },
  {
    id: '6E-2134',
    isDirect: true,
    totalDuration: 170,
    departureTime: '2026-11-14T11:30:00.000Z',
    arrivalTime: '2026-11-14T14:20:00.000Z',
    isCheapest: true,
    refundableType: 'Non-Refundable',
    ecoBadge: 'Seats left: 4 at this fare',
    layovers: [],
    segments: [
      {
        flightId: '6E2134',
        flightNumber: '6E-2134',
        airline: { code: '6E', name: 'IndiGo Air' },
        aircraft: 'Airbus A320neo',
        origin: 'DEL',
        destination: 'BLR',
        departureTime: '2026-11-14T11:30:00.000Z',
        arrivalTime: '2026-11-14T14:20:00.000Z',
        originTerminal: 'Terminal 1D',
        destinationTerminal: 'Terminal 1',
        originGate: 'Gate 06A',
        destinationBelt: 'Belt 02',
        durationMinutes: 170,
        cabinClass: 'ECONOMY',
        baggage: '15 KG'
      }
    ],
    pricing: {
      baseFare: 3850,
      tax: 580,
      totalFare: 4430,
      currency: 'INR'
    },
    features: {
      meal: false,
      baggage: true,
      usb: true,
      wifi: false
    }
  },
  {
    id: 'AI-804-AI-502',
    isDirect: false,
    totalDuration: 315,
    departureTime: '2026-11-14T14:10:00.000Z',
    arrivalTime: '2026-11-14T19:25:00.000Z',
    experienceBadge: 'Dreamliner Experience',
    refundableType: '100% Refundable',
    ecoBadge: 'BOM Transit Lounge Access Included',
    layovers: [
      {
        airport: 'BOM',
        duration: 80,
        layoverText: '1 Stop • BOM (1h 20m)'
      }
    ],
    segments: [
      {
        flightId: 'AI804',
        flightNumber: 'AI-804',
        airline: { code: 'AI', name: 'Air Express' },
        aircraft: 'Boeing 787-9 Dreamliner',
        origin: 'DEL',
        destination: 'BOM',
        departureTime: '2026-11-14T14:10:00.000Z',
        arrivalTime: '2026-11-14T16:25:00.000Z',
        originTerminal: 'Terminal 3',
        destinationTerminal: 'Terminal 2',
        originGate: 'Gate 22C',
        destinationBelt: 'Transit Belt',
        durationMinutes: 135,
        cabinClass: 'ECONOMY',
        baggage: '25 KG'
      },
      {
        flightId: 'AI502',
        flightNumber: 'AI-502',
        airline: { code: 'AI', name: 'Air Express' },
        aircraft: 'Airbus A321',
        origin: 'BOM',
        destination: 'BLR',
        departureTime: '2026-11-14T17:45:00.000Z',
        arrivalTime: '2026-11-14T19:25:00.000Z',
        originTerminal: 'Terminal 2',
        destinationTerminal: 'Terminal 2',
        originGate: 'Gate 04B',
        destinationBelt: 'Belt 08',
        durationMinutes: 100,
        cabinClass: 'ECONOMY',
        baggage: '25 KG'
      }
    ],
    pricing: {
      baseFare: 4620,
      tax: 730,
      totalFare: 5350,
      currency: 'INR'
    },
    features: {
      meal: true,
      baggage: true,
      usb: true,
      wifi: true
    }
  },
  {
    id: 'QP-1301',
    isDirect: true,
    totalDuration: 160,
    departureTime: '2026-11-14T18:40:00.000Z',
    arrivalTime: '2026-11-14T21:20:00.000Z',
    refundableType: 'Partially Refundable',
    ecoBadge: 'Ultra-quiet Boeing Sky Interior',
    layovers: [],
    segments: [
      {
        flightId: 'QP1301',
        flightNumber: 'QP-1301',
        airline: { code: 'QP', name: 'Akasa Air' },
        aircraft: 'Boeing 737 MAX 8',
        origin: 'DEL',
        destination: 'BLR',
        departureTime: '2026-11-14T18:40:00.000Z',
        arrivalTime: '2026-11-14T21:20:00.000Z',
        originTerminal: 'Terminal 2',
        destinationTerminal: 'Terminal 1',
        originGate: 'Gate 08',
        destinationBelt: 'Belt 03',
        durationMinutes: 160,
        cabinClass: 'ECONOMY',
        baggage: '15 KG'
      }
    ],
    pricing: {
      baseFare: 4100,
      tax: 620,
      totalFare: 4720,
      currency: 'INR'
    },
    features: {
      meal: false,
      baggage: true,
      usb: true,
      wifi: false
    }
  }
];

// Date boundary helpers (ISO YYYY-MM-DD local timezone)
const getTodayStr = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const getMaxDateStr = () => {
  const max = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);
  const y = max.getFullYear();
  const m = String(max.getMonth() + 1).padStart(2, '0');
  const d = String(max.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const getFutureDateStr = (daysAhead = 3) => {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

/**
 * Generates a deterministic composite key for flight deduplication (Bug 3 Fix & TC-SRCH).
 * Composite Key: operatingCarrier + operatingFlightNumber + segment sequence + origin + destination + departureTime + arrivalTime + departureTerminal + arrivalTerminal + cabinClass + price
 */
export const getFlightCompositeKey = (flight) => {
  if (!flight) return '';
  const segments = Array.isArray(flight.segments) && flight.segments.length > 0 ? flight.segments : null;

  let segmentsPart = '';
  if (segments) {
    segmentsPart = segments.map((seg, idx) => {
      const carrier = (seg.airline?.code || seg.airlineCode || seg.operatingCarrier || '').trim().toUpperCase();
      const flightNo = (seg.flightNumber || seg.operatingFlightNumber || flight.flightNumber || '').trim().toUpperCase();
      const origin = (seg.origin || seg.originAirportCode || '').trim().toUpperCase();
      const dest = (seg.destination || seg.destinationAirportCode || '').trim().toUpperCase();
      const depTime = seg.departureTime ? new Date(seg.departureTime).toISOString() : '';
      const arrTime = seg.arrivalTime ? new Date(seg.arrivalTime).toISOString() : '';
      const depTerminal = (seg.originTerminal || seg.departureTerminal || '').trim().toUpperCase();
      const arrTerminal = (seg.destinationTerminal || seg.arrivalTerminal || '').trim().toUpperCase();
      const cabin = (seg.cabinClass || flight.cabinClass || 'ECONOMY').trim().toUpperCase();
      return `seq:${idx}_car:${carrier}_fn:${flightNo}_route:${origin}->${dest}_dep:${depTime}_arr:${arrTime}_term:${depTerminal}->${arrTerminal}_cab:${cabin}`;
    }).join('|');
  } else {
    const carrier = (flight.airlineCode || flight.airline?.code || flight.operatingCarrier || '').trim().toUpperCase();
    const flightNo = (flight.flightNumber || flight.operatingFlightNumber || '').trim().toUpperCase();
    const origin = (flight.origin || flight.originAirportCode || '').trim().toUpperCase();
    const dest = (flight.destination || flight.destinationAirportCode || '').trim().toUpperCase();
    const depTime = flight.departureTime ? new Date(flight.departureTime).toISOString() : '';
    const arrTime = flight.arrivalTime ? new Date(flight.arrivalTime).toISOString() : '';
    const depTerminal = (flight.departureTerminal || flight.originTerminal || '').trim().toUpperCase();
    const arrTerminal = (flight.arrivalTerminal || flight.destinationTerminal || '').trim().toUpperCase();
    const cabin = (flight.cabinClass || 'ECONOMY').trim().toUpperCase();
    segmentsPart = `car:${carrier}_fn:${flightNo}_route:${origin}->${dest}_dep:${depTime}_arr:${arrTime}_term:${depTerminal}->${arrTerminal}_cab:${cabin}`;
  }

  const effectiveCabin = (flight.cabinClass || flight.segments?.[0]?.cabinClass || 'ECONOMY').trim().toUpperCase();
  const effectivePrice = Math.round(Number(flight.pricing?.totalFare ?? flight.price ?? flight.totalFare ?? 0));

  return `${segmentsPart}#fare:${effectiveCabin}_price:${effectivePrice}`;
};

/**
 * Deduplicates flight results deterministically using the composite key.
 */
export const deduplicateFlightResults = (flights) => {
  if (!Array.isArray(flights)) return [];
  const seenKeys = new Set();
  const uniqueFlights = [];

  for (const flight of flights) {
    const key = getFlightCompositeKey(flight);
    if (!seenKeys.has(key)) {
      seenKeys.add(key);
      uniqueFlights.push(flight);
    }
  }

  return uniqueFlights;
};

export default function FlightItineraryPage() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const [searchParams, setSearchParams] = useSearchParams();

  // User auth state (Cleartrip OTP passwordless model)
  const [user, setUser] = useState(() => {
    const token = localStorage.getItem('hx_user_token') || sessionStorage.getItem('hx_user_token');
    if (!token) return null;
    try {
      const raw = localStorage.getItem('hx_user_profile') || sessionStorage.getItem('hx_user_profile');
      return raw ? JSON.parse(raw) : { firstName: 'Traveler' };
    } catch (e) {
      return { firstName: 'Traveler' };
    }
  });

  const [walletBalance, setWalletBalance] = useState(() => {
    const raw = localStorage.getItem('hx_user_profile') || sessionStorage.getItem('hx_user_profile');
    if (!raw) return null;
    try {
      const parsed = JSON.parse(raw);
      return typeof parsed.walletBalance === 'number' ? parsed.walletBalance : null;
    } catch {
      return null;
    }
  });

  // Fetch Global Wallet Balance if user is authenticated
  useEffect(() => {
    const fetchWallet = async () => {
      try {
        const token = localStorage.getItem('hx_user_token') || sessionStorage.getItem('hx_user_token');
        if (!token) {
          setWalletBalance(null);
          return;
        }
        const authHeader = token.startsWith('Bearer ') ? token : `Bearer ${token}`;
        const res = await fetch(USER_ENDPOINTS.USER_WALLET, {
          headers: { 'Authorization': authHeader }
        });
        if (res.status === 401 || res.status === 404) {
          localStorage.removeItem('hx_user_token');
          localStorage.removeItem('hx_user_profile');
          sessionStorage.removeItem('hx_user_token');
          sessionStorage.removeItem('hx_user_profile');
          setUser(null);
          setWalletBalance(null);
          return;
        }
        if (res.ok) {
          const json = await res.json();
          if (json.success && json.data) {
            const bal = Number(json.data.walletBalance || 0);
            setWalletBalance(bal);
            try {
              const raw = localStorage.getItem('hx_user_profile') || sessionStorage.getItem('hx_user_profile');
              if (raw) {
                const parsed = JSON.parse(raw);
                parsed.walletBalance = bal;
                localStorage.setItem('hx_user_profile', JSON.stringify(parsed));
                sessionStorage.setItem('hx_user_profile', JSON.stringify(parsed));
              }
            } catch (_) {}
          }
        }
      } catch (err) {
        console.error('Failed to load wallet on Flights:', err);
      }
    };

    if (user) {
      fetchWallet();
    } else {
      setWalletBalance(null);
    }
  }, [user]);

  const handleSignOut = () => {
    localStorage.removeItem('hx_user_token');
    localStorage.removeItem('hx_user_profile');
    sessionStorage.removeItem('hx_user_token');
    sessionStorage.removeItem('hx_user_profile');
    setUser(null);
    setWalletBalance(null);
  };

  const handleSelectFlight = (flight) => {
    if (!flight) return;
    const journeyPayload = {
      flight,
      tripType,
      cabinClass,
      specialFare,
      origin,
      destination,
      departureDate,
      returnDate,
      paxCounts
    };
    dispatch(setJourneyDetails(journeyPayload));
    try {
      sessionStorage.setItem('hx_journey_details', JSON.stringify(journeyPayload));
      sessionStorage.setItem('hx_selected_flight', JSON.stringify(flight));
      sessionStorage.setItem('hx_itinerary_return_url', `${window.location.pathname}${window.location.search}`);
    } catch (e) {
      console.warn('Session storage write error:', e);
    }
    navigate('/checkout');
  };

  const handleSelectRoundTripLegs = (outboundFlight, returnFlight) => {
    if (!outboundFlight || !returnFlight) return;

    const outboundSegments = Array.isArray(outboundFlight.segments) ? outboundFlight.segments : [];
    const returnSegments = Array.isArray(returnFlight.segments) ? returnFlight.segments : [];
    const combinedSegments = [...outboundSegments, ...returnSegments];

    const outTotal = Math.round(Number(outboundFlight.pricing?.totalFare || 0));
    const retTotal = Math.round(Number(returnFlight.pricing?.totalFare || 0));
    const outBase = Math.round(Number(outboundFlight.pricing?.baseFare || outTotal));
    const retBase = Math.round(Number(returnFlight.pricing?.baseFare || retTotal));
    const outTax = Math.round(Number(outboundFlight.pricing?.tax || Math.max(0, outTotal - outBase)));
    const retTax = Math.round(Number(returnFlight.pricing?.tax || Math.max(0, retTotal - retBase)));

    const combinedFlight = {
      id: `${outboundFlight.id}__${returnFlight.id}`,
      flightNumber: `${outboundFlight.flightNumber} / ${returnFlight.flightNumber}`,
      isDirect: Boolean(outboundFlight.isDirect && returnFlight.isDirect),
      totalDuration: Number(outboundFlight.totalDuration || 0) + Number(returnFlight.totalDuration || 0),
      durationFormatted: `${formatDuration(Number(outboundFlight.totalDuration || 0))} + ${formatDuration(Number(returnFlight.totalDuration || 0))}`,
      departureTime: outboundFlight.departureTime,
      arrivalTime: returnFlight.arrivalTime,
      layovers: [...(outboundFlight.layovers || []), ...(returnFlight.layovers || [])],
      layoverText: `Round Trip • ${outboundFlight.isDirect ? 'Non-Stop' : `${outboundFlight.layovers?.length || 1} Stop`} departure / ${returnFlight.isDirect ? 'Non-Stop' : `${returnFlight.layovers?.length || 1} Stop`} return`,
      refundableType: outboundFlight.refundableType || 'Partially Refundable',
      ecoBadge: outboundFlight.ecoBadge || 'Eco-saver • Carbon Offset Included',
      segments: combinedSegments,
      outboundFlight,
      returnFlight,
      pricing: {
        baseFare: outBase + retBase,
        tax: outTax + retTax,
        totalFare: outTotal + retTotal,
        currency: 'INR'
      },
      features: {
        meal: Boolean(outboundFlight.features?.meal || returnFlight.features?.meal),
        baggage: Boolean(outboundFlight.features?.baggage && returnFlight.features?.baggage),
        usb: Boolean(outboundFlight.features?.usb || returnFlight.features?.usb),
        wifi: Boolean(outboundFlight.features?.wifi || returnFlight.features?.wifi)
      }
    };

    handleSelectFlight(combinedFlight);
  };

  const handleCardSelectClick = (flight) => {
    if (tripType === 'ROUND_TRIP') {
      if (activeLegIndex === 0) {
        setSelectedOutboundFlight(flight);
        setActiveLegIndex(1);
        setCurrentPage(1);
        window.scrollTo({ top: 180, behavior: 'smooth' });
      } else {
        setSelectedReturnFlight(flight);
      }
      return;
    }
    handleSelectFlight(flight);
  };

  const todayStr = getTodayStr();
  const maxDateStr = getMaxDateStr();

  // Input refs for direct, full-box date picker invocation
  const depDateInputRef = useRef(null);
  const retDateInputRef = useRef(null);

  // Redirect direct /flights visits with no search params back to Home search page (/)
  const hasSearchParams = Boolean(searchParams.get('origin') && searchParams.get('destination'));
  useEffect(() => {
    if (!hasSearchParams) {
      navigate('/', { replace: true });
    }
  }, [hasSearchParams, navigate]);

  // Search Engine Parameters
  const [tripType, setTripType] = useState(() => searchParams.get('tripType') || 'ONEWAY');
  const [origin, setOrigin] = useState(() => searchParams.get('origin') || '');
  const [destination, setDestination] = useState(() => searchParams.get('destination') || '');
  const [departureDate, setDepartureDate] = useState(() => {
    const today = getTodayStr();
    const max = getMaxDateStr();
    const pDate = searchParams.get('departureDate');
    if (pDate && /^\d{4}-\d{2}-\d{2}$/.test(pDate) && pDate >= today && pDate <= max) {
      return pDate;
    }
    return getFutureDateStr(3);
  });
  const [returnDate, setReturnDate] = useState(() => {
    const today = getTodayStr();
    const max = getMaxDateStr();
    const pRet = searchParams.get('returnDate');
    const pDep = searchParams.get('departureDate') || today;
    const minRet = pDep >= today ? pDep : today;
    if (pRet && /^\d{4}-\d{2}-\d{2}$/.test(pRet) && pRet >= minRet && pRet <= max) {
      return pRet;
    }
    return getFutureDateStr(6);
  });
  const [cabinClass, setCabinClass] = useState(() => searchParams.get('cabinClass') || 'ECONOMY');
  const [specialFare, setSpecialFare] = useState(() => searchParams.get('specialFare') || 'REGULAR');
  const [isSearchExpanded, setIsSearchExpanded] = useState(false);
  const [paxCounts, setPaxCounts] = useState(() => ({
    adults: Number(searchParams.get('adults')) || 1,
    children: Number(searchParams.get('children')) || 0,
    infants: Number(searchParams.get('infants')) || 0
  }));

  // Micro-interaction helper to trigger browser date picker reliably
  const triggerDatePicker = (ref) => {
    if (!ref?.current) return;
    try {
      if (typeof ref.current.showPicker === 'function') {
        ref.current.showPicker();
      } else {
        ref.current.focus();
      }
    } catch {
      ref.current.focus();
    }
  };

  // Helper to sync query params without reloading
  const updateQueryParams = (newDep, newRet, newTrip = tripType, newFare = specialFare) => {
    const params = new URLSearchParams(searchParams);
    params.set('tripType', newTrip);
    params.set('origin', origin);
    params.set('destination', destination);
    params.set('cabinClass', cabinClass);
    if (newDep) params.set('departureDate', newDep);
    if (newTrip === 'ROUND_TRIP' && newRet) {
      params.set('returnDate', newRet);
    } else {
      params.delete('returnDate');
    }
    if (newFare && newFare !== 'REGULAR') {
      params.set('specialFare', newFare);
    } else {
      params.delete('specialFare');
    }
    setSearchParams(params, { replace: true });
  };

  // Airport Directory
  const [airportDirectory, setAirportDirectory] = useState(DEFAULT_AIRPORTS);
  const [airportModal, setAirportModal] = useState(null); // 'origin' | 'destination' | { multiIndex, field } | null
  const [airportSearchTerm, setAirportSearchTerm] = useState('');
  const [isPaxDropdownOpen, setIsPaxDropdownOpen] = useState(false);
  const paxRef = useRef(null);

  // Flight Data State
  const [rawFlights, setRawFlights] = useState([]);
  const [legItineraries, setLegItineraries] = useState([]);
  const [activeLegIndex, setActiveLegIndex] = useState(0); // 0 = Outbound, 1 = Return (Round Trip)
  const [selectedOutboundFlight, setSelectedOutboundFlight] = useState(null);
  const [selectedReturnFlight, setSelectedReturnFlight] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  // Micro-interaction states
  const [swapRotate, setSwapRotate] = useState(false);
  const [expandedDetails, setExpandedDetails] = useState({});
  const [selectedFlightForBooking, setSelectedFlightForBooking] = useState(null);

  // Filters State
  const [filterStops, setFilterStops] = useState({ direct: true, oneStop: true, twoPlus: true });
  const [maxPriceFilter, setMaxPriceFilter] = useState(15000);
  const [priceBounds, setPriceBounds] = useState({ min: 2000, max: 20000 });
  const [selectedTimeSlots, setSelectedTimeSlots] = useState({
    earlyMorning: false, // 00:00 - 06:00
    morning: false,      // 06:00 - 12:00
    afternoon: false,    // 12:00 - 18:00
    evening: false       // 18:00 - 24:00
  });
  const [selectedAirlineCodes, setSelectedAirlineCodes] = useState([]);
  const [featuresFilter, setFeaturesFilter] = useState({
    freeMeal: false,
    baggage: false,
    wifi: false
  });

  // Sorting & Pagination
  const [sortBy, setSortBy] = useState('cheapest'); // 'cheapest' | 'fastest' | 'bestValue' | 'earliest'
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(5);

  // Load operational airports on mount
  useEffect(() => {
    fetch(USER_ENDPOINTS.AIRPORTS)
      .then(res => res.json())
      .then(data => {
        if (Array.isArray(data) && data.length > 0) {
          const map = {};
          data.forEach(a => {
            map[a.airportCode] = {
              code: a.airportCode,
              city: a.cityName,
              airport: `${a.cityName} Airport (${a.stateOrUt || 'India'})`,
              terminal: 'T1'
            };
          });
          setAirportDirectory(prev => ({ ...prev, ...map }));
        }
      })
      .catch(() => {});
  }, []);

  // Close pax dropdown on outside click
  useEffect(() => {
    function handleClickOutside(e) {
      if (paxRef.current && !paxRef.current.contains(e.target)) {
        setIsPaxDropdownOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Helper to normalize a single leg's itineraries from the backend
  const normalizeLegItineraries = (backendItineraries = []) => {
    if (!Array.isArray(backendItineraries) || backendItineraries.length === 0) {
      return [];
    }

    const normalized = backendItineraries.map((flight, idx) => {
      const firstSeg = flight.segments?.[0] || {};
      const lastSeg = flight.segments?.[flight.segments.length - 1] || {};
      const isDirect = flight.isDirect ?? (flight.segments?.length === 1);

      const durMins = flight.totalDuration || 150;
      const hours = Math.floor(durMins / 60);
      const mins = durMins % 60;
      const durationFormatted = `${hours}h ${mins}m`;

      const layovers = flight.layovers || [];
      const stopAirports = layovers.map((l) => l?.airport).filter(Boolean).join(', ');
      const layoverText = isDirect
        ? 'Non-Stop'
        : layovers.length === 1
        ? `1 Stop • ${layovers[0]?.airport || 'Transit'} (${Math.floor((layovers[0]?.duration || 80) / 60)}h ${(layovers[0]?.duration || 80) % 60}m)`
        : `${layovers.length} Stops • ${stopAirports || 'Transit'}`;

      let totalFare = Number(flight.pricing?.totalFare || 0);
      if (!totalFare || totalFare < 500) {
        totalFare = Math.round(4000 + idx * 450);
      }
      const baseFare = Number(flight.pricing?.baseFare) || Math.round(totalFare * 0.85);
      const tax = Number(flight.pricing?.tax) || (totalFare - baseFare);

      const cleanFlightNo = (firstSeg?.flightNumber || flight.flightNumber || `HX-${idx + 101}`).split('_')[0];

      return {
        id: flight.id || `HX-${idx + 101}`,
        flightNumber: cleanFlightNo,
        isDirect,
        totalDuration: durMins,
        durationFormatted,
        departureTime: flight.departureTime || firstSeg.departureTime,
        arrivalTime: flight.arrivalTime || lastSeg.arrivalTime,
        layovers,
        layoverText,
        isRecommended: false,
        isCheapest: false,
        refundableType: (flight.cabinClass || cabinClass) === 'BUSINESS' || (flight.cabinClass || cabinClass) === 'FIRST' ? '100% Refundable' : 'Partially Refundable',
        ecoBadge: 'Eco-saver • Carbon Offset Included',
        segments: (flight.segments || []).map((seg, sIdx) => {
          const segCarrier = String(seg.airline?.code || '6E').toUpperCase();
          const segOrigin = String(seg.origin || '').toUpperCase();
          const segDest = String(seg.destination || '').toUpperCase();
          const defaultTerm = (code) => {
            if (code === 'DEL') return ['6E', 'SG'].includes(segCarrier) ? 'Terminal 1' : ['QP', 'G8'].includes(segCarrier) ? 'Terminal 2' : 'Terminal 3';
            if (code === 'BLR' || code === 'BOM') return ['6E', 'QP', 'SG', '9I', 'S5', 'G8'].includes(segCarrier) ? 'Terminal 1' : 'Terminal 2';
            return 'Terminal 1';
          };
          return {
            flightId: seg.flightId || `SEG-${sIdx}`,
            flightNumber: (seg.flightNumber || `HX-${200 + sIdx}`).split('_')[0],
            airline: {
              code: seg.airline?.code || 'IX',
              name: seg.airline?.name || 'Horizon-X Fleet'
            },
            aircraft: seg.aircraft || (seg.airline?.code === '6E' ? 'Airbus A320neo' : 'Boeing 737 MAX 8'),
            origin: seg.origin,
            destination: seg.destination,
            departureTime: seg.departureTime,
            arrivalTime: seg.arrivalTime,
            originTerminal: seg.originTerminal || seg.departureTerminal || defaultTerm(segOrigin),
            destinationTerminal: seg.destinationTerminal || seg.arrivalTerminal || defaultTerm(segDest),
            originGate: seg.originGate || `Gate ${10 + sIdx}A`,
            destinationBelt: seg.destinationBelt || `Belt 0${sIdx + 2}`,
            cabinClass: seg.cabinClass || cabinClass,
            baggage: seg.baggage || '15 KG'
          };
        }),
        pricing: {
          baseFare,
          tax,
          totalFare,
          currency: 'INR'
        },
        features: {
          meal: idx % 2 === 0,
          baggage: true,
          usb: true,
          wifi: idx === 0 || idx === 2
        }
      };
    });

    return deduplicateFlightResults(normalized);
  };

  // Keep rawFlights & price bounds synced with the active leg (Outbound vs Return)
  useEffect(() => {
    if (legItineraries.length === 0) return;
    const safeIdx = Math.min(activeLegIndex, legItineraries.length - 1);
    const activeList = legItineraries[safeIdx] || [];
    setRawFlights(activeList);
    if (activeList.length > 0) {
      const prices = activeList.map(f => f.pricing.totalFare);
      const minP = Math.min(...prices);
      const maxP = Math.max(...prices);
      setPriceBounds({ min: Math.max(1000, Math.floor(minP * 0.8)), max: Math.ceil(maxP * 1.2) });
      setMaxPriceFilter(Math.ceil(maxP * 1.1));
    }
  }, [activeLegIndex, legItineraries]);

  // Fetch Itineraries from Backend API
  const fetchItineraries = async (targetDate = departureDate, targetReturnDate = returnDate) => {
    const today = getTodayStr();
    const maxDate = getMaxDateStr();

    if (targetDate < today) {
      setErrorMsg(`Sector departure date cannot be in the past (${targetDate}). Flight bookings are only permitted for current day (${today}) and future dates up to 90 days.`);
      setRawFlights([]);
      setLegItineraries([]);
      setLoading(false);
      return;
    }

    if (targetDate > maxDate) {
      setErrorMsg(`Sector departure date exceeds the 90-day booking limit. Flight schedules can only be reserved up to ${maxDate}.`);
      setRawFlights([]);
      setLegItineraries([]);
      setLoading(false);
      return;
    }

    if (tripType === 'ROUND_TRIP' && targetReturnDate && targetReturnDate < targetDate) {
      setErrorMsg("Return date cannot depart earlier than departure date.");
      setRawFlights([]);
      setLegItineraries([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setErrorMsg('');
    setActiveLegIndex(0);
    setSelectedOutboundFlight(null);
    setSelectedReturnFlight(null);

    try {
      let legs = [];
      if (tripType === 'ONEWAY') {
        legs = [{ origin, destination, travelDate: targetDate }];
      } else if (tripType === 'ROUND_TRIP') {
        const ret = targetReturnDate && targetReturnDate >= targetDate ? targetReturnDate : targetDate;
        legs = [
          { origin, destination, travelDate: targetDate },
          { origin: destination, destination: origin, travelDate: ret }
        ];
      }

      const payload = {
        tripType,
        cabinClass,
        legs,
        paxCounts
      };

      const res = await fetch(USER_ENDPOINTS.SEARCH_ITINERARY, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await res.json();

      if (!data.success) {
        setErrorMsg(data.message || "Failed to retrieve flight schedules for the selected sector.");
        setRawFlights([]);
        setLegItineraries([]);
        setLoading(false);
        return;
      }

      if (Array.isArray(data.data) && data.data.length > 0) {
        const normalizedLegs = data.data.map(legEntry =>
          normalizeLegItineraries(legEntry?.itineraries || [])
        );

        if (normalizedLegs[0] && normalizedLegs[0].length > 0) {
          setLegItineraries(normalizedLegs);
          setRawFlights(normalizedLegs[0]);

          const prices = normalizedLegs[0].map(f => f.pricing.totalFare);
          const minP = Math.min(...prices);
          const maxP = Math.max(...prices);
          setPriceBounds({ min: Math.max(1000, Math.floor(minP * 0.8)), max: Math.ceil(maxP * 1.2) });
          setMaxPriceFilter(Math.ceil(maxP * 1.1));
        } else {
          const fallback = deduplicateFlightResults(MOCK_FALLBACK_FLIGHTS);
          setLegItineraries([fallback]);
          setRawFlights(fallback);
        }
      } else {
        const fallback = deduplicateFlightResults(MOCK_FALLBACK_FLIGHTS);
        setLegItineraries([fallback]);
        setRawFlights(fallback);
      }
    } catch (err) {
      console.warn('Backend search error, rendering fallback verified manifests:', err);
      const fallback = deduplicateFlightResults(MOCK_FALLBACK_FLIGHTS);
      setLegItineraries([fallback]);
      setRawFlights(fallback);
    } finally {
      setLoading(false);
    }
  };

  // Initial fetch on mount or when searchParams change
  useEffect(() => {
    fetchItineraries(departureDate);
  }, []);

  // Swap Route Action with animation
  const handleSwapRoute = () => {
    setSwapRotate(prev => !prev);
    const temp = origin;
    setOrigin(destination);
    setDestination(temp);
  };

  // Trigger search on form submit
  const handleSearchSubmit = (e) => {
    e?.preventDefault();
    const today = getTodayStr();
    const max = getMaxDateStr();
    if (departureDate < today) {
      setErrorMsg(`Departure date cannot be in the past (${departureDate}). Please select today (${today}) or an upcoming date.`);
      return;
    }
    if (departureDate > max) {
      setErrorMsg(`Departure date exceeds the 90-day booking limit. Schedules are only available up to ${max}.`);
      return;
    }
    if (tripType === 'ROUND_TRIP' && returnDate && returnDate < departureDate) {
      setErrorMsg("Return date cannot depart earlier than departure date.");
      return;
    }
    updateQueryParams(departureDate, returnDate, tripType, specialFare);
    setIsSearchExpanded(false);
    fetchItineraries(departureDate);
  };

  // Handle clicking on a flexible date
  const handleSelectFlexibleDate = (isoDate) => {
    const today = getTodayStr();
    const maxDate = getMaxDateStr();
    if (isoDate < today) {
      setErrorMsg(`Sector departure date cannot be in the past. Flight bookings are only permitted for today (${today}) and future dates up to 90 days.`);
      return;
    }
    if (isoDate > maxDate) {
      setErrorMsg("Sector departure date exceeds the 90-day booking limit.");
      return;
    }
    setErrorMsg('');
    setDepartureDate(isoDate);
    let nextReturnDate = returnDate;
    if (tripType === 'ROUND_TRIP' && returnDate && returnDate < isoDate) {
      const [y, m, d] = isoDate.split('-').map(Number);
      const nextRet = new Date(y, m - 1, d);
      nextRet.setDate(nextRet.getDate() + 3);
      const rY = nextRet.getFullYear();
      const rM = String(nextRet.getMonth() + 1).padStart(2, '0');
      const rD = String(nextRet.getDate()).padStart(2, '0');
      nextReturnDate = `${rY}-${rM}-${rD}`;
      setReturnDate(nextReturnDate);
    }
    updateQueryParams(isoDate, nextReturnDate, tripType, specialFare);
    fetchItineraries(isoDate, nextReturnDate);
  };

  // Extract unique airlines from flights
  const availableAirlines = useMemo(() => {
    const map = {};
    rawFlights.forEach(flight => {
      const seg = flight.segments?.[0];
      const code = seg?.airline?.code || 'HX';
      const name = seg?.airline?.name || 'Horizon-X';
      if (!map[code]) {
        map[code] = { code, name, minFare: flight.pricing.totalFare };
      } else {
        map[code].minFare = Math.min(map[code].minFare, flight.pricing.totalFare);
      }
    });
    return Object.values(map);
  }, [rawFlights]);

  // Dynamic min fares for Stops filter based on active search
  const stopsMinFares = useMemo(() => {
    let direct = null;
    let oneStop = null;
    let twoPlus = null;
    rawFlights.forEach(f => {
      const fare = f.pricing?.totalFare;
      if (!fare) return;
      if (f.isDirect) {
        if (direct === null || fare < direct) direct = fare;
      } else if (f.layovers?.length === 1) {
        if (oneStop === null || fare < oneStop) oneStop = fare;
      } else if (f.layovers?.length >= 2) {
        if (twoPlus === null || fare < twoPlus) twoPlus = fare;
      }
    });
    return { direct, oneStop, twoPlus };
  }, [rawFlights]);

  // Toggle single airline checkbox
  const handleToggleAirline = (code) => {
    setSelectedAirlineCodes(prev => {
      // If currently all airlines are active (empty array), checking an airline isolates it
      if (prev.length === 0) {
        return [code];
      }
      if (prev.includes(code)) {
        const next = prev.filter(c => c !== code);
        return next;
      }
      return [...prev, code];
    });
  };

  // 1-Click "Only" airline selection
  const handleSelectOnlyAirline = (code) => {
    setSelectedAirlineCodes([code]);
  };

  // Filter & Sort Logic
  const filteredFlights = useMemo(() => {
    return rawFlights
      .filter(flight => {
        // 1. Stops Filter
        if (flight.isDirect && !filterStops.direct) return false;
        if (!flight.isDirect && flight.layovers.length === 1 && !filterStops.oneStop) return false;
        if (!flight.isDirect && flight.layovers.length >= 2 && !filterStops.twoPlus) return false;

        // 2. Price Filter
        if (flight.pricing.totalFare > maxPriceFilter) return false;

        // 3. Departure Time Slot Filter
        const depHour = new Date(flight.departureTime).getUTCHours();
        const anyTimeActive = Object.values(selectedTimeSlots).some(Boolean);
        if (anyTimeActive) {
          const matchEarly = selectedTimeSlots.earlyMorning && depHour >= 0 && depHour < 6;
          const matchMorning = selectedTimeSlots.morning && depHour >= 6 && depHour < 12;
          const matchAfternoon = selectedTimeSlots.afternoon && depHour >= 12 && depHour < 18;
          const matchEvening = selectedTimeSlots.evening && depHour >= 18 && depHour <= 24;
          if (!matchEarly && !matchMorning && !matchAfternoon && !matchEvening) return false;
        }

        // 4. Airlines Filter (Accurate OTA selection)
        const firstCode = flight.segments?.[0]?.airline?.code;
        if (selectedAirlineCodes.length > 0 && !selectedAirlineCodes.includes(firstCode)) {
          return false;
        }

        // 5. Features Filter
        if (featuresFilter.freeMeal && !flight.features?.meal) return false;
        if (featuresFilter.baggage && !flight.features?.baggage) return false;
        if (featuresFilter.wifi && !flight.features?.wifi) return false;

        return true;
      })
      .sort((a, b) => {
        if (sortBy === 'cheapest') {
          return a.pricing.totalFare - b.pricing.totalFare;
        }
        if (sortBy === 'fastest') {
          return a.totalDuration - b.totalDuration;
        }
        if (sortBy === 'bestValue') {
          const scoreA = a.pricing.totalFare * 0.7 + a.totalDuration * 0.3;
          const scoreB = b.pricing.totalFare * 0.7 + b.totalDuration * 0.3;
          return scoreA - scoreB;
        }
        if (sortBy === 'earliest') {
          return new Date(a.departureTime) - new Date(b.departureTime);
        }
        return 0;
      });
  }, [rawFlights, filterStops, maxPriceFilter, selectedTimeSlots, selectedAirlineCodes, featuresFilter, sortBy]);

  // Dynamic recommendations based on user filter selection
  const recommendedFlightId = useMemo(() => {
    return filteredFlights[0]?.id || null;
  }, [filteredFlights]);

  const cheapestFlightId = useMemo(() => {
    if (!filteredFlights.length) return null;
    return filteredFlights.reduce((min, f) => 
      (!min || f.pricing.totalFare < min.pricing.totalFare) ? f : min, null)?.id || null;
  }, [filteredFlights]);

  // Reset pagination when filters or sorting change
  useEffect(() => {
    setCurrentPage(1);
  }, [filterStops, maxPriceFilter, selectedTimeSlots, selectedAirlineCodes, featuresFilter, sortBy, departureDate]);

  // Pagination calculation (hide extra pages when totalItems <= itemsPerPage)
  const totalItems = filteredFlights.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / itemsPerPage));
  const safePage = Math.min(currentPage, totalPages);
  const showPaginationControls = totalItems > itemsPerPage && totalPages > 1;
  const paginatedFlights = useMemo(() => {
    const start = (safePage - 1) * itemsPerPage;
    return filteredFlights.slice(start, start + itemsPerPage);
  }, [filteredFlights, safePage, itemsPerPage]);

  // Toggle Flight Details Drawer
  const toggleFlightDetails = (id) => {
    setExpandedDetails(prev => ({ ...prev, [id]: !prev[id] }));
  };

  // Format Time display in UTC for exact alignment with aviation schedules (e.g. "19:45")
  const formatTime = (isoString) => {
    if (!isoString) return '--:--';
    const d = new Date(isoString);
    if (isNaN(d.getTime())) return '--:--';
    const h = String(d.getUTCHours()).padStart(2, '0');
    const m = String(d.getUTCMinutes()).padStart(2, '0');
    return `${h}:${m}`;
  };

  // Format Duration display
  const formatDuration = (mins) => {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${h}h ${m}m`;
  };

  // Reset all filters
  const handleClearFilters = () => {
    setFilterStops({ direct: true, oneStop: true, twoPlus: true });
    setMaxPriceFilter(priceBounds.max);
    setSelectedTimeSlots({ earlyMorning: false, morning: false, afternoon: false, evening: false });
    setSelectedAirlineCodes([]);
    setFeaturesFilter({ freeMeal: false, baggage: false, wifi: false });
    setCurrentPage(1);
  };

  // Lowest price for Cheapest tab badge & flexible-dates price anchor
  const lowestPriceFound = useMemo(() => {
    const pool = filteredFlights.length > 0 ? filteredFlights : rawFlights;
    if (pool.length === 0) return 3931;
    return Math.min(...pool.map(f => f.pricing.totalFare));
  }, [filteredFlights, rawFlights]);

  // Generate Flexible Dates anchored to live lowestPriceFound
  const flexibleDates = useMemo(() => {
    const today = getTodayStr();
    const maxDate = getMaxDateStr();
    if (!departureDate) return [];

    const safeDep = departureDate < today ? today : departureDate;
    const [sY, sM, sD] = safeDep.split('-').map(Number);
    const selectedDateObj = new Date(sY, sM - 1, sD);
    if (isNaN(selectedDateObj.getTime())) return [];

    const [tY, tM, tD] = today.split('-').map(Number);
    const todayObj = new Date(tY, tM - 1, tD);
    const diffDaysFromToday = Math.round((selectedDateObj.getTime() - todayObj.getTime()) / (1000 * 60 * 60 * 24));
    const startOffset = Math.max(-3, -diffDaysFromToday);

    const offsets = [-120, 0, 260, -80, 190, 410, 150];
    const days = [];
    for (let i = 0; i < 7; i++) {
      const offset = startOffset + i;
      const d = new Date(selectedDateObj);
      d.setDate(selectedDateObj.getDate() + offset);
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      const iso = `${y}-${m}-${day}`;

      const weekday = d.toLocaleDateString('en-US', { weekday: 'short' });
      const monthDay = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
      const isPast = iso < today;
      const isFutureExceeded = iso > maxDate;
      const isSelected = iso === safeDep;

      // Anchor selected date strictly to live lowestPriceFound; surrounding dates vary modestly around anchor
      const fare = isSelected
        ? lowestPriceFound
        : Math.max(2000, Math.round(lowestPriceFound + (offsets[i] || 180) + Math.abs(offset) * 95));

      days.push({
        iso,
        label: `${weekday}, ${monthDay}`,
        fare,
        isSelected,
        isPast,
        isFutureExceeded
      });
    }

    const activeFares = days.filter(d => !d.isPast && !d.isFutureExceeded).map(d => d.fare);
    const minActiveFare = activeFares.length > 0 ? Math.min(...activeFares) : lowestPriceFound;

    return days.map(d => ({
      ...d,
      isLowest: !d.isPast && !d.isFutureExceeded && d.fare === minActiveFare
    }));
  }, [departureDate, lowestPriceFound]);

  // Fastest duration for Fastest tab badge
  const fastestDurationFound = useMemo(() => {
    if (filteredFlights.length === 0) return '2h 45m';
    const minM = Math.min(...filteredFlights.map(f => f.totalDuration));
    return formatDuration(minM);
  }, [filteredFlights]);

  // Concise summary strings for pinned Modify-Search strip
  const formatStripDate = (isoStr) => {
    if (!isoStr) return '';
    const [y, m, d] = isoStr.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (isNaN(dt.getTime())) return isoStr;
    return dt.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  };
  const totalTravellersCount = paxCounts.adults + paxCounts.children + paxCounts.infants;
  const cabinSummaryLabel =
    cabinClass === 'PREMIUM_ECONOMY'
      ? 'Premium Economy'
      : cabinClass === 'FIRST'
      ? 'First Class'
      : cabinClass.charAt(0) + cabinClass.slice(1).toLowerCase();
  const activeSpecialFareObj = SPECIAL_FARES.find(f => f.id === specialFare) || SPECIAL_FARES[0];

  return (
    <div className="bg-background text-foreground font-sans min-h-screen flex flex-col transition-colors duration-200 antialiased selection:bg-blue-100 selection:text-blue-900 dark:selection:bg-blue-900/40 dark:selection:text-blue-100">

      {/* ==============================================================
         1. TOP NAVIGATION BAR (Watermelon UI Surface)
         ============================================================== */}
      <header className="fixed top-0 left-0 w-full z-50 h-16 bg-card/95 backdrop-blur-md border-b border-border transition-colors duration-200">
        <div className="max-w-[1200px] mx-auto px-4 md:px-10 h-full flex items-center justify-between">

          {/* Brand Logo & Navigation */}
          <div className="flex items-center gap-8">
            <Link to="/" className="flex items-center gap-2 text-xl sm:text-2xl font-bold text-[#0066FF] dark:text-[#3B82F6] tracking-tight group">
              <PlaneTakeoff className="w-5 h-5 group-hover:scale-105 transition-transform" />
              <span>Horizon-X</span>
            </Link>

            <nav className="hidden md:flex items-center space-x-6 text-[15px]">
              <Link
                to="/flights"
                className="text-[#0066FF] dark:text-[#3B82F6] font-bold border-b-2 border-[#0066FF] dark:border-[#3B82F6] pb-1"
              >
                Flights
              </Link>
              <Link
                to="/bookings"
                className="text-muted-foreground hover:text-[#0066FF] dark:hover:text-[#3B82F6] font-medium transition-colors"
              >
                My Bookings
              </Link>
              <Link
                to="/#offers"
                className="text-muted-foreground hover:text-[#0066FF] dark:hover:text-[#3B82F6] font-medium transition-colors"
              >
                Offers
              </Link>
              <Link
                to="/#deals"
                className="text-muted-foreground hover:text-[#0066FF] dark:hover:text-[#3B82F6] font-medium transition-colors"
              >
                Deals
              </Link>
              <Link
                to="/#support"
                className="text-muted-foreground hover:text-[#0066FF] dark:hover:text-[#3B82F6] font-medium transition-colors"
              >
                Support
              </Link>
            </nav>
          </div>

          {/* Trailing Controls & Auth Links */}
          <div className="flex items-center gap-3">
            <ThemeToggle showLabel={false} />

            {user ? (
              <div className="flex items-center gap-3">
                <div
                  title="Horizon-X Passenger Wallet Balance"
                  className="flex items-center gap-1.5 px-2.5 py-1.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 rounded-lg text-xs font-bold shadow-2xs"
                >
                  <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Wallet: ₹{Number(walletBalance ?? user?.walletBalance ?? 0).toLocaleString('en-IN')}</span>
                </div>
                <Link
                  to="/bookings"
                  className="md:hidden text-xs font-semibold text-foreground hover:text-[#0066FF] dark:hover:text-[#3B82F6] px-3 py-1.5 rounded-lg border border-border hover:bg-secondary transition-all flex items-center gap-1.5"
                >
                  <Ticket className="w-4 h-4 text-[#0066FF] dark:text-[#3B82F6]" />
                  <span className="hidden sm:inline">My Bookings</span>
                </Link>
                <div className="flex items-center gap-1 pl-1 border-l border-border">
                  <UserProfileMenuButton user={user} onUserUpdated={setUser} />
                  <button
                    type="button"
                    onClick={handleSignOut}
                    title="Sign Out"
                    className="text-xs text-muted-foreground hover:text-red-500 transition-colors p-1 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              <Link
                to="/signin"
                state={{ from: '/flights' }}
                className="bg-[#0066FF] hover:bg-[#0052CC] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] text-white text-xs sm:text-sm font-semibold px-4 py-2 rounded-xl shadow-xs transition-all flex items-center gap-1.5"
              >
                <UserCircle className="w-4 h-4" />
                <span>Sign In</span>
              </Link>
            )}
          </div>

        </div>
      </header>

      {/* ==============================================================
         1B. PINNED COMPACT MODIFY-SEARCH STRIP (Under Header)
         ============================================================== */}
      <div className="sticky top-16 z-30 w-full bg-card/95 backdrop-blur-md border-b border-border shadow-2xs transition-colors">
        <div className="max-w-[1200px] mx-auto px-4 md:px-10 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-xs sm:text-sm min-w-0">
            <span className="font-extrabold text-foreground tracking-tight flex items-center gap-1.5">
              {tripType === 'ROUND_TRIP'
                ? `${origin} ⇄ ${destination}`
                : `${origin} → ${destination}`}
            </span>
            <span className="text-muted-foreground">&bull;</span>
            <span className="font-medium text-muted-foreground">
              {tripType === 'ROUND_TRIP' && returnDate
                ? `${formatStripDate(departureDate)} – ${formatStripDate(returnDate)}`
                : formatStripDate(departureDate)}
            </span>
            <span className="text-muted-foreground hidden sm:inline">&bull;</span>
            <span className="text-muted-foreground font-medium hidden sm:inline">
              {totalTravellersCount} {totalTravellersCount === 1 ? 'Adult' : 'Travellers'}, {cabinSummaryLabel}
            </span>
            <span className="text-muted-foreground">&bull;</span>
            <Badge
              variant={specialFare === 'REGULAR' ? 'secondary' : 'default'}
              className="text-[11px] font-bold"
            >
              {activeSpecialFareObj.label}
            </Badge>
          </div>

          <Button
            type="button"
            size="sm"
            variant={isSearchExpanded ? 'outline' : 'default'}
            onClick={() => setIsSearchExpanded(prev => !prev)}
            className={isSearchExpanded ? 'border-border' : 'bg-[#0066FF] hover:bg-[#0052CC] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] text-white dark:text-white'}
          >
            {isSearchExpanded ? (
              <>
                <X className="w-3.5 h-3.5" />
                <span>Close</span>
              </>
            ) : (
              <>
                <Pencil className="w-3.5 h-3.5" />
                <span>Edit Search</span>
              </>
            )}
          </Button>
        </div>
      </div>

      {/* ==============================================================
         2. MAIN WORKSPACE CANVAS
         ============================================================== */}
      <main className="flex-grow pt-22 pb-16 max-w-[1200px] mx-auto px-4 md:px-10 w-full">

        {/* ──────────────────────────────────────────────────────────
           EXPANDABLE SEARCH MODIFIER PANEL (Watermelon Card)
           ────────────────────────────────────────────────────────── */}
        {isSearchExpanded && (
          <Card className="mt-2 mb-6 bg-card border-border rounded-2xl p-5 shadow-lg animate-in fade-in duration-150">
            {/* Trip Type Tabs & Guarantees */}
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-border">
              <div className="flex items-center space-x-2">
                {[
                  { key: 'ONEWAY', label: 'One Way' },
                  { key: 'ROUND_TRIP', label: 'Round Trip' }
                ].map(t => {
                  const active = tripType === t.key;
                  return (
                    <button
                      key={t.key}
                      type="button"
                      onClick={() => {
                        setTripType(t.key);
                        if (t.key === 'ROUND_TRIP') {
                          const today = getTodayStr();
                          const max = getMaxDateStr();
                          if (!returnDate || returnDate < departureDate) {
                            const [dY, dM, dD] = (departureDate || today).split('-').map(Number);
                            const ret = new Date(dY, dM - 1, dD);
                            ret.setDate(ret.getDate() + 3);
                            const rY = ret.getFullYear();
                            const rM = String(ret.getMonth() + 1).padStart(2, '0');
                            const rD = String(ret.getDate()).padStart(2, '0');
                            const nextRet = `${rY}-${rM}-${rD}`;
                            setReturnDate(nextRet <= max ? nextRet : max);
                          }
                        } else {
                          setReturnDate('');
                        }
                      }}
                      className={`px-4 py-1.5 rounded-full text-xs font-semibold transition-all cursor-pointer ${
                        active
                          ? 'bg-[#0066FF] dark:bg-[#3B82F6] text-white shadow-xs'
                          : 'bg-secondary text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-3 text-muted-foreground text-xs font-medium">
                <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                  <ShieldCheck className="w-4 h-4" />
                  Best Price Guaranteed
                </span>
                <span className="hidden sm:inline">&bull;</span>
                <span className="hidden sm:flex items-center gap-1 text-[#0066FF] dark:text-[#3B82F6] font-semibold">
                  <Luggage className="w-4 h-4" />
                  7 kg Cabin Baggage Included
                </span>
              </div>
            </div>

            {/* Standard One-Way & Round-Trip Inputs */}
            <form onSubmit={handleSearchSubmit} className="space-y-4 mt-4">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-center">
                  {/* Origin Field */}
                  <div
                    onClick={() => setAirportModal('origin')}
                    className={`${
                      tripType === 'ROUND_TRIP' ? 'md:col-span-3 lg:col-span-2' : 'md:col-span-3'
                    } bg-secondary/70 hover:bg-secondary rounded-xl p-3 border border-border hover:border-[#0066FF] dark:hover:border-[#3B82F6] transition-all cursor-pointer`}
                  >
                    <label className="block text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                      From
                    </label>
                    <div className="flex items-baseline justify-between mt-0.5">
                      <span className="text-xl font-black text-foreground tracking-tight">
                        {origin}
                      </span>
                      <span className="text-xs text-muted-foreground truncate ml-2">
                        {airportDirectory[origin]?.city || origin}
                      </span>
                    </div>
                  </div>

                  {/* Route Switcher Button */}
                  <div
                    className={`${
                      tripType === 'ROUND_TRIP'
                        ? 'hidden lg:flex justify-center -mx-3 z-10 lg:col-span-1'
                        : 'hidden md:flex justify-center -mx-3 z-10 md:col-span-1'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={handleSwapRoute}
                      aria-label="Swap origin and destination"
                      className="w-8 h-8 rounded-full bg-card border border-border flex items-center justify-center text-[#0066FF] dark:text-[#3B82F6] hover:scale-110 shadow-xs transition-all duration-300 cursor-pointer"
                    >
                      <ArrowLeftRight
                        className="w-4 h-4 transition-transform duration-300"
                        style={{ transform: swapRotate ? 'rotate(180deg)' : 'rotate(0deg)' }}
                      />
                    </button>
                  </div>

                  {/* Destination Field */}
                  <div
                    onClick={() => setAirportModal('destination')}
                    className={`${
                      tripType === 'ROUND_TRIP' ? 'md:col-span-3 lg:col-span-2' : 'md:col-span-3'
                    } bg-secondary/70 hover:bg-secondary rounded-xl p-3 border border-border hover:border-[#0066FF] dark:hover:border-[#3B82F6] transition-all cursor-pointer`}
                  >
                    <label className="block text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                      To
                    </label>
                    <div className="flex items-baseline justify-between mt-0.5">
                      <span className="text-xl font-black text-foreground tracking-tight">
                        {destination}
                      </span>
                      <span className="text-xs text-muted-foreground truncate ml-2">
                        {airportDirectory[destination]?.city || destination}
                      </span>
                    </div>
                  </div>

                  {/* Departure Date Field */}
                  <div
                    onClick={() => triggerDatePicker(depDateInputRef)}
                    className={`${
                      tripType === 'ROUND_TRIP' ? 'md:col-span-3 lg:col-span-2' : 'md:col-span-2'
                    } bg-secondary/70 hover:bg-secondary rounded-xl p-3 border border-border hover:border-[#0066FF] dark:hover:border-[#3B82F6] transition-all cursor-pointer select-none`}
                  >
                    <label className="block text-[11px] font-semibold text-muted-foreground uppercase tracking-wider cursor-pointer" htmlFor="dep-date">
                      Departure Date
                    </label>
                    <div className="flex items-center gap-1.5 mt-1 text-xs font-bold text-foreground">
                      <Calendar className="w-4 h-4 text-[#0066FF] dark:text-[#3B82F6] shrink-0 pointer-events-none" />
                      <input
                        ref={depDateInputRef}
                        id="dep-date"
                        type="date"
                        value={departureDate}
                        min={todayStr}
                        max={maxDateStr}
                        onClick={(e) => {
                          e.stopPropagation();
                          triggerDatePicker(depDateInputRef);
                        }}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (!val) return;
                          if (val < todayStr) {
                            setErrorMsg(`Departure date cannot be in the past (${val}).`);
                            return;
                          }
                          setErrorMsg('');
                          setDepartureDate(val);
                          if (tripType === 'ROUND_TRIP' && returnDate && returnDate < val) {
                            setReturnDate(val);
                          }
                        }}
                        className="bg-transparent font-medium border-none outline-none focus:ring-0 text-xs text-foreground cursor-pointer w-full p-0 [color-scheme:light] dark:[color-scheme:dark] [&::-webkit-calendar-picker-indicator]:cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Return Date Field (Shown when Round Trip is selected) */}
                  {tripType === 'ROUND_TRIP' && (
                    <div
                      onClick={() => triggerDatePicker(retDateInputRef)}
                      className="md:col-span-3 lg:col-span-2 bg-secondary/70 hover:bg-secondary rounded-xl p-3 border border-border hover:border-[#0066FF] dark:hover:border-[#3B82F6] transition-all cursor-pointer select-none"
                    >
                      <label className="block text-[11px] font-semibold text-muted-foreground uppercase tracking-wider cursor-pointer" htmlFor="ret-date">
                        Return Date
                      </label>
                      <div className="flex items-center gap-1.5 mt-1 text-xs font-bold text-foreground">
                        <Calendar className="w-4 h-4 text-[#0066FF] dark:text-[#3B82F6] shrink-0 pointer-events-none" />
                        <input
                          ref={retDateInputRef}
                          id="ret-date"
                          type="date"
                          value={returnDate || departureDate}
                          min={departureDate || todayStr}
                          max={maxDateStr}
                          onClick={(e) => {
                            e.stopPropagation();
                            triggerDatePicker(retDateInputRef);
                          }}
                          onChange={(e) => {
                            const val = e.target.value;
                            if (!val) return;
                            if (val < (departureDate || todayStr)) {
                              setErrorMsg('Return date cannot be earlier than departure date.');
                              return;
                            }
                            setErrorMsg('');
                            setReturnDate(val);
                          }}
                          className="bg-transparent font-medium border-none outline-none focus:ring-0 text-xs text-foreground cursor-pointer w-full p-0 [color-scheme:light] dark:[color-scheme:dark] [&::-webkit-calendar-picker-indicator]:cursor-pointer"
                        />
                      </div>
                    </div>
                  )}

                  {/* Travellers & Cabin Class Dropdown */}
                  <div
                    className={`relative ${
                      tripType === 'ROUND_TRIP' ? 'md:col-span-4 lg:col-span-2' : 'md:col-span-2'
                    }`}
                    ref={paxRef}
                  >
                    <div
                      onClick={() => setIsPaxDropdownOpen(!isPaxDropdownOpen)}
                      className="bg-secondary/70 hover:bg-secondary rounded-xl p-3 border border-border hover:border-[#0066FF] dark:hover:border-[#3B82F6] transition-all cursor-pointer"
                    >
                      <label className="block text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                        Traveller &amp; Class
                      </label>
                      <div className="flex items-center gap-1.5 mt-1 text-xs font-bold text-foreground truncate">
                        <Users className="w-4 h-4 text-[#0066FF] dark:text-[#3B82F6] shrink-0" />
                        <span className="truncate">{totalTravellersCount} Traveller, {cabinSummaryLabel}</span>
                      </div>
                    </div>

                    {isPaxDropdownOpen && (
                      <div className="absolute right-0 top-full mt-2 w-72 bg-card border border-border rounded-2xl shadow-xl p-4 z-40 animate-fadeIn">
                        <div className="space-y-3 pb-3 border-b border-border">
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="text-xs font-bold text-foreground">Adults</p>
                              <p className="text-[10px] text-muted-foreground">Age 12+ years</p>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setPaxCounts(p => ({ ...p, adults: Math.max(1, p.adults - 1) }))}
                                className="w-7 h-7 rounded-full bg-secondary flex items-center justify-center font-bold text-sm hover:opacity-80 cursor-pointer"
                              >
                                -
                              </button>
                              <span className="w-5 text-center text-xs font-bold">{paxCounts.adults}</span>
                              <button
                                type="button"
                                onClick={() => setPaxCounts(p => ({ ...p, adults: Math.min(9, p.adults + 1) }))}
                                className="w-7 h-7 rounded-full bg-secondary flex items-center justify-center font-bold text-sm hover:opacity-80 cursor-pointer"
                              >
                                +
                              </button>
                            </div>
                          </div>

                          <div className="flex items-center justify-between">
                            <div>
                              <p className="text-xs font-bold text-foreground">Children</p>
                              <p className="text-[10px] text-muted-foreground">Age 2-11 years</p>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setPaxCounts(p => ({ ...p, children: Math.max(0, p.children - 1) }))}
                                className="w-7 h-7 rounded-full bg-secondary flex items-center justify-center font-bold text-sm hover:opacity-80 cursor-pointer"
                              >
                                -
                              </button>
                              <span className="w-5 text-center text-xs font-bold">{paxCounts.children}</span>
                              <button
                                type="button"
                                onClick={() => setPaxCounts(p => ({ ...p, children: Math.min(6, p.children + 1) }))}
                                className="w-7 h-7 rounded-full bg-secondary flex items-center justify-center font-bold text-sm hover:opacity-80 cursor-pointer"
                              >
                                +
                              </button>
                            </div>
                          </div>

                          <div className="flex items-center justify-between">
                            <div>
                              <p className="text-xs font-bold text-foreground">Infants</p>
                              <p className="text-[10px] text-muted-foreground">Under 2 years (lap)</p>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => setPaxCounts(p => ({ ...p, infants: Math.max(0, p.infants - 1) }))}
                                className="w-7 h-7 rounded-full bg-secondary flex items-center justify-center font-bold text-sm hover:opacity-80 cursor-pointer"
                              >
                                -
                              </button>
                              <span className="w-5 text-center text-xs font-bold">{paxCounts.infants}</span>
                              <button
                                type="button"
                                onClick={() => setPaxCounts(p => ({ ...p, infants: Math.min(p.adults, p.infants + 1) }))}
                                className="w-7 h-7 rounded-full bg-secondary flex items-center justify-center font-bold text-sm hover:opacity-80 cursor-pointer"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        </div>

                        <div className="pt-3">
                          <label className="block text-[11px] font-semibold text-muted-foreground mb-1.5 uppercase">
                            Cabin Class
                          </label>
                          <div className="grid grid-cols-2 gap-1.5">
                            {['ECONOMY', 'PREMIUM_ECONOMY', 'BUSINESS', 'FIRST'].map(cClass => (
                              <button
                                key={cClass}
                                type="button"
                                onClick={() => setCabinClass(cClass)}
                                className={`px-2 py-1.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                                  cabinClass === cClass
                                    ? 'bg-[#0066FF] dark:bg-[#3B82F6] text-white'
                                    : 'bg-secondary text-foreground'
                                }`}
                              >
                                {cClass.replace('_', ' ')}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Update Search CTA */}
                  <div className={`${tripType === 'ROUND_TRIP' ? 'md:col-span-2 lg:col-span-1' : 'md:col-span-1'}`}>
                    <Button
                      type="submit"
                      disabled={loading}
                      className="w-full min-h-[56px] bg-[#0066FF] hover:bg-[#0052CC] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] text-white dark:text-white rounded-xl"
                      title="Update Search"
                    >
                      {loading ? (
                        <span className="inline-block w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      ) : (
                        <Search className="w-5 h-5" />
                      )}
                    </Button>
                  </div>
                </div>

                {/* Synced Special Fare Chips */}
                <div className="pt-3 border-t border-border flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-foreground mr-1">
                    <Tag className="w-3.5 h-3.5 text-[#0066FF] dark:text-[#3B82F6]" />
                    <span>Special Fare:</span>
                  </span>
                  {SPECIAL_FARES.map(fare => {
                    const isSelected = specialFare === fare.id;
                    return (
                      <button
                        key={fare.id}
                        type="button"
                        onClick={() => {
                          setSpecialFare(fare.id);
                          updateQueryParams(departureDate, returnDate, tripType, fare.id);
                        }}
                        className={`px-3 py-1.5 rounded-xl border text-left transition-all cursor-pointer ${
                          isSelected
                            ? 'border-[#0066FF] dark:border-[#3B82F6] bg-[#0066FF]/10 dark:bg-[#3B82F6]/15 text-[#0066FF] dark:text-[#60A5FA] font-bold'
                            : 'border-border bg-card text-foreground hover:bg-secondary/60 font-medium'
                        }`}
                      >
                        <span className="text-xs block leading-tight">{fare.label}</span>
                        <span className="text-[10px] text-muted-foreground block leading-tight">{fare.note}</span>
                      </button>
                    );
                  })}
                </div>
              </form>
          </Card>
        )}

        {/* Global Error Banner */}
        {errorMsg && (
          <div className="mb-6 p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 text-amber-900 dark:text-amber-200 flex items-center justify-between gap-3 text-xs font-semibold animate-fadeIn shadow-xs">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={() => setErrorMsg('')}
              className="p-1 hover:bg-amber-200/50 dark:hover:bg-amber-800/50 rounded cursor-pointer"
              title="Dismiss"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* ──────────────────────────────────────────────────────────
           COMPREHENSIVE DATE FARE STRIP (Anchored to lowestPriceFound)
           ────────────────────────────────────────────────────────── */}
        <section className="mb-8 mt-2">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
            <h2 className="text-sm font-semibold text-foreground flex items-center gap-1.5">
              <BadgePercent className="w-4 h-4 text-[#0066FF] dark:text-[#3B82F6]" />
              <span>Lowest Fares for Flexible Dates</span>
            </h2>
            <span className="text-xs text-muted-foreground font-semibold">
              From ₹{lowestPriceFound.toLocaleString('en-IN')} &bull; Prices in INR (₹)
            </span>
          </div>

          <div className="flex items-center space-x-2.5 overflow-x-auto no-scrollbar py-2">
            {flexibleDates.map((item) => (
              <button
                key={item.iso}
                type="button"
                disabled={item.isPast || item.isFutureExceeded}
                onClick={() => {
                  if (item.isPast || item.isFutureExceeded) return;
                  handleSelectFlexibleDate(item.iso);
                }}
                className={`flex-shrink-0 min-w-[140px] p-3 text-center rounded-xl border transition-all relative select-none ${
                  item.isPast || item.isFutureExceeded
                    ? 'border-dashed border-border bg-muted/50 opacity-45 cursor-not-allowed'
                    : item.isSelected
                      ? 'border-2 border-[#0066FF] dark:border-[#3B82F6] bg-[#0066FF]/10 dark:bg-[#3B82F6]/15 ring-1 ring-[#0066FF]/30 dark:ring-[#3B82F6]/30 shadow-xs cursor-pointer'
                      : 'border-border bg-card hover:border-[#0066FF] dark:hover:border-[#3B82F6] cursor-pointer'
                }`}
              >
                {item.isPast ? (
                  <div className="inline-block px-1.5 py-0.5 rounded bg-muted text-muted-foreground text-[9px] font-bold mb-1 tracking-wider uppercase">
                    Past Date
                  </div>
                ) : item.isSelected ? (
                  <div className="inline-block px-1.5 py-0.5 rounded bg-[#0066FF] dark:bg-[#3B82F6] text-white text-[9px] font-bold mb-1 tracking-wider uppercase">
                    Selected
                  </div>
                ) : item.isLowest ? (
                  <span className="absolute -top-2 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded-full bg-emerald-600 text-white text-[9px] font-bold uppercase tracking-wider shadow-2xs">
                    Lowest
                  </span>
                ) : null}

                <span
                  className={`block text-xs ${
                    item.isPast
                      ? 'text-muted-foreground line-through'
                      : item.isSelected
                        ? 'text-[#0066FF] dark:text-[#60A5FA] font-bold'
                        : 'text-muted-foreground font-medium'
                  }`}
                >
                  {item.label}
                </span>

                <span
                  className={`block font-bold mt-1 ${
                    item.isPast
                      ? 'text-muted-foreground text-xs'
                      : item.isSelected
                        ? 'text-[#0066FF] dark:text-[#60A5FA] text-base'
                        : item.isLowest
                          ? 'text-emerald-600 dark:text-emerald-400 text-sm'
                          : 'text-foreground text-sm'
                  }`}
                >
                  {item.isPast ? 'Unavailable' : `From ₹${item.fare.toLocaleString('en-IN')}`}
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* ──────────────────────────────────────────────────────────
           3. 2-COLUMN SEARCH RESULTS LAYOUT (Filters + Listings)
           ────────────────────────────────────────────────────────── */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">

          {/* ==============================================================
             LEFT FILTER SIDEBAR (Watermelon Card)
             ============================================================== */}
          <Card className="lg:col-span-3 p-5 border-border bg-card space-y-6">

            <div className="flex items-center justify-between pb-3 border-b border-border">
              <span className="text-base font-bold text-foreground">
                Filters
              </span>
              <button
                type="button"
                onClick={handleClearFilters}
                className="text-[#0066FF] dark:text-[#3B82F6] text-xs font-semibold hover:underline cursor-pointer"
              >
                Clear All
              </button>
            </div>

            {/* Filter: Stops */}
            <div>
              <h3 className="text-xs font-bold text-foreground uppercase tracking-wider mb-3">
                Stops From {origin}
              </h3>
              <div className="space-y-2.5">
                <label className="flex items-center justify-between cursor-pointer group">
                  <span className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={filterStops.direct}
                      onChange={(e) => setFilterStops(p => ({ ...p, direct: e.target.checked }))}
                      className="rounded accent-[#0066FF] dark:accent-[#3B82F6] h-4 w-4 border-border cursor-pointer"
                    />
                    <span className="text-xs text-foreground group-hover:text-[#0066FF] dark:group-hover:text-[#3B82F6] transition-colors">
                      Non-Stop (Direct)
                    </span>
                  </span>
                  <span className="text-xs font-semibold text-muted-foreground">
                    {stopsMinFares.direct ? `₹${stopsMinFares.direct.toLocaleString('en-IN')}` : '—'}
                  </span>
                </label>

                <label className="flex items-center justify-between cursor-pointer group">
                  <span className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={filterStops.oneStop}
                      onChange={(e) => setFilterStops(p => ({ ...p, oneStop: e.target.checked }))}
                      className="rounded accent-[#0066FF] dark:accent-[#3B82F6] h-4 w-4 border-border cursor-pointer"
                    />
                    <span className="text-xs text-foreground group-hover:text-[#0066FF] dark:group-hover:text-[#3B82F6] transition-colors">
                      1 Stop
                    </span>
                  </span>
                  <span className="text-xs font-semibold text-muted-foreground">
                    {stopsMinFares.oneStop ? `₹${stopsMinFares.oneStop.toLocaleString('en-IN')}` : '—'}
                  </span>
                </label>

                <label className="flex items-center justify-between cursor-pointer group">
                  <span className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={filterStops.twoPlus}
                      onChange={(e) => setFilterStops(p => ({ ...p, twoPlus: e.target.checked }))}
                      className="rounded accent-[#0066FF] dark:accent-[#3B82F6] h-4 w-4 border-border cursor-pointer"
                    />
                    <span className="text-xs text-foreground group-hover:text-[#0066FF] dark:group-hover:text-[#3B82F6] transition-colors">
                      2+ Stops
                    </span>
                  </span>
                  <span className="text-xs font-semibold text-muted-foreground">
                    {stopsMinFares.twoPlus ? `₹${stopsMinFares.twoPlus.toLocaleString('en-IN')}` : '—'}
                  </span>
                </label>
              </div>
            </div>

            <hr className="border-border" />

            {/* Filter: Max Price Slider */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <h3 className="text-xs font-bold text-foreground uppercase tracking-wider">
                  Max Price
                </h3>
                <span className="text-xs font-bold text-[#0066FF] dark:text-[#3B82F6]">
                  ₹{maxPriceFilter.toLocaleString('en-IN')}
                </span>
              </div>
              <input
                type="range"
                min={priceBounds.min}
                max={priceBounds.max}
                step={250}
                value={maxPriceFilter}
                onChange={(e) => setMaxPriceFilter(Number(e.target.value))}
                className="w-full accent-[#0066FF] dark:accent-[#3B82F6] h-2 bg-secondary rounded-lg cursor-pointer"
              />
              <div className="flex justify-between text-[11px] text-muted-foreground mt-1">
                <span>₹{priceBounds.min.toLocaleString('en-IN')}</span>
                <span>₹{priceBounds.max.toLocaleString('en-IN')}</span>
              </div>
            </div>

            <hr className="border-border" />

            {/* Filter: Departure Time Slots */}
            <div>
              <h3 className="text-xs font-bold text-foreground uppercase tracking-wider mb-3">
                Departure from {origin}
              </h3>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { key: 'earlyMorning', label: 'Early Morning', time: '00:00 - 06:00', Icon: Sunrise },
                  { key: 'morning', label: 'Morning', time: '06:00 - 12:00', Icon: Sun },
                  { key: 'afternoon', label: 'Afternoon', time: '12:00 - 18:00', Icon: Sunset },
                  { key: 'evening', label: 'Evening', time: '18:00 - 24:00', Icon: Moon }
                ].map(slot => {
                  const active = selectedTimeSlots[slot.key];
                  const IconComp = slot.Icon;
                  return (
                    <button
                      key={slot.key}
                      type="button"
                      onClick={() => setSelectedTimeSlots(p => ({ ...p, [slot.key]: !p[slot.key] }))}
                      className={`p-2.5 rounded-xl text-left transition flex flex-col cursor-pointer border ${
                        active
                          ? 'border-[#0066FF] dark:border-[#3B82F6] bg-[#0066FF]/10 dark:bg-[#3B82F6]/15 ring-1 ring-[#0066FF]/25'
                          : 'border-border bg-card hover:border-[#0066FF] dark:hover:border-[#3B82F6]'
                      }`}
                    >
                      <IconComp className={`w-4 h-4 ${active ? 'text-[#0066FF] dark:text-[#60A5FA]' : 'text-muted-foreground'}`} />
                      <span className={`text-xs font-semibold mt-1.5 ${active ? 'text-[#0066FF] dark:text-[#60A5FA]' : 'text-foreground'}`}>
                        {slot.label}
                      </span>
                      <span className="text-[10px] text-muted-foreground">{slot.time}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <hr className="border-border" />

            {/* Filter: Airlines */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <h3 className="text-xs font-bold text-foreground uppercase tracking-wider">
                  Airlines
                </h3>
                {selectedAirlineCodes.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSelectedAirlineCodes([])}
                    className="text-[11px] text-[#0066FF] dark:text-[#3B82F6] hover:underline font-semibold cursor-pointer"
                  >
                    Reset
                  </button>
                )}
              </div>
              <div className="space-y-2.5">
                {availableAirlines.map(airline => {
                  const isChecked = selectedAirlineCodes.length === 0 || selectedAirlineCodes.includes(airline.code);
                  return (
                    <div key={airline.code} className="flex items-center justify-between group py-0.5">
                      <label className="flex items-center gap-2 cursor-pointer flex-1 min-w-0">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => handleToggleAirline(airline.code)}
                          className="rounded accent-[#0066FF] dark:accent-[#3B82F6] h-4 w-4 border-border cursor-pointer"
                        />
                        <span className="text-xs text-foreground group-hover:text-[#0066FF] dark:group-hover:text-[#3B82F6] transition-colors font-medium truncate">
                          {airline.name}
                        </span>
                      </label>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-semibold text-muted-foreground">
                          ₹{airline.minFare.toLocaleString('en-IN')}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleSelectOnlyAirline(airline.code)}
                          className="text-[10px] font-bold uppercase tracking-wider text-[#0066FF] dark:text-[#60A5FA] px-1.5 py-0.5 rounded bg-[#0066FF]/10 dark:bg-[#3B82F6]/15 hover:bg-[#0066FF]/20 cursor-pointer transition-colors"
                          title={`Show ${airline.name} flights only`}
                        >
                          Only
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <hr className="border-border" />

            {/* Filter: Flight Features */}
            <div>
              <h3 className="text-xs font-bold text-foreground uppercase tracking-wider mb-3">
                Flight Features
              </h3>
              <div className="space-y-2.5">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={featuresFilter.freeMeal}
                    onChange={(e) => setFeaturesFilter(p => ({ ...p, freeMeal: e.target.checked }))}
                    className="rounded accent-[#0066FF] dark:accent-[#3B82F6] h-4 w-4 border-border cursor-pointer"
                  />
                  <span className="text-xs text-foreground">Free In-Flight Meal</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={featuresFilter.baggage}
                    onChange={(e) => setFeaturesFilter(p => ({ ...p, baggage: e.target.checked }))}
                    className="rounded accent-[#0066FF] dark:accent-[#3B82F6] h-4 w-4 border-border cursor-pointer"
                  />
                  <span className="text-xs text-foreground">Check-in Baggage Included</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={featuresFilter.wifi}
                    onChange={(e) => setFeaturesFilter(p => ({ ...p, wifi: e.target.checked }))}
                    className="rounded accent-[#0066FF] dark:accent-[#3B82F6] h-4 w-4 border-border cursor-pointer"
                  />
                  <span className="text-xs text-foreground">Wi-Fi on Board</span>
                </label>
              </div>
            </div>

          </Card>

          {/* ==============================================================
             RIGHT FLIGHT LISTINGS (Sorting Header + Flight Cards)
             ============================================================== */}
          <section className="lg:col-span-9 space-y-4">

            {/* Round-Trip Departure / Return Step Selector */}
            {tripType === 'ROUND_TRIP' && legItineraries.length >= 2 && (
              <Card className="bg-card border-border rounded-2xl p-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {[
                    {
                      idx: 0,
                      label: 'Departure Flight',
                      route: `${origin} → ${destination}`,
                      date: formatStripDate(departureDate),
                      selected: selectedOutboundFlight
                    },
                    {
                      idx: 1,
                      label: 'Return Flight',
                      route: `${destination} → ${origin}`,
                      date: formatStripDate(returnDate || departureDate),
                      selected: selectedReturnFlight
                    }
                  ].map((step) => {
                    const isActive = activeLegIndex === step.idx;
                    return (
                      <button
                        key={step.idx}
                        type="button"
                        onClick={() => {
                          setActiveLegIndex(step.idx);
                          setCurrentPage(1);
                        }}
                        className={`text-left p-3 rounded-xl border transition-all cursor-pointer flex items-center justify-between gap-3 ${
                          isActive
                            ? 'bg-[#0066FF]/10 dark:bg-[#3B82F6]/15 border-[#0066FF] dark:border-[#3B82F6]'
                            : 'bg-secondary/50 border-border hover:bg-secondary'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                            <span
                              className={`w-4 h-4 rounded-full flex items-center justify-center text-[10px] ${
                                step.selected
                                  ? 'bg-emerald-500 text-white'
                                  : isActive
                                  ? 'bg-[#0066FF] dark:bg-[#3B82F6] text-white'
                                  : 'bg-border text-foreground'
                              }`}
                            >
                              {step.selected ? '✓' : step.idx + 1}
                            </span>
                            <span className={isActive ? 'text-[#0066FF] dark:text-[#60A5FA]' : ''}>
                              {step.label}
                            </span>
                          </div>
                          <div className="text-sm font-extrabold text-foreground mt-1 truncate">
                            {step.route} &bull; {step.date}
                          </div>
                          {step.selected ? (
                            <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold truncate mt-0.5">
                              {step.selected.flightNumber} &bull; {formatTime(step.selected.departureTime)}–{formatTime(step.selected.arrivalTime)}
                            </div>
                          ) : (
                            <div className="text-[11px] text-muted-foreground mt-0.5">
                              Choose a flight below
                            </div>
                          )}
                        </div>
                        {step.selected && (
                          <span className="text-sm font-black text-foreground shrink-0">
                            ₹{step.selected.pricing.totalFare.toLocaleString('en-IN')}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </Card>
            )}

            {/* Sorting Tabs Header (Unified Single Brand Accent) */}
            <Card className="bg-card border-border rounded-2xl p-2 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center space-x-1 sm:space-x-2">
                {[
                  { id: 'cheapest', label: 'Cheapest', meta: `₹${lowestPriceFound.toLocaleString('en-IN')}`, Icon: ShieldCheck },
                  { id: 'fastest', label: 'Fastest', meta: fastestDurationFound, Icon: Zap },
                  { id: 'bestValue', label: 'Best Value', meta: null, Icon: ThumbsUp },
                  { id: 'earliest', label: 'Earliest Departure', meta: null, Icon: Clock, hideOnMobile: true }
                ].map(tab => {
                  const isActive = sortBy === tab.id;
                  const IconComp = tab.Icon;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setSortBy(tab.id)}
                      className={`${tab.hideOnMobile ? 'hidden sm:flex' : 'flex'} px-3.5 py-2 rounded-xl text-xs font-bold items-center gap-1.5 transition cursor-pointer ${
                        isActive
                          ? 'bg-[#0066FF] dark:bg-[#3B82F6] text-white shadow-xs'
                          : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
                      }`}
                    >
                      <IconComp className="w-3.5 h-3.5" />
                      <span>{tab.label}</span>
                      {tab.meta && <span className="text-[11px] opacity-90 pl-0.5">{tab.meta}</span>}
                    </button>
                  );
                })}
              </div>

              <div className="text-xs font-medium text-muted-foreground px-3">
                Showing <strong className="text-foreground font-bold">{filteredFlights.length} flights</strong> found
              </div>
            </Card>

            {/* Active Airline Filter Quick-Pill */}
            {selectedAirlineCodes.length > 0 && (
              <div className="flex items-center gap-2 flex-wrap pb-1">
                <span className="text-xs text-muted-foreground font-semibold">Active Filter:</span>
                {selectedAirlineCodes.map(code => {
                  const air = availableAirlines.find(a => a.code === code);
                  return (
                    <span
                      key={code}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-bold bg-[#0066FF] dark:bg-[#3B82F6] text-white shadow-xs"
                    >
                      <span>{air?.name || code} Only</span>
                      <button
                        type="button"
                        onClick={() => handleToggleAirline(code)}
                        className="hover:opacity-80 cursor-pointer flex items-center"
                        title="Remove filter"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </span>
                  );
                })}
                <button
                  type="button"
                  onClick={() => setSelectedAirlineCodes([])}
                  className="text-xs text-[#0066FF] dark:text-[#3B82F6] hover:underline font-semibold cursor-pointer ml-1"
                >
                  Show All Airlines
                </button>
              </div>
            )}

            {/* Flight Cards List */}
            {loading ? (
              <div className="space-y-4">
                {[1, 2, 3].map(n => (
                  <Card key={n} className="p-6 animate-pulse">
                    <div className="h-4 bg-secondary rounded w-1/4 mb-4" />
                    <div className="grid grid-cols-12 gap-4 items-center">
                      <div className="col-span-3 h-12 bg-secondary rounded-xl" />
                      <div className="col-span-6 h-12 bg-secondary rounded-xl" />
                      <div className="col-span-3 h-12 bg-secondary rounded-xl" />
                    </div>
                  </Card>
                ))}
              </div>
            ) : filteredFlights.length === 0 ? (
              <Card className="p-12 text-center">
                <PlaneTakeoff className="w-12 h-12 text-muted-foreground/50 mx-auto mb-3" />
                <h3 className="text-lg font-bold text-foreground mb-1">
                  No flights match your filter criteria
                </h3>
                <p className="text-xs text-muted-foreground max-w-sm mx-auto mb-4">
                  Try adjusting your price range, relaxing stops, or clearing all filters to see available itineraries.
                </p>
                <Button
                  type="button"
                  onClick={handleClearFilters}
                  className="bg-[#0066FF] hover:bg-[#0052CC] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] text-white dark:text-white"
                >
                  Reset All Filters
                </Button>
              </Card>
            ) : (
              paginatedFlights.map((flight, idx) => {
                const isExpanded = !!expandedDetails[flight.id];
                const firstSeg = flight.segments[0];
                const lastSeg = flight.segments[flight.segments.length - 1];

                const isRecommended = flight.id === recommendedFlightId;
                const isCheapest = flight.id === cheapestFlightId && !isRecommended;
                const recAirlineName = firstSeg?.airline?.name || 'Horizon-X';

                // Standardized Baggage Text (Cabin + Check-in)
                const rawCheckin = firstSeg?.baggage ? String(firstSeg.baggage).replace(/KG/i, 'kg') : null;
                const hasCheckin = Boolean(flight.features?.baggage && rawCheckin);
                const standardizedBaggageLabel = hasCheckin
                  ? `7 kg + ${rawCheckin}`
                  : 'Cabin only (7 kg)';

                return (
                  <Card
                    key={`${flight.id}_${flight.departureTime}_${idx}`}
                    className="p-5 border-border bg-card hover:shadow-md transition-shadow relative"
                  >

                    {/* Top Tag Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                      <div className="flex items-center gap-2 flex-wrap">
                        {isRecommended && (
                          <Badge variant="default" className="text-[11px] gap-1">
                            <Sparkles className="w-3 h-3" />
                            {recAirlineName} Recommended
                          </Badge>
                        )}
                        {isCheapest && (
                          <Badge variant="success" className="text-[11px] gap-1">
                            <Tag className="w-3 h-3" />
                            Cheapest Flight
                          </Badge>
                        )}
                        {specialFare !== 'REGULAR' && (
                          <Badge variant="default" className="text-[11px]">
                            {activeSpecialFareObj.label} Fare
                          </Badge>
                        )}
                        {flight.experienceBadge && (
                          <Badge variant="warning" className="text-[11px]">
                            {flight.experienceBadge}
                          </Badge>
                        )}
                        <Badge variant="secondary" className="text-[11px]">
                          {flight.refundableType}
                        </Badge>
                      </div>

                      <span className="text-xs text-muted-foreground">
                        {flight.ecoBadge}
                      </span>
                    </div>

                    {/* Main Info Row */}
                    <div className="grid grid-cols-1 md:grid-cols-12 gap-4 lg:gap-6 items-center">

                      {/* Airline Details */}
                      <div className="md:col-span-4 lg:col-span-3 flex items-center gap-3 min-w-0 overflow-hidden">
                        <AirlineLogo
                          code={firstSeg?.airline?.code || 'HX'}
                          name={firstSeg?.airline?.name}
                          size={48}
                        />
                        <div className="min-w-0 flex-1 overflow-hidden">
                          <h4 className="text-base font-bold text-foreground leading-tight truncate">
                            {firstSeg?.airline?.name || 'Horizon-X Wings'}
                          </h4>
                          <p className="text-xs text-muted-foreground mt-0.5 truncate">
                            {(firstSeg?.flightNumber || flight.flightNumber || 'HX-101').split('_')[0]} &bull; {firstSeg?.aircraft}
                          </p>
                        </div>
                      </div>

                      {/* Flight Times & Route Indicator */}
                      <div className="md:col-span-5 lg:col-span-6 grid grid-cols-7 items-center text-center">
                        <div className="col-span-2 text-left">
                          <span className="block text-2xl font-black text-foreground tracking-tight">
                            {formatTime(flight.departureTime)}
                          </span>
                          <span className="block text-sm font-bold text-[#0066FF] dark:text-[#3B82F6]">
                            {firstSeg?.origin || origin}
                          </span>
                          <span className="block text-[11px] text-muted-foreground">
                            {firstSeg?.originTerminal || 'Terminal 3'}
                          </span>
                        </div>

                        <div className="col-span-3 px-2">
                          <span className="text-xs font-semibold text-muted-foreground">
                            {formatDuration(flight.totalDuration)}
                          </span>
                          <div className="relative flex items-center my-1.5">
                            <div className="w-2 h-2 rounded-full border-2 border-[#0066FF] dark:border-[#3B82F6] bg-card" />
                            <div className="flex-grow border-t-2 border-[#0066FF] dark:border-[#3B82F6]" />
                            {flight.isDirect ? (
                              <Plane className="w-4 h-4 text-[#0066FF] dark:text-[#3B82F6] mx-1" />
                            ) : (
                              <div className="w-4 h-4 rounded-full bg-amber-600 flex items-center justify-center text-[9px] text-white font-bold mx-1">
                                {flight.layovers?.length || 1}
                              </div>
                            )}
                            <div className="flex-grow border-t-2 border-[#0066FF] dark:border-[#3B82F6]" />
                            <div className="w-2 h-2 rounded-full bg-[#0066FF] dark:bg-[#3B82F6]" />
                          </div>
                          <span
                            className={`inline-block px-2 py-0.5 text-[10px] font-bold rounded ${
                              flight.isDirect
                                ? 'bg-[#0066FF]/10 dark:bg-[#3B82F6]/15 text-[#0066FF] dark:text-[#60A5FA]'
                                : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                            }`}
                          >
                            {flight.layoverText}
                          </span>
                        </div>

                        <div className="col-span-2 text-right">
                          <span className="block text-2xl font-black text-foreground tracking-tight">
                            {formatTime(flight.arrivalTime)}
                          </span>
                          <span className="block text-sm font-bold text-[#0066FF] dark:text-[#3B82F6]">
                            {lastSeg?.destination || destination}
                          </span>
                          <span className="block text-[11px] text-muted-foreground">
                            {lastSeg?.destinationTerminal || 'Terminal 2'}
                          </span>
                        </div>
                      </div>

                      {/* Pricing & Selection CTA */}
                      <div className="md:col-span-3 lg:col-span-3 md:border-l md:border-border md:pl-6 flex flex-col items-end justify-center">
                        <span className="text-[11px] text-muted-foreground">
                          Per traveller
                        </span>
                        <div className="flex items-baseline gap-1 my-0.5">
                          <span className="text-2xl font-black text-[#0066FF] dark:text-[#3B82F6]">
                            ₹{flight.pricing.totalFare.toLocaleString('en-IN')}
                          </span>
                        </div>
                        <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-medium mb-2.5">
                          All-inclusive flight fare
                        </span>

                        {(() => {
                          const isSelectedForActiveLeg =
                            tripType === 'ROUND_TRIP' &&
                            ((activeLegIndex === 0 && selectedOutboundFlight?.id === flight.id) ||
                              (activeLegIndex === 1 && selectedReturnFlight?.id === flight.id));
                          const btnLabel =
                            tripType === 'ROUND_TRIP'
                              ? isSelectedForActiveLeg
                                ? activeLegIndex === 0
                                  ? 'Departure Selected'
                                  : 'Return Selected'
                                : activeLegIndex === 0
                                ? 'Select Departure'
                                : 'Select Return'
                              : 'Select Flight';
                          return (
                            <Button
                              type="button"
                              onClick={() => handleCardSelectClick(flight)}
                              className={`w-full rounded-xl ${
                                isSelectedForActiveLeg
                                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white dark:text-white'
                                  : 'bg-[#0066FF] hover:bg-[#0052CC] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] text-white dark:text-white'
                              }`}
                            >
                              <span>{btnLabel}</span>
                              {isSelectedForActiveLeg ? (
                                <CheckCircle2 className="w-4 h-4" />
                              ) : (
                                <ArrowRight className="w-4 h-4" />
                              )}
                            </Button>
                          );
                        })()}
                      </div>

                    </div>

                    {/* Standardized Baggage & Amenities Strip + Details Trigger */}
                    <div className="mt-4 pt-3 border-t border-border flex flex-wrap items-center justify-between text-muted-foreground text-xs gap-2">
                      <div className="flex items-center gap-4 flex-wrap">
                        <span className="flex items-center gap-1 font-semibold text-foreground">
                          <Luggage className="w-3.5 h-3.5 text-[#0066FF] dark:text-[#3B82F6]" />
                          <span>{standardizedBaggageLabel}</span>
                        </span>

                        {flight.features?.meal ? (
                          <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-semibold">
                            <Utensils className="w-3.5 h-3.5" />
                            Free Meal Included
                          </span>
                        ) : (
                          <span className="flex items-center gap-1 text-muted-foreground/70 line-through">
                            <Utensils className="w-3.5 h-3.5" />
                            Meal Extra
                          </span>
                        )}

                        <span className="flex items-center gap-1">
                          <Usb className="w-3.5 h-3.5" />
                          USB Power
                        </span>

                        {flight.features?.wifi && (
                          <span className="flex items-center gap-1 text-[#0066FF] dark:text-[#60A5FA] font-semibold">
                            <Wifi className="w-3.5 h-3.5" />
                            In-Flight Wi-Fi
                          </span>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => toggleFlightDetails(flight.id)}
                        className="text-[#0066FF] dark:text-[#3B82F6] font-semibold hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <span>{isExpanded ? 'Hide Flight Details' : 'View Flight Details'}</span>
                        <ChevronDown
                          className="w-4 h-4 transition-transform duration-200"
                          style={{ transform: isExpanded ? 'rotate(180deg)' : 'rotate(0deg)' }}
                        />
                      </button>
                    </div>

                    {/* Collapsible Expandable Flight Details Drawer */}
                    {isExpanded && (
                      <div className="mt-4 pt-4 border-t border-dashed border-border bg-secondary/50 rounded-xl p-4 animate-fadeIn">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">

                          {/* Segment Legs, Layovers, Carriers & Terminal Info */}
                          <div>
                            <div className="flex items-center justify-between gap-2 mb-2">
                              <h5 className="text-xs font-bold text-foreground uppercase tracking-wider">
                                Aircraft, Routing &amp; Layovers
                              </h5>
                              {!flight.isDirect && (() => {
                                const uniqueCarriers = [...new Set((flight.segments || []).map((s) => s.airline?.name || s.airline?.code).filter(Boolean))];
                                return (
                                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-secondary text-foreground border border-border">
                                    {uniqueCarriers.length === 1 ? `${uniqueCarriers[0]} throughout` : `${uniqueCarriers.length} Airlines`}
                                  </span>
                                );
                              })()}
                            </div>
                            <div className="mb-3 px-2.5 py-2 rounded-lg bg-[#0066FF]/5 dark:bg-[#3B82F6]/10 border border-[#0066FF]/20 text-[11px] flex items-center justify-between">
                              <span className="font-semibold text-foreground">Total Base Fare</span>
                              <span className="font-black text-[#0066FF] dark:text-[#60A5FA]">
                                ₹{Number(flight.pricing?.baseFare || 0).toLocaleString('en-IN')}
                                <span className="font-normal text-muted-foreground ml-1">
                                  (+₹{Number(flight.pricing?.tax || 0).toLocaleString('en-IN')} taxes)
                                </span>
                              </span>
                            </div>
                            {flight.segments.map((seg, sIdx) => {
                              const layoverInfo = flight.layovers?.[sIdx];
                              const nextSeg = flight.segments[sIdx + 1];
                              const carrierLabel = seg.airline?.name || seg.airline?.code || 'Partner Carrier';
                              return (
                                <div key={sIdx} className="mb-3 last:mb-0 text-xs">
                                  <p className="font-bold text-[#0066FF] dark:text-[#60A5FA]">
                                    Leg {sIdx + 1}: {seg.origin} → {seg.destination} &bull; {carrierLabel} ({seg.flightNumber})
                                  </p>
                                  <p className="text-foreground/85 font-medium mt-0.5">
                                    Aircraft: {seg.aircraft || 'Airbus A320'}
                                  </p>
                                  <p className="text-muted-foreground mt-0.5">
                                    Dep: {formatTime(seg.departureTime)} &bull; {seg.originTerminal || 'Terminal 1'} ({seg.originGate || 'Gate TBD'})
                                  </p>
                                  <p className="text-muted-foreground">
                                    Arr: {formatTime(seg.arrivalTime)} &bull; {seg.destinationTerminal || 'Terminal 2'} ({seg.destinationBelt || 'Belt TBD'})
                                  </p>

                                  {nextSeg && (
                                    <div className="mt-2 px-2.5 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-[11px] font-semibold">
                                      Layover {sIdx + 1} at {layoverInfo?.airport || seg.destination} ({airportDirectory[layoverInfo?.airport || seg.destination]?.city || seg.destination}) &bull; {formatDuration(layoverInfo?.duration || 80)} transit
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                          </div>

                          {/* Baggage Policy */}
                          <div>
                            <h5 className="text-xs font-bold text-foreground uppercase tracking-wider mb-2">
                              Baggage Allowance
                            </h5>
                            <p className="text-xs text-muted-foreground">
                              &bull; <strong className="text-foreground">Cabin:</strong> 7 kg (1 standard carry-on + personal item)
                            </p>
                            <p className="text-xs text-muted-foreground mt-1">
                              &bull; <strong className="text-foreground">Check-in:</strong> {hasCheckin ? `${rawCheckin} (1 standard checked piece)` : 'Not included (Cabin only fare)'}
                            </p>
                            {specialFare === 'STUDENT' && (
                              <p className="text-[11px] text-[#0066FF] dark:text-[#60A5FA] font-semibold mt-1.5">
                                Student Fare: Carry valid university ID for extra baggage perks.
                              </p>
                            )}
                            <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-bold mt-2">
                              ✓ Additional baggage can be added at checkout or web check-in.
                            </p>
                          </div>

                          {/* Cancellation & Refundability Rules */}
                          <div>
                            <h5 className="text-xs font-bold text-foreground uppercase tracking-wider mb-2">
                              Refundability &amp; Fare Rules
                            </h5>
                            <p className="text-xs text-muted-foreground">
                              &bull; <strong className="text-foreground">Fare Type:</strong> {flight.refundableType}
                            </p>
                            <p className="text-xs text-muted-foreground mt-1">
                              &bull; {flight.refundableType === '100% Refundable'
                                ? 'Full base fare refund eligible up to 24h before departure.'
                                : flight.refundableType === 'Non-Refundable'
                                ? 'Airline base fare is non-refundable; statutory taxes apply per policy.'
                                : 'Standard admin cancellation cap applies for cancellations prior to departure.'}
                            </p>
                            <p className="text-[11px] text-[#0066FF] dark:text-[#60A5FA] font-bold mt-2">
                              Instant Horizon-X Passenger Wallet refund supported.
                            </p>
                          </div>

                        </div>
                      </div>
                    )}

                  </Card>
                );
              })
            )}

            {/* Pagination Controls (Hide extra pages when totalItems <= itemsPerPage) */}
            {totalItems > 0 && (
              <div className="pt-4 flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-border mt-6">
                <div className="flex items-center gap-3">
                  <p className="text-xs text-muted-foreground">
                    Showing <strong className="text-foreground">{(safePage - 1) * itemsPerPage + 1}</strong> to{' '}
                    <strong className="text-foreground">{Math.min(totalItems, safePage * itemsPerPage)}</strong> of{' '}
                    <strong className="text-foreground">{totalItems}</strong> available itineraries
                  </p>
                  <div className="hidden sm:flex items-center gap-1.5 text-xs text-muted-foreground">
                    <span className="text-[11px]">Per page:</span>
                    <select
                      value={itemsPerPage}
                      onChange={(e) => {
                        setItemsPerPage(Number(e.target.value));
                        setCurrentPage(1);
                      }}
                      className="bg-card border border-border rounded-md px-2 py-0.5 text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-[#0066FF] text-foreground"
                    >
                      <option value={3}>3</option>
                      <option value={5}>5</option>
                      <option value={10}>10</option>
                    </select>
                  </div>
                </div>

                {showPaginationControls ? (
                  <div className="flex items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={safePage === 1}
                      onClick={() => {
                        setCurrentPage(p => Math.max(1, p - 1));
                        window.scrollTo({ top: 320, behavior: 'smooth' });
                      }}
                      className="border-border"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                      <span>Previous</span>
                    </Button>

                    <div className="flex items-center gap-1">
                      {[...Array(totalPages)].map((_, i) => (
                        <button
                          key={i + 1}
                          type="button"
                          onClick={() => {
                            setCurrentPage(i + 1);
                            window.scrollTo({ top: 320, behavior: 'smooth' });
                          }}
                          className={`w-8 h-8 rounded-lg text-xs font-bold transition cursor-pointer ${
                            safePage === i + 1
                              ? 'bg-[#0066FF] dark:bg-[#3B82F6] text-white shadow-xs'
                              : 'border border-border bg-card text-foreground hover:bg-secondary'
                          }`}
                        >
                          {i + 1}
                        </button>
                      ))}
                    </div>

                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={safePage === totalPages}
                      onClick={() => {
                        setCurrentPage(p => Math.min(totalPages, p + 1));
                        window.scrollTo({ top: 320, behavior: 'smooth' });
                      }}
                      className="border-border"
                    >
                      <span>Next</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </Button>
                  </div>
                ) : (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
                    className="border-border text-[#0066FF] dark:text-[#3B82F6]"
                  >
                    Back to Top
                  </Button>
                )}
              </div>
            )}

          </section>

        </div>

      </main>

      {/* ==============================================================
         AIRPORT SELECTOR DIALOG (Watermelon UI)
         ============================================================== */}
      <Dialog
        open={Boolean(airportModal)}
        onOpenChange={(open) => {
          if (!open) {
            setAirportModal(null);
            setAirportSearchTerm('');
          }
        }}
      >
        <DialogContent className="max-w-md border-border bg-card text-card-foreground">
          <DialogClose
            onClick={() => {
              setAirportModal(null);
              setAirportSearchTerm('');
            }}
          />
          <DialogHeader>
            <DialogTitle>
              Select {airportModal === 'origin' || airportModal?.field === 'origin' ? 'Departure' : 'Arrival'} Airport
            </DialogTitle>
            <DialogDescription>
              Choose from operational airports across India
            </DialogDescription>
          </DialogHeader>

          <div className="relative my-3 flex items-center">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 pointer-events-none" />
            <Input
              type="text"
              value={airportSearchTerm}
              onChange={(e) => setAirportSearchTerm(e.target.value)}
              placeholder="Search city, airport or code..."
              className="pl-10 border-border"
              autoFocus
            />
          </div>

          <div className="max-h-64 overflow-y-auto space-y-1 pr-1">
            {Object.values(airportDirectory)
              .filter(a => {
                const q = airportSearchTerm.toLowerCase().trim();
                if (!q) return true;
                return a.code.toLowerCase().includes(q) || a.city.toLowerCase().includes(q) || a.airport.toLowerCase().includes(q);
              })
              .map(a => (
                <div
                  key={a.code}
                  onClick={() => {
                    if (airportModal === 'origin') {
                      setOrigin(a.code);
                    } else if (airportModal === 'destination') {
                      setDestination(a.code);
                    }
                    setAirportModal(null);
                    setAirportSearchTerm('');
                  }}
                  className="flex items-center justify-between p-2.5 hover:bg-secondary/70 rounded-xl cursor-pointer transition"
                >
                  <div>
                    <p className="text-xs font-bold text-foreground">{a.city} ({a.code})</p>
                    <p className="text-[11px] text-muted-foreground">{a.airport}</p>
                  </div>
                  <Badge variant="default" className="font-mono text-xs">
                    {a.code}
                  </Badge>
                </div>
              ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* ==============================================================
         SELECTED FLIGHT CONFIRMATION DIALOG (Watermelon UI)
         ============================================================== */}
      <Dialog
        open={Boolean(selectedFlightForBooking)}
        onOpenChange={(open) => !open && setSelectedFlightForBooking(null)}
      >
        <DialogContent className="max-w-lg border-border bg-card text-card-foreground">
          <DialogClose onClick={() => setSelectedFlightForBooking(null)} />
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-[#0066FF] dark:text-[#3B82F6]" />
              <span>Flight Selection Confirmed</span>
            </DialogTitle>
            <DialogDescription>
              Review your selected flight before entering passenger details.
            </DialogDescription>
          </DialogHeader>

          {selectedFlightForBooking && (
            <div className="bg-secondary/60 border border-border rounded-xl p-4 my-4 text-xs space-y-2">
              <div className="flex justify-between items-center font-bold text-sm text-[#0066FF] dark:text-[#60A5FA]">
                <span>{selectedFlightForBooking.id} &bull; {selectedFlightForBooking.segments[0]?.airline?.name}</span>
                <span className="text-lg text-emerald-600 dark:text-emerald-400 font-black">
                  ₹{selectedFlightForBooking.pricing.totalFare.toLocaleString('en-IN')}
                </span>
              </div>
              <div className="flex justify-between text-foreground">
                <span>Route: {origin} → {destination}</span>
                <span>Duration: {formatDuration(selectedFlightForBooking.totalDuration)}</span>
              </div>
              <div className="flex justify-between text-muted-foreground text-[11px]">
                <span>Departure: {formatTime(selectedFlightForBooking.departureTime)}</span>
                <span>Arrival: {formatTime(selectedFlightForBooking.arrivalTime)}</span>
              </div>
            </div>
          )}

          <div className="flex gap-3 justify-end">
            <Button
              type="button"
              variant="outline"
              onClick={() => setSelectedFlightForBooking(null)}
              className="border-border"
            >
              Select Another Flight
            </Button>
            <Button
              type="button"
              onClick={() => {
                const target = selectedFlightForBooking;
                setSelectedFlightForBooking(null);
                handleSelectFlight(target);
              }}
              className="bg-[#0066FF] hover:bg-[#0052CC] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] text-white dark:text-white"
            >
              Proceed with Reservation
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {/* Sticky Round-Trip Selection & Checkout Bar */}
      {tripType === 'ROUND_TRIP' && (selectedOutboundFlight || selectedReturnFlight) && (
        <div className="fixed bottom-0 left-0 right-0 z-40 bg-card/95 backdrop-blur-md border-t border-border shadow-2xl">
          <div className="max-w-[1200px] mx-auto px-4 md:px-10 py-3.5 flex flex-col sm:flex-row items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
                  Departure ({origin} → {destination})
                </span>
                {selectedOutboundFlight ? (
                  <span className="font-bold text-foreground">
                    {selectedOutboundFlight.flightNumber} &bull; {formatTime(selectedOutboundFlight.departureTime)}–{formatTime(selectedOutboundFlight.arrivalTime)} &bull;{' '}
                    <span className="text-[#0066FF] dark:text-[#60A5FA]">
                      ₹{selectedOutboundFlight.pricing.totalFare.toLocaleString('en-IN')}
                    </span>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setActiveLegIndex(0)}
                    className="text-[#0066FF] dark:text-[#60A5FA] font-semibold hover:underline cursor-pointer"
                  >
                    Select departure flight
                  </button>
                )}
              </div>

              <div className="hidden sm:block h-8 w-px bg-border" />

              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground block">
                  Return ({destination} → {origin})
                </span>
                {selectedReturnFlight ? (
                  <span className="font-bold text-foreground">
                    {selectedReturnFlight.flightNumber} &bull; {formatTime(selectedReturnFlight.departureTime)}–{formatTime(selectedReturnFlight.arrivalTime)} &bull;{' '}
                    <span className="text-[#0066FF] dark:text-[#60A5FA]">
                      ₹{selectedReturnFlight.pricing.totalFare.toLocaleString('en-IN')}
                    </span>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => setActiveLegIndex(1)}
                    className="text-[#0066FF] dark:text-[#60A5FA] font-semibold hover:underline cursor-pointer"
                  >
                    Select return flight
                  </button>
                )}
              </div>
            </div>

            <div className="flex items-center gap-4 w-full sm:w-auto justify-between sm:justify-end">
              <div className="text-right">
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-bold block">
                  Total Round-Trip Fare
                </span>
                <span className="text-xl font-black text-foreground">
                  ₹{(
                    (selectedOutboundFlight?.pricing?.totalFare || 0) +
                    (selectedReturnFlight?.pricing?.totalFare || 0)
                  ).toLocaleString('en-IN')}
                </span>
              </div>
              <Button
                type="button"
                disabled={!selectedOutboundFlight || !selectedReturnFlight}
                onClick={() => handleSelectRoundTripLegs(selectedOutboundFlight, selectedReturnFlight)}
                className="bg-[#0066FF] hover:bg-[#0052CC] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] text-white dark:text-white rounded-xl px-5 h-11 disabled:opacity-50"
              >
                <span>Continue to Checkout</span>
                <ArrowRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ==============================================================
         3. FOOTER (Unified Horizon-X Branding)
         ============================================================== */}
      <footer className="w-full shrink-0 py-6 px-4 md:px-10 bg-card border-t border-border transition-colors duration-200 mt-12">
        <div className="max-w-[1200px] mx-auto flex flex-col md:flex-row justify-between items-center gap-4 text-xs text-muted-foreground font-medium">

          <div className="flex items-center gap-2">
            <span className="font-bold text-[#0066FF] dark:text-[#3B82F6] flex items-center gap-1.5">
              <PlaneTakeoff className="w-4 h-4" />
              <span>Horizon-X</span>
            </span>
            <span>© 2026 Horizon-X. All rights reserved.</span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-6">
            <a className="hover:text-[#0066FF] dark:hover:text-[#3B82F6] transition-colors" href="/#offers">Offers</a>
            <Link className="hover:text-[#0066FF] dark:hover:text-[#3B82F6] transition-colors" to="/bookings">My Bookings</Link>
            <a className="hover:text-[#0066FF] dark:hover:text-[#3B82F6] transition-colors" href="/#deals">Deals</a>
            <Link className="hover:text-[#0066FF] dark:hover:text-[#3B82F6] transition-colors" to="/signin">Sign In</Link>
          </div>

        </div>
      </footer>

    </div>
  );
}
