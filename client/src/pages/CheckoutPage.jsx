import React, { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useSearchParams, Link } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import {
  setContactInfo,
  updatePassenger,
  addPassenger,
  removePassenger,
  toggleAddon,
  setPromoInput,
  applyPromoCode,
  removePromoCode,
  setReviewModalOpen,
  setSeatMapModalOpen,
  setSeatMapActivePaxIndex,
  assignSeatToPassenger,
  autoAssignSeatToPassenger,
  autoAssignAllSeats,
  clearPassengerSeat,
  setAdminFeeConfig,
  setCheckoutLoading,
  setCheckoutError,
  setBookingResult,
  setPaymentUrls,
  setPaymentSuccess,
  setPaymentDeclined,
  setSuccessModalOpen,
  setDeclinedModalOpen,
  closePaymentModals,
  resetPaymentState,
  resetBooking
} from '../store/bookingSlice';
import ThemeToggle from '../components/ThemeToggle';
import UserProfileMenuButton from '../components/UserProfileMenuButton';
import AirlineLogo from '../components/AirlineLogo';
import ConfirmedBookingModal from '../components/ConfirmedBookingModal';
import DeclinedPaymentModal from '../components/DeclinedPaymentModal';
import { Button, Badge } from '../components/ui';
import CountryCodeSelect from '../components/CountryCodeSelect';
import NationalitySelect from '../components/NationalitySelect';
import { COUNTRY_CODES as ALL_COUNTRY_CODES } from '../data/countryCodes';
import { USER_ENDPOINTS } from '../services/api';
import {
  ArrowRight,
  Plane,
  PlaneTakeoff,
  ShieldCheck,
  Check,
  CheckCircle2,
  User,
  Users,
  Mail,
  Wallet,
  Armchair,
  Briefcase,
  X,
  AlertCircle,
  AlertTriangle,
  Lock,
  LogOut,
  Shuffle,
  ClipboardCheck,
  Info,
} from 'lucide-react';

const formatInr = (value) => {
  const num = Number(value) || 0;
  return `₹${Math.round(num).toLocaleString('en-IN')}`;
};

const formatFullName = (firstName, lastName) => {
  return [firstName, lastName]
    .map((part) => String(part || '').trim())
    .filter(Boolean)
    .join(' ');
};

const OTP_COOLDOWN_SECONDS = 60;
const OTP_MAX_RESENDS = 2;

const OtpDigitRow = ({
  label,
  sublabel,
  labelPrefix,
  value,
  onChange,
  refsArray,
  onComplete,
  hasError,
  onEnterSubmit
}) => {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 mb-2">
        <label className="block text-xs font-semibold text-foreground">
          {label} <span className="text-red-500">*</span>
        </label>
        {sublabel && (
          <span className="text-[11px] text-muted-foreground truncate max-w-[170px]">{sublabel}</span>
        )}
      </div>
      <div className="flex items-center justify-center gap-3">
        {[0, 1, 2, 3].map((slotIdx) => {
          const rawChar = value[slotIdx] || '';
          const digitVal = rawChar === ' ' ? '' : rawChar;
          return (
            <input
              key={slotIdx}
              ref={(el) => { refsArray.current[slotIdx] = el; }}
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={1}
              aria-label={`${labelPrefix} OTP digit ${slotIdx + 1}`}
              value={digitVal}
              onChange={(e) => {
                const char = e.target.value.replace(/\D/g, '').slice(-1);
                const digits = [0, 1, 2, 3].map((i) => {
                  const ch = value[i] || '';
                  return /\d/.test(ch) ? ch : ' ';
                });
                digits[slotIdx] = char || ' ';
                const nextVal = digits.join('');
                onChange(/\d/.test(nextVal) ? nextVal : '');
                if (char) {
                  if (slotIdx < 3) {
                    refsArray.current[slotIdx + 1]?.focus();
                  } else if (onComplete) {
                    onComplete();
                  }
                }
              }}
              onKeyDown={(e) => {
                if (e.key === 'Backspace') {
                  e.preventDefault();
                  const digits = [0, 1, 2, 3].map((i) => {
                    const ch = value[i] || '';
                    return /\d/.test(ch) ? ch : ' ';
                  });
                  if (/\d/.test(digits[slotIdx])) {
                    digits[slotIdx] = ' ';
                    const nextVal = digits.join('');
                    onChange(/\d/.test(nextVal) ? nextVal : '');
                  } else if (slotIdx > 0) {
                    digits[slotIdx - 1] = ' ';
                    const nextVal = digits.join('');
                    onChange(/\d/.test(nextVal) ? nextVal : '');
                    refsArray.current[slotIdx - 1]?.focus();
                  }
                } else if (e.key === 'Enter' && onEnterSubmit) {
                  onEnterSubmit();
                }
              }}
              onPaste={(e) => {
                e.preventDefault();
                const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 4);
                if (!pasted) return;
                onChange(pasted);
                if (pasted.length === 4 && onComplete) {
                  onComplete();
                } else {
                  const focusTarget = Math.min(pasted.length - 1, 3);
                  refsArray.current[Math.max(0, focusTarget)]?.focus();
                }
              }}
              className={`w-12 h-11 text-center text-lg font-bold rounded-xl border bg-background text-foreground transition-all focus:outline-hidden ${hasError
                  ? 'border-red-500 ring-1 ring-red-500'
                  : digitVal
                    ? 'border-[#0066FF] dark:border-[#3B82F6] ring-1 ring-[#0066FF]/20'
                    : 'border-border focus:border-[#0066FF] dark:focus:border-[#3B82F6] focus:ring-2 focus:ring-[#0066FF]/25'
                }`}
            />
          );
        })}
      </div>
    </div>
  );
};

const MEAL_OPTIONS = [
  'Standard Non-Veg',
  'Vegetarian Hindu Meal',
  'Asian Vegetarian',
  'Vegan Meal',
  'Gluten-Free Meal',
  'Diabetic Meal'
];

// Pre-occupied seats configuration for realistic simulation
const OCCUPIED_SEATS = new Set([
  '1A', '1F', '2B', '3C', '3D', '4A', '5B', '6F',
  '7C', '8D', '10A', '10B', '11C', '12F', '14A',
  '15B', '16E', '17C', '18A', '19D', '20F', '22B'
]);

export default function CheckoutPage() {
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const [searchParams, setSearchParams] = useSearchParams();

  const isCancelledFromStripe = searchParams.get('cancelled') === 'true';

  // Redux state
  const bookingState = useSelector((state) => state.booking);
  const {
    selectedFlight,
    tripType,
    cabinClass,
    origin,
    destination,
    departureDate,
    contactInfo,
    passengers,
    addons,
    feeConfig,
    promo,
    pricing,
    ui
  } = bookingState;

  // Validation errors state
  const [errors, setErrors] = useState({});

  // Toast notification state (for declined payment & alerts)
  const [toast, setToast] = useState(null);

  // Seat Selection Prompt Modal (only shown if user hasn't selected seats)
  const [isSeatPromptOpen, setIsSeatPromptOpen] = useState(false);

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

  // Global Passenger Wallet Redemption State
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
  const [isWalletRedeemed, setIsWalletRedeemed] = useState(false);
  // Persists through redirect so button stays on "Connecting to Stripe..."
  const [isConnectingStripe, setIsConnectingStripe] = useState(false);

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
            } catch (_) { }
          }
        }
      } catch (err) {
        console.error('Failed to load wallet in Checkout:', err);
      }
    };

    if (user) {
      fetchWallet();
    } else {
      setWalletBalance(null);
      setIsWalletRedeemed(false);
    }
  }, [user]);

  // Logout confirmation guard state
  const [isLogoutModalOpen, setIsLogoutModalOpen] = useState(false);

  const handleConfirmLogout = () => {
    // Dispatch full Redux store reset
    dispatch(resetBooking());

    // Wipe cached user, booking, and checkout states from storage
    localStorage.removeItem('hx_user_token');
    localStorage.removeItem('hx_user_profile');
    sessionStorage.removeItem('hx_user_token');
    sessionStorage.removeItem('hx_user_profile');
    sessionStorage.removeItem('hx_journey_details');
    sessionStorage.removeItem('hx_stripe_pending');
    dispatch(resetBooking());
    setUser(null);
    setIsLogoutModalOpen(false);

    // Save transient toast message and redirect with replace: true
    sessionStorage.setItem('hx_toast_message', 'Logged out successfully');
    navigate('/', { replace: true, state: { toastMessage: 'Logged out successfully' } });
  };

  // Guest Onboarding Dialog State (Cleartrip model: Email + Phone -> 4-digit OTP -> Onboard complete -> Payment)
  const [isGuestAuthModalOpen, setIsGuestAuthModalOpen] = useState(false);
  const [contactCountryIso, setContactCountryIso] = useState(() => {
    const match = ALL_COUNTRY_CODES.find((c) => c.code === contactInfo?.countryCode);
    return match ? match.iso : 'in';
  });
  const [guestAuthStep, setGuestAuthStep] = useState('prompt'); // 'prompt' | 'otp' | 'success'
  const [guestEmail, setGuestEmail] = useState('');
  const [guestCountryIso, setGuestCountryIso] = useState('in');
  const [guestCountryCode, setGuestCountryCode] = useState('+91');
  const [guestPhone, setGuestPhone] = useState('');
  const [guestPhoneOtp, setGuestPhoneOtp] = useState('');
  const [guestEmailOtp, setGuestEmailOtp] = useState('');
  const [guestAuthLoading, setGuestAuthLoading] = useState(false);
  const [guestAuthError, setGuestAuthError] = useState('');
  const [guestAuthSuccessMsg, setGuestAuthSuccessMsg] = useState('');
  const [otpResendTimer, setOtpResendTimer] = useState(0);
  const [otpResendCount, setOtpResendCount] = useState(0);
  const phoneOtpInputRefs = useRef([]);
  const emailOtpInputRefs = useRef([]);

  useEffect(() => {
    if (otpResendTimer <= 0) return undefined;
    const interval = setInterval(() => {
      setOtpResendTimer((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(interval);
  }, [otpResendTimer]);

  // Fetch admin fee configuration on mount
  useEffect(() => {
    const fetchFeeConfig = async () => {
      try {
        const res = await fetch(USER_ENDPOINTS.FEE_CONFIG);
        const data = await res.json();
        if (data.success && data.data) {
          dispatch(setAdminFeeConfig({
            platformFee: Number(data.data.platformFee),
            cancellationFee: Number(data.data.cancellationFee),
            currency: data.data.currency || 'INR'
          }));
        }
      } catch (err) {
        console.warn('Could not fetch remote fee config, using default admin fee cap:', err);
      }
    };
    fetchFeeConfig();
  }, [dispatch]);

  // Ensure user is redirected if no flight exists
  useEffect(() => {
    if (!selectedFlight) {
      try {
        const stored = sessionStorage.getItem('hx_journey_details');
        if (!stored) {
          navigate('/flights');
        }
      } catch {
        navigate('/flights');
      }
    }
  }, [selectedFlight, navigate]);

  // Synchronize Stripe Payment status and URLs into Redux
  useEffect(() => {
    const isSuccess = searchParams.get('success') === 'true';
    const pnrParam = searchParams.get('pnr');
    const sessionIdParam = searchParams.get('session_id');

    const hadStripePending = sessionStorage.getItem('hx_stripe_pending') === 'true';
    const hadCancelledNotice = sessionStorage.getItem('hx_stripe_cancelled_notice') === 'true';
    const savedHistLenRaw = sessionStorage.getItem('hx_stripe_hist_len');
    const savedHistLen = savedHistLenRaw ? Number(savedHistLenRaw) : null;

    if (isSuccess) {
      sessionStorage.removeItem('hx_stripe_pending');
      sessionStorage.removeItem('hx_stripe_hist_len');
      sessionStorage.removeItem('hx_stripe_cancelled_notice');
      if (searchParams.has('success')) {
        const cleanParams = new URLSearchParams(searchParams);
        cleanParams.delete('success');
        const cleanQuery = cleanParams.toString();
        const cleanUrl = window.location.pathname + (cleanQuery ? `?${cleanQuery}` : '');
        window.history.replaceState({}, '', cleanUrl);
      }
      dispatch(setPaymentSuccess({
        successUrl: window.location.href,
        pnr: pnrParam,
        sessionId: sessionIdParam
      }));
      return;
    }

    const isDeclined = searchParams.get('declined') === 'true';
    const isCancelled = searchParams.get('cancelled') === 'true';

    // When returning via Stripe's Cancel/Back button (?cancelled=true), Stripe sits behind this entry in history.
    // Jump back to the original Checkout history entry (history.go(-delta)) so Back from Checkout goes straight to Itinerary.
    if (isCancelled && savedHistLen) {
      const delta = window.history.length - savedHistLen;
      sessionStorage.removeItem('hx_stripe_hist_len');
      sessionStorage.removeItem('hx_stripe_pending');
      if (delta >= 1 && delta <= 4) {
        sessionStorage.setItem('hx_stripe_cancelled_notice', 'true');
        window.history.go(-delta);
        return;
      }
    }

    if (hadStripePending) {
      sessionStorage.removeItem('hx_stripe_pending');
      sessionStorage.removeItem('hx_stripe_hist_len');
    }
    if (hadCancelledNotice) {
      sessionStorage.removeItem('hx_stripe_cancelled_notice');
    }

    if (isDeclined || isCancelled || hadStripePending || hadCancelledNotice) {
      setIsConnectingStripe(false);
      if (isDeclined || isCancelled) {
        const cleanParams = new URLSearchParams(searchParams);
        cleanParams.delete('cancelled');
        cleanParams.delete('declined');
        setSearchParams(cleanParams, { replace: true });
      }

      const errorMsg = (isCancelled || hadStripePending || hadCancelledNotice)
        ? 'Payment was cancelled or interrupted. Your payment method was not charged.'
        : 'Payment declined. Your card or payment method was not charged.';

      dispatch(setPaymentDeclined({
        errorMessage: errorMsg
      }));
    }
  }, [searchParams, setSearchParams, dispatch]);

  // Handle browser back-forward cache (BFCache) restore on Checkout (from Stripe Back or history.go(-delta))
  useEffect(() => {
    const handleBfCacheRestore = () => {
      const pending = sessionStorage.getItem('hx_stripe_pending') === 'true';
      const cancelledNotice = sessionStorage.getItem('hx_stripe_cancelled_notice') === 'true';
      if (pending || cancelledNotice) {
        sessionStorage.removeItem('hx_stripe_pending');
        sessionStorage.removeItem('hx_stripe_hist_len');
        sessionStorage.removeItem('hx_stripe_cancelled_notice');
        setIsConnectingStripe(false);
        dispatch(setPaymentDeclined({
          errorMessage: 'Payment was cancelled or interrupted. Your payment method was not charged.'
        }));
      }
    };
    window.onpageshow = handleBfCacheRestore;
    return () => {
      window.onpageshow = null;
    };
  }, [dispatch]);

  const [isBackgroundError] = useState(false);

  // Synchronize declined state into toast only when inline alert is requested
  // Note: Toast is not triggered for modal flows (handled exclusively by DeclinedPaymentModal)
  useEffect(() => {
    // Only display inline toast if an unexpected background decline occurs without opening modal
    const isModalActive = ui.isDeclinedModalOpen || ui.isReviewModalOpen || ui.isSuccessModalOpen;
    if (bookingState.payment?.status === 'DECLINED' && !isModalActive && isBackgroundError) {
      setToast({
        type: 'error',
        message: bookingState.payment?.errorMessage || 'Payment declined. Your card or payment method was not charged.'
      });
    }
  }, [ui.isDeclinedModalOpen, ui.isReviewModalOpen, ui.isSuccessModalOpen, bookingState.payment?.status, bookingState.payment?.errorMessage, isBackgroundError]);

  // Auto-dismiss toast after 5 seconds
  useEffect(() => {
    if (toast) {
      const timer = setTimeout(() => setToast(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [toast]);

  // Derived Flight Details
  const firstSegment = selectedFlight?.segments?.[0] || {};
  const lastSegment = selectedFlight?.segments?.[selectedFlight.segments?.length - 1] || firstSegment;
  const flightNumber = firstSegment.flightNumber || selectedFlight?.flightNumber || selectedFlight?.id || 'HX-402';
  const airlineName = firstSegment.airline?.name || 'Horizon-X Wings';
  const airlineCode = firstSegment.airline?.code || 'IX';
  const aircraft = firstSegment.aircraft || 'Airbus A321neo';

  // Format Time display in UTC for exact aviation schedule alignment (Bug 3 Fix)
  const formatTime = (isoString) => {
    if (!isoString) return '--:--';
    try {
      const d = new Date(isoString);
      if (isNaN(d.getTime())) return '--:--';
      const h = String(d.getUTCHours()).padStart(2, '0');
      const m = String(d.getUTCMinutes()).padStart(2, '0');
      return `${h}:${m}`;
    } catch {
      return '--:--';
    }
  };

  const formatDate = (isoString) => {
    if (!isoString) return 'Mon, Oct 12, 2026';
    try {
      const d = new Date(isoString);
      return d.toLocaleDateString('en-IN', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
    } catch {
      return 'Mon, Oct 12, 2026';
    }
  };

  const formatDuration = (mins) => {
    if (!mins) return '2h 45m';
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${h}h ${m}m`;
  };

  const depTime = formatTime(selectedFlight?.departureTime || firstSegment.departureTime);
  const arrTime = formatTime(selectedFlight?.arrivalTime || lastSegment.arrivalTime);
  const travelDateFormatted = formatDate(selectedFlight?.departureTime || departureDate);
  const durationFormatted = formatDuration(selectedFlight?.totalDuration || 165);

  const originCode = firstSegment.origin || origin || 'DEL';
  const destCode = lastSegment.destination || destination || 'BLR';

  // Email & Phone format validation
  const isEmailValid = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email?.trim());
  const isPhoneValid = (phone) => /^[0-9]{8,15}$/.test(phone?.trim().replace(/[\s-]/g, ''));

  // Validate passenger & contact forms
  const validateForm = () => {
    const newErrors = {};

    // Validate Contact Info
    if (!contactInfo.email || !isEmailValid(contactInfo.email)) {
      newErrors.email = 'Please enter a valid email address.';
    }
    if (!contactInfo.phone || !isPhoneValid(contactInfo.phone)) {
      newErrors.phone = 'Please enter a valid mobile number (8-15 digits).';
    }

    // Validate Passengers
    passengers.forEach((p, idx) => {
      if (!p.firstName || p.firstName.trim().length < 2) {
        newErrors[`pax_${idx}_firstName`] = 'First name is required (min 2 chars).';
      }
      if (!p.gender) {
        newErrors[`pax_${idx}_gender`] = 'Please select passenger gender.';
      }
      const ageNum = Number(p.age);
      if (!p.age || isNaN(ageNum) || ageNum < 1 || ageNum > 115) {
        newErrors[`pax_${idx}_age`] = 'Please enter a valid age (1-115).';
      }
    });

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // Handler for closing Guest Auth Modal cleanly
  const handleCloseGuestModal = () => {
    setIsGuestAuthModalOpen(false);
    setGuestAuthStep('prompt');
    setGuestAuthError('');
    setGuestPhoneOtp('');
    setGuestEmailOtp('');
  };

  const openGuestOnboardingModal = (initialEmail, initialPhone) => {
    setGuestEmail(initialEmail ?? contactInfo.email ?? '');
    setGuestPhone(initialPhone ?? contactInfo.phone ?? '');
    setGuestCountryIso(contactCountryIso || 'in');
    setGuestCountryCode(contactInfo.countryCode || '+91');
    setGuestAuthStep('prompt');
    setGuestAuthError('');
    setGuestPhoneOtp('');
    setGuestEmailOtp('');
    setIsGuestAuthModalOpen(true);
  };

  // Handler for "Proceed to Payment"
  const handleProceedToPayment = () => {
    if (!validateForm()) {
      const firstErrorEl = document.querySelector('.border-red-500, .text-red-500');
      if (firstErrorEl) {
        firstErrorEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      return;
    }

    // Check if user is authenticated (TC-AUTH-01)
    const userToken = localStorage.getItem('hx_user_token') || sessionStorage.getItem('hx_user_token');
    if (!userToken) {
      openGuestOnboardingModal(contactInfo.email || passengers[0]?.email || '', contactInfo.phone || '');
      return;
    }

    // Check if any passenger has unassigned seat (manual seat or auto-assign counts as assigned)
    const unassignedPax = passengers.some(p => !p.isAutoAssigned && p.seatNo !== 'AUTO' && (!p.seatNo || p.seatNo === null));
    if (unassignedPax) {
      // Open Seat Selection Choice Dialog (OTA style)
      setIsSeatPromptOpen(true);
      return;
    }

    dispatch(setReviewModalOpen(true));
  };

  // Guest Onboarding Handlers (Dual Phone + Email 4-digit OTPs with 2-resend smart rate limit & 60s wait)
  const handleGuestSendOtp = async (isResend = false) => {
    const cleanEmail = String(guestEmail || '').trim();
    const cleanPhone = String(guestPhone || '').trim().replace(/\D/g, '');
    if (!cleanEmail || !cleanPhone) {
      setGuestAuthError('Please enter both your email address and mobile number.');
      return;
    }
    if (!cleanEmail.includes('@')) {
      setGuestAuthError('Please enter a valid email address.');
      return;
    }
    const minDigits = guestCountryCode === '+91' ? 10 : 7;
    if (cleanPhone.length < minDigits || cleanPhone.length > 15) {
      setGuestAuthError(
        guestCountryCode === '+91'
          ? 'Please enter a valid 10-digit mobile number.'
          : 'Please enter a valid mobile number (7-15 digits).'
      );
      return;
    }

    if (otpResendCount >= OTP_MAX_RESENDS) {
      setGuestAuthError('Maximum OTP resend limit reached (2/2). Please wait 1 minute before requesting a new OTP.');
      return;
    }
    if (otpResendTimer > 0) {
      setGuestAuthError(`Please wait ${otpResendTimer}s before requesting a new OTP.`);
      return;
    }

    setGuestAuthLoading(true);
    setGuestAuthError('');
    try {
      const res = await fetch(USER_ENDPOINTS.AUTH_SEND_OTP, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: cleanEmail,
          phone: cleanPhone,
          countryCode: guestCountryCode,
          isResend: Boolean(isResend)
        })
      });
      const data = await res.json();
      if (!res.ok) {
        if (res.status === 429) {
          if (typeof data.retryAfterSeconds === 'number') {
            setOtpResendTimer(data.retryAfterSeconds);
          }
          if (typeof data.resendsUsed === 'number') {
            setOtpResendCount(data.resendsUsed);
          }
        }
        throw new Error(data.error || 'Failed to dispatch verification code.');
      }
      if (typeof data.resendsUsed === 'number') {
        setOtpResendCount(data.resendsUsed);
      } else if (isResend) {
        setOtpResendCount((prev) => prev + 1);
      }
      setGuestAuthStep('otp');
      setGuestPhoneOtp('');
      setGuestEmailOtp('');
      setOtpResendTimer(Number(data.cooldownSeconds) || OTP_COOLDOWN_SECONDS);
      setTimeout(() => phoneOtpInputRefs.current[0]?.focus(), 50);
    } catch (err) {
      setGuestAuthError(err.message || 'Error sending OTP. Please try again.');
    } finally {
      setGuestAuthLoading(false);
    }
  };

  const handleGuestVerifyOtp = async (e) => {
    if (e && typeof e.preventDefault === 'function') {
      e.preventDefault();
    }
    const cleanPhoneOtp = String(guestPhoneOtp || '').replace(/\D/g, '');
    const cleanEmailOtp = String(guestEmailOtp || '').replace(/\D/g, '');
    if (!/^\d{4}$/.test(cleanPhoneOtp) || !/^\d{4}$/.test(cleanEmailOtp)) {
      setGuestAuthError('Please enter both 4-digit Phone OTP and Email OTP.');
      return;
    }
    setGuestAuthLoading(true);
    setGuestAuthError('');
    try {
      const primaryPax = passengers && passengers[0] ? passengers[0] : {};
      const res = await fetch(USER_ENDPOINTS.AUTH_OTP_LOGIN, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: guestEmail.trim(),
          phone: guestPhone.trim(),
          countryCode: guestCountryCode,
          otp: cleanPhoneOtp === cleanEmailOtp ? cleanPhoneOtp : undefined,
          phoneOtp: cleanPhoneOtp,
          emailOtp: cleanEmailOtp,
          firstName: primaryPax.firstName || '',
          lastName: (primaryPax.lastName || '').trim()
        })
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Invalid 4-digit codes. Please try again.');
      }
      if (data.token) {
        localStorage.setItem('hx_user_token', data.token);
        sessionStorage.setItem('hx_user_token', data.token);
      }
      if (data.user) {
        localStorage.setItem('hx_user_profile', JSON.stringify(data.user));
        sessionStorage.setItem('hx_user_profile', JSON.stringify(data.user));
        setUser(data.user);
        if (typeof data.user.walletBalance === 'number') {
          setWalletBalance(data.user.walletBalance);
        }
      }
      setOtpResendTimer(0);
      setOtpResendCount(0);
      setGuestPhoneOtp('');
      setGuestEmailOtp('');
      setGuestAuthSuccessMsg(data.message || 'Onboarding complete! Proceeding to review booking...');
      setGuestAuthStep('success');
      setTimeout(() => {
        setIsGuestAuthModalOpen(false);
        dispatch(setReviewModalOpen(true));
      }, 1200);
    } catch (err) {
      setGuestAuthError(err.message || 'Verification failed. Please try again.');
    } finally {
      setGuestAuthLoading(false);
    }
  };

  // Handler for "Complete Payment" in Review Modal (Guest sign-in prompt)
  const handleCompletePayment = () => {
    const userToken = localStorage.getItem('hx_user_token') || sessionStorage.getItem('hx_user_token');
    const isGuest = !userToken;

    if (isGuest) {
      openGuestOnboardingModal(contactInfo.email || '', contactInfo.phone || '');
      return;
    }

    executePaymentCheckout();
  };

  // Execution of Stripe Checkout Session Creation
  const executePaymentCheckout = async () => {
    const originalTotal = Number(pricing.totalPayable);
    const currentWallet = walletBalance !== null ? Number(walletBalance) : 0;
    const isFullWalletPay = isWalletRedeemed && Math.min(currentWallet, originalTotal) >= originalTotal;

    dispatch(resetPaymentState());
    dispatch(setCheckoutLoading(true));
    dispatch(setCheckoutError(null));
    if (!isFullWalletPay) {
      setIsConnectingStripe(true);
    }

    try {
      // Build legs payload for checkout session
      const legs = (selectedFlight?.segments && selectedFlight.segments.length > 0)
        ? selectedFlight.segments.map(seg => ({
          flightId: seg.flightId,
          flightNumber: seg.flightNumber,
          aircraft: seg.aircraft || seg.aircraftType || null,
          origin: seg.origin,
          destination: seg.destination,
          originTerminal: seg.originTerminal,
          destinationTerminal: seg.destinationTerminal,
          originGate: seg.originGate
        }))
        : [
          {
            flightId: selectedFlight?.id || '65c33d5b-510d-49f3-a8d3-b47ae34cf882',
            flightNumber: flightNumber,
            origin: originCode,
            destination: destCode,
            originTerminal: firstSegment?.originTerminal,
            destinationTerminal: lastSegment?.destinationTerminal,
            originGate: firstSegment?.originGate
          }
        ];

      // Client-side guard: ensure Round-Trip bookings always carry both Departure & Return flights (supports up to 2-stop per leg)
      if (tripType === 'ROUND_TRIP' && (legs.length < 2 || legs.length > 6)) {
        const validationMsg = 'Please select both departure and return flights for a Round-Trip booking.';
        setIsConnectingStripe(false);
        dispatch(setCheckoutError(validationMsg));
        setToast({ type: 'error', message: validationMsg });
        return;
      }

      // Build passengers payload
      const paxPayload = passengers.map(p => ({
        firstName: p.firstName.trim(),
        lastName: (p.lastName || '').trim(),
        gender: p.gender || 'UNSPECIFIED',
        age: Number(p.age),
        nationality: p.nationality || 'India',
        seatNo: p.seatNo && !p.seatNo.startsWith('AUTO') ? p.seatNo : '14A',
        mealPreference: p.mealPreference || 'Standard Non-Veg',
        foodOption: p.mealPreference || 'Standard Non-Veg'
      }));

      const fullPhone = `${contactInfo.countryCode}${contactInfo.phone.trim().replace(/[\s-]/g, '')}`;

      const originalTotal = Number(pricing.totalPayable);
      const currentWallet = walletBalance !== null ? Number(walletBalance) : 0;
      const redeemedAmt = isWalletRedeemed ? Math.min(currentWallet, originalTotal) : 0;

      const checkoutPayload = {
        contactInfo: {
          email: contactInfo.email.trim().toLowerCase(),
          phone: fullPhone
        },
        tripType: tripType || 'ONEWAY',
        cabinClass: cabinClass || 'ECONOMY',
        legs,
        passengers: paxPayload,
        addons: {
          insurance: Boolean(addons?.insurance),
          extraBaggage: Boolean(addons?.extraBaggage)
        },
        promoCode: promo?.appliedCode || null,
        walletRedeemed: redeemedAmt
      };

      console.log('Dispatching Create Checkout Session request:', checkoutPayload);

      const userToken = localStorage.getItem('hx_user_token') || sessionStorage.getItem('hx_user_token') || localStorage.getItem('token') || sessionStorage.getItem('hx_token');
      const headers = { 'Content-Type': 'application/json' };
      if (userToken) {
        headers['Authorization'] = userToken.startsWith('Bearer ') ? userToken : `Bearer ${userToken}`;
      }

      const res = await fetch(USER_ENDPOINTS.CREATE_CHECKOUT_SESSION, {
        method: 'POST',
        headers,
        body: JSON.stringify(checkoutPayload)
      });

      const data = await res.json();
      console.log('Checkout session response:', data);

      if (!res.ok || !data.success) {
        const apiErr = new Error(data.error || data.message || 'Unable to initialize checkout session.');
        apiErr.status = res.status;
        throw apiErr;
      }

      // Record result & URLs in Redux
      dispatch(setBookingResult(data.data));
      if (data.data?.successUrl || data.data?.cancelUrl) {
        dispatch(setPaymentUrls({
          successUrl: data.data.successUrl,
          cancelUrl: data.data.cancelUrl
        }));
      }

      // Case 1: 100% Paid via Horizon-X Passenger Wallet (Direct Confirmation)
      if (data.data?.isPaidViaWallet || data.data?.status === 'CONFIRMED' || !data.data?.checkoutUrl) {
        setIsConnectingStripe(false);
        dispatch(setReviewModalOpen(false));
        navigate(`/booking/success?pnr=${data.data.pnr}&paid_via_wallet=true`);
        return;
      }

      // Case 2: Open Stripe's checkout interface, recording history depth so Stripe Back returns cleanly to original Checkout entry
      if (data.data?.checkoutUrl) {
        sessionStorage.setItem('hx_stripe_pending', 'true');
        sessionStorage.setItem('hx_stripe_hist_len', String(window.history.length));
        window.location.href = data.data.checkoutUrl;
      } else {
        throw new Error('Checkout session generated without a valid redirect URL.');
      }
    } catch (err) {
      setIsConnectingStripe(false);
      console.error('Checkout creation error:', err);
      const errMsg = err.message || 'Payment clearance failed. Please try again.';
      const isValidationError = err.status >= 400 && err.status < 500 && err.status !== 402;
      dispatch(setCheckoutError(errMsg));
      if (!isValidationError) {
        dispatch(setPaymentDeclined({
          errorMessage: errMsg
        }));
      }
      setToast({
        type: 'error',
        message: isValidationError ? errMsg : `Payment declined. ${errMsg}`
      });
    }
  };

  // Aircraft Seat Map helper data
  const seatMapRows = useMemo(() => {
    const rows = [];
    for (let r = 1; r <= 24; r++) {
      // Rows 1-3: Front Extra Legroom (₹1,200)
      // Row 11-12: Emergency Exit Wings Extra Legroom (₹1,200)
      // Other rows: Standard Free (₹0)
      const isExtraLegroom = r <= 3 || r === 11 || r === 12;
      const price = isExtraLegroom ? 1200 : 0;
      const type = isExtraLegroom ? 'extraLegroom' : 'standard';

      rows.push({
        rowNumber: r,
        isExtraLegroom,
        price,
        type,
        seatsLeft: ['A', 'B', 'C'].map(col => `${r}${col}`),
        seatsRight: ['D', 'E', 'F'].map(col => `${r}${col}`)
      });
    }
    return rows;
  }, []);

  // Map of seats selected across all passengers in current booking
  const selectedSeatPassengerMap = useMemo(() => {
    const map = {};
    passengers.forEach((p, idx) => {
      if (p.seatNo && !p.seatNo.startsWith('AUTO')) {
        map[p.seatNo] = {
          paxIndex: idx,
          paxName: p.firstName ? formatFullName(p.firstName, p.lastName) : `Passenger ${idx + 1}`
        };
      }
    });
    return map;
  }, [passengers]);

  const activePax = passengers[ui.seatMapActivePaxIndex] || passengers[0];

  return (
    <div className="min-h-screen flex flex-col font-sans bg-background text-foreground transition-colors duration-200 pb-20 lg:pb-0">
      {/* ==============================================================
         1. TOP APP BAR / HEADER (Horizon-X Branding & Flight Deck Nav)
         ============================================================== */}
      <header className="sticky top-0 z-40 border-b border-border bg-card/90 backdrop-blur-md transition-colors">
        <div className="max-w-[1200px] mx-auto px-4 md:px-8 h-16 flex items-center justify-between">
          {/* Left: Brand Logo & Navigation */}
          <div className="flex items-center gap-8">
            <Link to="/" className="flex items-center gap-2 group">
              <PlaneTakeoff className="w-6 h-6 text-[#0066FF] dark:text-[#3B82F6] group-hover:scale-110 transition-transform" />
              <span className="font-bold text-xl tracking-tight text-[#0066FF] dark:text-[#3B82F6]">
                Horizon-X
              </span>
            </Link>

            <nav className="hidden md:flex items-center gap-6 text-sm font-medium">
              <Link to="/flights" className="text-[#0066FF] dark:text-[#3B82F6] font-bold border-b-2 border-[#0066FF] dark:border-[#3B82F6] pb-1">
                Flights
              </Link>
              <Link to="/bookings" className="text-muted-foreground hover:text-[#0066FF] dark:hover:text-[#3B82F6] transition-colors">
                My Bookings
              </Link>
              <Link to="/#offers" className="text-muted-foreground hover:text-[#0066FF] dark:hover:text-[#3B82F6] transition-colors">
                Offers
              </Link>
              <Link to="/#deals" className="text-muted-foreground hover:text-[#0066FF] dark:hover:text-[#3B82F6] transition-colors">
                Deals
              </Link>
              <Link to="/#support" className="text-muted-foreground hover:text-[#0066FF] dark:hover:text-[#3B82F6] transition-colors">
                Support
              </Link>
            </nav>
          </div>

          {/* Right: Actions Cluster */}
          <div className="flex items-center gap-3">
            <ThemeToggle />
            {user ? (
              <div className="flex items-center gap-3">
                <div
                  title="Horizon-X Passenger Wallet Balance"
                  className="flex items-center gap-1.5 px-2.5 py-1.5 bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 rounded-lg text-xs font-bold shadow-2xs"
                >
                  <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Wallet: ₹{Number(walletBalance ?? user?.walletBalance ?? 0).toLocaleString('en-IN')}</span>
                </div>
                <Link
                  to="/bookings"
                  className="md:hidden text-xs font-semibold text-foreground hover:text-[#0066FF] dark:hover:text-[#3B82F6] px-3 py-1.5 rounded-lg border border-border hover:bg-secondary transition-all flex items-center gap-1.5"
                >
                  <Plane className="w-4 h-4 text-[#0066FF] dark:text-[#3B82F6]" />
                  <span className="hidden sm:inline">My Bookings</span>
                </Link>
                <div className="flex items-center gap-1 pl-2 border-l border-border">
                  <UserProfileMenuButton user={user} onUserUpdated={setUser} />
                  <button
                    onClick={() => setIsLogoutModalOpen(true)}
                    title="Sign Out"
                    className="text-xs text-muted-foreground hover:text-destructive transition-colors p-1 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ) : (
              <Link
                to="/signin"
                state={{ from: '/checkout' }}
                className="bg-[#0066FF] hover:bg-[#0052CC] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] text-white text-xs font-bold px-4 py-2 rounded-lg transition-all shadow-sm active:scale-95 flex items-center gap-1.5"
              >
                <User className="w-4 h-4" />
                <span>Sign In</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Toast Notification for Declined Payment & Alerts */}
      {toast && (
        <div
          role="alert"
          aria-live="assertive"
          className={`fixed top-20 right-6 z-[60] flex items-center gap-2.5 px-4 py-3 rounded-xl shadow-2xl text-xs font-semibold animate-fadeIn ${toast.type === 'error'
              ? 'bg-red-600 text-white border border-red-500 shadow-red-500/20'
              : 'bg-card text-foreground border border-border'
            }`}
        >
          {toast.type === 'error' ? <AlertCircle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />}
          <span>{toast.message}</span>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="ml-2 hover:opacity-80 cursor-pointer p-0.5 rounded transition"
            aria-label="Close notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Notice Banner if returned from Stripe Cancel / Back */}
      {isCancelledFromStripe && (
        <div className="bg-amber-500/10 border-b border-amber-500/25 px-4 py-3 text-center text-xs font-semibold text-amber-800 dark:text-amber-200 flex items-center justify-center gap-2">
          <Info className="w-4 h-4 shrink-0" />
          <span>Payment checkout was interrupted. Your passenger details and selected flight have been preserved so you can complete your booking.</span>
        </div>
      )}

      {/* ==============================================================
         2. MAIN CONTAINER (3-Step Breadcrumbs & 2-Column Responsive Layout)
         ============================================================== */}
      <main className="flex-1 max-w-[1200px] w-full mx-auto px-4 md:px-8 py-8">

        {/* STEP INDICATOR / BREADCRUMB */}
        <section className="mb-8">
          <div className="bg-card border border-border rounded-xl p-4 shadow-xs flex items-center justify-between flex-wrap gap-4">
            {/* Step 1: Completed */}
            <Link to="/flights" className="flex items-center gap-3 group">
              <span className="w-8 h-8 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold text-sm">
                <Check className="w-4 h-4" />
              </span>
              <div>
                <div className="text-[11px] text-muted-foreground">Step 1</div>
                <div className="text-xs font-bold text-foreground group-hover:text-[#0066FF] dark:group-hover:text-[#3B82F6] transition-colors">
                  1. Flight Selection
                </div>
              </div>
            </Link>

            <div className="hidden sm:block flex-1 max-w-[80px] h-[2px] bg-emerald-500/70"></div>

            {/* Step 2: Active */}
            <div className="flex items-center gap-3">
              <span className="w-8 h-8 rounded-full bg-[#0066FF] dark:bg-[#3B82F6] text-white flex items-center justify-center font-bold text-sm shadow-xs">
                2
              </span>
              <div>
                <div className="text-[11px] text-[#0066FF] dark:text-[#3B82F6] font-semibold">Current Step</div>
                <div className="text-xs font-bold text-[#0066FF] dark:text-[#3B82F6]">
                  2. Passenger Details
                </div>
              </div>
            </div>

            <div className="hidden sm:block flex-1 max-w-[80px] h-[2px] bg-border"></div>

            {/* Step 3: Upcoming */}
            <div className="flex items-center gap-3 opacity-70">
              <span className="w-8 h-8 rounded-full bg-secondary text-muted-foreground border border-border flex items-center justify-center font-semibold text-sm">
                3
              </span>
              <div>
                <div className="text-[11px] text-muted-foreground">Final Step</div>
                <div className="text-xs font-medium text-muted-foreground">
                  3. Review & Payment
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 2-COLUMN GRID (Left 8 cols, Right 4 cols) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">

          {/* ==============================================================
             LEFT COLUMN (65% / 8 Cols): Flight Card + Forms + Add-ons
             ============================================================== */}
          <div className="lg:col-span-8 space-y-6">

            {/* 1. FLIGHT SUMMARY CARD BANNER */}
            {tripType === 'ROUND_TRIP' && selectedFlight?.outboundFlight && selectedFlight?.returnFlight ? (
              (() => {
                const depFlight = selectedFlight.outboundFlight;
                const retFlight = selectedFlight.returnFlight;
                const depSegFirst = depFlight.segments?.[0] || {};
                const depSegLast = depFlight.segments?.[depFlight.segments.length - 1] || depSegFirst;
                const retSegFirst = retFlight.segments?.[0] || {};
                const retSegLast = retFlight.segments?.[retFlight.segments.length - 1] || retSegFirst;
                const depAirlineName = depSegFirst.airline?.name || airlineName;
                const retAirlineName = retSegFirst.airline?.name || airlineName;
                const depDateStr = formatDate(depFlight.departureTime || depSegFirst.departureTime);
                const retDateStr = formatDate(retFlight.departureTime || retSegFirst.departureTime);

                return (
                  <div className="bg-card border border-border rounded-xl p-6 shadow-xs">
                    {/* Summary Header */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-border gap-3">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h2 className="text-base font-bold text-foreground">
                            {depSegFirst.origin || originCode} ⇄ {depSegLast.destination || destCode}
                          </h2>
                          <Badge variant="secondary" className="text-[11px] font-bold bg-[#0066FF]/10 text-[#0066FF] dark:bg-[#3B82F6]/15 dark:text-[#3B82F6]">
                            Round Trip
                          </Badge>
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          {depAirlineName === retAirlineName
                            ? depAirlineName
                            : `${depAirlineName} & ${retAirlineName}`} • {cabinClass} Class
                        </p>
                      </div>

                      <div className="text-left sm:text-right">
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                          <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                          Confirmed Fare
                        </span>
                        <div className="text-xs text-muted-foreground mt-1">
                          {depDateStr} – {retDateStr}
                        </div>
                      </div>
                    </div>

                    {/* Departure & Return Flight Rows */}
                    <div className="pt-5 space-y-5 divide-y divide-border">
                      {[
                        { label: 'Departure', flight: depFlight, segFirst: depSegFirst, segLast: depSegLast },
                        { label: 'Return', flight: retFlight, segFirst: retSegFirst, segLast: retSegLast }
                      ].map(({ label, flight, segFirst, segLast }) => {
                        const legAirlineCode = segFirst.airline?.code || airlineCode;
                        const legAirlineName = segFirst.airline?.name || airlineName;
                        const legFlightNo = segFirst.flightNumber || flight.flightNumber || flightNumber;
                        const legAircraft = segFirst.aircraft || aircraft;
                        const legStops = flight.isDirect
                          ? 'Non-Stop'
                          : flight.layoverText || `${flight.layovers?.length || Math.max(1, (flight.segments?.length || 2) - 1)} Stop`;

                        return (
                          <div key={label} className="pt-5 first:pt-0">
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-3.5">
                              <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-lg bg-secondary border border-border flex items-center justify-center overflow-hidden p-1 shadow-xs shrink-0">
                                  <AirlineLogo
                                    code={legAirlineCode}
                                    name={legAirlineName}
                                    size={36}
                                  />
                                </div>
                                <div>
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className="px-2 py-0.5 rounded bg-[#0066FF]/10 dark:bg-[#3B82F6]/15 text-[#0066FF] dark:text-[#3B82F6] text-[10px] font-bold uppercase tracking-wider">
                                      {label}
                                    </span>
                                    <span className="text-sm font-bold text-foreground">
                                      {legAirlineName}
                                    </span>
                                    <Badge variant="secondary" className="text-[11px] font-mono font-bold bg-secondary text-foreground">
                                      {legFlightNo}
                                    </Badge>
                                  </div>
                                  <p className="text-[11px] text-muted-foreground mt-0.5">
                                    {legAircraft} • {cabinClass}
                                  </p>
                                </div>
                              </div>

                              <span className="text-xs font-medium text-muted-foreground">
                                {formatDate(flight.departureTime || segFirst.departureTime)}
                              </span>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 items-center gap-4">
                              <div>
                                <div className="text-2xl font-black text-foreground tracking-tight">
                                  {formatTime(flight.departureTime || segFirst.departureTime)}
                                </div>
                                <div className="text-sm font-bold text-foreground">
                                  {segFirst.origin || originCode}
                                </div>
                                <div className="text-xs text-muted-foreground">
                                  {segFirst.originTerminal || 'Terminal 3'}
                                </div>
                              </div>

                              <div className="flex flex-col items-center justify-center text-center px-4 min-w-[140px]">
                                <span className="text-xs text-muted-foreground font-medium mb-1">
                                  {formatDuration(flight.totalDuration || 165)}
                                </span>
                                <div className="w-full flex items-center justify-center relative my-1 h-6 max-w-[140px]">
                                  <div className="h-[2px] w-full bg-border"></div>
                                  <div className="absolute px-2 bg-card text-[#0066FF] dark:text-[#3B82F6] flex items-center justify-center">
                                    <Plane className="w-4 h-4 rotate-45" />
                                  </div>
                                </div>
                                <span className="text-xs text-emerald-600 dark:text-emerald-400 font-bold mt-1">
                                  {legStops}
                                </span>
                              </div>

                              <div className="text-left sm:text-right">
                                <div className="text-2xl font-black text-foreground tracking-tight">
                                  {formatTime(flight.arrivalTime || segLast.arrivalTime)}
                                </div>
                                <div className="text-sm font-bold text-foreground">
                                  {segLast.destination || destCode}
                                </div>
                                <div className="text-xs text-muted-foreground">
                                  {segLast.destinationTerminal || 'Terminal 2'}
                                </div>
                              </div>
                            </div>

                            {Array.isArray(flight.segments) && flight.segments.length > 1 && (
                              <div className="mt-4 pt-3 border-t border-dashed border-border space-y-3">
                                {flight.segments.map((seg, segIdx) => {
                                  const segAirlineCode = seg.airline?.code || legAirlineCode;
                                  const segAirlineName = seg.airline?.name || legAirlineName;
                                  const layoverInfo = flight.layovers?.[segIdx];
                                  return (
                                    <div key={segIdx}>
                                      <div className="rounded-xl border border-border bg-secondary/25 p-3.5">
                                        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-2.5 border-b border-border/70">
                                          <div className="flex items-center gap-2.5">
                                            <div className="w-9 h-9 rounded-lg bg-card border border-border flex items-center justify-center overflow-hidden p-1 shadow-xs shrink-0">
                                              <AirlineLogo code={segAirlineCode} name={segAirlineName} size={32} />
                                            </div>
                                            <div>
                                              <div className="flex items-center gap-2 flex-wrap">
                                                <span className="px-2 py-0.5 rounded bg-[#0066FF]/10 text-[#0066FF] dark:text-[#60A5FA] text-[10px] font-bold uppercase">
                                                  {label} &bull; Leg {segIdx + 1}
                                                </span>
                                                <span className="text-xs font-bold text-foreground">{segAirlineName}</span>
                                                <Badge variant="secondary" className="text-[10px] font-mono font-bold bg-secondary text-foreground">
                                                  {seg.flightNumber}
                                                </Badge>
                                              </div>
                                              <p className="text-[11px] text-muted-foreground mt-0.5">
                                                {seg.aircraft || 'Airbus A320'} &bull; Cabin: {cabinClass}
                                              </p>
                                            </div>
                                          </div>
                                          <span className="text-[11px] font-medium text-muted-foreground">
                                            {formatDate(seg.departureTime)}
                                          </span>
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-3 items-center gap-3">
                                          <div>
                                            <div className="text-lg font-black text-foreground">{formatTime(seg.departureTime)}</div>
                                            <div className="text-xs font-bold text-foreground">{seg.origin}</div>
                                            <div className="text-[11px] text-muted-foreground">{seg.originTerminal || 'Terminal 3'}</div>
                                          </div>
                                          <div className="flex flex-col items-center text-center">
                                            <span className="text-[11px] text-muted-foreground font-medium">{formatDuration(seg.durationMinutes || 120)}</span>
                                            <div className="w-full max-w-[110px] h-[2px] bg-border my-1" />
                                            <span className="text-[10px] font-bold text-emerald-600 dark:text-emerald-400">Non-Stop Leg</span>
                                          </div>
                                          <div className="text-left sm:text-right">
                                            <div className="text-lg font-black text-foreground">{formatTime(seg.arrivalTime)}</div>
                                            <div className="text-xs font-bold text-foreground">{seg.destination}</div>
                                            <div className="text-[11px] text-muted-foreground">{seg.destinationTerminal || 'Terminal 2'}</div>
                                          </div>
                                        </div>
                                      </div>
                                      {segIdx < flight.segments.length - 1 && (
                                        <div className="mt-2 px-3 py-1.5 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-[11px] font-semibold text-center">
                                          Layover at {layoverInfo?.airport || seg.destination} &bull; {formatDuration(layoverInfo?.duration || 80)} transit
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()
            ) : selectedFlight?.segments && selectedFlight.segments.length > 1 ? (
              <div className="space-y-3">
                {/* Layover Summary Header */}
                <div className="bg-card border border-border rounded-xl px-5 py-3.5 shadow-xs flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-sm font-bold text-foreground">
                        {originCode} → {destCode}
                      </h2>
                      <Badge variant="secondary" className="text-[11px] font-bold bg-amber-500/10 text-amber-700 dark:text-amber-300">
                        {selectedFlight.layoverText || `${selectedFlight.segments.length - 1} Stop${selectedFlight.segments.length > 2 ? 's' : ''}`}
                      </Badge>
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {selectedFlight.segments.length} Flight Legs &bull; Total Duration: {durationFormatted} &bull; Base Fare: {formatInr(pricing.baseFare)} + Fee: {formatInr(pricing.platformFee)}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                    <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                    Confirmed Fare
                  </span>
                </div>

                {/* Clear Individual Flight Card for Each Leg (Leg 1, Leg 2, Leg 3) */}
                {selectedFlight.segments.map((seg, segIdx) => {
                  const segAirlineCode = seg.airline?.code || airlineCode;
                  const segAirlineName = seg.airline?.name || airlineName;
                  const layoverInfo = selectedFlight.layovers?.[segIdx];
                  return (
                    <React.Fragment key={segIdx}>
                      <div className="bg-card border border-border rounded-xl p-6 shadow-xs">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-border gap-3">
                          <div className="flex items-center gap-3">
                            <div className="w-12 h-12 rounded-xl bg-secondary border border-border flex items-center justify-center overflow-hidden p-1 shadow-xs">
                              <AirlineLogo code={segAirlineCode} name={segAirlineName} size={44} />
                            </div>
                            <div>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="px-2 py-0.5 rounded bg-[#0066FF]/10 dark:bg-[#3B82F6]/15 text-[#0066FF] dark:text-[#60A5FA] text-[10px] font-bold uppercase tracking-wider">
                                  Leg {segIdx + 1}
                                </span>
                                <h3 className="text-base font-bold text-foreground">
                                  {segAirlineName}
                                </h3>
                                <Badge variant="secondary" className="text-[11px] font-mono font-bold bg-[#0066FF]/10 text-[#0066FF] dark:bg-[#3B82F6]/15 dark:text-[#3B82F6]">
                                  {seg.flightNumber}
                                </Badge>
                              </div>
                              <p className="text-xs text-muted-foreground mt-0.5">
                                {seg.aircraft || 'Airbus A320'} &bull; One Way &bull; Cabin: {cabinClass}
                              </p>
                            </div>
                          </div>

                          <div className="text-left sm:text-right">
                            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                              <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                              Confirmed Fare
                            </span>
                            <div className="text-xs text-muted-foreground mt-1">
                              {formatDate(seg.departureTime)}
                            </div>
                          </div>
                        </div>

                        <div className="pt-5 grid grid-cols-1 sm:grid-cols-3 items-center gap-4">
                          <div>
                            <div className="text-2xl font-black text-foreground tracking-tight">
                              {formatTime(seg.departureTime)}
                            </div>
                            <div className="text-sm font-bold text-foreground">
                              {seg.origin}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {seg.originTerminal || 'Terminal 3'}
                            </div>
                          </div>

                          <div className="flex flex-col items-center justify-center text-center px-4 min-w-[140px]">
                            <span className="text-xs text-muted-foreground font-medium mb-1">
                              {formatDuration(seg.durationMinutes || 120)}
                            </span>
                            <div className="w-full flex items-center justify-center relative my-1 h-6 max-w-[140px]">
                              <div className="h-[2px] w-full bg-border"></div>
                              <div className="absolute px-2 bg-card text-[#0066FF] dark:text-[#3B82F6] flex items-center justify-center">
                                <Plane className="w-4 h-4 rotate-45" />
                              </div>
                            </div>
                            <span className="text-xs text-emerald-600 dark:text-emerald-400 font-bold mt-1">
                              Non-Stop
                            </span>
                          </div>

                          <div className="text-left sm:text-right">
                            <div className="text-2xl font-black text-foreground tracking-tight">
                              {formatTime(seg.arrivalTime)}
                            </div>
                            <div className="text-sm font-bold text-foreground">
                              {seg.destination}
                            </div>
                            <div className="text-xs text-muted-foreground">
                              {seg.destinationTerminal || 'Terminal 2'}
                            </div>
                          </div>
                        </div>
                      </div>

                      {segIdx < selectedFlight.segments.length - 1 && (
                        <div className="px-4 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-xs font-semibold text-center">
                          Layover at {layoverInfo?.airport || seg.destination} &bull; {formatDuration(layoverInfo?.duration || 80)} transit before Leg {segIdx + 2}
                        </div>
                      )}
                    </React.Fragment>
                  );
                })}
              </div>
            ) : (
              <div className="bg-card border border-border rounded-xl p-6 shadow-xs">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-border gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-xl bg-secondary border border-border flex items-center justify-center overflow-hidden p-1 shadow-xs">
                      <AirlineLogo
                        code={airlineCode}
                        name={airlineName}
                        size={44}
                      />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-base font-bold text-foreground">
                          {airlineName}
                        </h2>
                        <Badge variant="secondary" className="text-[11px] font-mono font-bold bg-[#0066FF]/10 text-[#0066FF] dark:bg-[#3B82F6]/15 dark:text-[#3B82F6]">
                          {flightNumber}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {aircraft} • {tripType === 'ROUND_TRIP' ? 'Round Trip' : 'One Way'} • Cabin: {cabinClass}
                      </p>
                    </div>
                  </div>

                  <div className="text-left sm:text-right">
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                      <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                      Confirmed Fare
                    </span>
                    <div className="text-xs text-muted-foreground mt-1">
                      {travelDateFormatted}
                    </div>
                  </div>
                </div>

                {/* Flight Itinerary Row */}
                <div className="pt-5 grid grid-cols-1 sm:grid-cols-3 items-center gap-4">
                  {/* Departure */}
                  <div>
                    <div className="text-2xl font-black text-foreground tracking-tight">
                      {depTime}
                    </div>
                    <div className="text-sm font-bold text-foreground">
                      {originCode}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {firstSegment.originTerminal || 'Terminal 3'}
                    </div>
                  </div>

                  {/* Duration & Route Path */}
                  <div className="flex flex-col items-center justify-center text-center px-4 min-w-[140px]">
                    <span className="text-xs text-muted-foreground font-medium mb-1">
                      {durationFormatted}
                    </span>
                    <div className="w-full flex items-center justify-center relative my-1 h-6 max-w-[140px]">
                      <div className="h-[2px] w-full bg-border"></div>
                      <div className="absolute px-2 bg-card text-[#0066FF] dark:text-[#3B82F6] flex items-center justify-center">
                        <Plane className="w-4 h-4 rotate-45" />
                      </div>
                    </div>
                    <span className="text-xs text-emerald-600 dark:text-emerald-400 font-bold mt-1">
                      {selectedFlight?.isDirect ? 'Non-Stop' : selectedFlight?.layoverText || '1 Stop'}
                    </span>
                  </div>

                  {/* Arrival */}
                  <div className="text-left sm:text-right">
                    <div className="text-2xl font-black text-foreground tracking-tight">
                      {arrTime}
                    </div>
                    <div className="text-sm font-bold text-foreground">
                      {destCode}
                    </div>
                    <div className="text-xs text-muted-foreground">
                      {lastSegment.destinationTerminal || 'Terminal 2'}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 2. CONTACT INFORMATION SECTION */}
            <div className="bg-card border border-border rounded-xl p-6 shadow-xs">
              <div className="flex items-center gap-2 mb-4">
                <Mail className="w-5 h-5 text-[#0066FF] dark:text-[#3B82F6]" />
                <h3 className="text-base font-bold text-foreground">
                  Contact Information
                </h3>
                <span className="text-xs text-muted-foreground ml-auto hidden sm:inline">
                  Tickets & updates will be sent here
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                {/* Email Input */}
                <div className="sm:col-span-7">
                  <label className="block text-xs font-semibold text-foreground mb-1.5" htmlFor="contactEmail">
                    Email Address <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <input
                      id="contactEmail"
                      type="email"
                      value={contactInfo.email}
                      onChange={(e) => {
                        dispatch(setContactInfo({ email: e.target.value }));
                        if (errors.email) setErrors({ ...errors, email: null });
                      }}
                      placeholder="name@domain.com"
                      className={`w-full rounded-lg border px-3.5 py-2.5 text-sm bg-background text-foreground placeholder:text-muted-foreground transition-all focus:outline-hidden ${errors.email
                          ? 'border-red-500 ring-1 ring-red-500'
                          : 'border-border focus:border-[#0066FF] dark:focus:border-[#3B82F6] focus:ring-1 focus:ring-[#0066FF]'
                        }`}
                    />
                    {isEmailValid(contactInfo.email) && (
                      <div className="absolute right-3 top-2.5 text-emerald-500 flex items-center">
                        <CheckCircle2 className="w-5 h-5" />
                      </div>
                    )}
                  </div>
                  {errors.email && (
                    <p className="text-red-500 text-[11px] mt-1">{errors.email}</p>
                  )}
                </div>

                {/* Phone Number Input */}
                <div className="sm:col-span-5">
                  <label className="block text-xs font-semibold text-foreground mb-1.5" htmlFor="contactPhone">
                    Phone Number <span className="text-red-500">*</span>
                  </label>
                  <div className="flex">
                    <CountryCodeSelect
                      id="contactCountryCode"
                      showLabel={false}
                      value={contactCountryIso}
                      onChange={(country) => {
                        setContactCountryIso(country.iso);
                        dispatch(setContactInfo({ countryCode: country.code }));
                      }}
                      buttonClassName="!h-[42px] !rounded-l-lg !rounded-r-none !border-r-0 !min-w-[100px] !bg-secondary"
                    />
                    <input
                      id="contactPhone"
                      type="tel"
                      value={contactInfo.phone}
                      onChange={(e) => {
                        dispatch(setContactInfo({ phone: e.target.value }));
                        if (errors.phone) setErrors({ ...errors, phone: null });
                      }}
                      placeholder="Mobile number"
                      className={`w-full rounded-r-lg border px-3.5 py-2.5 text-sm bg-background text-foreground placeholder:text-muted-foreground transition-all focus:outline-hidden ${errors.phone
                          ? 'border-red-500 ring-1 ring-red-500'
                          : 'border-border focus:border-[#0066FF] dark:focus:border-[#3B82F6] focus:ring-1 focus:ring-[#0066FF]'
                        }`}
                    />
                  </div>
                  {errors.phone && (
                    <p className="text-red-500 text-[11px] mt-1">{errors.phone}</p>
                  )}
                </div>
              </div>

              {/* WhatsApp & SMS updates checkbox */}
              <div className="mt-4 pt-4 border-t border-border flex items-start gap-2.5">
                <input
                  id="whatsappUpdates"
                  type="checkbox"
                  checked={contactInfo.whatsappUpdates}
                  onChange={(e) => dispatch(setContactInfo({ whatsappUpdates: e.target.checked }))}
                  className="mt-1 rounded text-[#0066FF] focus:ring-[#0066FF] border-border cursor-pointer"
                />
                <label htmlFor="whatsappUpdates" className="text-xs text-muted-foreground cursor-pointer select-none">
                  Send booking updates, boarding pass, and real-time gate notifications via WhatsApp & SMS
                </label>
              </div>
            </div>

            {/* 3. PASSENGER DETAILS SECTIONS */}
            {passengers.map((pax, index) => {
              const hasManualSeat = Boolean(pax.seatNo && pax.seatNo !== 'AUTO' && !pax.isAutoAssigned);
              const isAutoAssigned = Boolean(pax.isAutoAssigned || pax.seatNo === 'AUTO');

              return (
                <div
                  key={pax.id}
                  className="bg-card border border-border rounded-xl p-6 shadow-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                    <div className="flex items-center gap-2">
                      <User className="w-5 h-5 text-[#0066FF] dark:text-[#3B82F6]" />
                      <h3 className="text-base font-bold text-foreground">
                        Passenger {index + 1} ({index === 0 ? 'Adult - Primary' : 'Traveler'})
                      </h3>
                    </div>

                    <div className="flex items-center gap-2">
                      {hasManualSeat ? (
                        <span className="bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 text-[11px] font-bold px-2.5 py-1 rounded-full flex items-center gap-1">
                          <Armchair className="w-3.5 h-3.5" />
                          Seat {pax.seatNo} {pax.seatPrice > 0 ? `(+${formatInr(pax.seatPrice)})` : '(Included)'}
                        </span>
                      ) : isAutoAssigned ? (
                        <span className="bg-[#0066FF]/10 border border-[#0066FF]/25 text-[#0066FF] dark:text-[#3B82F6] text-[11px] font-semibold px-2.5 py-1 rounded-full">
                          Auto-Assigned at Check-in (Free)
                        </span>
                      ) : (
                        <span className="bg-amber-500/10 border border-amber-500/25 text-amber-700 dark:text-amber-300 text-[11px] font-semibold px-2.5 py-1 rounded-full">
                          Seat Not Selected
                        </span>
                      )}

                      {index > 0 && (
                        <button
                          type="button"
                          onClick={() => dispatch(removePassenger(index))}
                          className="text-xs text-destructive hover:underline font-semibold px-2 py-1 rounded hover:bg-destructive/10 transition-colors cursor-pointer"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1.15fr)_minmax(0,0.85fr)_minmax(68px,0.55fr)_minmax(150px,1.25fr)] gap-3.5">
                    {/* First Name */}
                    <div className="min-w-0">
                      <label className="block text-xs font-semibold text-foreground mb-1.5" htmlFor={`firstName_${index}`}>
                        First / Given Name <span className="text-red-500">*</span>
                      </label>
                      <input
                        id={`firstName_${index}`}
                        type="text"
                        value={pax.firstName}
                        onChange={(e) => {
                          dispatch(updatePassenger({ index, field: 'firstName', value: e.target.value }));
                          if (errors[`pax_${index}_firstName`]) {
                            setErrors({ ...errors, [`pax_${index}_firstName`]: null });
                          }
                        }}
                        placeholder="e.g. Alex"
                        className={`w-full rounded-lg border px-3.5 py-2.5 text-sm bg-background text-foreground placeholder:text-muted-foreground transition-all focus:outline-hidden ${errors[`pax_${index}_firstName`]
                            ? 'border-red-500 ring-1 ring-red-500'
                            : 'border-border focus:border-[#0066FF] dark:focus:border-[#3B82F6] focus:ring-1 focus:ring-[#0066FF]'
                          }`}
                      />
                      {errors[`pax_${index}_firstName`] && (
                        <p className="text-red-500 text-[11px] mt-1">{errors[`pax_${index}_firstName`]}</p>
                      )}
                    </div>

                    {/* Last Name (Optional) */}
                    <div className="min-w-0">
                      <label className="block text-xs font-semibold text-foreground mb-1.5" htmlFor={`lastName_${index}`}>
                        Last / Surname <span className="text-muted-foreground font-normal">(Optional)</span>
                      </label>
                      <input
                        id={`lastName_${index}`}
                        type="text"
                        value={pax.lastName}
                        onChange={(e) => {
                          dispatch(updatePassenger({ index, field: 'lastName', value: e.target.value }));
                          if (errors[`pax_${index}_lastName`]) {
                            setErrors({ ...errors, [`pax_${index}_lastName`]: null });
                          }
                        }}
                        placeholder="e.g. Rivera"
                        className="w-full rounded-lg border border-border px-3.5 py-2.5 text-sm bg-background text-foreground placeholder:text-muted-foreground transition-all focus:outline-hidden focus:border-[#0066FF] dark:focus:border-[#3B82F6] focus:ring-1 focus:ring-[#0066FF]"
                      />
                    </div>

                    {/* Gender */}
                    <div className="min-w-0">
                      <label className="block text-xs font-semibold text-foreground mb-1.5" htmlFor={`gender_${index}`}>
                        Gender <span className="text-red-500">*</span>
                      </label>
                      <select
                        id={`gender_${index}`}
                        value={pax.gender || ''}
                        onChange={(e) => {
                          dispatch(updatePassenger({ index, field: 'gender', value: e.target.value }));
                          if (errors[`pax_${index}_gender`]) {
                            setErrors({ ...errors, [`pax_${index}_gender`]: null });
                          }
                        }}
                        className={`w-full rounded-lg border px-3 py-2.5 text-sm bg-background text-foreground transition-all focus:outline-hidden ${errors[`pax_${index}_gender`]
                            ? 'border-red-500 ring-1 ring-red-500'
                            : 'border-border focus:border-[#0066FF] dark:focus:border-[#3B82F6] focus:ring-1 focus:ring-[#0066FF]'
                          }`}
                      >
                        <option value="">Select</option>
                        <option value="MALE">Male</option>
                        <option value="FEMALE">Female</option>
                        <option value="OTHER">Other</option>
                      </select>
                      {errors[`pax_${index}_gender`] && (
                        <p className="text-red-500 text-[11px] mt-1">{errors[`pax_${index}_gender`]}</p>
                      )}
                    </div>

                    {/* Age */}
                    <div className="min-w-0">
                      <label className="block text-xs font-semibold text-foreground mb-1.5" htmlFor={`passengerAge_${index}`}>
                        Age <span className="text-red-500">*</span>
                      </label>
                      <input
                        id={`passengerAge_${index}`}
                        type="number"
                        min="1"
                        max="115"
                        value={pax.age}
                        onChange={(e) => {
                          dispatch(updatePassenger({ index, field: 'age', value: e.target.value }));
                          if (errors[`pax_${index}_age`]) {
                            setErrors({ ...errors, [`pax_${index}_age`]: null });
                          }
                        }}
                        placeholder="e.g. 28"
                        className={`w-full rounded-lg border px-3 py-2.5 text-sm bg-background text-foreground placeholder:text-muted-foreground transition-all focus:outline-hidden ${errors[`pax_${index}_age`]
                            ? 'border-red-500 ring-1 ring-red-500'
                            : 'border-border focus:border-[#0066FF] dark:focus:border-[#3B82F6] focus:ring-1 focus:ring-[#0066FF]'
                          }`}
                      />
                      {errors[`pax_${index}_age`] && (
                        <p className="text-red-500 text-[11px] mt-1">{errors[`pax_${index}_age`]}</p>
                      )}
                    </div>

                    {/* Nationality */}
                    <div className="sm:col-span-2 lg:col-span-1 min-w-0">
                      <label className="block text-xs font-semibold text-foreground mb-1.5" htmlFor={`passengerNationality_${index}`}>
                        Nationality <span className="text-red-500">*</span>
                      </label>
                      <NationalitySelect
                        id={`passengerNationality_${index}`}
                        value={pax.nationality || 'India'}
                        onChange={(countryName) => dispatch(updatePassenger({ index, field: 'nationality', value: countryName }))}
                      />
                    </div>
                  </div>

                  {/* Seat Selection & Meal Options */}
                  <div className="mt-6 pt-5 border-t border-border">
                    <h4 className="text-xs font-bold text-foreground mb-3">
                      Flight Preferences & In-Cabin Services
                    </h4>
                    <div className="grid grid-cols-1 gap-4">

                      {/* DEDICATED SEAT SELECTION BUTTON / AUTO-ASSIGN OPTION */}
                      <div className="w-full min-w-0">
                        <label className="block text-xs text-muted-foreground mb-1.5">
                          Seat Allocation
                        </label>

                        <div className="flex flex-col gap-2">
                          {hasManualSeat ? (
                            <div className="w-full min-h-[58px] px-3.5 py-2.5 rounded-xl border border-emerald-500/30 bg-emerald-500/10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                <Armchair className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-emerald-800 dark:text-emerald-200 leading-tight">
                                    Seat {pax.seatNo} Selected
                                  </div>
                                  <div className="text-[11px] text-emerald-700 dark:text-emerald-400 leading-tight mt-0.5">
                                    {pax.seatType === 'extraLegroom' ? 'Extra Legroom Seat (+₹1,200)' : 'Standard Cabin Seat (Included)'}
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-3 shrink-0 pl-7 sm:pl-2">
                                <button
                                  type="button"
                                  onClick={() => dispatch(setSeatMapModalOpen({ isOpen: true, paxIndex: index }))}
                                  className="text-xs font-bold text-[#0066FF] dark:text-[#3B82F6] hover:underline cursor-pointer whitespace-nowrap"
                                >
                                  Change
                                </button>
                                <button
                                  type="button"
                                  onClick={() => dispatch(clearPassengerSeat(index))}
                                  className="text-xs text-destructive hover:underline cursor-pointer whitespace-nowrap"
                                >
                                  Clear
                                </button>
                              </div>
                            </div>
                          ) : isAutoAssigned ? (
                            <div className="w-full min-h-[58px] px-3.5 py-2.5 rounded-xl border border-[#0066FF]/30 bg-[#0066FF]/10 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                              <div className="flex items-center gap-2.5 min-w-0 flex-1">
                                <Shuffle className="w-5 h-5 text-[#0066FF] dark:text-[#3B82F6] shrink-0" />
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-[#0066FF] dark:text-[#3B82F6] leading-tight">
                                    Auto-assigned at Check-in
                                  </div>
                                  <div className="text-[11px] text-muted-foreground leading-tight mt-0.5">
                                    Free seat at airport check-in
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-3 shrink-0 pl-7 sm:pl-2">
                                <button
                                  type="button"
                                  onClick={() => dispatch(setSeatMapModalOpen({ isOpen: true, paxIndex: index }))}
                                  className="text-xs font-bold text-[#0066FF] dark:text-[#3B82F6] hover:underline cursor-pointer whitespace-nowrap"
                                >
                                  Choose Seat
                                </button>
                                <button
                                  type="button"
                                  onClick={() => dispatch(clearPassengerSeat(index))}
                                  className="text-xs text-destructive hover:underline cursor-pointer whitespace-nowrap"
                                >
                                  Clear
                                </button>
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-2">
                              <button
                                type="button"
                                onClick={() => dispatch(setSeatMapModalOpen({ isOpen: true, paxIndex: index }))}
                                className="w-full px-4 py-2.5 rounded-xl border border-border hover:border-[#0066FF] dark:hover:border-[#3B82F6] bg-background text-foreground text-xs font-bold transition-all flex items-center justify-between cursor-pointer"
                              >
                                <span className="flex items-center gap-2">
                                  <Armchair className="w-4 h-4 text-[#0066FF] dark:text-[#3B82F6]" />
                                  <span>Select Seat on Aircraft Map</span>
                                </span>
                                <span className="text-[11px] text-[#0066FF] dark:text-[#3B82F6] underline">Open Map</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => dispatch(autoAssignSeatToPassenger(index))}
                                className="text-[11px] text-[#0066FF] dark:text-[#3B82F6] font-semibold hover:underline cursor-pointer flex items-center gap-1"
                              >
                                <Shuffle className="w-3.5 h-3.5" />
                                <span>Opt for Free Auto-Assign at Check-in</span>
                              </button>
                            </div>
                          )}
                        </div>

                        {errors[`pax_${index}_seat`] && (
                          <p className="text-red-500 text-[11px] mt-1">{errors[`pax_${index}_seat`]}</p>
                        )}
                      </div>

                      {/* Meal Preference Dropdown */}
                      <div className="w-full min-w-0">
                        <label className="block text-xs text-muted-foreground mb-1.5" htmlFor={`mealPref_${index}`}>
                          Complimentary In-flight Meal
                        </label>
                        <select
                          id={`mealPref_${index}`}
                          value={pax.mealPreference}
                          onChange={(e) => dispatch(updatePassenger({ index, field: 'mealPreference', value: e.target.value }))}
                          className="w-full rounded-lg border border-border bg-background text-foreground px-3.5 py-2.5 text-sm transition-all focus:outline-hidden focus:border-[#0066FF] dark:focus:border-[#3B82F6]"
                        >
                          {MEAL_OPTIONS.map((meal) => (
                            <option key={meal} value={meal}>{meal}</option>
                          ))}
                        </select>
                      </div>

                    </div>
                  </div>
                </div>
              );
            })}

            {/* Add Another Passenger Button */}
            <div>
              <button
                type="button"
                onClick={() => dispatch(addPassenger())}
                className="flex items-center gap-1.5 text-[#0066FF] dark:text-[#3B82F6] hover:underline text-xs font-bold transition-colors cursor-pointer"
              >
                <Users className="w-4 h-4" />
                Add Another Passenger
              </button>
            </div>

            {/* 4. ADD-ONS / BAGGAGE & TRAVEL PROTECTION */}
            <div className="bg-card border border-border rounded-xl p-6 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div className="flex items-center gap-2">
                  <Briefcase className="w-5 h-5 text-[#0066FF] dark:text-[#3B82F6]" />
                  <h3 className="text-base font-bold text-foreground">
                    Baggage & Trip Protection
                  </h3>
                </div>
                <span className="text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
                  Included: 1 Cabin (7kg) + 1 Check-in (15kg)
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Travel Insurance Option */}
                <label className={`border rounded-xl p-4 cursor-pointer flex items-start gap-3 transition-all ${addons.insurance
                    ? 'border-[#0066FF] dark:border-[#3B82F6] bg-[#0066FF]/5 ring-1 ring-[#0066FF]'
                    : 'border-border bg-secondary/40 hover:border-muted-foreground/40'
                  }`}>
                  <input
                    type="checkbox"
                    checked={addons.insurance}
                    onChange={() => dispatch(toggleAddon('insurance'))}
                    className="mt-1 rounded text-[#0066FF] focus:ring-[#0066FF] border-border cursor-pointer"
                  />
                  <div className="flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-foreground">
                        Horizon-X Protect
                      </span>
                      <span className="text-xs font-bold text-[#0066FF] dark:text-[#3B82F6]">
                        +₹499
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-1 leading-relaxed">
                      Medical coverage up to ₹50,00,000, trip cancellation, and baggage loss protection.
                    </p>
                  </div>
                </label>

                {/* Extra Baggage Option */}
                <label className={`border rounded-xl p-4 cursor-pointer flex items-start gap-3 transition-all ${addons.extraBaggage
                    ? 'border-[#0066FF] dark:border-[#3B82F6] bg-[#0066FF]/5 ring-1 ring-[#0066FF]'
                    : 'border-border bg-secondary/40 hover:border-muted-foreground/40'
                  }`}>
                  <input
                    type="checkbox"
                    checked={addons.extraBaggage}
                    onChange={() => dispatch(toggleAddon('extraBaggage'))}
                    className="mt-1 rounded text-[#0066FF] focus:ring-[#0066FF] border-border cursor-pointer"
                  />
                  <div className="flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-foreground">
                        Additional 10kg Baggage
                      </span>
                      <span className="text-xs font-bold text-[#0066FF] dark:text-[#3B82F6]">
                        +₹999
                      </span>
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-1 leading-relaxed">
                      Pre-purchase extra allowance at 40% discount versus airport check-in desk rates.
                    </p>
                  </div>
                </label>
              </div>
            </div>

            {/* PROCEED TO PAYMENT CTA BUTTON */}
            <div className="pt-2">
              <button
                type="button"
                id="proceedBtn"
                onClick={handleProceedToPayment}
                className="w-full bg-[#0066FF] hover:bg-[#0052CC] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] active:scale-[0.99] text-white font-bold py-4 px-8 rounded-xl shadow-md flex items-center justify-center gap-2 transition-all cursor-pointer text-base"
              >
                <span>Proceed to Payment</span>
                <ArrowRight className="w-5 h-5" />
              </button>
              <div className="flex items-center justify-center gap-2 text-xs text-muted-foreground mt-3">
                <Lock className="w-4 h-4" />
                <span>256-bit encrypted checkout with instant e-ticket issuance</span>
              </div>
            </div>

          </div>

          {/* ==============================================================
             RIGHT COLUMN (35% / 4 Cols): Sticky Fare Summary + Promo
             ============================================================== */}
          <div className="lg:col-span-4 lg:sticky lg:top-20 space-y-6">
            <div className="bg-card border border-border rounded-xl p-6 shadow-xs">
              <div className="flex items-center justify-between pb-3 border-b border-border">
                <h3 className="text-base font-bold text-foreground">
                  Fare Summary
                </h3>
                <span className="text-xs font-semibold text-muted-foreground">
                  {passengers.length} {passengers.length === 1 ? 'Traveler' : 'Travelers'}
                </span>
              </div>

              {/* Line Items */}
              <div className="py-4 space-y-3 text-xs text-muted-foreground border-b border-border">
                <div className="flex justify-between items-center">
                  <span>Base Fare ({passengers.length} {passengers.length === 1 ? 'Adult' : 'Travelers'})</span>
                  <span className="font-semibold text-foreground">
                    {formatInr(pricing.baseFare)}
                  </span>
                </div>

                <div className="flex justify-between items-center">
                  <span className="flex items-center gap-1">
                    Convenience & Platform Fee
                    <ShieldCheck className="w-3.5 h-3.5 text-muted-foreground cursor-help" title="Configured Ground Control platform & security fee cap" />
                  </span>
                  <span className="font-semibold text-foreground">
                    {formatInr(pricing.platformFee)}
                  </span>
                </div>

                <div className="flex justify-between items-center">
                  <span>Seat Selection</span>
                  <span className={pricing.seatMealAddon > 0 ? 'font-semibold text-[#0066FF] dark:text-[#3B82F6]' : 'font-semibold text-emerald-600 dark:text-emerald-400'}>
                    {pricing.seatMealAddon > 0
                      ? `+${formatInr(pricing.seatMealAddon)}`
                      : 'Included (₹0)'}
                  </span>
                </div>

                {pricing.extraAddons > 0 && (
                  <div className="flex justify-between items-center text-[#0066FF] dark:text-[#3B82F6] font-semibold">
                    <span>Extra Add-ons</span>
                    <span>+{formatInr(pricing.extraAddons)}</span>
                  </div>
                )}

                {pricing.discount > 0 && (
                  <div className="flex justify-between items-center text-emerald-600 dark:text-emerald-400 font-semibold">
                    <span>Promo Discount ({promo.appliedCode})</span>
                    <span>-{formatInr(pricing.discount)}</span>
                  </div>
                )}
              </div>

              {/* Total Payable Display */}
              <div className="py-4 flex items-center justify-between">
                <div>
                  <div className="text-[11px] uppercase tracking-wider font-bold text-muted-foreground">
                    Total Payable
                  </div>
                  <div className="text-[11px] text-muted-foreground">
                    Includes all statutory fees
                  </div>
                </div>

                {/* High Contrast Chip */}
                <div className="bg-[#0066FF]/10 border border-[#0066FF]/25 text-[#0066FF] dark:text-[#3B82F6] text-2xl font-black px-3.5 py-1 rounded-xl tracking-tight">
                  {formatInr(pricing.totalPayable)}
                </div>
              </div>

              {/* Promo Code Input */}
              <div className="pt-3 border-t border-border">
                <label className="block text-xs font-semibold text-foreground mb-1.5" htmlFor="promoInput">
                  Have a Promo Code?
                </label>
                <div className="flex gap-2">
                  <input
                    id="promoInput"
                    type="text"
                    value={promo.code}
                    onChange={(e) => dispatch(setPromoInput(e.target.value))}
                    placeholder="FLYHIGH"
                    className={`w-full rounded-lg border text-xs font-mono uppercase px-3 py-2 bg-background text-foreground placeholder:text-muted-foreground transition-all focus:outline-hidden ${promo.isError
                        ? 'border-red-500 ring-1 ring-red-500'
                        : 'border-border focus:border-[#0066FF] dark:focus:border-[#3B82F6]'
                      }`}
                  />
                  <button
                    type="button"
                    onClick={() => dispatch(applyPromoCode())}
                    className="px-4 py-2 rounded-lg text-xs font-bold bg-secondary hover:bg-secondary/80 text-foreground border border-border transition-colors cursor-pointer"
                  >
                    Apply
                  </button>
                </div>

                {promo.message && (
                  <div className={`mt-2 text-xs flex items-center gap-1 font-medium ${promo.isError ? 'text-destructive' : 'text-emerald-600 dark:text-emerald-400'
                    }`}>
                    {promo.isError ? <AlertCircle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
                    <span>{promo.message}</span>
                  </div>
                )}
              </div>

              {/* Horizon-X Assurance Guarantee Badge */}
              <div className="mt-5 p-3.5 rounded-xl border border-border bg-secondary/40 flex items-start gap-2.5">
                <ShieldCheck className="w-5 h-5 text-[#0066FF] dark:text-[#3B82F6] shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-xs font-bold text-foreground">
                    Horizon-X Assurance Guarantee
                  </h4>
                  <p className="text-[11px] text-muted-foreground mt-0.5 leading-relaxed">
                    Free date changes up to 24 hours prior to departure. Instant refunds to original payment source.
                  </p>
                </div>
              </div>

            </div>
          </div>

        </div>
      </main>

      {/* Mobile / Tablet Sticky Bottom Payable Bar */}
      <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-border bg-card/95 backdrop-blur-md px-4 py-3 flex items-center justify-between gap-4 shadow-lg">
        <div>
          <div className="text-[10px] uppercase tracking-wider font-bold text-muted-foreground">
            Total Payable
          </div>
          <div className="text-lg font-black text-[#0066FF] dark:text-[#3B82F6] leading-tight">
            {formatInr(pricing.totalPayable)}
          </div>
        </div>
        <button
          type="button"
          onClick={handleProceedToPayment}
          className="px-5 py-2.5 rounded-xl bg-[#0066FF] hover:bg-[#0052CC] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] text-white text-xs font-bold flex items-center gap-1.5 shadow-sm cursor-pointer active:scale-95 transition-all"
        >
          <span>Proceed to Payment</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>

      {/* ==============================================================
         3. DEDICATED AIRCRAFT SEAT MAP SCREEN / MODAL (OTA Standards)
         ============================================================== */}
      {ui.isSeatMapOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200">
          <div className="bg-card border border-border text-foreground rounded-2xl max-w-2xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden">

            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-border flex items-center justify-between shrink-0">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#0066FF]/10 dark:bg-[#3B82F6]/20 flex items-center justify-center text-[#0066FF] dark:text-[#3B82F6]">
                  <Armchair className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-foreground">
                    Select Seats • {aircraft}
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    {airlineName} ({flightNumber}) • {originCode} → {destCode}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => dispatch(setSeatMapModalOpen({ isOpen: false }))}
                className="text-muted-foreground hover:text-foreground p-1.5 rounded-lg hover:bg-secondary transition-colors cursor-pointer"
                aria-label="Close seat map"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Passenger Switcher Tabs */}
            <div className="px-4 py-2.5 bg-secondary/50 border-b border-border flex items-center gap-2 overflow-x-auto shrink-0">
              <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider shrink-0">
                Selecting For:
              </span>
              {passengers.map((p, idx) => {
                const isActive = ui.seatMapActivePaxIndex === idx;
                const pName = p.firstName ? formatFullName(p.firstName, p.lastName) : `Passenger ${idx + 1}`;
                const seatBadge = p.seatNo && !p.seatNo.startsWith('AUTO')
                  ? p.seatNo
                  : p.isAutoAssigned
                    ? 'Auto'
                    : 'Choose';

                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => dispatch(setSeatMapActivePaxIndex(idx))}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex items-center gap-1.5 shrink-0 cursor-pointer ${isActive
                        ? 'bg-[#0066FF] dark:bg-[#3B82F6] text-white shadow-xs'
                        : 'bg-card text-foreground border border-border hover:border-[#0066FF]'
                      }`}
                  >
                    <span>{pName}</span>
                    <span className={`text-[10px] px-1.5 py-0.5 rounded font-mono ${isActive ? 'bg-white/20 text-white' : 'bg-secondary text-[#0066FF] dark:text-[#3B82F6]'
                      }`}>
                      {seatBadge}
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Legend */}
            <div className="px-4 py-2.5 border-b border-border text-[11px] flex flex-wrap items-center justify-center gap-4 text-muted-foreground shrink-0">
              <span className="flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 rounded border border-border bg-card inline-block"></span>
                Standard (Included)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 rounded border border-purple-400 bg-purple-500/15 inline-block"></span>
                Extra Legroom (+₹1,200)
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 rounded bg-[#0066FF] dark:bg-[#3B82F6] inline-block"></span>
                Selected
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3.5 h-3.5 rounded bg-muted inline-block opacity-60"></span>
                Occupied
              </span>
            </div>

            {/* Active Passenger Seat Status Banner */}
            {(() => {
              const activePax = passengers[ui.seatMapActivePaxIndex] || passengers[0];
              const isCurrentPaxAuto = Boolean(activePax?.isAutoAssigned || activePax?.seatNo === 'AUTO');
              const hasCurrentPaxSeat = Boolean(activePax?.seatNo && activePax?.seatNo !== 'AUTO' && !activePax?.isAutoAssigned);
              const paxLabel = activePax?.firstName ? formatFullName(activePax.firstName, activePax.lastName) : `Passenger ${ui.seatMapActivePaxIndex + 1}`;

              return (
                <div className="px-4 py-2 bg-secondary/40 border-b border-border flex items-center justify-between text-xs shrink-0">
                  <div className="flex items-center gap-2">
                    <span className="font-semibold text-foreground">{paxLabel}:</span>
                    {hasCurrentPaxSeat ? (
                      <span className="inline-flex items-center gap-1 font-bold text-emerald-600 dark:text-emerald-400">
                        <Armchair className="w-4 h-4" />
                        Seat {activePax.seatNo} Selected {activePax.seatPrice > 0 ? `(+${formatInr(activePax.seatPrice)})` : '(Included)'}
                      </span>
                    ) : isCurrentPaxAuto ? (
                      <span className="inline-flex items-center gap-1 font-bold text-[#0066FF] dark:text-[#3B82F6]">
                        <CheckCircle2 className="w-4 h-4" />
                        Auto-assigned at Check-in (Included)
                      </span>
                    ) : (
                      <span className="text-amber-600 dark:text-amber-400 font-medium">
                        No seat selected yet (Tap any seat on map or keep auto-assign)
                      </span>
                    )}
                  </div>

                  {hasCurrentPaxSeat && (
                    <button
                      type="button"
                      onClick={() => dispatch(autoAssignSeatToPassenger(ui.seatMapActivePaxIndex))}
                      className="text-[11px] font-semibold text-[#0066FF] dark:text-[#3B82F6] hover:underline cursor-pointer flex items-center gap-1"
                    >
                      <Shuffle className="w-3.5 h-3.5" />
                      <span>Switch to Auto-Assign</span>
                    </button>
                  )}
                </div>
              );
            })()}

            {/* Fuselage / Aircraft Cabin Map */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-background/60">
              <div className="max-w-md mx-auto">

                {/* Airplane Nose / Cockpit Graphic */}
                <div className="w-32 h-16 border-t-2 border-x-2 border-border rounded-t-full mx-auto flex flex-col items-center justify-center text-muted-foreground mb-4 bg-card shadow-xs">
                  <Plane className="w-5 h-5" />
                  <span className="text-[9px] uppercase tracking-wider font-bold mt-0.5">Cockpit</span>
                </div>

                {/* Column Headers */}
                <div className="grid grid-cols-7 gap-1 text-center font-bold text-xs text-muted-foreground mb-2 px-3">
                  <span>A</span>
                  <span>B</span>
                  <span>C</span>
                  <span className="text-[10px] opacity-60">AISLE</span>
                  <span>D</span>
                  <span>E</span>
                  <span>F</span>
                </div>

                {/* Rows Grid */}
                <div className="space-y-2">
                  {seatMapRows.map((row) => (
                    <div key={row.rowNumber} className="relative">
                      {/* Emergency Exit wings indicator at Row 11 */}
                      {row.rowNumber === 11 && (
                        <div className="my-2 py-1 bg-amber-500/10 border-y border-amber-500/30 text-[10px] font-bold text-center text-amber-700 dark:text-amber-400 uppercase tracking-widest">
                          Emergency Exit Row (Extra Legroom • +₹1,200)
                        </div>
                      )}

                      <div className="grid grid-cols-7 gap-1 items-center px-2">
                        {/* Left 3 Seats (A, B, C) */}
                        {row.seatsLeft.map(seatId => {
                          const isOccupied = OCCUPIED_SEATS.has(seatId);
                          const isSelectedByCurrent = activePax.seatNo === seatId;
                          const assignedToOther = selectedSeatPassengerMap[seatId];
                          const isAssignedToOther = assignedToOther && assignedToOther.paxIndex !== ui.seatMapActivePaxIndex;

                          let seatClasses = "w-full aspect-square rounded-lg border text-[11px] font-bold flex flex-col items-center justify-center transition-all select-none ";

                          if (isSelectedByCurrent) {
                            seatClasses += "bg-[#0066FF] dark:bg-[#3B82F6] text-white border-[#0066FF] shadow-xs scale-105 ring-2 ring-[#0066FF]/30";
                          } else if (isAssignedToOther) {
                            seatClasses += "bg-[#0066FF]/20 text-[#0066FF] dark:text-blue-200 border-[#0066FF]/40 cursor-not-allowed opacity-90";
                          } else if (isOccupied) {
                            seatClasses += "bg-muted text-muted-foreground border-border cursor-not-allowed opacity-45";
                          } else if (row.isExtraLegroom) {
                            seatClasses += "bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-400/50 hover:border-purple-500 hover:scale-105 cursor-pointer";
                          } else {
                            seatClasses += "bg-card text-foreground border-border hover:border-[#0066FF] hover:scale-105 cursor-pointer";
                          }

                          return (
                            <button
                              key={seatId}
                              type="button"
                              disabled={isOccupied || isAssignedToOther}
                              onClick={() => {
                                dispatch(assignSeatToPassenger({
                                  index: ui.seatMapActivePaxIndex,
                                  seatNo: seatId,
                                  seatLabel: `${seatId} (${row.isExtraLegroom ? 'Extra Legroom' : 'Standard'})`,
                                  seatType: row.type,
                                  seatPrice: row.price
                                }));
                                const nextUnassigned = passengers.findIndex((p, i) => i !== ui.seatMapActivePaxIndex && !p.seatNo);
                                if (nextUnassigned !== -1) {
                                  dispatch(setSeatMapActivePaxIndex(nextUnassigned));
                                }
                              }}
                              className={seatClasses}
                              title={
                                isAssignedToOther
                                  ? `Assigned to ${assignedToOther.paxName}`
                                  : isOccupied
                                    ? 'Occupied'
                                    : `Seat ${seatId} (${row.isExtraLegroom ? '+₹1,200' : 'Included'})`
                              }
                            >
                              <span>{seatId}</span>
                              {row.isExtraLegroom && !isSelectedByCurrent && (
                                <span className="text-[7px] text-purple-600 dark:text-purple-300 font-semibold leading-none mt-0.5">+₹1,200</span>
                              )}
                            </button>
                          );
                        })}

                        {/* Aisle Row Number */}
                        <div className="text-center font-mono font-bold text-xs text-muted-foreground">
                          {row.rowNumber}
                        </div>

                        {/* Right 3 Seats (D, E, F) */}
                        {row.seatsRight.map(seatId => {
                          const isOccupied = OCCUPIED_SEATS.has(seatId);
                          const isSelectedByCurrent = activePax.seatNo === seatId;
                          const assignedToOther = selectedSeatPassengerMap[seatId];
                          const isAssignedToOther = assignedToOther && assignedToOther.paxIndex !== ui.seatMapActivePaxIndex;

                          let seatClasses = "w-full aspect-square rounded-lg border text-[11px] font-bold flex flex-col items-center justify-center transition-all select-none ";

                          if (isSelectedByCurrent) {
                            seatClasses += "bg-[#0066FF] dark:bg-[#3B82F6] text-white border-[#0066FF] shadow-xs scale-105 ring-2 ring-[#0066FF]/30";
                          } else if (isAssignedToOther) {
                            seatClasses += "bg-[#0066FF]/20 text-[#0066FF] dark:text-blue-200 border-[#0066FF]/40 cursor-not-allowed opacity-90";
                          } else if (isOccupied) {
                            seatClasses += "bg-muted text-muted-foreground border-border cursor-not-allowed opacity-45";
                          } else if (row.isExtraLegroom) {
                            seatClasses += "bg-purple-500/10 text-purple-700 dark:text-purple-300 border-purple-400/50 hover:border-purple-500 hover:scale-105 cursor-pointer";
                          } else {
                            seatClasses += "bg-card text-foreground border-border hover:border-[#0066FF] hover:scale-105 cursor-pointer";
                          }

                          return (
                            <button
                              key={seatId}
                              type="button"
                              disabled={isOccupied || isAssignedToOther}
                              onClick={() => {
                                dispatch(assignSeatToPassenger({
                                  index: ui.seatMapActivePaxIndex,
                                  seatNo: seatId,
                                  seatLabel: `${seatId} (${row.isExtraLegroom ? 'Extra Legroom' : 'Standard'})`,
                                  seatType: row.type,
                                  seatPrice: row.price
                                }));
                                const nextUnassigned = passengers.findIndex((p, i) => i !== ui.seatMapActivePaxIndex && !p.seatNo);
                                if (nextUnassigned !== -1) {
                                  dispatch(setSeatMapActivePaxIndex(nextUnassigned));
                                }
                              }}
                              className={seatClasses}
                              title={
                                isAssignedToOther
                                  ? `Assigned to ${assignedToOther.paxName}`
                                  : isOccupied
                                    ? 'Occupied'
                                    : `Seat ${seatId} (${row.isExtraLegroom ? '+₹1,200' : 'Included'})`
                              }
                            >
                              <span>{seatId}</span>
                              {row.isExtraLegroom && !isSelectedByCurrent && (
                                <span className="text-[7px] text-purple-600 dark:text-purple-300 font-semibold leading-none mt-0.5">+₹1,200</span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>

              </div>
            </div>

            {/* Modal Bottom Actions */}
            <div className="p-4 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-3 shrink-0 bg-card">
              <div className="flex items-center gap-2">
                {(() => {
                  const activePax = passengers[ui.seatMapActivePaxIndex] || passengers[0];
                  const isCurrentPaxAuto = Boolean(activePax?.isAutoAssigned || activePax?.seatNo === 'AUTO');
                  const hasCurrentPaxSeat = Boolean(activePax?.seatNo && activePax?.seatNo !== 'AUTO' && !activePax?.isAutoAssigned);

                  if (isCurrentPaxAuto) {
                    return (
                      <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0066FF]/10 border border-[#0066FF]/25 text-[#0066FF] dark:text-[#3B82F6] text-xs font-semibold">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>Auto-Assign Active (Included)</span>
                      </div>
                    );
                  }

                  if (hasCurrentPaxSeat) {
                    return (
                      <button
                        type="button"
                        onClick={() => dispatch(autoAssignSeatToPassenger(ui.seatMapActivePaxIndex))}
                        className="px-3.5 py-2 rounded-xl border border-border hover:bg-secondary text-xs font-semibold text-foreground transition-colors cursor-pointer flex items-center gap-1.5"
                      >
                        <Shuffle className="w-4 h-4" />
                        <span>Change to Free Auto-Assign</span>
                      </button>
                    );
                  }

                  return (
                    <button
                      type="button"
                      onClick={() => dispatch(autoAssignSeatToPassenger(ui.seatMapActivePaxIndex))}
                      className="px-3.5 py-2 rounded-xl border border-border hover:bg-secondary text-xs font-semibold text-foreground transition-colors cursor-pointer flex items-center gap-1.5"
                    >
                      <Shuffle className="w-4 h-4" />
                      <span>Opt for Free Auto-Assign</span>
                    </button>
                  );
                })()}

                <span className="text-xs text-muted-foreground ml-2">
                  Seat Add-on: <strong className="text-[#0066FF] dark:text-[#3B82F6]">{formatInr(pricing.seatMealAddon)}</strong>
                </span>
              </div>

              <button
                type="button"
                onClick={() => dispatch(setSeatMapModalOpen({ isOpen: false }))}
                className="w-full sm:w-auto px-6 py-2.5 rounded-xl bg-[#0066FF] hover:bg-[#0052CC] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] text-white text-xs font-bold transition-all shadow-sm active:scale-95 cursor-pointer flex items-center justify-center gap-1.5"
              >
                <span>Confirm Seats & Continue</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

          </div>
        </div>
      )}

      {/* ==============================================================
         4. INTERACTIVE REVIEW JOURNEY & PAYMENT MODAL
         ============================================================== */}
      {ui.isReviewModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-card border border-border text-foreground rounded-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto shadow-2xl p-6 sm:p-8">

            {/* Modal Header */}
            <div className="flex items-center justify-between pb-4 border-b border-border">
              <div className="flex items-center gap-2">
                <ClipboardCheck className="w-5 h-5 text-[#0066FF] dark:text-[#3B82F6]" />
                <h2 className="text-lg font-bold text-foreground">
                  Review Your Journey
                </h2>
              </div>
              <button
                type="button"
                onClick={() => dispatch(setReviewModalOpen(false))}
                disabled={ui.isSubmitting}
                className="text-muted-foreground hover:text-foreground cursor-pointer p-1 rounded-lg hover:bg-secondary transition-colors"
                aria-label="Close review modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="py-5 space-y-4">

              {/* Flight Snippet */}
              {tripType === 'ROUND_TRIP' && selectedFlight?.outboundFlight && selectedFlight?.returnFlight ? (
                <div className="p-4 rounded-xl border border-border bg-secondary/40 space-y-4 divide-y divide-border">
                  {[
                    { label: 'Departure', flight: selectedFlight.outboundFlight },
                    { label: 'Return', flight: selectedFlight.returnFlight }
                  ].map(({ label, flight }) => {
                    const segFirst = flight.segments?.[0] || {};
                    const segLast = flight.segments?.[flight.segments.length - 1] || segFirst;
                    const legAirlineCode = segFirst.airline?.code || airlineCode;
                    const legAirline = segFirst.airline?.name || airlineName;
                    const legFlightNo = segFirst.flightNumber || flight.flightNumber || flightNumber;
                    const legDepTime = formatTime(flight.departureTime || segFirst.departureTime);
                    const legArrTime = formatTime(flight.arrivalTime || segLast.arrivalTime);
                    const legOrigin = segFirst.origin || originCode;
                    const legDest = segLast.destination || destCode;
                    const legDuration = formatDuration(flight.totalDuration || 165);
                    const legDate = formatDate(flight.departureTime || segFirst.departureTime);
                    const legStops = flight.isDirect
                      ? 'Non-stop'
                      : `${flight.layovers?.length || Math.max(1, (flight.segments?.length || 2) - 1)} Stop${(flight.layovers?.length || 1) > 1 ? 's' : ''}`;

                    return (
                      <div key={label} className="pt-4 first:pt-0">
                        <div className="flex justify-between items-center mb-2.5 gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <div className="w-7 h-7 rounded-md bg-card border border-border flex items-center justify-center overflow-hidden p-0.5 shrink-0">
                              <AirlineLogo code={legAirlineCode} name={legAirline} size={24} />
                            </div>
                            <span className="text-xs font-bold text-foreground flex items-center gap-1.5 flex-wrap">
                              <span className="px-1.5 py-0.5 rounded bg-[#0066FF]/10 dark:bg-[#3B82F6]/15 text-[#0066FF] dark:text-[#3B82F6] text-[10px] font-bold uppercase tracking-wider">
                                {label}
                              </span>
                              <span>{legAirline} ({legFlightNo})</span>
                            </span>
                          </div>
                          <span className="text-xs font-semibold text-[#0066FF] dark:text-[#3B82F6] shrink-0">
                            {cabinClass} Class
                          </span>
                        </div>

                        <div className="flex items-center justify-between text-sm text-foreground">
                          <div>
                            <div className="font-black text-base">{legDepTime} {legOrigin}</div>
                            <div className="text-[11px] text-muted-foreground">
                              {segFirst.originTerminal || 'Terminal 3'}
                            </div>
                          </div>

                          <div className="flex flex-col items-center">
                            <span className="text-[11px] text-muted-foreground font-medium">{legDuration}</span>
                            <ArrowRight className="w-4 h-4 text-[#0066FF] dark:text-[#3B82F6] mt-0.5" />
                          </div>

                          <div className="text-right">
                            <div className="font-black text-base">{legArrTime} {legDest}</div>
                            <div className="text-[11px] text-muted-foreground">
                              {segLast.destinationTerminal || 'Terminal 2'}
                            </div>
                          </div>
                        </div>

                        <div className="text-[11px] text-muted-foreground mt-2 pt-2 border-t border-border/60">
                          Date: {legDate} • {legStops}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="p-4 rounded-xl border border-border bg-secondary/40">
                  <div className="flex justify-between items-center mb-2">
                    <span className="text-xs font-bold text-foreground">
                      {airlineName} ({flightNumber})
                    </span>
                    <span className="text-xs font-semibold text-[#0066FF] dark:text-[#3B82F6]">
                      {cabinClass} Class
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-sm text-foreground">
                    <div>
                      <div className="font-black text-base">{depTime} {originCode}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {firstSegment.originTerminal || 'Terminal 3'}
                      </div>
                    </div>

                    <div className="flex flex-col items-center">
                      <span className="text-[11px] text-muted-foreground font-medium">{durationFormatted}</span>
                      <ArrowRight className="w-4 h-4 text-[#0066FF] dark:text-[#3B82F6] mt-0.5" />
                    </div>

                    <div className="text-right">
                      <div className="font-black text-base">{arrTime} {destCode}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {lastSegment.destinationTerminal || 'Terminal 2'}
                      </div>
                    </div>
                  </div>

                  <div className="text-[11px] text-muted-foreground mt-2 pt-2 border-t border-border">
                    Date: {travelDateFormatted} • {selectedFlight?.isDirect ? 'Non-stop' : '1 Stop'}
                  </div>
                </div>
              )}

              {/* Passenger Details Overview */}
              <div className="border border-border rounded-xl p-4 space-y-2">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Passenger Details
                </h4>
                <div className="space-y-3 pt-1">
                  {passengers.map((p, idx) => (
                    <div key={p.id} className="grid grid-cols-2 gap-2 text-xs border-b border-border pb-2 last:border-b-0 last:pb-0">
                      <div>
                        <span className="text-muted-foreground block text-[11px]">Passenger {idx + 1}:</span>
                        <span className="font-bold text-foreground">
                          {formatFullName(p.firstName, p.lastName)}
                        </span>
                      </div>
                      <div>
                        <span className="text-muted-foreground block text-[11px]">Age, Gender & Nationality:</span>
                        <span className="font-medium text-foreground">
                          {p.age} Yrs • {p.gender === 'MALE' ? 'Male' : p.gender === 'FEMALE' ? 'Female' : p.gender === 'OTHER' ? 'Other' : 'Unspecified'} • {p.nationality}
                        </span>
                      </div>
                      <div>
                        <span className="text-muted-foreground block text-[11px]">Seat Allocated:</span>
                        <span className="font-bold text-[#0066FF] dark:text-[#3B82F6]">
                          {p.seatNo && !p.seatNo.startsWith('AUTO') ? `Seat ${p.seatNo}` : 'Auto-assigned at Check-in'}
                        </span>
                      </div>
                      <div>
                        <span className="text-muted-foreground block text-[11px]">Meal Preference:</span>
                        <span className="font-medium text-foreground">
                          {p.mealPreference}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Contact Info Summary */}
              <div className="border border-border rounded-xl p-4 space-y-2">
                <h4 className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                  Booking Confirmation will be sent to
                </h4>
                <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                  <div>
                    <span className="text-muted-foreground block text-[11px]">Email:</span>
                    <span className="font-bold text-foreground">
                      {contactInfo.email}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block text-[11px]">Mobile:</span>
                    <span className="font-bold text-foreground">
                      {contactInfo.countryCode} {contactInfo.phone}
                    </span>
                  </div>
                </div>
              </div>

              {/* Passenger Wallet Redemption Card */}
              {user ? (() => {
                const walletBal = Number(walletBalance ?? user?.walletBalance ?? 0);
                const redeemedPreview = Math.min(walletBal, Number(pricing.totalPayable || 0));
                const remainingPreview = Math.max(0, walletBal - Number(pricing.totalPayable || 0));

                return (
                  <div className={`p-4 rounded-xl border transition-all ${isWalletRedeemed && walletBal > 0
                      ? 'bg-emerald-500/10 border-emerald-500/30 ring-1 ring-emerald-500/25'
                      : 'bg-secondary/40 border-border'
                    }`}>
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5">
                        <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${isWalletRedeemed && walletBal > 0
                            ? 'bg-emerald-600 text-white'
                            : 'bg-secondary text-muted-foreground border border-border'
                          }`}>
                          <Wallet className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="text-xs font-bold text-foreground flex items-center gap-2 flex-wrap">
                            <span>Horizon-X Passenger Wallet</span>
                            {walletBal === 0 ? (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-secondary text-muted-foreground border border-border select-none">
                                ₹0 available
                              </span>
                            ) : (
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                                Balance: {formatInr(walletBal)}
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-muted-foreground mt-0.5">
                            {walletBal === 0
                              ? 'No wallet credits available. Full booking fare will be charged.'
                              : isWalletRedeemed
                                ? `${formatInr(redeemedPreview)} applied from wallet. Remaining balance: ${formatInr(remainingPreview)}`
                                : `Redeem up to ${formatInr(redeemedPreview)} to offset your ticket price.`}
                          </p>
                        </div>
                      </div>

                      {walletBal > 0 ? (
                        <div className="shrink-0">
                          {isWalletRedeemed ? (
                            <button
                              type="button"
                              onClick={() => setIsWalletRedeemed(false)}
                              className="px-3 py-1.5 rounded-lg text-xs font-bold text-destructive hover:bg-destructive/10 border border-destructive/30 transition-colors cursor-pointer flex items-center gap-1"
                            >
                              <X className="w-3.5 h-3.5" />
                              <span>Remove</span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setIsWalletRedeemed(true)}
                              className="px-3 py-1.5 rounded-lg text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition-all shadow-xs cursor-pointer flex items-center gap-1"
                            >
                              <Wallet className="w-3.5 h-3.5" />
                              <span>Redeem Balance</span>
                            </button>
                          )}
                        </div>
                      ) : (
                        <span
                          aria-disabled="true"
                          className="shrink-0 px-2.5 py-1 rounded-lg text-[11px] font-semibold text-muted-foreground bg-secondary/70 border border-border cursor-not-allowed select-none opacity-70"
                        >
                          Unavailable
                        </span>
                      )}
                    </div>
                  </div>
                );
              })() : (
                <div className="p-3.5 rounded-xl border border-border bg-secondary/40 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 text-muted-foreground">
                    <Wallet className="w-4 h-4 text-[#0066FF] dark:text-[#3B82F6]" />
                    <span>Have Horizon-X Passenger Wallet credits?</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      dispatch(setReviewModalOpen(false));
                      openGuestOnboardingModal(contactInfo.email || '', contactInfo.phone || '');
                    }}
                    className="text-[#0066FF] dark:text-[#3B82F6] font-bold hover:underline cursor-pointer"
                  >
                    Sign In to Redeem
                  </button>
                </div>
              )}

              {/* Payment Breakdown Summary */}
              {(() => {
                const origTotal = Number(pricing.totalPayable || 0);
                const currentBal = Number(walletBalance || 0);
                const redeemed = isWalletRedeemed ? Math.min(currentBal, origTotal) : 0;
                const netPayable = Math.max(0, origTotal - redeemed);

                return (
                  <div className="bg-[#0066FF]/5 dark:bg-[#3B82F6]/10 p-4 rounded-xl border border-[#0066FF]/20 space-y-2">
                    {isWalletRedeemed && redeemed > 0 && (
                      <div className="space-y-1.5 pb-2 border-b border-[#0066FF]/20 text-xs">
                        <div className="flex justify-between text-muted-foreground">
                          <span>Total Booking Fare</span>
                          <span className="font-semibold text-foreground">{formatInr(origTotal)}</span>
                        </div>
                        <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-medium">
                          <span className="flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Wallet Balance Redeemed
                          </span>
                          <span className="font-bold">-{formatInr(redeemed)}</span>
                        </div>
                      </div>
                    )}
                    <div className="flex items-center justify-between">
                      <div>
                        <span className="text-xs text-muted-foreground block font-semibold">
                          Final Payable Amount
                        </span>
                        <span className="text-[11px] text-muted-foreground">
                          {isWalletRedeemed && redeemed > 0
                            ? 'Updated net balance payable after wallet deduction'
                            : 'Includes flight fare, platform fee & active selections'}
                        </span>
                      </div>
                      <div className="text-2xl font-black text-[#0066FF] dark:text-[#3B82F6]">
                        {formatInr(netPayable)}
                      </div>
                    </div>
                  </div>
                );
              })()}

              {/* Error Message if API fails */}
              {ui.errorMessage && (
                <div className="p-3 bg-destructive/10 border border-destructive/30 rounded-xl text-xs text-destructive flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{ui.errorMessage}</span>
                </div>
              )}

            </div>

            {/* Modal Actions */}
            {(() => {
              const origTotal = Number(pricing.totalPayable || 0);
              const currentBal = Number(walletBalance || 0);
              const redeemed = isWalletRedeemed ? Math.min(currentBal, origTotal) : 0;
              const netPayable = Math.max(0, origTotal - redeemed);

              return (
                <div className="pt-4 border-t border-border flex items-center justify-end gap-3">
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => dispatch(setReviewModalOpen(false))}
                    disabled={ui.isSubmitting || isConnectingStripe}
                    className="text-xs font-semibold"
                  >
                    Edit Details
                  </Button>

                  <Button
                    type="button"
                    id="completePaymentBtn"
                    variant="default"
                    onClick={handleCompletePayment}
                    disabled={ui.isSubmitting || isConnectingStripe}
                    className="text-xs font-bold bg-[#0066FF] hover:bg-[#0052CC] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] text-white"
                  >
                    {ui.isSubmitting || isConnectingStripe ? (
                      <>
                        <span className="inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span>
                        <span>{netPayable === 0 ? 'Confirming with Wallet...' : 'Connecting to Stripe...'}</span>
                      </>
                    ) : (
                      <>
                        {netPayable === 0 ? <CheckCircle2 className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                        <span>
                          {netPayable === 0
                            ? 'Confirm Booking (Paid via Wallet)'
                            : `Pay ${formatInr(netPayable)} with Stripe`}
                        </span>
                      </>
                    )}
                  </Button>
                </div>
              );
            })()}

          </div>
        </div>
      )}

      {/* ==============================================================
         4A. SEAT SELECTION PREFERENCE PROMPT MODAL (OTA Flow)
         ============================================================== */}
      {isSeatPromptOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-card border border-border text-foreground rounded-2xl max-w-md w-full p-6 shadow-2xl relative">
            <button
              type="button"
              onClick={() => setIsSeatPromptOpen(false)}
              className="absolute top-4 right-4 text-muted-foreground hover:text-foreground p-1.5 rounded-full hover:bg-secondary transition cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>

            <div className="w-12 h-12 rounded-full bg-[#0066FF]/10 dark:bg-[#3B82F6]/20 text-[#0066FF] dark:text-[#3B82F6] flex items-center justify-center mb-4">
              <Armchair className="w-6 h-6" />
            </div>

            <h3 className="text-lg font-black text-foreground">
              Seat Selection Preference
            </h3>
            <p className="text-xs text-muted-foreground mt-2 leading-relaxed">
              You haven&apos;t selected seats for all passengers. Would you like to pick your seats manually on the aircraft cabin map now, or proceed with free auto-assignment at check-in?
            </p>

            <div className="mt-6 space-y-3">
              <button
                type="button"
                onClick={() => {
                  setIsSeatPromptOpen(false);
                  dispatch(setSeatMapModalOpen({ isOpen: true, paxIndex: 0 }));
                }}
                className="w-full py-3 px-4 rounded-xl bg-[#0066FF] hover:bg-[#0052CC] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] text-white text-xs font-bold transition shadow-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Armchair className="w-4 h-4" />
                <span>Select Seats on Aircraft Map</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  dispatch(autoAssignAllSeats());
                  setIsSeatPromptOpen(false);
                  dispatch(setReviewModalOpen(true));
                }}
                className="w-full py-3 px-4 rounded-xl border border-border hover:bg-secondary text-foreground text-xs font-bold transition cursor-pointer flex items-center justify-center gap-2"
              >
                <Shuffle className="w-4 h-4" />
                <span>Auto-Assign Free Seats & Continue</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ==============================================================
         4B. GUEST SIGN-IN & ONBOARDING DIALOG (Requirement 5)
         ============================================================== */}
      {isGuestAuthModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="bg-card border border-border text-foreground rounded-2xl max-w-md w-full p-6 shadow-2xl relative">

            {/* Close button */}
            <button
              type="button"
              onClick={handleCloseGuestModal}
              className="absolute top-4 right-4 text-muted-foreground hover:text-foreground p-1.5 rounded-full hover:bg-secondary transition cursor-pointer"
              aria-label="Close"
            >
              <X className="w-4 h-4" />
            </button>

            {/* Step 1: Prompt to complete onboarding with both Email and Phone */}
            {guestAuthStep === 'prompt' && (
              <div className="space-y-4">
                <div className="w-12 h-12 rounded-full bg-[#0066FF]/10 dark:bg-[#3B82F6]/20 text-[#0066FF] dark:text-[#3B82F6] flex items-center justify-center">
                  <ShieldCheck className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="text-lg font-black text-foreground">
                    Sign Up &amp; Complete Booking
                  </h3>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                    Enter both your email and mobile number to manage your itinerary, receive real-time boarding pass updates, and unlock seamless web check-in.
                  </p>
                </div>

                <div className="space-y-3 pt-1">
                  <div>
                    <label className="block text-xs font-semibold text-foreground mb-1">
                      Email Address <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="email"
                      value={guestEmail}
                      onChange={(e) => {
                        setGuestEmail(e.target.value);
                        setGuestAuthError('');
                      }}
                      placeholder="e.g. alex@example.com"
                      className="w-full rounded-lg border border-border px-3.5 py-2.5 text-sm bg-background text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:border-[#0066FF] dark:focus:border-[#3B82F6]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-foreground mb-1">
                      Mobile Number <span className="text-red-500">*</span>
                    </label>
                    <div className="flex">
                      <CountryCodeSelect
                        id="guestCountryCode"
                        showLabel={false}
                        value={guestCountryIso}
                        onChange={(country) => {
                          setGuestCountryIso(country.iso);
                          setGuestCountryCode(country.code);
                          setGuestAuthError('');
                        }}
                        buttonClassName="!h-[42px] !rounded-l-lg !rounded-r-none !border-r-0 !min-w-[100px] !bg-secondary"
                      />
                      <input
                        type="tel"
                        maxLength={15}
                        value={guestPhone}
                        onChange={(e) => {
                          setGuestPhone(e.target.value.replace(/\D/g, ''));
                          setGuestAuthError('');
                        }}
                        placeholder={guestCountryCode === '+91' ? '10-digit mobile number' : 'Mobile number'}
                        className="w-full rounded-r-lg border border-border px-3.5 py-2.5 text-sm bg-background text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:border-[#0066FF] dark:focus:border-[#3B82F6]"
                      />
                    </div>
                  </div>

                  {guestAuthError && (
                    <div className="p-2.5 bg-destructive/10 border border-destructive/30 rounded-lg text-destructive text-xs flex items-center gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span>{guestAuthError}</span>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={handleCloseGuestModal}
                    className="px-4 py-3 rounded-xl border border-border text-xs font-semibold text-foreground hover:bg-secondary cursor-pointer transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => handleGuestSendOtp(false)}
                    disabled={guestAuthLoading || !guestEmail.trim() || !guestPhone.trim() || otpResendCount >= OTP_MAX_RESENDS || otpResendTimer > 0}
                    className="flex-1 py-3 px-4 rounded-xl bg-[#0066FF] hover:bg-[#0052CC] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] text-white text-xs font-bold transition shadow-sm disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <span>
                      {guestAuthLoading
                        ? 'Sending Verification Codes...'
                        : otpResendTimer > 0
                          ? `Wait ${otpResendTimer}s for New OTP`
                          : 'Get OTP'}
                    </span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Step 2: Dual 4-Digit Phone + Email OTP Boxes + Smart Rate Limiting */}
            {guestAuthStep === 'otp' && (
              <form onSubmit={handleGuestVerifyOtp} className="space-y-4">
                <div>
                  <h3 className="text-base font-black text-foreground">
                    Enter Verification Codes
                  </h3>
                  <p className="text-xs text-muted-foreground mt-1">
                    Enter the 4-digit OTPs sent to <strong className="text-foreground">{guestCountryCode} {guestPhone}</strong> and <strong className="text-foreground">{guestEmail}</strong>.
                  </p>
                </div>

                <div className="space-y-4">
                  <OtpDigitRow
                    label="Enter 4-digit OTP sent to your phone"
                    sublabel={`${guestCountryCode} ${guestPhone}`}
                    labelPrefix="Phone"
                    value={guestPhoneOtp}
                    onChange={(val) => {
                      setGuestPhoneOtp(val);
                      setGuestAuthError('');
                    }}
                    refsArray={phoneOtpInputRefs}
                    onComplete={() => emailOtpInputRefs.current[0]?.focus()}
                    hasError={Boolean(guestAuthError)}
                    onEnterSubmit={() => {
                      if (/^\d{4}$/.test(guestPhoneOtp) && /^\d{4}$/.test(guestEmailOtp)) {
                        handleGuestVerifyOtp();
                      }
                    }}
                  />

                  <OtpDigitRow
                    label="Enter 4-digit OTP sent to your email"
                    sublabel={guestEmail}
                    labelPrefix="Email"
                    value={guestEmailOtp}
                    onChange={(val) => {
                      setGuestEmailOtp(val);
                      setGuestAuthError('');
                    }}
                    refsArray={emailOtpInputRefs}
                    hasError={Boolean(guestAuthError)}
                    onEnterSubmit={() => {
                      if (/^\d{4}$/.test(guestPhoneOtp) && /^\d{4}$/.test(guestEmailOtp)) {
                        handleGuestVerifyOtp();
                      }
                    }}
                  />

                  <div className="flex items-center justify-end pt-1 border-t border-border">
                    <button
                      type="button"
                      disabled={otpResendTimer > 0 || otpResendCount >= OTP_MAX_RESENDS || guestAuthLoading}
                      onClick={() => handleGuestSendOtp(true)}
                      className="text-xs font-bold text-[#0066FF] dark:text-[#3B82F6] hover:underline disabled:opacity-50 disabled:no-underline cursor-pointer disabled:cursor-not-allowed"
                    >
                      {otpResendCount >= OTP_MAX_RESENDS
                        ? 'Resend limit reached'
                        : otpResendTimer > 0
                          ? `Resend OTP in ${otpResendTimer}s`
                          : 'Resend OTP'}
                    </button>
                  </div>

                  {guestAuthError && (
                    <p className="text-destructive text-xs text-center">{guestAuthError}</p>
                  )}
                </div>

                <div className="flex items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={handleCloseGuestModal}
                    className="px-3.5 py-2.5 rounded-lg border border-border text-xs font-semibold text-foreground hover:bg-secondary cursor-pointer transition"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => setGuestAuthStep('prompt')}
                    className="px-3.5 py-2.5 rounded-lg border border-border text-xs font-semibold text-foreground hover:bg-secondary cursor-pointer transition"
                  >
                    Change
                  </button>
                  <button
                    type="submit"
                    disabled={guestAuthLoading || !/^\d{4}$/.test(guestPhoneOtp) || !/^\d{4}$/.test(guestEmailOtp)}
                    className="flex-1 py-2.5 px-4 rounded-lg bg-[#0066FF] hover:bg-[#0052CC] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] text-white text-xs font-bold transition shadow-sm active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2 cursor-pointer"
                  >
                    {guestAuthLoading ? 'Verifying...' : 'Complete Onboarding & Proceed'}
                  </button>
                </div>
              </form>
            )}

            {guestAuthStep === 'success' && (
              <div className="space-y-4 text-center py-2">
                <div className="w-14 h-14 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <div>
                  <h3 className="text-base font-black text-foreground">
                    Onboarding complete!
                  </h3>
                  <p className="text-xs text-muted-foreground mt-1">
                    {guestAuthSuccessMsg || 'You are signed in. Please complete your booking.'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsGuestAuthModalOpen(false);
                    dispatch(setReviewModalOpen(true));
                  }}
                  className="w-full py-3 px-4 rounded-xl bg-[#0066FF] hover:bg-[#0052CC] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] text-white text-xs font-bold transition shadow-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>Review Booking & Proceed to Payment</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            )}

          </div>
        </div>
      )}

      {/* ==============================================================
         4B-2. CHECKOUT LOGOUT GUARD CONFIRMATION MODAL (Bug 2 Fix)
         ============================================================== */}
      {isLogoutModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs animate-fadeIn">
          <div className="bg-card border border-border text-foreground rounded-2xl max-w-md w-full p-6 shadow-2xl space-y-4 text-left">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-foreground">
                  Ongoing Booking
                </h3>
                <p className="text-xs text-muted-foreground mt-1">
                  You have an ongoing booking, are you sure you want to logout?
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
              <Button
                type="button"
                variant="outline"
                onClick={() => setIsLogoutModalOpen(false)}
                className="text-xs font-semibold"
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="destructive"
                onClick={handleConfirmLogout}
                className="text-xs font-semibold"
              >
                Logout anyway
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* ==============================================================
         4C. CONFIRMED FLIGHT TICKET BOOKING MODAL (Requirement 1)
         ============================================================== */}
      <ConfirmedBookingModal
        isOpen={ui.isSuccessModalOpen}
        onClose={() => dispatch(setSuccessModalOpen(false))}
        pnrOverride={searchParams.get('pnr')}
      />

      {/* ==============================================================
         4D. DECLINED PAYMENT MODAL (Requirement 2)
         ============================================================== */}
      <DeclinedPaymentModal
        isOpen={ui.isDeclinedModalOpen}
        onClose={() => {
          dispatch(closePaymentModals());
          dispatch(resetPaymentState());
        }}
        onReviewBooking={() => {
          dispatch(closePaymentModals());
          dispatch(resetPaymentState());
          dispatch(setReviewModalOpen(true));
        }}
        onTryAgain={() => {
          dispatch(closePaymentModals());
          dispatch(resetPaymentState());
          executePaymentCheckout();
        }}
        isRetrying={ui.isSubmitting}
        message={bookingState.payment?.errorMessage || ui.errorMessage}
      />

      {/* ==============================================================
         5. FOOTER (Watermelon UI Semantic Surface)
         ============================================================== */}
      <footer className="border-t border-border bg-card/80 text-muted-foreground mt-auto py-12 px-4 md:px-8 transition-colors">
        <div className="max-w-[1200px] mx-auto flex flex-col md:flex-row justify-between items-center gap-6">
          <div className="flex flex-col sm:flex-row items-center gap-4">
            <span className="text-xl font-bold tracking-tight text-[#0066FF] dark:text-[#3B82F6]">
              Horizon-X
            </span>
            <span className="text-xs text-muted-foreground">
              © 2026 Horizon-X. All rights reserved.
            </span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-6 text-xs text-muted-foreground">
            <Link to="/flights" className="hover:text-[#0066FF] dark:hover:text-[#3B82F6] transition-colors">Help Center</Link>
            <Link to="/flights" className="hover:text-[#0066FF] dark:hover:text-[#3B82F6] transition-colors">About Us</Link>
            <Link to="/flights" className="hover:text-[#0066FF] dark:hover:text-[#3B82F6] transition-colors">Terms of Service</Link>
            <Link to="/flights" className="hover:text-[#0066FF] dark:hover:text-[#3B82F6] transition-colors">Privacy Policy</Link>
            <Link to="/flights" className="hover:text-[#0066FF] dark:hover:text-[#3B82F6] transition-colors">Contact</Link>
          </div>
        </div>
      </footer>

    </div>
  );
}
