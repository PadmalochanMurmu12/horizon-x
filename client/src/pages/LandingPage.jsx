import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import {
  PlaneTakeoff,
  ArrowLeftRight,
  ChevronDown,
  Lock,
  Users,
  Minus,
  Plus,
  Search,
  ArrowRight,
  ShieldCheck,
  BadgePercent,
  Headphones,
  Copy,
  Check,
  Tag,
  Wallet,
  LogOut,
  UserCircle,
  Ticket,
  Globe,
  CheckCircle2
} from 'lucide-react';
import { USER_ENDPOINTS } from '../services/api';
import ThemeToggle from '../components/ThemeToggle';
import AirlineLogo from '../components/AirlineLogo';
import {
  Card,
  CardContent,
  Button,
  Badge,
  Input,
  Tabs,
  TabsList,
  TabsTrigger,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogClose
} from '../components/ui';

const AIRPORT_DIRECTORY = {
  DEL: { city: 'Delhi', airport: 'DEL, Delhi Airport India' },
  BLR: { city: 'Bengaluru', airport: 'BLR, Bengaluru International Airport' },
  BOM: { city: 'Mumbai', airport: "BOM, Chhatrapati Shivaji Maharaj Int'l" },
  MAA: { city: 'Chennai', airport: 'MAA, Chennai International Airport' },
  CCU: { city: 'Kolkata', airport: "CCU, Netaji Subhash Chandra Bose Int'l" },
  HYD: { city: 'Hyderabad', airport: 'HYD, Rajiv Gandhi International Airport' }
};

const SPECIAL_FARES = [
  { id: 'REGULAR', label: 'Regular', note: 'Regular fares' },
  { id: 'STUDENT', label: 'Student', note: 'Extra baggage' },
  { id: 'ARMED_FORCES', label: 'Armed Forces', note: 'Up to ₹600 off' },
  { id: 'SENIOR_CITIZEN', label: 'Senior Citizen', note: 'Up to ₹600 off' },
  { id: 'DOCTORS_NURSES', label: 'Doctors & Nurses', note: 'Medical savings' }
];

const SANDBOX_OFFERS = [
  {
    id: 'offer-horizonfirst',
    category: 'FIRST_BOOKING',
    categoryLabel: 'First Booking',
    title: '10% Off Base Fare on First Flight',
    description: 'Welcome offer for new Horizon-X travellers across domestic & international sectors.',
    code: 'HORIZONFIRST',
    badgeText: '10% OFF'
  },
  {
    id: 'offer-fly500',
    category: 'INSTANT',
    categoryLabel: 'Instant Discount',
    title: 'Flat ₹500 Off Domestic Flights',
    description: 'Instant savings on One-Way and Round Trip bookings applied directly at checkout.',
    code: 'FLY500',
    badgeText: 'FLAT ₹500'
  },
  {
    id: 'offer-flyhigh',
    category: 'BANK_WALLET',
    categoryLabel: 'Bank & Wallet',
    title: 'Save ₹500 on All Airlines',
    description: 'Valid on all Indian domestic carriers. Stackable with Horizon-X Wallet credits.',
    code: 'FLYHIGH',
    badgeText: '₹500 OFF'
  },
  {
    id: 'offer-horizon10',
    category: 'BANK_WALLET',
    categoryLabel: 'Bank & Wallet',
    title: 'Member Exclusive 10% Savings',
    description: 'Unlock 10% instant discount on Economy, Premium Economy, and Business base fares.',
    code: 'HORIZON10',
    badgeText: 'MEMBER 10%'
  }
];

const USD_RATE = 84;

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

export default function LandingPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const todayStr = getTodayStr();
  const maxDateStr = getMaxDateStr();

  // Currency preference (Standardized to INR ₹ by default, with working INR ₹ / USD $ toggle)
  const [currency, setCurrency] = useState('INR');
  const formatPrice = (inrAmount) => {
    const val = Number(inrAmount || 0);
    if (currency === 'USD') {
      return `$${Math.max(1, Math.round(val / USD_RATE)).toLocaleString('en-US')}`;
    }
    return `₹${val.toLocaleString('en-IN')}`;
  };

  // Toast notification state
  const [toastMessage, setToastMessage] = useState(() => {
    const fromSession = sessionStorage.getItem('hx_toast_message');
    if (fromSession) {
      sessionStorage.removeItem('hx_toast_message');
      return fromSession;
    }
    return location.state?.toastMessage || null;
  });

  useEffect(() => {
    if (location.state?.toastMessage) {
      setToastMessage(location.state.toastMessage);
      window.history.replaceState({}, document.title);
    }
  }, [location.state]);

  useEffect(() => {
    if (toastMessage) {
      const timer = setTimeout(() => setToastMessage(null), 4000);
      return () => clearTimeout(timer);
    }
  }, [toastMessage]);

  const [tripType, setTripType] = useState('ONEWAY');
  const [origin, setOrigin] = useState('DEL');
  const [destination, setDestination] = useState('BLR');
  const [departureDate, setDepartureDate] = useState(() => getFutureDateStr(3));
  const [returnDate, setReturnDate] = useState('');
  const [cabinClass, setCabinClass] = useState('ECONOMY');
  const [specialFare, setSpecialFare] = useState('REGULAR');
  const [paxCounts, setPaxCounts] = useState({ adults: 1, children: 0, infants: 0 });
  const [isPaxOpen, setIsPaxOpen] = useState(false);
  const [airportList, setAirportList] = useState([]);
  const [airportsLoading, setAirportsLoading] = useState(false);
  const [airportsError, setAirportsError] = useState('');
  const [airportSelector, setAirportSelector] = useState(null); // 'origin' | 'destination' | null
  const [airportFilter, setAirportFilter] = useState('');
  const [isScrolled, setIsScrolled] = useState(false);

  const resolveTabFromHash = (hashStr) => {
    const clean = String(hashStr || '').replace('#', '').toLowerCase();
    return ['offers', 'deals', 'support'].includes(clean) ? clean : 'flights';
  };
  const [activeNavTab, setActiveNavTab] = useState(() => resolveTabFromHash(location.hash));

  useEffect(() => {
    const nextTab = resolveTabFromHash(location.hash);
    setActiveNavTab(nextTab);
    if (nextTab !== 'flights') {
      const targetEl = document.getElementById(nextTab);
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }, [location.hash]);

  useEffect(() => {
    const titleMap = {
      flights: 'Home | Horizon-X',
      offers: 'Offers | Horizon-X',
      deals: 'Deals | Horizon-X',
      support: 'Support | Horizon-X'
    };
    document.title = titleMap[activeNavTab] || 'Home | Horizon-X';
  }, [activeNavTab]);

  const handleSectionNavClick = (e, sectionId) => {
    e.preventDefault();
    setActiveNavTab(sectionId);
    navigate(`/#${sectionId}`, { replace: true });
    document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const navLinkClass = (isActive) =>
    isActive
      ? 'text-[#0066FF] dark:text-[#3B82F6] font-bold border-b-2 border-[#0066FF] dark:border-[#3B82F6] pb-1 transition-colors duration-200'
      : 'text-muted-foreground hover:text-[#0066FF] dark:hover:text-[#3B82F6] font-medium transition-colors duration-200';

  // Offers & Promo Codes state
  const [offerFilter, setOfferFilter] = useState('ALL');
  const [copiedCode, setCopiedCode] = useState(null);

  // User auth state (OTP passwordless model)
  const [user, setUser] = useState(() => {
    const token = localStorage.getItem('hx_user_token') || sessionStorage.getItem('hx_user_token');
    if (!token) return null;
    try {
      const raw = localStorage.getItem('hx_user_profile') || sessionStorage.getItem('hx_user_profile');
      return raw ? JSON.parse(raw) : { firstName: 'Traveler' };
    } catch {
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

  // Fetch Global Wallet Balance if user is authenticated (and clear stale cache on 401/404)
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
          headers: { Authorization: authHeader }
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
            } catch {
              // ignore storage quota errors
            }
          }
        }
      } catch (err) {
        console.error('Failed to load wallet on Landing:', err);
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

  // Search Engine States
  const [searching] = useState(false);
  const [searchMessage, setSearchMessage] = useState(null);
  const [searchResults] = useState(null);

  const dropdownRef = useRef(null);
  const resultsRef = useRef(null);
  const depDateInputRef = useRef(null);
  const retDateInputRef = useRef(null);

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

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const fetchAirports = useCallback(async () => {
    setAirportsLoading(true);
    setAirportsError('');
    try {
      const res = await fetch(USER_ENDPOINTS.AIRPORTS);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const data = await res.json();
      if (Array.isArray(data) && data.length > 0) {
        setAirportList(data);
        return;
      }
      throw new Error('Empty airport list');
    } catch (err) {
      console.error('Failed to load operational airports:', err);
      setAirportsError('Unable to reach live airport directory. Showing major hubs.');
      setAirportList((prev) =>
        prev.length > 0
          ? prev
          : Object.entries(AIRPORT_DIRECTORY).map(([code, info]) => ({
              airportCode: code,
              cityName: info.city,
              stateOrUt: 'India',
              isAccessible: true
            }))
      );
    } finally {
      setAirportsLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAirports();
  }, [fetchAirports]);

  // Retry live airport fetch whenever Departure or Arrival modal opens without live data (One-Way & Round-Trip)
  useEffect(() => {
    if (airportSelector && airportList.length === 0 && !airportsLoading) {
      fetchAirports();
    }
  }, [airportSelector, airportList.length, airportsLoading, fetchAirports]);

  const airportDirectory = airportList.reduce(
    (acc, a) => {
      acc[a.airportCode] = {
        city: a.cityName,
        airport: `${a.airportCode}, ${a.cityName} Airport (${a.stateOrUt || 'India'})`
      };
      return acc;
    },
    { ...AIRPORT_DIRECTORY }
  );

  const filteredAirports = airportList.filter((a) => {
    const q = airportFilter.toLowerCase().trim();
    if (!q) return true;
    return (
      a.airportCode?.toLowerCase().includes(q) ||
      a.cityName?.toLowerCase().includes(q) ||
      (a.stateOrUt && a.stateOrUt.toLowerCase().includes(q))
    );
  });

  useEffect(() => {
    function handleClickOutside(e) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsPaxOpen(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleSwap = (e) => {
    e.stopPropagation();
    setOrigin(destination);
    setDestination(origin);
  };

  const updatePax = (type, delta) => {
    setPaxCounts((prev) => {
      const current = prev[type];
      const next = current + delta;
      if (type === 'adults' && next < 1) return prev;
      if (type === 'infants' && next > prev.adults) return prev;
      if (next < 0) return prev;
      return { ...prev, [type]: next };
    });
  };

  const formatDateDisplay = (dateStr) => {
    if (!dateStr) return null;
    const parts = dateStr.split('-');
    if (parts.length === 3) {
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10) - 1;
      const day = parseInt(parts[2], 10);
      const d = new Date(Date.UTC(year, month, day));
      if (!isNaN(d.getTime())) {
        const dayNum = d.getUTCDate();
        const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
        const monthYear = `${months[d.getUTCMonth()]}'${String(d.getUTCFullYear()).slice(-2)}`;
        const dayName = d.toLocaleDateString('en-US', { weekday: 'long', timeZone: 'UTC' });
        return { dayNum, monthYear, dayName };
      }
    }
    return null;
  };

  const depDateFormatted = formatDateDisplay(departureDate);
  const retDateFormatted = formatDateDisplay(returnDate);

  const totalTravellers = paxCounts.adults + paxCounts.children + paxCounts.infants;
  const cabinLabel =
    cabinClass === 'PREMIUM_ECONOMY'
      ? 'Premium Economy'
      : cabinClass === 'FIRST'
        ? 'First Class'
        : cabinClass.charAt(0) + cabinClass.slice(1).toLowerCase();

  const travellerSubtext = [
    `${paxCounts.adults} Adult${paxCounts.adults > 1 ? 's' : ''}`,
    paxCounts.children > 0 ? `${paxCounts.children} Child` : null,
    paxCounts.infants > 0 ? `${paxCounts.infants} Infant` : null
  ]
    .filter(Boolean)
    .join(', ');

  const handleCopyPromo = async (code) => {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(code);
      }
    } catch {
      // Clipboard fallback handled visually
    }
    setCopiedCode(code);
    setToastMessage(`Promo code ${code} copied! Apply it at checkout.`);
    setTimeout(() => {
      setCopiedCode((prev) => (prev === code ? null : prev));
    }, 2500);
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (departureDate < todayStr) {
      setSearchMessage({
        type: 'error',
        text: `Sector departure date cannot be in the past (${departureDate}). Please select today (${todayStr}) or an upcoming date.`
      });
      return;
    }
    if (departureDate > maxDateStr) {
      setSearchMessage({
        type: 'error',
        text: 'Sector departure date exceeds the 90-day booking limit.'
      });
      return;
    }
    if (tripType === 'ROUND_TRIP' && returnDate && returnDate < departureDate) {
      setSearchMessage({
        type: 'error',
        text: 'Return date cannot be earlier than departure date.'
      });
      return;
    }
    const searchParams = new URLSearchParams({
      tripType,
      origin,
      destination,
      departureDate,
      cabinClass,
      adults: paxCounts.adults,
      children: paxCounts.children,
      infants: paxCounts.infants
    });
    if (tripType === 'ROUND_TRIP' && returnDate) {
      searchParams.set('returnDate', returnDate);
    }
    if (specialFare !== 'REGULAR') {
      searchParams.set('specialFare', specialFare);
    }
    navigate(`/flights?${searchParams.toString()}`);
  };

  const filteredOffers =
    offerFilter === 'ALL' ? SANDBOX_OFFERS : SANDBOX_OFFERS.filter((o) => o.category === offerFilter);

  return (
    <div className="bg-background text-foreground font-sans min-h-screen overflow-x-hidden selection:bg-blue-100 selection:text-blue-900 dark:selection:bg-blue-900/40 dark:selection:text-blue-100 transition-colors duration-300">

      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-20 right-6 z-50 flex items-center gap-2.5 px-4 py-3 rounded-xl bg-slate-900/95 dark:bg-white/95 text-white dark:text-slate-900 shadow-2xl border border-slate-700/50 dark:border-slate-200/50 text-xs font-semibold animate-fadeIn">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 dark:text-emerald-600 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* ==========================================
         TOP NAVIGATION BAR (Watermelon Surface)
         ========================================== */}
      <header
        className={`fixed top-0 left-0 w-full z-50 h-16 border-b border-border transition-all duration-300 ${isScrolled ? 'bg-card/95 backdrop-blur-md shadow-md' : 'bg-card/90 backdrop-blur-sm'
          }`}
      >
        <div className="max-w-[1200px] mx-auto px-6 md:px-10 h-full flex items-center justify-between">

          {/* Brand Logo & Main Nav */}
          <div className="flex items-center gap-8">
            <button
              type="button"
              onClick={() => {
                setActiveNavTab('flights');
                if (location.hash) navigate('/', { replace: true });
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="text-xl sm:text-2xl font-bold text-[#0066FF] dark:text-[#3B82F6] tracking-tight cursor-pointer flex items-center gap-2"
            >
              <PlaneTakeoff className="w-5 h-5" />
              <span>Horizon-X</span>
            </button>

            <nav className="hidden lg:flex items-center gap-6 text-[15px]">
              <Link
                to="/flights"
                onClick={() => setActiveNavTab('flights')}
                className={navLinkClass(activeNavTab === 'flights')}
              >
                Flights
              </Link>
              <Link
                to="/bookings"
                className={navLinkClass(false)}
              >
                My Bookings
              </Link>
              <a
                href="#offers"
                onClick={(e) => handleSectionNavClick(e, 'offers')}
                className={navLinkClass(activeNavTab === 'offers')}
              >
                Offers
              </a>
              <a
                href="#deals"
                onClick={(e) => handleSectionNavClick(e, 'deals')}
                className={navLinkClass(activeNavTab === 'deals')}
              >
                Deals
              </a>
              <a
                href="#support"
                onClick={(e) => handleSectionNavClick(e, 'support')}
                className={navLinkClass(activeNavTab === 'support')}
              >
                Support
              </a>
            </nav>
          </div>

          {/* Right Action Controls: Currency Switcher + Theme Toggle + Auth */}
          <div className="flex items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => setCurrency((prev) => (prev === 'INR' ? 'USD' : 'INR'))}
              title="Switch display currency"
              className="hidden sm:inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border bg-secondary/70 hover:bg-secondary text-xs font-bold text-foreground transition-colors cursor-pointer"
            >
              <span>{currency === 'INR' ? '₹ INR' : '$ USD'}</span>
            </button>

            <ThemeToggle showLabel={false} />

            {user ? (
              <div className="flex items-center gap-3">
                <div
                  title="Horizon-X Passenger Wallet Balance"
                  className="flex items-center gap-1.5 px-2.5 py-1.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 rounded-lg text-xs font-bold shadow-2xs"
                >
                  <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>
                    {currency === 'INR'
                      ? `Wallet: ₹${Number(walletBalance ?? user?.walletBalance ?? 0).toLocaleString('en-IN')}`
                      : `Wallet: ${formatPrice(walletBalance ?? user?.walletBalance ?? 0)}`}
                  </span>
                </div>
                <Link
                  to="/bookings"
                  className="md:hidden text-[13px] font-semibold text-foreground hover:text-[#0066FF] dark:hover:text-[#3B82F6] px-3 py-1.5 rounded-lg border border-border hover:bg-secondary transition-all flex items-center gap-1.5"
                >
                  <Ticket className="w-4 h-4 text-[#0066FF] dark:text-[#3B82F6]" />
                  <span>My Bookings</span>
                </Link>
                <div className="flex items-center gap-2 pl-1 border-l border-border">
                  <div className="w-8 h-8 rounded-full bg-[#0066FF]/10 dark:bg-[#3B82F6]/20 text-[#0066FF] dark:text-[#3B82F6] flex items-center justify-center text-xs font-bold border border-[#0066FF]/20">
                    {user.firstName ? user.firstName.charAt(0).toUpperCase() : 'U'}
                  </div>
                  <span className="text-xs font-semibold text-foreground hidden sm:inline max-w-[100px] truncate">
                    {user.firstName || 'Traveler'}
                  </span>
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
              <Button
                type="button"
                onClick={() => navigate('/signin', { state: { from: '/' } })}
                className="rounded-full bg-[#0066FF] hover:bg-[#0052CC] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] text-white dark:text-white text-[13px] font-semibold px-4 sm:px-5 h-9 shadow-xs"
              >
                <UserCircle className="w-4 h-4" />
                <span>Sign In</span>
              </Button>
            )}
          </div>

        </div>
      </header>

      <main className="pt-16 min-h-screen">

        {/* ==========================================
           HERO SECTION WITH SCENIC BACKGROUND & CONTRAST SCRIM
           ========================================== */}
        <section className="relative h-[470px] w-full flex items-center justify-center overflow-hidden">
          <div className="absolute inset-0 z-0">
            <div
              className="w-full h-full bg-cover bg-center transition-transform duration-[20s] hover:scale-105"
              style={{
                backgroundImage:
                  "url('https://lh3.googleusercontent.com/aida-public/AB6AXuBxCHlSpCUzBLgUnPOrjldM6vz0NDoD0AVfwGB4OFWtXPakqvhsx8s_fECxcJFm8MKuqgU6xxwrNy5vg3ZfE65oc2ODRA1z03RtwPn2teJFDmtwRr-2HtQNlTPeYe6Xj8tesr2X5G3zFmbFY5YiFgPt8VhG9gvc023vDM94R7TZYxVitO4QbsWmVkH9kFoJoPUyujLpm9obom8hGCnSj6uQk7tlLnVAzR7gQfS03YSRAI9nzFW8z6ZT')"
              }}
            />
            {/* Scrim for sharp white hero typography over bright skyline */}
            <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-black/30 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-background via-background/70 to-transparent" />
          </div>

          <div className="relative z-10 text-center px-4 -mt-12 max-w-3xl">
            <h1 className="text-4xl md:text-5xl font-bold text-white drop-shadow-md mb-3 tracking-tight">
              Discover Your Next Escape
            </h1>
            <p className="text-base sm:text-lg text-white/95 font-medium drop-shadow-sm">
              Reliable flights, seamless bookings, unforgettable journeys.
            </p>
          </div>
        </section>

        {/* ==========================================
           ITINERARY SEARCH WIDGET (Watermelon Card)
           ========================================== */}
        <section className="max-w-[1200px] mx-auto px-6 md:px-10 -mt-32 relative z-20 pb-20">
          <Card className="bg-card border-border rounded-2xl shadow-xl dark:shadow-2xl dark:shadow-black/50">
            <form onSubmit={handleSearchSubmit}>

              {/* Trip Type Tabs */}
              <div className="flex items-center justify-between border-b border-border px-6 sm:px-8 py-4">
                <div className="flex items-center gap-6 sm:gap-8">
                  {[
                    { key: 'ONEWAY', label: 'One Way' },
                    { key: 'ROUND_TRIP', label: 'Round Trip' }
                  ].map((tab) => (
                    <label key={tab.key} className="flex items-center gap-2 cursor-pointer group">
                      <input
                        type="radio"
                        name="trip-type"
                        checked={tripType === tab.key}
                        onChange={() => {
                          setTripType(tab.key);
                          if (tab.key === 'ROUND_TRIP') {
                            if (!returnDate || returnDate < departureDate) {
                              const [y, m, d] = (departureDate || todayStr).split('-').map(Number);
                              const ret = new Date(y, m - 1, d);
                              ret.setDate(ret.getDate() + 3);
                              const rY = ret.getFullYear();
                              const rM = String(ret.getMonth() + 1).padStart(2, '0');
                              const rD = String(ret.getDate()).padStart(2, '0');
                              const nextRet = `${rY}-${rM}-${rD}`;
                              setReturnDate(nextRet <= maxDateStr ? nextRet : maxDateStr);
                            }
                          } else {
                            setReturnDate('');
                          }
                        }}
                        className="w-4 h-4 accent-[#0066FF] dark:accent-[#3B82F6] border-border cursor-pointer"
                      />
                      <span
                        className={`text-[14px] font-semibold transition-colors ${tripType === tab.key
                          ? 'text-[#0066FF] dark:text-[#3B82F6]'
                          : 'text-foreground group-hover:text-[#0066FF] dark:group-hover:text-[#3B82F6]'
                          }`}
                      >
                        {tab.label}
                      </span>
                    </label>
                  ))}
                </div>
                <span className="text-[12px] font-medium text-muted-foreground hidden md:block">
                  Book International and Domestic Flights
                </span>
              </div>

              {/* Search Inputs Grid (5 Columns) */}
              <div className="grid grid-cols-1 md:grid-cols-12 w-full">

                {/* FROM */}
                <div
                  onClick={() => setAirportSelector('origin')}
                  className="md:col-span-3 p-6 border-b md:border-b-0 md:border-r border-border group cursor-pointer hover:bg-secondary/50 transition-colors relative"
                >
                  <span className="text-[12px] font-medium text-muted-foreground block mb-1">
                    From
                  </span>
                  <div className="text-[24px] font-bold text-foreground leading-tight">
                    {airportDirectory[origin]?.city || origin}
                  </div>
                  <div className="text-[12px] text-muted-foreground truncate mt-0.5">
                    {airportDirectory[origin]?.airport || `${origin}, Airport India`}
                  </div>

                  {/* Swap Button */}
                  <button
                    type="button"
                    onClick={handleSwap}
                    className="hidden md:flex absolute -right-5 top-1/2 -translate-y-1/2 z-30 w-10 h-10 bg-card border border-border rounded-full items-center justify-center shadow-md hover:border-[#0066FF] dark:hover:border-[#3B82F6] hover:text-[#0066FF] dark:hover:text-[#3B82F6] text-muted-foreground transition-all active:scale-90 cursor-pointer"
                    title="Swap Departure and Arrival Airports"
                  >
                    <ArrowLeftRight className="w-4 h-4" />
                  </button>
                </div>

                {/* TO */}
                <div
                  onClick={() => setAirportSelector('destination')}
                  className="md:col-span-3 p-6 md:pl-8 border-b md:border-b-0 md:border-r border-border group cursor-pointer hover:bg-secondary/50 transition-colors"
                >
                  <span className="text-[12px] font-medium text-muted-foreground block mb-1">
                    To
                  </span>
                  <div className="text-[24px] font-bold text-foreground leading-tight">
                    {airportDirectory[destination]?.city || destination}
                  </div>
                  <div className="text-[12px] text-muted-foreground truncate mt-0.5">
                    {airportDirectory[destination]?.airport || `${destination}, Airport India`}
                  </div>
                </div>

                {/* DEPARTURE */}
                <div
                  onClick={() => triggerDatePicker(depDateInputRef)}
                  className="md:col-span-2 p-6 border-b md:border-b-0 md:border-r border-border group cursor-pointer hover:bg-secondary/50 transition-colors relative select-none"
                >
                  <input
                    ref={depDateInputRef}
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
                        setSearchMessage({ type: 'error', text: `Departure date cannot be in the past (${val}).` });
                        return;
                      }
                      setSearchMessage(null);
                      setDepartureDate(val);
                      if (returnDate && returnDate < val) {
                        setReturnDate(val);
                      }
                    }}
                    className="absolute inset-0 opacity-0 cursor-pointer w-full h-full z-10 [color-scheme:light] dark:[color-scheme:dark]"
                  />
                  <div className="flex items-center justify-between mb-1 pointer-events-none">
                    <span className="text-[12px] font-medium text-muted-foreground">Departure</span>
                    <ChevronDown className="w-4 h-4 text-[#0066FF] dark:text-[#3B82F6]" />
                  </div>
                  {depDateFormatted && (
                    <div className="pointer-events-none">
                      <div className="flex items-baseline gap-1">
                        <span className="text-[24px] font-bold text-foreground">{depDateFormatted.dayNum}</span>
                        <span className="text-[14px] font-semibold text-foreground">{depDateFormatted.monthYear}</span>
                      </div>
                      <div className="text-[12px] text-muted-foreground">{depDateFormatted.dayName}</div>
                    </div>
                  )}
                </div>

                {/* RETURN (Enabled only for Round Trips) */}
                {tripType === 'ROUND_TRIP' ? (
                  <div
                    onClick={() => triggerDatePicker(retDateInputRef)}
                    className="md:col-span-2 p-6 border-b md:border-b-0 md:border-r border-border group cursor-pointer hover:bg-secondary/50 transition-colors relative select-none"
                  >
                    <input
                      ref={retDateInputRef}
                      type="date"
                      value={returnDate}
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
                          setSearchMessage({
                            type: 'error',
                            text: 'Return date cannot be earlier than departure date.'
                          });
                          return;
                        }
                        setSearchMessage(null);
                        setReturnDate(val);
                      }}
                      className="absolute inset-0 opacity-0 cursor-pointer w-full h-full z-10 [color-scheme:light] dark:[color-scheme:dark]"
                    />
                    <div className="flex items-center justify-between mb-1 pointer-events-none">
                      <span className="text-[12px] font-medium text-muted-foreground">Return</span>
                      <ChevronDown className="w-4 h-4 text-[#0066FF] dark:text-[#3B82F6]" />
                    </div>
                    {retDateFormatted && (
                      <div className="pointer-events-none">
                        <div className="flex items-baseline gap-1">
                          <span className="text-[24px] font-bold text-foreground">{retDateFormatted.dayNum}</span>
                          <span className="text-[14px] font-semibold text-foreground">{retDateFormatted.monthYear}</span>
                        </div>
                        <div className="text-[12px] text-muted-foreground">{retDateFormatted.dayName}</div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div
                    className="md:col-span-2 p-6 border-b md:border-b-0 md:border-r border-border bg-muted/60 dark:bg-slate-800/40 cursor-not-allowed relative select-none"
                    title="Return date is enabled only for Round Trips. Select 'Round Trip' above to enable."
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[12px] font-medium text-muted-foreground">Return</span>
                      <Lock className="w-3.5 h-3.5 text-muted-foreground" />
                    </div>
                    <div className="text-[15px] font-semibold text-muted-foreground leading-snug mt-1">
                      Round Trip Only
                    </div>
                    <div className="text-[11px] text-muted-foreground/80 mt-0.5">
                      Select 'Round Trip' to add
                    </div>
                  </div>
                )}

                {/* TRAVELLERS & CLASS (Monochrome clean icons, zero smiley icons) */}
                <div
                  className="md:col-span-2 p-6 group cursor-pointer hover:bg-secondary/50 transition-colors relative"
                  ref={dropdownRef}
                >
                  <div onClick={() => setIsPaxOpen(!isPaxOpen)}>
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[12px] font-medium text-muted-foreground">Travellers &amp; Class</span>
                      <ChevronDown className="w-4 h-4 text-[#0066FF] dark:text-[#3B82F6]" />
                    </div>

                    <div className="flex items-center gap-2 mb-0.5">
                      <Users className="w-5 h-5 text-[#0066FF] dark:text-[#3B82F6] shrink-0" />
                      <div className="flex items-baseline gap-1.5">
                        <span className="text-[22px] font-bold text-foreground leading-none">{totalTravellers}</span>
                        <span className="text-xs font-semibold text-foreground">
                          {totalTravellers === 1 ? 'Traveller' : 'Travellers'}
                        </span>
                      </div>
                    </div>

                    <div className="text-[11px] text-muted-foreground font-medium truncate">
                      {travellerSubtext} &bull; <span className="text-foreground font-semibold">{cabinLabel}</span>
                    </div>
                  </div>

                  {/* Dropdown Menu Modal */}
                  {isPaxOpen && (
                    <div className="absolute top-[100%] right-0 mt-2 w-80 bg-card shadow-2xl rounded-2xl border border-border z-50 p-5 animate-in fade-in zoom-in-95 duration-150">
                      <div className="space-y-5">
                        {/* Adults */}
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="text-sm font-semibold text-foreground">Adults</div>
                            <div className="text-xs text-muted-foreground">12+ years</div>
                          </div>
                          <div className="flex items-center gap-3">
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              onClick={(e) => {
                                e.stopPropagation();
                                updatePax('adults', -1);
                              }}
                              className="w-8 h-8 rounded-full border-border"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </Button>
                            <span className="font-bold text-foreground w-4 text-center">{paxCounts.adults}</span>
                            <Button
                              type="button"
                              size="icon"
                              onClick={(e) => {
                                e.stopPropagation();
                                updatePax('adults', 1);
                              }}
                              className="w-8 h-8 rounded-full bg-[#0066FF] hover:bg-[#0052CC] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] text-white dark:text-white"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </div>

                        {/* Children */}
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="text-sm font-semibold text-foreground">Children</div>
                            <div className="text-xs text-muted-foreground">2-12 years</div>
                          </div>
                          <div className="flex items-center gap-3">
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              onClick={(e) => {
                                e.stopPropagation();
                                updatePax('children', -1);
                              }}
                              className="w-8 h-8 rounded-full border-border"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </Button>
                            <span className="font-bold text-foreground w-4 text-center">{paxCounts.children}</span>
                            <Button
                              type="button"
                              size="icon"
                              onClick={(e) => {
                                e.stopPropagation();
                                updatePax('children', 1);
                              }}
                              className="w-8 h-8 rounded-full bg-[#0066FF] hover:bg-[#0052CC] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] text-white dark:text-white"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </div>

                        {/* Infants */}
                        <div className="flex items-center justify-between">
                          <div>
                            <div className="text-sm font-semibold text-foreground">Infants</div>
                            <div className="text-xs text-muted-foreground">Below 2 years</div>
                          </div>
                          <div className="flex items-center gap-3">
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              onClick={(e) => {
                                e.stopPropagation();
                                updatePax('infants', -1);
                              }}
                              className="w-8 h-8 rounded-full border-border"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </Button>
                            <span className="font-bold text-foreground w-4 text-center">{paxCounts.infants}</span>
                            <Button
                              type="button"
                              size="icon"
                              onClick={(e) => {
                                e.stopPropagation();
                                updatePax('infants', 1);
                              }}
                              className="w-8 h-8 rounded-full bg-[#0066FF] hover:bg-[#0052CC] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] text-white dark:text-white"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </Button>
                          </div>
                        </div>

                        {/* Cabin Class Selection */}
                        <div className="pt-4 border-t border-border">
                          <span className="text-[11px] font-bold text-muted-foreground block mb-2.5 uppercase tracking-wider">
                            Cabin Class
                          </span>
                          <div className="grid grid-cols-2 gap-2">
                            {[
                              { key: 'ECONOMY', label: 'Economy' },
                              { key: 'PREMIUM_ECONOMY', label: 'Premium Economy' },
                              { key: 'BUSINESS', label: 'Business' },
                              { key: 'FIRST', label: 'First Class' }
                            ].map((c) => (
                              <button
                                key={c.key}
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setCabinClass(c.key);
                                }}
                                className={`text-xs p-2 rounded-lg border transition-colors cursor-pointer ${cabinClass === c.key
                                  ? 'border-[#0066FF] dark:border-[#3B82F6] bg-[#0066FF] dark:bg-[#3B82F6] text-white font-bold'
                                  : 'border-border text-foreground hover:border-[#0066FF] dark:hover:border-[#3B82F6]'
                                  }`}
                              >
                                {c.label}
                              </button>
                            ))}
                          </div>
                        </div>

                        <Button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setIsPaxOpen(false);
                          }}
                          className="w-full bg-[#0066FF] hover:bg-[#0052CC] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] text-white dark:text-white"
                        >
                          Apply
                        </Button>
                      </div>
                    </div>
                  )}
                </div>

              </div>

              {/* Special Fare Chips (MMT / Cleartrip / ixigo Standard) */}
              <div className="px-6 sm:px-8 py-4 border-t border-border bg-secondary/25 dark:bg-slate-900/60 flex flex-col lg:flex-row lg:items-center gap-3">
                <div className="flex items-center gap-1.5 text-xs font-bold text-foreground shrink-0">
                  <Tag className="w-3.5 h-3.5 text-[#0066FF] dark:text-[#3B82F6]" />
                  <span>Select a special fare:</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {SPECIAL_FARES.map((fare) => {
                    const isSelected = specialFare === fare.id;
                    return (
                      <button
                        key={fare.id}
                        type="button"
                        onClick={() => setSpecialFare(fare.id)}
                        className={`px-3 py-1.5 rounded-xl border text-left transition-all cursor-pointer flex flex-col ${isSelected
                          ? 'border-[#0066FF] dark:border-[#3B82F6] bg-[#0066FF]/10 dark:bg-[#3B82F6]/15 ring-1 ring-[#0066FF]/30 dark:ring-[#3B82F6]/30'
                          : 'border-border bg-card hover:bg-secondary/60'
                          }`}
                      >
                        <span
                          className={`text-xs font-bold leading-tight ${isSelected ? 'text-[#0066FF] dark:text-[#60A5FA]' : 'text-foreground'
                            }`}
                        >
                          {fare.label}
                        </span>
                        <span className="text-[10px] text-muted-foreground leading-tight mt-0.5">
                          {fare.note}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Search CTA Area */}
              <div className="p-6 sm:p-8 flex justify-center bg-card border-t border-border rounded-b-2xl">
                <Button
                  type="submit"
                  disabled={searching}
                  className="bg-[#0066FF] hover:bg-[#0052CC] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] text-white dark:text-white px-14 sm:px-20 h-14 rounded-full font-bold text-base sm:text-lg hover:shadow-xl hover:-translate-y-0.5 transition-all group shadow-md tracking-wide"
                >
                  {searching ? (
                    <>
                      <span className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                      <span>SEARCHING...</span>
                    </>
                  ) : (
                    <>
                      <span>SEARCH FLIGHTS</span>
                      <ArrowRight className="w-5 h-5 transition-transform group-hover:translate-x-1.5" />
                    </>
                  )}
                </Button>
              </div>

            </form>
          </Card>

          {/* Search Feedback Notice */}
          {searchMessage && (
            <div
              className={`mt-6 p-4 rounded-xl text-sm flex items-center justify-between border animate-fadeIn ${searchMessage.type === 'success'
                ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-200 border-emerald-200 dark:border-emerald-800'
                : searchMessage.type === 'info'
                  ? 'bg-blue-50 dark:bg-blue-950/60 text-blue-800 dark:text-blue-200 border-blue-200 dark:border-blue-800'
                  : 'bg-red-50 dark:bg-red-950/60 text-red-800 dark:text-red-200 border-red-200 dark:border-red-800'
                }`}
            >
              <span>{searchMessage.text}</span>
              <button
                type="button"
                onClick={() => setSearchMessage(null)}
                className="text-xs font-semibold underline opacity-70 hover:opacity-100 cursor-pointer"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Search Results Display Section */}
          {searchResults && (
            <div ref={resultsRef} className="mt-8 space-y-4 animate-fadeIn">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <h3 className="text-lg font-bold text-foreground">
                  Available Flights ({origin} → {destination})
                </h3>
                <span className="text-xs text-muted-foreground font-mono">
                  {departureDate} &bull; {cabinClass}
                </span>
              </div>

              {searchResults.direct && searchResults.direct.length > 0 && (
                <div className="space-y-3">
                  {searchResults.direct.map((itinerary) => {
                    const seg = itinerary.segments?.[0] || {};
                    return (
                      <Card key={itinerary.id} className="p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                        <div className="flex items-center gap-4">
                          <AirlineLogo code={seg.airline?.code} name={seg.airline?.name} size={40} />
                          <div>
                            <span className="font-bold text-sm text-foreground block">
                              {seg.airline?.name || 'Horizon-X Fleet'}
                            </span>
                            <span className="text-xs font-mono text-muted-foreground">
                              {seg.flightNumber} &bull; {seg.aircraft || 'Airbus A320'}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-6 text-center">
                          <div>
                            <span className="text-base font-bold text-foreground font-mono block">
                              {seg.departureTime
                                ? new Date(seg.departureTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                                : '10:00 AM'}
                            </span>
                            <span className="text-xs font-bold text-muted-foreground font-mono">{origin}</span>
                          </div>

                          <div className="flex flex-col items-center">
                            <span className="text-[11px] text-muted-foreground font-mono">
                              {itinerary.totalDuration
                                ? `${Math.floor(itinerary.totalDuration / 60)}h ${itinerary.totalDuration % 60}m`
                                : '2h 15m'}
                            </span>
                            <div className="w-20 h-0.5 bg-[#0066FF] relative flex items-center justify-center my-1">
                              <span className="w-1.5 h-1.5 rounded-full bg-[#0066FF] absolute -top-0.5 right-0" />
                            </div>
                            <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400 uppercase">
                              Non-Stop
                            </span>
                          </div>

                          <div>
                            <span className="text-base font-bold text-foreground font-mono block">
                              {seg.arrivalTime
                                ? new Date(seg.arrivalTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                                : '12:15 PM'}
                            </span>
                            <span className="text-xs font-bold text-muted-foreground font-mono">{destination}</span>
                          </div>
                        </div>

                        <div className="flex items-center justify-between md:justify-end gap-5 pt-3 md:pt-0 border-t md:border-t-0 border-border">
                          <div className="text-right">
                            <span className="text-xs text-muted-foreground block">Total Fare</span>
                            <span className="text-xl font-black font-mono text-[#0066FF] dark:text-[#3B82F6]">
                              {formatPrice(itinerary.pricing?.totalFare || 4850)}
                            </span>
                          </div>

                          <Button
                            type="button"
                            onClick={() => navigate('/bookings')}
                            className="bg-[#0066FF] hover:bg-[#0052CC] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] text-white dark:text-white text-xs uppercase tracking-wider"
                          >
                            Book Flight
                          </Button>
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* ==========================================
             OFFERS & SANDBOX PROMO CODES (ixigo / MMT Style)
             ========================================== */}
          <div id="offers" className="mt-16 scroll-mt-24">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
              <div>
                <h1 className="text-2xl sm:text-3xl font-bold text-foreground tracking-tight">
                  Exclusive Offers &amp; Promo Codes
                </h1>
              </div>

              <Tabs value={offerFilter} onValueChange={setOfferFilter} className="w-auto">
                <TabsList className="flex flex-wrap bg-secondary border border-border">
                  <TabsTrigger value="ALL">All Offers</TabsTrigger>
                  <TabsTrigger value="FIRST_BOOKING">First Booking</TabsTrigger>
                  <TabsTrigger value="INSTANT">Instant Discount</TabsTrigger>
                  <TabsTrigger value="BANK_WALLET">Bank &amp; Wallet</TabsTrigger>
                </TabsList>
              </Tabs>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
              {filteredOffers.map((offer) => {
                const isCopied = copiedCode === offer.code;
                return (
                  <Card
                    key={offer.id}
                    className="border-border bg-card hover:shadow-md transition-all flex flex-col justify-between"
                  >
                    <CardContent className="p-5 flex-1 flex flex-col justify-between gap-4">
                      <div>
                        <div className="flex items-center justify-between gap-2 mb-3">
                          <Badge variant="default" className="text-[10px] uppercase tracking-wide">
                            {offer.categoryLabel}
                          </Badge>
                          <span className="text-[11px] font-extrabold text-emerald-600 dark:text-emerald-400">
                            {offer.badgeText}
                          </span>
                        </div>
                        <h3 className="text-sm font-bold text-foreground mb-1.5 leading-snug">
                          {offer.title}
                        </h3>
                        <p className="text-xs text-muted-foreground leading-relaxed">
                          {offer.description}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-border flex items-center justify-between gap-2">
                        <code className="px-2.5 py-1 rounded-lg border border-dashed border-[#0066FF]/40 dark:border-[#3B82F6]/40 bg-[#0066FF]/5 dark:bg-[#3B82F6]/10 text-[#0066FF] dark:text-[#60A5FA] text-xs font-extrabold tracking-wider">
                          {offer.code}
                        </code>
                        <Button
                          type="button"
                          size="sm"
                          variant={isCopied ? 'success' : 'outline'}
                          onClick={() => handleCopyPromo(offer.code)}
                          className="h-8 px-2.5 text-[11px]"
                        >
                          {isCopied ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              <span>Copied</span>
                            </>
                          ) : (
                            <>
                              <Copy className="w-3.5 h-3.5" />
                              <span>Copy</span>
                            </>
                          )}
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </div>

          {/* ==========================================
             FEATURE CARDS (Theme-Parity Watermelon Cards)
             ========================================== */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-12">
            <Card className="p-7 border-border bg-card hover:shadow-md transition-all">
              <div className="w-11 h-11 rounded-xl bg-[#0066FF]/10 dark:bg-[#3B82F6]/15 flex items-center justify-center mb-5 text-[#0066FF] dark:text-[#3B82F6]">
                <ShieldCheck className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-foreground mb-2">
                Flexible Booking
              </h3>
              <p className="text-muted-foreground text-sm leading-relaxed">
                Change your travel dates without stress with flexible rebooking options and transparent cancellation policies.
              </p>
            </Card>

            <Card className="p-7 border-border bg-card hover:shadow-md transition-all">
              <div className="w-11 h-11 rounded-xl bg-[#0066FF]/10 dark:bg-[#3B82F6]/15 flex items-center justify-center mb-5 text-[#0066FF] dark:text-[#3B82F6]">
                <BadgePercent className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-foreground mb-2">
                Lowest Price Guarantee
              </h3>
              <p className="text-muted-foreground text-sm leading-relaxed">
                Zero hidden convenience surprises with instant sandbox promo codes and refundable Passenger Wallet credits.
              </p>
            </Card>

            <Card className="p-7 border-border bg-card hover:shadow-md transition-all">
              <div className="w-11 h-11 rounded-xl bg-[#0066FF]/10 dark:bg-[#3B82F6]/15 flex items-center justify-center mb-5 text-[#0066FF] dark:text-[#3B82F6]">
                <Headphones className="w-5 h-5" />
              </div>
              <h3 className="text-lg font-bold text-foreground mb-2">
                24/7 Concierge
              </h3>
              <p className="text-muted-foreground text-sm leading-relaxed">
                Our support desk is available around the clock to assist with PNR check-ins, boarding passes, and itinerary updates.
              </p>
            </Card>
          </div>

        </section>

        {/* ==========================================
           SCENIC DESTINATION CALL-TO-ACTION
           ========================================== */}
        <section id="deals" className="bg-[#F2F8FF] dark:bg-slate-900/60 py-20 transition-colors border-t border-border scroll-mt-16">
          <div className="max-w-[1200px] mx-auto px-6 md:px-10 grid grid-cols-1 lg:grid-cols-2 items-center gap-14">

            {/* Promo Copy (Unified INR ₹) */}
            <div>
              <span className="text-[#0066FF] dark:text-[#3B82F6] text-xs font-bold uppercase tracking-[0.2em] block mb-3">
                Limited Deals
              </span>
              <h2 className="text-3xl md:text-[42px] font-bold text-foreground mb-5 leading-tight">
                Summer Escapes starting from {formatPrice(4999)}
              </h2>
              <p className="text-muted-foreground text-base sm:text-lg mb-8 leading-relaxed">
                Experience the turquoise waters of the Maldives or the vibrant skyline of Tokyo. Book by the end of the month to unlock exclusive Horizon-X member fares.
              </p>
              <div className="flex flex-wrap gap-3">
                <Button
                  type="button"
                  onClick={() => window.scrollTo({ top: 340, behavior: 'smooth' })}
                  className="bg-[#0066FF] hover:bg-[#0052CC] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] text-white dark:text-white px-7 h-11"
                >
                  Explore Destinations
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    const el = document.getElementById('offers');
                    if (el) el.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="px-7 h-11 border-border"
                >
                  View All Deals
                </Button>
              </div>
            </div>

            {/* Visual Mosaic Image Grid (Clean Real Photography) */}
            <div className="grid grid-cols-2 gap-4 h-[460px]">

              {/* Left Tall Card: Maldives */}
              <div className="relative rounded-2xl overflow-hidden shadow-lg h-full bg-gradient-to-br from-sky-600 to-teal-700 transition-transform hover:-rotate-1">
                <div
                  className="w-full h-full bg-cover bg-center"
                  style={{
                    backgroundImage:
                      "url('https://lh3.googleusercontent.com/aida-public/AB6AXuBlCcD0kN9xSx7mgvqFHDAOcXICZqsGGiy8GQ3QaLhxq39_-CMWUHWvh3TfAkICydVduUgx_BZitc_pko2seQek1ra79dQho_PYxnPZZdssvZxzYF3qbYkL6jUsGnqQzeHkW64m4-oU05VIAUZEnERxNtrGl_Gr48BBeLZrUxLzTjAFo2yi_lTi0BSNfImujkRk5l1d3zo3e_5wYVEfdmn0XKYUwnn6S9cj8snh9RNtr49-J_fHP6zh')"
                  }}
                />
                <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/70 to-transparent">
                  <span className="text-xs font-bold text-white">Maldives Islands</span>
                </div>
              </div>

              {/* Right Stacked Column */}
              <div className="grid grid-rows-2 gap-4 h-full">
                {/* Top-right: Clean Tokyo Skyline Photo (Replaced AI UI collage) */}
                <div className="relative rounded-2xl overflow-hidden shadow-lg bg-gradient-to-br from-slate-700 to-indigo-900 transition-transform hover:rotate-1">
                  <div
                    className="w-full h-full bg-cover bg-center"
                    style={{
                      backgroundImage:
                        "url('https://images.unsplash.com/photo-1540959733332-eab4deabeeaf?auto=format&fit=crop&w=900&q=80')"
                    }}
                  />
                  <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/70 to-transparent">
                    <span className="text-xs font-bold text-white">Tokyo Skyline</span>
                  </div>
                </div>

                {/* Bottom-right: Premium Cabin */}
                <div className="relative rounded-2xl overflow-hidden shadow-lg bg-gradient-to-br from-slate-800 to-slate-950 transition-transform hover:scale-102">
                  <div
                    className="w-full h-full bg-cover bg-center"
                    style={{
                      backgroundImage:
                        "url('https://lh3.googleusercontent.com/aida-public/AB6AXuDkmY3kXMP1Br-tSioCh_Sg2_TXSnXfurxL3faTgBmpxTSQCJWpd7EUSDcnvg8PNqBQA9oDMiHnuy1T1ljaPI7TGWwJp1Uj94BcpWMemppKYB1bqondHj5jn2qxCf6n-6V0ovUk2eec0gfgBwtMfrtaBrvX7hHnNEBOxDg8SteCrNqWCMaMPcOFfIX54qeQXJTo8LVGhk83D53sOu8yoegjGUba_p0QXS_TenOLicPCsHY7_V_NXkvY')"
                    }}
                  />
                  <div className="absolute inset-x-0 bottom-0 p-3 bg-gradient-to-t from-black/70 to-transparent">
                    <span className="text-xs font-bold text-white">Business Class</span>
                  </div>
                </div>
              </div>

            </div>

          </div>
        </section>

      </main>

      {/* ==========================================
         FOOTER IMPLEMENTATION (Unified Horizon-X & INR ₹)
         ========================================== */}
      <footer id="support" className="bg-card border-t border-border transition-colors scroll-mt-16">
        <div className="max-w-[1200px] mx-auto px-6 md:px-10 py-12">

          <div className="flex flex-col md:flex-row justify-between items-center gap-8 mb-10">
            <div className="text-xl font-bold text-[#0066FF] dark:text-[#3B82F6] flex items-center gap-2">
              <PlaneTakeoff className="w-5 h-5" />
              <span>Horizon-X</span>
            </div>

            <div className="flex flex-wrap justify-center gap-8">
              <a className="text-muted-foreground text-[13px] hover:text-[#0066FF] dark:hover:text-[#3B82F6] transition-colors" href="#offers" onClick={(e) => handleSectionNavClick(e, 'offers')}>Offers</a>
              <Link className="text-muted-foreground text-[13px] hover:text-[#0066FF] dark:hover:text-[#3B82F6] transition-colors" to="/bookings">My Bookings</Link>
              <a className="text-muted-foreground text-[13px] hover:text-[#0066FF] dark:hover:text-[#3B82F6] transition-colors" href="#deals" onClick={(e) => handleSectionNavClick(e, 'deals')}>Deals</a>
              <Link className="text-muted-foreground text-[13px] hover:text-[#0066FF] dark:hover:text-[#3B82F6] transition-colors" to="/signin">Sign In</Link>
            </div>
          </div>

          <div className="flex flex-col md:flex-row justify-between items-center pt-8 border-t border-border gap-4">
            <p className="text-muted-foreground text-sm">
              © 2026 Horizon-X. All rights reserved.
            </p>
            <div className="flex items-center gap-3 text-muted-foreground">
              <span className="inline-flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-lg border border-border bg-secondary/50 text-foreground">
                <Globe className="w-3.5 h-3.5" />
                <span>EN</span>
              </span>
              <button
                type="button"
                onClick={() => setCurrency((prev) => (prev === 'INR' ? 'USD' : 'INR'))}
                title="Switch display currency"
                className="inline-flex items-center gap-1 text-xs font-bold px-2.5 py-1 rounded-lg border border-border bg-secondary/50 hover:bg-secondary text-foreground transition-colors cursor-pointer"
              >
                <span>{currency === 'INR' ? '₹ INR' : '$ USD'}</span>
              </button>
            </div>
          </div>

        </div>
      </footer>

      {/* ==========================================
         AIRPORT SELECTION MODAL (Watermelon Dialog)
         ========================================== */}
      <Dialog
        open={Boolean(airportSelector)}
        onOpenChange={(open) => {
          if (!open) {
            setAirportSelector(null);
            setAirportFilter('');
          }
        }}
      >
        <DialogContent className="max-w-lg border-border bg-card text-card-foreground">
          <DialogClose
            onClick={() => {
              setAirportSelector(null);
              setAirportFilter('');
            }}
          />
          <DialogHeader>
            <DialogTitle>
              Select {airportSelector === 'origin' ? 'Departure' : 'Arrival'} Airport
            </DialogTitle>
            <DialogDescription>
              Operational airports across India
            </DialogDescription>
          </DialogHeader>

          <div className="relative my-3 flex items-center">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3.5 pointer-events-none" />
            <Input
              type="text"
              placeholder="Search city, airport code, or state (e.g. Delhi, DEL, Bengaluru)..."
              value={airportFilter}
              onChange={(e) => setAirportFilter(e.target.value)}
              autoFocus
              className="pl-10 border-border"
            />
          </div>

          {airportsError && (
            <div className="mb-2 flex items-center justify-between gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
              <span>{airportsError}</span>
              <button
                type="button"
                onClick={fetchAirports}
                disabled={airportsLoading}
                className="font-bold text-[#0066FF] dark:text-[#3B82F6] hover:underline shrink-0 cursor-pointer disabled:opacity-50"
              >
                Retry
              </button>
            </div>
          )}

          <div className="max-h-80 overflow-y-auto divide-y divide-border pr-1">
            {airportsLoading && filteredAirports.length === 0 ? (
              <div className="text-center py-8 text-sm text-muted-foreground flex flex-col items-center gap-2">
                <span className="inline-block w-5 h-5 border-2 border-[#0066FF] dark:border-[#3B82F6] border-t-transparent rounded-full animate-spin" />
                <span>Loading operational airports...</span>
              </div>
            ) : filteredAirports.length === 0 ? (
              <div className="text-center py-8 text-sm text-muted-foreground">
                No operational airports matching &quot;{airportFilter}&quot;
              </div>
            ) : (
              filteredAirports.map((airport) => (
                <div
                  key={airport.airportCode}
                  onClick={() => {
                    if (airportSelector === 'origin') setOrigin(airport.airportCode);
                    else setDestination(airport.airportCode);
                    setAirportSelector(null);
                    setAirportFilter('');
                  }}
                  className="py-2.5 px-3 hover:bg-secondary/70 rounded-lg cursor-pointer flex items-center justify-between transition-colors group"
                >
                  <div>
                    <div className="font-semibold text-sm text-foreground group-hover:text-[#0066FF] dark:group-hover:text-[#3B82F6] transition-colors">
                      {airport.cityName}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {airport.airportCode} &bull; {airport.stateOrUt || 'India'}
                    </div>
                  </div>
                  <Badge variant="default" className="font-mono text-xs">
                    {airport.airportCode}
                  </Badge>
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>

    </div>
  );
}
