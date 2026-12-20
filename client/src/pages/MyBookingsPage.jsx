import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import {
  PlaneTakeoff,
  Plane,
  Ticket,
  Wallet,
  LogOut,
  User,
  Search,
  ReceiptText,
  XCircle,
  CheckCircle2,
  Undo2,
  Download,
  Loader2,
  X,
  AlertCircle,
  Frown,
  Ban,
  CreditCard,
  Info,
  UserCheck,
  ShieldCheck
} from 'lucide-react';
import { resetBooking } from '../store/bookingSlice';
import { USER_ENDPOINTS } from '../services/api';
import { Button, Badge, Card, Input } from '../components/ui';
import ThemeToggle from '../components/ThemeToggle';
import {
  downloadTicketPdf,
  downloadBoardingPassPdf,
  savePdfBlobToDevice,
  generateSvgBarcode,
  generate2DMatrixBarcodeSvg,
  getAirlineLogo,
  getSsrMealCode,
  AIRPORT_DIRECTORY,
  resolveTerminalByAirportAndCarrier,
  calculateFlightTimes,
  formatCleanMealName,
  cleanTimeDisplay,
  cleanIssueDate
} from '../utils/pdfGenerator';

function maskEmailHint(email) {
  if (!email || !email.includes('@')) return '';
  const [local, domain] = email.split('@');
  if (local.length <= 2) return `${local[0] || '*'}***@${domain}`;
  return `${local.slice(0, 2)}${'*'.repeat(Math.min(4, local.length - 2))}@${domain}`;
}

function extractMobileLast4(phone) {
  if (!phone) return '';
  const digits = String(phone).replace(/[^0-9]/g, '');
  return digits.length >= 4 ? digits.slice(-4) : '';
}

export default function MyBookingsPage({ defaultTab = 'ALL' }) {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState(defaultTab);
  const [searchQuery, setSearchQuery] = useState('');

  // User state for header cluster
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

  const handleSignOut = () => {
    localStorage.removeItem('hx_user_token');
    localStorage.removeItem('hx_user_profile');
    sessionStorage.removeItem('hx_user_token');
    sessionStorage.removeItem('hx_user_profile');
    sessionStorage.removeItem('hx_journey_details');
    sessionStorage.removeItem('hx_stripe_pending');
    dispatch(resetBooking());
    setUser(null);
    setWalletBalance(null);
    setBookings([]);
    sessionStorage.setItem('hx_toast_message', 'Logged out successfully');
    navigate('/', { replace: true, state: { toastMessage: 'Logged out successfully' } });
  };

  // Modals state
  const [selectedBooking, setSelectedBooking] = useState(null); // for Details modal
  const [previewDoc, setPreviewDoc] = useState(null); // { type: 'TICKET'|'BOARDING_PASS', pnr, data, htmlUrl }
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [isCheckinOpen, setIsCheckinOpen] = useState(defaultTab === 'checkin');

  // Passenger Wallet & Cancellation State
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
  const [feeConfig, setFeeConfig] = useState({ cancellationFee: 1500, platformFee: 250 });
  const [cancellationReasons, setCancellationReasons] = useState([
    { reasonCode: 'CHANGE_OF_PLANS', reasonText: 'Change of travel plans or schedule' },
    { reasonCode: 'MEDICAL_EMERGENCY', reasonText: 'Medical emergency / health condition' },
    { reasonCode: 'FLIGHT_TIMING_INCONVENIENT', reasonText: 'Flight schedule inconvenient or rescheduled' },
    { reasonCode: 'FOUND_BETTER_FARE', reasonText: 'Found alternate flight or preferred airline' },
    { reasonCode: 'PERSONAL_EMERGENCY', reasonText: 'Urgent personal or family emergency' },
    { reasonCode: 'WEATHER_OR_TRAVEL_ADVISORY', reasonText: 'Adverse weather or travel advisory' },
    { reasonCode: 'OTHER', reasonText: 'Other reasons' }
  ]);
  const [isCancelRefundOpen, setIsCancelRefundOpen] = useState(false);
  const [selectedBookingToCancel, setSelectedBookingToCancel] = useState(null);
  const [cancelReason, setCancelReason] = useState('CHANGE_OF_PLANS');
  const [refundMode, setRefundMode] = useState('WALLET');
  const [isCancelling, setIsCancelling] = useState(false);
  const [toast, setToast] = useState(null);

  // Checkin form state
  const [checkinForm, setCheckinForm] = useState({ pnr: '', lastName: '', email: '', mobileLast4: '' });
  const [checkinLoading, setCheckinLoading] = useState(false);
  const [checkinError, setCheckinError] = useState('');
  const [checkinSuccess, setCheckinSuccess] = useState(null);
  const [showCheckinOptionalFields, setShowCheckinOptionalFields] = useState(false);
  const [checkinPrefillMasked, setCheckinPrefillMasked] = useState(null);

  const openCheckinModal = (booking = null) => {
    setCheckinSuccess(null);
    setCheckinError('');
    if (booking) {
      const preEmail = booking.contactInfo?.email || '';
      const preMobileLast4 = extractMobileLast4(booking.contactInfo?.phone);
      setCheckinForm({
        pnr: booking.pnr || '',
        lastName: booking.passengers?.[0]?.lastName || '',
        email: preEmail,
        mobileLast4: preMobileLast4
      });
      setCheckinPrefillMasked({
        email: maskEmailHint(preEmail),
        mobileLast4: preMobileLast4 ? `••••${preMobileLast4}` : ''
      });
      setShowCheckinOptionalFields(false);
    } else {
      setCheckinForm({ pnr: '', lastName: '', email: '', mobileLast4: '' });
      setCheckinPrefillMasked(null);
      setShowCheckinOptionalFields(false);
    }
    setSelectedBooking(null);
    setIsCheckinOpen(true);
  };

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
      console.error('Failed to load wallet:', err);
    }
  };

  const fetchFeeConfig = async () => {
    try {
      const res = await fetch(USER_ENDPOINTS.FEE_CONFIG);
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.data) {
          setFeeConfig({
            cancellationFee: Number(json.data.cancellationFee || 1500),
            platformFee: Number(json.data.platformFee || 250)
          });
        }
      }
    } catch (err) {
      console.error('Failed to load fee config:', err);
    }
  };

  const fetchCancellationReasons = async () => {
    try {
      const res = await fetch(USER_ENDPOINTS.CANCELLATION_REASONS);
      if (res.ok) {
        const json = await res.json();
        if (json.success && Array.isArray(json.data) && json.data.length > 0) {
          setCancellationReasons(json.data);
        }
      }
    } catch (err) {
      console.error('Failed to load cancellation reasons:', err);
    }
  };

  const fetchBookings = async () => {
    try {
      setLoading(true);
      const token = localStorage.getItem('hx_user_token') || sessionStorage.getItem('hx_user_token');
      if (!token) {
        setBookings([]);
        return;
      }

      const authHeader = token.startsWith('Bearer ') ? token : `Bearer ${token}`;
      const res = await fetch(USER_ENDPOINTS.BOOKINGS, {
        headers: {
          'Authorization': authHeader
        }
      });
      if (res.status === 401) {
        // Expired Session or Cleared Database Recovery (TC-STATE-03)
        localStorage.removeItem('hx_user_token');
        localStorage.removeItem('hx_user_profile');
        sessionStorage.removeItem('hx_user_token');
        sessionStorage.removeItem('hx_user_profile');
        sessionStorage.removeItem('hx_journey_details');
        dispatch(resetBooking());
        setUser(null);
        setWalletBalance(null);
        setBookings([]);
        setLoading(false);
        return;
      }
      const json = await res.json();
      if (json.success && Array.isArray(json.data)) {
        // Exclude pending payment bookings (Requirement 1)
        const confirmedBookings = json.data.filter(
          b => b.status !== 'PENDING_PAYMENT' && b.paymentStatus !== 'UNPAID'
        );
        setBookings(confirmedBookings);
      } else {
        setBookings([]);
      }
    } catch (err) {
      console.error('Failed to load bookings:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBookings();
    fetchWallet();
    fetchFeeConfig();
    fetchCancellationReasons();
  }, []);

  useEffect(() => {
    document.title = isCheckinOpen ? 'Web Check-in | Horizon-X' : 'My Bookings | Horizon-X';
  }, [isCheckinOpen]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(timer);
  }, [toast]);

  const handleOpenCancelRefund = (booking = null) => {
    if (!user) {
      navigate('/signin', { state: { from: '/bookings' } });
      return;
    }
    if (booking) {
      setSelectedBookingToCancel(booking);
      setSelectedBooking(null);
    } else {
      const eligible = bookings.filter(b => b.status === 'CONFIRMED' || b.status === 'PAID');
      setSelectedBookingToCancel(eligible[0] || null);
    }
    setCancelReason('CHANGE_OF_PLANS');
    setRefundMode('WALLET');
    setIsCancelRefundOpen(true);
  };

  const handleConfirmCancellation = async () => {
    if (!selectedBookingToCancel) return;

    if (selectedBookingToCancel.isCheckedIn) {
      setToast({
        type: 'error',
        message: 'Please cancel your web check-in before cancelling this booking.'
      });
      return;
    }

    if (!refundMode) {
      setToast({
        type: 'error',
        message: 'Please select a refund destination (Wallet or Original Payment Source).'
      });
      return;
    }

    setIsCancelling(true);
    try {
      const token = localStorage.getItem('hx_user_token') || sessionStorage.getItem('hx_user_token');
      const authHeader = token ? (token.startsWith('Bearer ') ? token : `Bearer ${token}`) : '';

      const res = await fetch(USER_ENDPOINTS.CANCEL_BOOKING_PNR(selectedBookingToCancel.pnr), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': authHeader
        },
        body: JSON.stringify({
          pnr: selectedBookingToCancel.pnr,
          reason: cancelReason,
          refundTo: refundMode,
          cancel: true
        })
      });

      const data = await res.json();
      if (!res.ok) {
        setToast({
          type: 'error',
          message: data.error || 'Failed to cancel booking.'
        });
        setIsCancelling(false);
        return;
      }

      // Dynamic refund amount formula: Total amount charged during booking - cancellation fee (capped from the admin)
      const calculatedRefund = Math.max(0, Number(selectedBookingToCancel.totalAmount) - feeConfig.cancellationFee);
      const refundAmt = data.data?.refundBreakup?.refundAmount ?? calculatedRefund;

      // Static sandbox refund confirmation message
      const toastMsg = refundMode === 'WALLET'
        ? `Booking cancelled successfully. Refund of ₹${refundAmt.toLocaleString('en-IN')} credited to your Horizon-X Wallet.`
        : `Booking cancelled successfully. Refund of ₹${refundAmt.toLocaleString('en-IN')} will be credited to your original payment source within 5-7 business days.`;

      setToast({
        type: 'success',
        message: toastMsg
      });

      // Update wallet balance if refunded to wallet
      if (refundMode === 'WALLET') {
        if (data.data?.updatedWalletBalance !== undefined) {
          setWalletBalance(Number(data.data.updatedWalletBalance));
        } else {
          setWalletBalance(prev => (prev || 0) + refundAmt);
        }
      }

      setIsCancelRefundOpen(false);
      setSelectedBookingToCancel(null);
      fetchBookings();
    } catch (err) {
      setToast({
        type: 'error',
        message: 'Error processing cancellation: ' + err.message
      });
    } finally {
      setIsCancelling(false);
    }
  };

  const handleCancelCheckinFromCancelModal = async (booking) => {
    const paxLastName = booking.passengers?.[0]?.lastName || 'TRAVELER';
    try {
      const res = await fetch(USER_ENDPOINTS.CANCEL_CHECKIN, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pnr: booking.pnr, lastName: paxLastName })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setToast({ type: 'error', message: data.error || 'Failed to cancel check-in.' });
      } else {
        setToast({ type: 'success', message: 'Web check-in successfully cancelled. You can now proceed with your cancellation.' });
        setSelectedBookingToCancel(prev => prev ? { ...prev, isCheckedIn: false } : null);
        fetchBookings();
      }
    } catch (err) {
      setToast({ type: 'error', message: 'Error cancelling check-in: ' + err.message });
    }
  };

  const handleOpenTicket = async (pnr) => {
    try {
      const jsonRes = await fetch(USER_ENDPOINTS.TICKET(pnr, 'json'), { cache: 'no-store' });
      const jsonData = await jsonRes.json();

      setPreviewDoc({
        type: 'TICKET',
        pnr,
        title: `E-Ticket Receipt (PNR: ${pnr})`,
        data: jsonData.data,
        htmlUrl: USER_ENDPOINTS.TICKET(pnr, 'html')
      });
    } catch (err) {
      alert('Unable to retrieve E-Ticket: ' + err.message);
    }
  };

  const handleOpenBoardingPass = async (pnr) => {
    try {
      const jsonRes = await fetch(USER_ENDPOINTS.BOARDING_PASS(pnr, 'json'), { cache: 'no-store' });
      const jsonData = await jsonRes.json();
      if (!jsonRes.ok) {
        alert(jsonData.error || 'Boarding pass is not available for this flight.');
        return;
      }

      setPreviewDoc({
        type: 'BOARDING_PASS',
        pnr,
        title: `Official Boarding Pass (PNR: ${pnr})`,
        data: jsonData.data,
        htmlUrl: USER_ENDPOINTS.BOARDING_PASS(pnr, 'html')
      });
    } catch (err) {
      alert('Unable to retrieve Boarding Pass: ' + err.message);
    }
  };

  // Download PDF Document with Path Selection (Requirement 7)
  const handleDownloadPdf = async () => {
    if (!previewDoc || !previewDoc.data) return;
    setIsDownloadingPdf(true);
    try {
      const pnr = previewDoc.pnr || previewDoc.data.pnr;
      const filename = previewDoc.type === 'TICKET' ? `ETicket-${pnr}.pdf` : `BoardingPass-${pnr}.pdf`;
      const endpoint = previewDoc.type === 'TICKET'
        ? USER_ENDPOINTS.TICKET(pnr, 'pdf', true)
        : USER_ENDPOINTS.BOARDING_PASS(pnr, 'pdf', true);

      let downloadedViaServer = false;
      try {
        const res = await fetch(endpoint);
        const contentType = res.headers.get('content-type') || '';
        if (res.ok && contentType.includes('application/pdf')) {
          const blob = await res.blob();
          if (blob && blob.size > 0) {
            await savePdfBlobToDevice(blob, filename);
            downloadedViaServer = true;
          }
        }
      } catch (serverErr) {
        console.warn('Server-side PDF endpoint unavailable, falling back to client engine:', serverErr);
      }

      // Fallback to client generator if server endpoint didn't deliver
      if (!downloadedViaServer) {
        if (previewDoc.type === 'TICKET') {
          await downloadTicketPdf(previewDoc.data);
        } else {
          await downloadBoardingPassPdf(previewDoc.data);
        }
      }
    } catch (err) {
      console.error('PDF generation error:', err);
      alert('Could not download PDF: ' + err.message);
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const handleCheckinSubmit = async (e) => {
    e.preventDefault();
    setCheckinLoading(true);
    setCheckinError('');
    setCheckinSuccess(null);

    try {
      const res = await fetch(USER_ENDPOINTS.WEB_CHECKIN, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(checkinForm)
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        setCheckinError(data.error || 'Web check-in failed. Please verify your PNR and Last Name.');
      } else {
        setCheckinSuccess(data.data);
        fetchBookings(); // Refresh bookings state
      }
    } catch (err) {
      setCheckinError('Connection error while contacting check-in desk: ' + err.message);
    } finally {
      setCheckinLoading(false);
    }
  };

  const handleCancelCheckin = async (pnr, lastName) => {
    if (!window.confirm(`Are you sure you want to cancel web check-in for PNR ${pnr}? Your boarding pass will be revoked and you will be offloaded from the active manifest.`)) {
      return;
    }

    try {
      const res = await fetch(USER_ENDPOINTS.CANCEL_CHECKIN, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pnr, lastName: lastName || 'TRAVELER' })
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        alert(data.error || 'Failed to cancel check-in.');
      } else {
        alert(data.message || 'Web check-in successfully cancelled. Boarding pass revoked.');
        setSelectedBooking(null);
        fetchBookings();
      }
    } catch (err) {
      alert('Error contacting check-in control: ' + err.message);
    }
  };

  const filteredBookings = bookings.filter(b => {
    const isCancelled = String(b.status || '').toUpperCase() === 'CANCELLED' || String(b.classification || '').toUpperCase() === 'CANCELLED' || String(b.paymentStatus || '').toUpperCase().startsWith('REFUNDED');
    if (activeTab === 'CURRENT' && (b.classification !== 'CURRENT' || isCancelled)) return false;
    if (activeTab === 'FUTURE' && (b.classification !== 'FUTURE' || isCancelled)) return false;
    if (activeTab === 'COMPLETED' && b.status !== 'COMPLETED' && b.classification !== 'COMPLETED' && b.classification !== 'PAST') return false;
    if (activeTab === 'CANCELLED' && !isCancelled) return false;

    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase().trim();
    const pnrMatch = b.pnr?.toLowerCase().includes(q);
    const originMatch = b.journey?.origin?.toLowerCase().includes(q);
    const destMatch = b.journey?.destination?.toLowerCase().includes(q);
    const paxMatch = b.passengers?.some(p =>
      `${p.firstName} ${p.lastName}`.toLowerCase().includes(q)
    );
    return pnrMatch || originMatch || destMatch || paxMatch;
  });

  return (
    <div className="bg-background text-foreground font-sans min-h-screen transition-colors">

      {/* Top Navbar (Watermelon UI) */}
      <header className="fixed top-0 left-0 w-full z-40 bg-card/90 backdrop-blur-md border-b border-border h-16 transition-colors">
        <div className="max-w-[1200px] mx-auto px-6 md:px-10 h-full flex items-center justify-between">
          <div className="flex items-center gap-8">
            <Link to="/" className="text-xl sm:text-2xl font-bold text-[#0066FF] dark:text-[#3B82F6] tracking-tight flex items-center gap-2">
              <PlaneTakeoff className="w-5 h-5" />
              <span>Horizon-X</span>
            </Link>
            <nav className="hidden md:flex items-center gap-6 text-[15px]">
              <Link to="/flights" className="text-muted-foreground hover:text-[#0066FF] dark:hover:text-[#3B82F6] font-medium transition-colors">Flights</Link>
              <span className="text-[#0066FF] dark:text-[#3B82F6] font-bold border-b-2 border-[#0066FF] dark:border-[#3B82F6] pb-1">My Bookings</span>
              <Link to="/#offers" className="text-muted-foreground hover:text-[#0066FF] dark:hover:text-[#3B82F6] font-medium transition-colors">Offers</Link>
              <Link to="/#deals" className="text-muted-foreground hover:text-[#0066FF] dark:hover:text-[#3B82F6] font-medium transition-colors">Deals</Link>
              <Link to="/#support" className="text-muted-foreground hover:text-[#0066FF] dark:hover:text-[#3B82F6] font-medium transition-colors">Support</Link>
            </nav>
          </div>
          <div className="flex items-center gap-2.5 sm:gap-3">
            <ThemeToggle showLabel={false} />

            <button
              type="button"
              onClick={() => openCheckinModal(null)}
              className="bg-[#0066FF] hover:bg-[#0052CC] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] text-white h-9 px-3.5 rounded-lg font-semibold text-xs sm:text-sm transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Ticket className="w-4 h-4" />
              <span>Web Check-in</span>
            </button>

            {user ? (
              <div className="flex items-center gap-2.5">
                {walletBalance !== null && (
                  <div
                    title="Horizon-X Passenger Wallet Balance"
                    className="flex items-center gap-1.5 px-2.5 py-1.5 bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300 rounded-lg text-xs font-bold shadow-2xs"
                  >
                    <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span>Wallet: ₹{Number(walletBalance ?? user?.walletBalance ?? 0).toLocaleString('en-IN')}</span>
                  </div>
                )}
                <div className="flex items-center gap-2 pl-2 border-l border-border">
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
                    className="text-xs text-muted-foreground hover:text-destructive transition-colors p-1.5 rounded-lg hover:bg-secondary cursor-pointer inline-flex items-center gap-1"
                  >
                    <LogOut className="w-4 h-4" />
                    <span className="sr-only">Sign Out</span>
                  </button>
                </div>
              </div>
            ) : (
              <Link
                to="/signin"
                state={{ from: '/bookings' }}
                className="bg-[#0066FF] hover:bg-[#0052CC] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] text-white text-xs sm:text-sm font-semibold h-9 px-4 rounded-lg shadow-xs transition-all flex items-center gap-1.5"
              >
                <User className="w-4 h-4" />
                <span>Sign In</span>
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-[1200px] mx-auto px-6 md:px-10 pt-28 pb-16">

        {/* Page Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-extrabold text-foreground tracking-tight">My Flight Journeys</h1>
            <p className="text-sm text-muted-foreground mt-1">Manage all your past, present, and upcoming flights in one place.</p>
          </div>

          {/* Quick Search */}
          <div className="relative w-full md:w-80">
            <Input
              type="text"
              placeholder="Search by PNR, passenger, or city..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-10 pr-4 bg-card border-border text-foreground"
            />
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex items-center gap-2 border-b border-border mb-8 overflow-x-auto pb-2.5">
          {[
            { id: 'ALL', label: 'All Journeys', count: bookings.length },
            { id: 'FUTURE', label: 'Upcoming', count: bookings.filter(b => (b.classification === 'FUTURE' || b.classification === 'UPCOMING') && String(b.status || '').toUpperCase() !== 'CANCELLED' && !String(b.paymentStatus || '').toUpperCase().startsWith('REFUNDED')).length },
            { id: 'CURRENT', label: 'Today', count: bookings.filter(b => b.classification === 'CURRENT' && String(b.status || '').toUpperCase() !== 'CANCELLED' && !String(b.paymentStatus || '').toUpperCase().startsWith('REFUNDED')).length },
            { id: 'COMPLETED', label: 'Completed', count: bookings.filter(b => b.status === 'COMPLETED' || b.classification === 'COMPLETED' || b.classification === 'PAST').length },
            { id: 'CANCELLED', label: 'Cancelled', count: bookings.filter(b => String(b.status || '').toUpperCase() === 'CANCELLED' || String(b.classification || '').toUpperCase() === 'CANCELLED' || String(b.paymentStatus || '').toUpperCase().startsWith('REFUNDED')).length }
          ].map(tab => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap transition-all flex items-center gap-2 cursor-pointer ${activeTab === tab.id
                  ? 'bg-[#0066FF] dark:bg-[#3B82F6] text-white shadow-xs'
                  : 'text-muted-foreground hover:bg-secondary hover:text-foreground'
                }`}
            >
              {tab.label}
              <Badge
                variant={activeTab === tab.id ? 'default' : 'secondary'}
                className={activeTab === tab.id ? 'bg-white/20 text-white border-transparent' : 'text-foreground bg-secondary border border-border'}
              >
                {tab.count}
              </Badge>
            </button>
          ))}
        </div>

        {/* Bookings Card List */}
        {loading ? (
          <div className="text-center py-24 text-muted-foreground">
            <div className="inline-block animate-spin w-8 h-8 border-4 border-[#0066FF] dark:border-[#3B82F6] border-t-transparent rounded-full mb-3"></div>
            <div>Retrieving flight manifests from ground control...</div>
          </div>
        ) : filteredBookings.length === 0 ? (
          <div className="bg-card text-card-foreground rounded-2xl border border-border p-12 text-center shadow-xs">
            <PlaneTakeoff className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
            <h3 className="text-lg font-bold text-foreground mb-1">No flight bookings found</h3>
            <p className="text-sm text-muted-foreground mb-6">You don&apos;t have any reservations matching this filter.</p>
            <Link to="/" className="inline-flex items-center justify-center bg-[#0066FF] hover:bg-[#0052CC] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] text-white h-10 px-5 rounded-lg font-semibold text-sm transition-colors shadow-xs">
              Search & Book Flights
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredBookings.map(card => {
              const formatUtcDate = (iso) => {
                if (!iso) return 'N/A';
                const d = new Date(iso);
                return isNaN(d.getTime()) ? 'N/A' : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
              };
              const formatUtcTime = (iso) => {
                if (!iso) return '';
                const d = new Date(iso);
                if (isNaN(d.getTime())) return '';
                return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
              };
              const formatLegDuration = (mins) => {
                if (!mins) return '';
                const h = Math.floor(mins / 60);
                const m = mins % 60;
                return h > 0 ? `${h}h ${m}m` : `${m}m`;
              };

              const isRoundTripCard = card.tripType === 'ROUND_TRIP' && Boolean(card.journey.returnJourney);
              const dateStr = formatUtcDate(card.journey.departureTime);
              const timeStr = formatUtcTime(card.journey.departureTime);
              const retJourney = card.journey.returnJourney;
              const retDateStr = retJourney ? formatUtcDate(retJourney.departureTime) : null;
              const retTimeStr = retJourney ? formatUtcTime(retJourney.departureTime) : null;

              const getBadgeColor = (classification) => {
                switch (classification) {
                  case 'COMPLETED': return 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/30';
                  case 'CURRENT': return 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30';
                  case 'FUTURE': return 'bg-blue-500/10 text-[#0066FF] dark:text-[#3B82F6] border-blue-500/30';
                  case 'PAST': return 'bg-secondary text-muted-foreground border-border';
                  case 'CANCELLED': return 'bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/30';
                  default: return 'bg-secondary text-muted-foreground border-border';
                }
              };

              return (
                <div
                  key={card.id || card.pnr}
                  className="bg-card text-card-foreground rounded-2xl border border-border shadow-xs hover:shadow-md transition-all p-5 sm:p-6 flex flex-col justify-between"
                >
                  <div>
                    {/* Card Header */}
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className={`text-[11px] font-bold px-2.5 py-1 rounded-md border uppercase tracking-wider whitespace-nowrap ${getBadgeColor(card.classification)}`}>
                          {card.classification === 'FUTURE' ? 'UPCOMING' : card.classification}
                        </span>
                        <span className="text-[10px] font-bold px-2 py-1 rounded-md bg-secondary text-foreground border border-border uppercase tracking-wider whitespace-nowrap">
                          {isRoundTripCard ? 'Round Trip' : 'One Way'}
                        </span>
                      </div>
                      <span className="text-xs font-mono font-bold bg-[#0066FF]/10 dark:bg-[#3B82F6]/15 text-[#0066FF] dark:text-[#3B82F6] px-2.5 py-1 rounded-md border border-[#0066FF]/15 dark:border-[#3B82F6]/20 shrink-0 whitespace-nowrap">
                        PNR: {card.pnr}
                      </span>
                    </div>

                    {/* Flight Sector(s) */}
                    {isRoundTripCard ? (
                      <div className="space-y-3 mb-4 divide-y divide-border">
                        {[
                          {
                            label: 'Departure',
                            origin: card.journey.origin,
                            destination: card.journey.destination,
                            time: timeStr,
                            date: dateStr,
                            flightNumber: card.journey.flightNumber,
                            airline: card.journey.airline,
                            duration: card.journey.durationMinutes
                          },
                          {
                            label: 'Return',
                            origin: retJourney.origin,
                            destination: retJourney.destination,
                            time: retTimeStr,
                            date: retDateStr,
                            flightNumber: retJourney.flightNumber,
                            airline: retJourney.airline,
                            duration: retJourney.durationMinutes
                          }
                        ].map((leg) => (
                          <div key={leg.label} className="pt-3 first:pt-0">
                            <div className="flex items-center justify-between text-[10px] mb-1.5">
                              <span className="font-bold uppercase tracking-wider text-[#0066FF] dark:text-[#3B82F6]">
                                {leg.label} • {leg.airline}
                              </span>
                              <span className="text-muted-foreground font-medium">{leg.date}</span>
                            </div>
                            <div className="flex items-center justify-between">
                              <div>
                                <div className="text-xl font-black text-foreground">{leg.origin}</div>
                                <div className="text-[11px] text-muted-foreground">{leg.time}</div>
                              </div>
                              <div className="flex flex-col items-center">
                                <span className="text-[11px] text-muted-foreground">{leg.flightNumber}</span>
                                <span className="text-[#0066FF] dark:text-[#3B82F6] font-bold text-sm inline-flex items-center gap-1 my-0.5">
                                  <Plane className="w-3.5 h-3.5" />
                                  <span>→</span>
                                </span>
                                <span className="text-[10px] text-muted-foreground">{formatLegDuration(leg.duration)}</span>
                              </div>
                              <div className="text-right">
                                <div className="text-xl font-black text-foreground">{leg.destination}</div>
                                <div className="text-[11px] text-muted-foreground">{leg.airline}</div>
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="flex items-center justify-between mb-4">
                        <div>
                          <div className="text-2xl font-black text-foreground">{card.journey.origin}</div>
                          <div className="text-xs text-muted-foreground">{timeStr}</div>
                        </div>
                        <div className="flex flex-col items-center">
                          <span className="text-xs text-muted-foreground">{card.journey.flightNumber}</span>
                          <span className="text-[#0066FF] dark:text-[#3B82F6] font-bold text-base inline-flex items-center gap-1 my-0.5">
                            <Plane className="w-4 h-4" />
                            <span>→</span>
                          </span>
                          <span className="text-[10px] text-muted-foreground">{formatLegDuration(card.journey.durationMinutes)}</span>
                        </div>
                        <div className="text-right">
                          <div className="text-2xl font-black text-foreground">{card.journey.destination}</div>
                          <div className="text-xs text-muted-foreground">{card.journey.airline}</div>
                        </div>
                      </div>
                    )}

                    {/* Meta info */}
                    <div className="border-t border-border pt-3 grid grid-cols-2 gap-2 text-xs text-muted-foreground mb-4">
                      <div>
                        {isRoundTripCard ? 'Dates: ' : 'Date: '}
                        <strong className="text-foreground">
                          {isRoundTripCard ? `${dateStr} – ${retDateStr}` : dateStr}
                        </strong>
                      </div>
                      <div className="text-right">Class: <strong className="text-foreground">{card.cabinClass}</strong></div>
                      <div>Passengers: <strong className="text-foreground">{card.passengerCount} Pax</strong></div>
                      <div className="text-right font-bold text-foreground">₹{card.totalAmount.toLocaleString('en-IN')}</div>
                    </div>

                    {/* Check-in status badge if checked in */}
                    {card.isCheckedIn &&
                      String(card.status || '').toUpperCase() !== 'CANCELLED' &&
                      String(card.classification || '').toUpperCase() !== 'CANCELLED' &&
                      !String(card.paymentStatus || '').toUpperCase().startsWith('REFUNDED') && (
                        <div className="bg-emerald-500/10 border border-emerald-500/20 text-emerald-700 dark:text-emerald-300 text-xs px-2.5 py-1.5 rounded-lg mb-4 flex items-center gap-1.5 font-semibold">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          Web Check-in Completed
                        </div>
                      )}
                  </div>

                  {/* Actions */}
                  <div className="pt-3 border-t border-border flex gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedBooking(card)}
                      className="flex-1 bg-[#0066FF] hover:bg-[#0052CC] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] text-white h-9 px-3.5 rounded-lg font-semibold text-xs sm:text-sm transition-colors text-center cursor-pointer shadow-xs"
                    >
                      View Details
                    </button>
                    {card.isCheckedIn &&
                      String(card.status || '').toUpperCase() !== 'CANCELLED' &&
                      String(card.classification || '').toUpperCase() !== 'CANCELLED' &&
                      !String(card.paymentStatus || '').toUpperCase().startsWith('REFUNDED') && (
                        <button
                          type="button"
                          onClick={() => handleOpenBoardingPass(card.pnr)}
                          title="Quick View Boarding Pass"
                          className="bg-[#0066FF]/10 hover:bg-[#0066FF]/20 dark:bg-[#3B82F6]/15 dark:hover:bg-[#3B82F6]/25 text-[#0066FF] dark:text-[#3B82F6] border border-[#0066FF]/20 dark:border-[#3B82F6]/25 h-9 w-9 rounded-lg transition-colors flex items-center justify-center cursor-pointer"
                        >
                          <Ticket className="w-4 h-4" />
                        </button>
                      )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* ============================================================== */}
      {/* 1. BOOKING DETAILS MODAL */}
      {/* ============================================================== */}
      {selectedBooking && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-card text-card-foreground rounded-2xl max-w-2xl w-full p-5 sm:p-6 md:p-7 border border-border shadow-2xl my-auto max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-border mb-5">
              <div>
                <h2 className="text-lg sm:text-xl font-extrabold text-foreground">Flight Reservation Details</h2>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Booking Reference: <strong className="text-[#0066FF] dark:text-[#3B82F6] font-mono text-sm">{selectedBooking.pnr}</strong>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedBooking(null)}
                aria-label="Close reservation details"
                className="w-8 h-8 rounded-full bg-secondary hover:bg-secondary/80 text-muted-foreground hover:text-foreground flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Journey Status Banner */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-xl bg-secondary/60 border border-border mb-5">
              <div>
                <div className="text-[11px] text-muted-foreground uppercase font-semibold tracking-wider">Journey Classification</div>
                <div className="font-bold text-sm text-foreground mt-0.5">{selectedBooking.classification === 'FUTURE' ? 'UPCOMING' : selectedBooking.classification}</div>
              </div>
              <div>
                <div className="text-[11px] text-muted-foreground uppercase font-semibold tracking-wider">Status</div>
                <div className={`font-bold text-sm mt-0.5 ${selectedBooking.status === 'CANCELLED' ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                  {selectedBooking.status} ({selectedBooking.paymentStatus})
                </div>
              </div>
              <div className="sm:text-right">
                <div className="text-[11px] text-muted-foreground uppercase font-semibold tracking-wider">Total Fare</div>
                <div className="font-bold text-sm text-foreground mt-0.5">₹{selectedBooking.totalAmount.toLocaleString('en-IN')} {selectedBooking.currency}</div>
              </div>
            </div>

            {/* Passenger Details */}
            <div className="mb-5">
              <h4 className="text-xs font-bold text-muted-foreground uppercase tracking-wider mb-2">Passenger Details</h4>
              <div className="divide-y divide-border border border-border rounded-xl overflow-hidden bg-background/60">
                {selectedBooking.passengers?.map((p, idx) => (
                  <div key={idx} className="p-3 flex items-center justify-between text-sm">
                    <div>
                      <div className="font-bold text-foreground">{p.firstName} {p.lastName}</div>
                      <div className="text-xs text-muted-foreground">Ticket: <code className="text-[#0066FF] dark:text-[#3B82F6]">{p.ticketNumber || '098-XXXXX'}</code></div>
                    </div>
                    <div className="text-right">
                      <div className="text-xs font-semibold text-foreground">Seat: <span className="text-[#0066FF] dark:text-[#3B82F6] font-bold">{p.seatNumber || 'Pending'}</span></div>
                      <div className="text-xs text-muted-foreground">Meal: {p.foodOption || 'VEG'}</div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* ACTION SECTION */}
            {String(selectedBooking.status || '').toUpperCase() === 'CANCELLED' ||
              String(selectedBooking.classification || '').toUpperCase() === 'CANCELLED' ||
              String(selectedBooking.paymentStatus || '').toUpperCase().startsWith('REFUNDED') ? (
              <div className="border-t border-border pt-5">
                <div className="p-4 rounded-xl bg-rose-500/10 border border-rose-500/25 text-rose-800 dark:text-rose-200 flex items-start gap-3">
                  <XCircle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <h4 className="text-sm font-bold">Reservation Cancelled & Refunded</h4>
                    <p className="text-xs opacity-90 mt-1 leading-relaxed">
                      This reservation has been cancelled and refunded ({selectedBooking.paymentStatus || 'REFUNDED'}).
                      {selectedBooking.refundDestination === 'WALLET'
                        ? ' The refunded amount has been credited to your Horizon-X Passenger Wallet.'
                        : ' The refund has been initiated to your original payment method.'}
                    </p>
                    <p className="text-[11px] opacity-80 font-medium mt-2">
                      Active flight clearances, boarding passes, and E-Ticket receipts are deactivated for cancelled itineraries.
                    </p>
                  </div>
                </div>
                <div className="mt-4 flex justify-end">
                  <button
                    type="button"
                    onClick={() => setSelectedBooking(null)}
                    className="w-full sm:w-auto px-4 h-9 bg-secondary hover:bg-secondary/80 text-foreground font-semibold rounded-lg text-xs transition-colors cursor-pointer border border-border"
                  >
                    Close Reservation
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* ACTION BUTTONS: View E-Ticket & View Boarding Pass */}
                <div className="border-t border-border pt-5 flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2.5">
                  {/* E-Ticket: Allowed for Past, Current, and Future */}
                  <button
                    type="button"
                    onClick={() => handleOpenTicket(selectedBooking.pnr)}
                    className="flex-1 sm:flex-initial h-9 px-3.5 rounded-lg bg-background hover:bg-secondary border border-[#0066FF]/40 dark:border-[#3B82F6]/40 text-[#0066FF] dark:text-[#3B82F6] font-semibold text-xs transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                  >
                    <ReceiptText className="w-3.5 h-3.5 shrink-0" />
                    <span>View E-Ticket Receipt</span>
                  </button>

                  {/* Boarding Pass: ONLY available when web check-in is completed (Requirement 5) */}
                  {selectedBooking.isCheckedIn ? (
                    <button
                      type="button"
                      onClick={() => handleOpenBoardingPass(selectedBooking.pnr)}
                      className="flex-1 sm:flex-initial h-9 px-3.5 rounded-lg bg-[#0066FF] hover:bg-[#0052CC] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] text-white font-semibold text-xs transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap shadow-xs cursor-pointer"
                    >
                      <Ticket className="w-3.5 h-3.5 shrink-0" />
                      <span>View Boarding Pass</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openCheckinModal(selectedBooking)}
                      className="flex-1 sm:flex-initial h-9 px-3.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-semibold text-xs transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap shadow-xs cursor-pointer"
                    >
                      <UserCheck className="w-3.5 h-3.5 shrink-0" />
                      <span>Complete Web Check-in</span>
                    </button>
                  )}

                  {/* Cancel and Refund Button: Next to view Boarding pass, HIDDEN for guest users */}
                  {user && selectedBooking.status !== 'CANCELLED' && selectedBooking.status !== 'COMPLETED' && (
                    <button
                      type="button"
                      onClick={() => handleOpenCancelRefund(selectedBooking)}
                      className="flex-1 sm:flex-initial h-9 px-3.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-500/30 font-semibold text-xs transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>Cancel and Refund</span>
                    </button>
                  )}
                </div>

                {/* Check-in prompt if not yet checked in */}
                {!selectedBooking.isCheckedIn && selectedBooking.permissions.canViewBoardingPass && (
                  <div className="mt-4 p-3 bg-amber-500/10 border border-amber-500/25 rounded-xl flex items-center justify-between gap-2 text-xs text-amber-800 dark:text-amber-200">
                    <span>Fasten your clearance: Web check-in is open for this reservation.</span>
                    <button
                      type="button"
                      onClick={() => openCheckinModal(selectedBooking)}
                      className="underline font-bold hover:opacity-80 cursor-pointer shrink-0"
                    >
                      Check-in Now
                    </button>
                  </div>
                )}

                {/* Cancel Check-in prompt if currently checked in */}
                {selectedBooking.isCheckedIn && selectedBooking.status === 'CONFIRMED' && (
                  <div className="mt-4 p-3 bg-[#0066FF]/10 dark:bg-[#3B82F6]/15 border border-[#0066FF]/20 dark:border-[#3B82F6]/25 rounded-xl flex items-center justify-between gap-2 text-xs text-foreground">
                    <span>You have completed web check-in. Need to change seats or cancel your flight?</span>
                    <button
                      type="button"
                      onClick={() => handleCancelCheckin(selectedBooking.pnr, selectedBooking.passengers?.[0]?.lastName)}
                      className="underline font-semibold text-rose-600 dark:text-rose-400 hover:opacity-80 cursor-pointer shrink-0"
                    >
                      Cancel Check-in
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 2. DOCUMENT PREVIEW & DOWNLOAD MODAL */}
      {/* ============================================================== */}
      {previewDoc && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-card text-card-foreground rounded-2xl max-w-5xl w-full p-5 sm:p-6 md:p-8 border border-border shadow-2xl my-8">

            {/* Modal Header with Close Cross Icon (Requirements 6 & 7) */}
            <div className="flex items-center justify-between pb-4 border-b border-border mb-6">
              <div>
                <h2 className="text-xl font-extrabold text-foreground">{previewDoc.title}</h2>
                <div className="flex items-center gap-2 mt-1">
                  <span className="text-xs bg-[#0066FF]/10 dark:bg-[#3B82F6]/20 text-[#0066FF] dark:text-[#3B82F6] font-bold px-2.5 py-0.5 rounded-md border border-[#0066FF]/20 dark:border-[#3B82F6]/25">
                    PNR: {previewDoc.pnr}
                  </span>
                  <span className="text-xs text-muted-foreground">IATA Verified Aviation Document</span>
                </div>
              </div>

              {/* Close Cross Icon Button (X) */}
              <button
                type="button"
                onClick={() => setPreviewDoc(null)}
                aria-label="Close document modal"
                className="w-9 h-9 rounded-full bg-secondary hover:bg-secondary/80 text-muted-foreground hover:text-foreground flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body Preview Content */}
            <div className="mb-6 max-h-[70vh] overflow-y-auto pr-1">
              {previewDoc.type === 'TICKET' ? (
                (() => {
                  const data = previewDoc.data || {};
                  const pnr = data.pnr || previewDoc.pnr || 'SK79WQ';
                  const primaryPax = data.passengers?.[0] || {};
                  const sectors = Array.isArray(data.sectors) && data.sectors.length > 0 ? data.sectors : [{}];
                  const primarySector = sectors[0] || {};
                  const uniqueCarrierLabels = Array.from(new Set(
                    sectors.map(s => {
                      const sName = s.airline || 'Skybound Wings';
                      const sCode = (s.airlineCode || (s.flightNumber || 'SK').split('-')[0] || 'SK').toUpperCase();
                      return `${sName} (${sCode})`;
                    })
                  ));
                  const ticketNo = primaryPax.ticketNumber || data.eTicketNumber || '402-9823410921-01';
                  const agencyBookingId = data.agencyBookingId || `SKY-2026-${pnr}920`;
                  const rawIssueDate = data.issueDate || data.bookingDate || '12 Oct 2026';
                  const issueDateOnly = cleanIssueDate(rawIssueDate);

                  const legalName = primaryPax.legalName || primaryPax.name || `${primaryPax.lastName?.toUpperCase() || 'RIVERA'} / ${primaryPax.firstName?.toUpperCase() || 'ALEX'} ${primaryPax.gender === 'FEMALE' ? 'MS' : 'MR'}`;
                  const paxType = primaryPax.passengerType || (primaryPax.age && primaryPax.age < 12 ? 'CHD (Child)' : 'ADT (Adult / 18+)');
                  const contactEmail = data.contactInfo?.email || 'alex.rivera@example.com';
                  const contactPhone = data.contactInfo?.phone || '+91 9876543210';

                  const flightNo = primarySector.flightNumber || 'SK-402';
                  const carrier = primarySector.airline || 'Skybound Wings';
                  const carrierCode = (primarySector.airlineCode || flightNo.split('-')[0] || 'SK').toUpperCase();
                  const cabin = data.cabinClass || 'ECONOMY';
                  const fareBasis = data.fareBasis || 'YFLX26 / Standard Saver';

                  const checkedBaggage = data.baggage?.checked || '1 Piece (15 kg)';
                  const carryOnBaggage = data.baggage?.carryOn || '7 kg + Personal Item';
                  const seatNumber = primaryPax.seatNumber || '14A (Window)';
                  const foodOption = primaryPax.foodOption || primaryPax.mealPreference || 'Gluten-Free Meal';
                  const fullMealName = formatCleanMealName(foodOption);
                  const ssrCode = getSsrMealCode(foodOption);

                  const totalAmount = Number(data.totalAmount || 8678);
                  const currency = data.currency || (totalAmount < 1000 ? 'USD' : 'INR');
                  const currSymbol = currency === 'USD' ? '$' : '₹';
                  const platformFee = Number(data.fareBreakdown?.platformFee || (totalAmount < 1000 ? 8.50 : 250));
                  const baseFare = Number(data.fareBreakdown?.baseFare || (totalAmount - platformFee));

                  return (
                    <div className="bg-white border border-[#E6E6E6] rounded-2xl p-6 sm:p-8 space-y-6 shadow-xs text-[#1b1c1c]">
                      {/* Header Branding: Official Horizon-X OTA Brand Logo */}
                      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center pb-5 border-b-2 border-[#005cab] gap-4">
                        <div className="flex items-center gap-3">
                          <div className="w-10 h-10 rounded-lg bg-gradient-to-br from-[#005cab] to-[#3b82f6] flex items-center justify-center text-white shadow-sm shrink-0">
                            <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                              <path d="M21 16v-2l-8-5V3.5c0-.83-.67-1.5-1.5-1.5S10 2.67 10 3.5V9l-8 5v2l8-2.5V19l-2 1.5V22l3.5-1 3.5 1v-1.5L13 19v-5.5l8 2.5z" />
                            </svg>
                          </div>
                          <div>
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-xl font-black text-[#005cab] tracking-tight">Horizon<span className="text-blue-500">-X</span></span>
                              {uniqueCarrierLabels.map((label) => (
                                <span key={label} className="text-xs font-bold px-2.5 py-1 rounded-md bg-[#F2F8FF] text-[#005cab] border border-[#d3e1f6]">
                                  {label}
                                </span>
                              ))}
                            </div>
                            <p className="text-xs text-[#566476] font-medium mt-0.5">Official Electronic Ticket Receipt &amp; Tax Invoice</p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg">
                            <span className="material-symbols-outlined text-[16px]">verified</span>
                            CONFIRMED (PAID)
                          </span>
                        </div>
                      </div>

                      {/* 1. Booking & Identification Numbers Grid (No Coupon Active, Clean Issue Date) */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 bg-[#F2F8FF]/70 rounded-xl border border-[#d3e1f6]/60">
                        <div>
                          <p className="text-[10px] uppercase tracking-wider font-bold text-[#566476]">Booking Ref (PNR)</p>
                          <p className="font-mono text-xl sm:text-2xl font-black text-[#005cab] tracking-wide">{pnr}</p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase tracking-wider font-bold text-[#566476]">E-Ticket Number</p>
                          <p className="font-mono text-xs sm:text-sm font-bold text-[#1b1c1c] mt-0.5">{ticketNo}</p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase tracking-wider font-bold text-[#566476]">Agency Booking ID</p>
                          <p className="font-mono text-xs sm:text-sm font-semibold text-[#1b1c1c] mt-0.5">{agencyBookingId}</p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase tracking-wider font-bold text-[#566476]">Issue Date</p>
                          <p className="text-xs font-semibold text-[#1b1c1c] mt-0.5">{issueDateOnly}</p>
                        </div>
                      </div>

                      {/* 2. Passenger Identification Details (3-Column Layout, No Frequent Flyer) */}
                      <div>
                        <div className="flex items-center gap-2 mb-2.5">
                          <span className="material-symbols-outlined text-[18px] text-[#005cab]">person</span>
                          <h3 className="text-xs uppercase tracking-wider font-extrabold text-[#1b1c1c]">1. Passenger Details</h3>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-[#fbf9f8] p-4 rounded-xl border border-[#E6E6E6]">
                          <div>
                            <p className="text-[10px] uppercase tracking-wider text-[#566476] font-bold">Passenger Legal Name</p>
                            <p className="text-sm font-extrabold text-[#1b1c1c] mt-0.5">{legalName}</p>
                            <span className="text-[10px] text-[#005cab] font-semibold">Govt ID Verified</span>
                          </div>
                          <div>
                            <p className="text-[10px] uppercase tracking-wider text-[#566476] font-bold">Passenger Type</p>
                            <p className="text-xs font-bold text-[#1b1c1c] mt-1">{paxType}</p>
                          </div>
                          <div>
                            <p className="text-[10px] uppercase tracking-wider text-[#566476] font-bold">Contact Registered</p>
                            <p className="text-xs font-mono font-semibold text-[#1b1c1c] mt-0.5">{contactEmail}</p>
                            <p className="text-xs font-mono text-[#566476]">{contactPhone}</p>
                          </div>
                        </div>
                      </div>

                      {/* 3. Flight Itinerary & Timetable */}
                      <div>
                        <div className="flex items-center justify-between mb-2.5">
                          <div className="flex items-center gap-2">
                            <span className="material-symbols-outlined text-[18px] text-[#005cab]">alt_route</span>
                            <h3 className="text-xs uppercase tracking-wider font-extrabold text-[#1b1c1c]">2. Flight Itinerary &amp; Timetable</h3>
                          </div>
                          <span className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1 rounded-full bg-[#d3e1f6] text-[#005cab] shrink-0 whitespace-nowrap">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600"></span>
                            CONFIRMED / OK
                          </span>
                        </div>
                        <div className="space-y-3">
                          {sectors.map((sec, sIdx) => {
                            const secFlightNo = sec.flightNumber || 'SK-402';
                            const secCarrier = sec.airline || 'Skybound Wings';
                            const secCarrierCode = (sec.airlineCode || secFlightNo.split('-')[0] || 'SK').toUpperCase();
                            const secAircraft = sec.aircraft || 'Airbus A321neo';
                            const secOriginCode = (sec.origin || 'DEL').toUpperCase();
                            const secDestCode = (sec.destination || 'BLR').toUpperCase();
                            const secOriginInfo = AIRPORT_DIRECTORY[secOriginCode] || { city: sec.originCity || secOriginCode, name: `${secOriginCode} Airport`, terminal: 'Terminal 3' };
                            const secDestInfo = AIRPORT_DIRECTORY[secDestCode] || { city: sec.destinationCity || secDestCode, name: `${secDestCode} Airport`, terminal: 'Terminal 2' };
                            const secDepTime = cleanTimeDisplay(sec.departureTime || '06:15');
                            const secArrTime = cleanTimeDisplay(sec.arrivalTime || '09:00');
                            const secDur = sec.durationMinutes ? `${Math.floor(sec.durationMinutes / 60)}h ${sec.durationMinutes % 60}m` : '2h 0m';
                            const secLogo = getAirlineLogo(secCarrierCode, secCarrier);
                            const secLabel = sec.legLabel || (sectors.length >= 2 ? (sIdx === 0 ? 'Departure' : 'Return') : null);

                            return (
                              <div key={`${secFlightNo}-${sIdx}`} className="border border-[#E6E6E6] rounded-xl p-5 bg-white">
                                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center pb-3 mb-3 border-b border-[#E6E6E6] gap-2">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    {secLabel && sectors.length >= 2 && (
                                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#005cab] text-white">
                                        {secLabel}
                                      </span>
                                    )}
                                    {secLogo && (
                                      <img src={secLogo} alt={secCarrier} className="h-5 w-auto object-contain rounded" />
                                    )}
                                    <span className="font-mono text-xs font-bold text-[#005cab] px-2 py-0.5 rounded bg-[#F2F8FF]">Flight {secFlightNo}</span>
                                    <span className="text-sm font-bold text-[#1b1c1c]">{secAircraft}</span>
                                    <span className="text-xs text-[#566476]">• Operated by {secCarrier}</span>
                                  </div>
                                  <div className="text-xs text-[#566476]">
                                    Cabin: <strong className="text-[#1b1c1c] font-semibold">{cabin} ({fareBasis})</strong>
                                  </div>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
                                  {/* Origin */}
                                  <div className="md:col-span-4">
                                    <div className="text-3xl font-black text-[#1b1c1c] leading-none">{secOriginCode}</div>
                                    <p className="text-sm font-bold text-[#1b1c1c] mt-1">{secOriginInfo.city}</p>
                                    <p className="text-xs text-[#566476] mt-0.5 leading-snug">{secOriginInfo.name}</p>
                                    <p className="text-xs font-semibold text-[#005cab] mt-1.5">{secDepTime}</p>
                                    <span className="inline-block text-[11px] font-bold text-[#005cab] bg-[#e0f2fe] border border-[#bae6fd] px-2 py-0.5 rounded mt-1.5">
                                      {sec.originTerminal || resolveTerminalByAirportAndCarrier(secOriginCode, secCarrierCode)} (Departure)
                                    </span>
                                  </div>
                                  {/* Route Line */}
                                  <div className="md:col-span-4 flex flex-col items-center justify-center py-2">
                                    <span className="text-xs font-bold text-[#566476]">{secDur} • Non-Stop</span>
                                    <div className="w-full flex items-center gap-1 my-2 px-2">
                                      <div className="w-2 h-2 rounded-full border-2 border-[#005cab] bg-white"></div>
                                      <div className="flex-grow border-t-2 border-dashed border-[#c0c7d6] relative">
                                        <span className="material-symbols-outlined absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 text-[#005cab] text-[18px] bg-white px-1 rotate-90">flight</span>
                                      </div>
                                      <div className="w-2 h-2 rounded-full bg-[#005cab]"></div>
                                    </div>
                                    <span className="text-[11px] font-semibold text-emerald-600 flex items-center gap-1">
                                      <span className="material-symbols-outlined text-[14px]">eco</span>
                                      Low Emission Aircraft
                                    </span>
                                  </div>
                                  {/* Destination */}
                                  <div className="md:col-span-4 md:text-right">
                                    <div className="text-3xl font-black text-[#1b1c1c] leading-none">{secDestCode}</div>
                                    <p className="text-sm font-bold text-[#1b1c1c] mt-1">{secDestInfo.city}</p>
                                    <p className="text-xs text-[#566476] mt-0.5 leading-snug">{secDestInfo.name}</p>
                                    <p className="text-xs font-semibold text-[#005cab] mt-1.5">{secArrTime}</p>
                                    <span className="inline-block text-[11px] font-bold text-[#005cab] bg-[#e0f2fe] border border-[#bae6fd] px-2 py-0.5 rounded mt-1.5">
                                      {sec.destinationTerminal || resolveTerminalByAirportAndCarrier(secDestCode, secCarrierCode)} (Arrival)
                                    </span>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* 4. Baggage & Seating Assignment (Full Meal Name) */}
                      <div>
                        <div className="flex items-center gap-2 mb-2.5">
                          <span className="material-symbols-outlined text-[18px] text-[#005cab]">luggage</span>
                          <h3 className="text-xs uppercase tracking-wider font-extrabold text-[#1b1c1c]">3. Baggage &amp; Seating Assignment</h3>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                          <div className="border border-[#E6E6E6] rounded-xl p-3 bg-[#fbf9f8]">
                            <span className="text-[10px] uppercase tracking-wider text-[#566476] font-bold">Checked Baggage</span>
                            <p className="text-sm font-extrabold text-[#1b1c1c] mt-0.5">{checkedBaggage}</p>
                            <p className="text-[10px] text-emerald-600 font-bold">Included with Fare</p>
                          </div>
                          <div className="border border-[#E6E6E6] rounded-xl p-3 bg-[#fbf9f8]">
                            <span className="text-[10px] uppercase tracking-wider text-[#566476] font-bold">Carry-On Baggage</span>
                            <p className="text-sm font-extrabold text-[#1b1c1c] mt-0.5">{carryOnBaggage}</p>
                            <p className="text-[10px] text-[#566476]">Standard Overhead Bin</p>
                          </div>
                          <div className="border border-[#E6E6E6] rounded-xl p-3 bg-[#fbf9f8]">
                            <span className="text-[10px] uppercase tracking-wider text-[#566476] font-bold">Seat Assigned</span>
                            <p className="text-sm font-black text-[#005cab] mt-0.5">{seatNumber}</p>
                            <p className="text-[10px] text-[#566476]">Standard Pitch / Forward</p>
                          </div>
                          <div className="border border-[#E6E6E6] rounded-xl p-3 bg-[#fbf9f8]">
                            <span className="text-[10px] uppercase tracking-wider text-[#566476] font-bold">Meal Preference</span>
                            <p className="text-xs font-bold text-[#1b1c1c] mt-0.5">{fullMealName}</p>
                            <p className="text-[10px] text-emerald-700 font-semibold">✓ Confirmed with Catering</p>
                          </div>
                        </div>
                      </div>

                      {/* 5. Fare & Payment Breakdown (Base Fare + Admin Capped Platform Fee ONLY, No Fake Fees, No Payment Method) */}
                      <div>
                        <div className="flex items-center gap-2 mb-2.5">
                          <span className="material-symbols-outlined text-[18px] text-[#005cab]">receipt_long</span>
                          <h3 className="text-xs uppercase tracking-wider font-extrabold text-[#1b1c1c]">4. Fare &amp; Payment Breakdown</h3>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 bg-[#fbf9f8] p-5 rounded-xl border border-[#E6E6E6]">
                          <div className="md:col-span-7 space-y-2 text-xs">
                            <div className="flex justify-between py-1 border-b border-[#E6E6E6] text-[#1b1c1c]">
                              <span>Air Transportation Base Fare</span>
                              <span className="font-bold">{currSymbol}{baseFare.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                            </div>
                            <div className="flex justify-between py-1 border-b border-[#E6E6E6] text-[#1b1c1c]">
                              <span>Convenience &amp; Platform Fee (Admin Capped)</span>
                              <span className="font-bold">{currSymbol}{platformFee.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                            </div>
                            <div className="flex justify-between py-1 border-b border-[#E6E6E6] text-[#566476]">
                              <span>Seat Selection</span>
                              <span className="font-bold text-emerald-600">Included ({currSymbol}0.00)</span>
                            </div>
                            <p className="text-[10px] text-[#566476] pt-1 italic">
                              Fare Basis: {fareBasis} | Non-endorsable. Re-issue and changes eligible up to 24 hours prior to departure subject to fare rules.
                            </p>
                          </div>
                          <div className="md:col-span-5 flex flex-col justify-center border-t md:border-t-0 md:border-l border-[#E6E6E6] pt-4 md:pt-0 md:pl-6">
                            <div>
                              <p className="text-[10px] uppercase tracking-wider font-bold text-[#566476]">Total Amount Invoiced</p>
                              <div className="flex items-baseline gap-2 mt-1">
                                <span className="text-3xl font-black text-[#005cab]">{currSymbol}{totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                                <span className="text-xs font-bold text-[#1b1c1c]">{currency}</span>
                              </div>
                              <div className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-md mt-2">
                                <span className="material-symbols-outlined text-[14px]">check_circle</span>
                                PAID IN FULL
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* 6. Legal & Regulatory Notices & Scannable Barcode (No Encrypted Strings Below Barcode) */}
                      <div className="pt-4 border-t border-[#E6E6E6] space-y-3">
                        <div className="text-[11px] text-[#566476] space-y-1.5 leading-relaxed">
                          <p className="font-bold text-[#1b1c1c] uppercase tracking-wide text-[10px]">Notice of Carriage Conditions &amp; Montreal Convention:</p>
                          <p>
                            Air carriage is subject to the conditions of carriage and liability rules established by the Convention for the Unification of Certain Rules for International Carriage by Air (Montreal Convention 1999). Valid for travel for 1 year from date of issue.
                          </p>
                          <div className="flex flex-wrap items-center gap-4 pt-1 font-semibold text-[#1b1c1c] text-[11px]">
                            <span className="flex items-center gap-1">
                              <span className="material-symbols-outlined text-[15px] text-amber-600">schedule</span>
                              Check-in counters close 60 mins before departure
                            </span>
                            <span className="flex items-center gap-1">
                              <span className="material-symbols-outlined text-[15px] text-amber-600">battery_alert</span>
                              Lithium spare batteries must be in carry-on
                            </span>
                            <span className="flex items-center gap-1">
                              <span className="material-symbols-outlined text-[15px] text-[#005cab]">badge</span>
                              Government Photo ID mandatory at boarding
                            </span>
                          </div>
                        </div>

                        {/* Authentic SVG Barcode Strip (No encrypted strings below barcode) */}
                        <div className="pt-4 border-t border-dashed border-[#c0c7d6] flex flex-col items-center justify-center text-center">
                          <div
                            className="py-1"
                            dangerouslySetInnerHTML={{
                              __html: generateSvgBarcode(`*HX-${pnr}-${ticketNo}*`, 380, 42)
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  );
                })()
              ) : (
                (() => {
                  const data = previewDoc.data || {};
                  const pnr = data.pnr || previewDoc.pnr || 'SK79WQ';
                  const rawPax = data.passengerName || 'RIVERA / ALEX MR';
                  const passengerName = String(rawPax).toUpperCase();
                  const cabinClass = (data.cabinClass || 'ECONOMY').toUpperCase();
                  const ticketNumber = data.ticketNumber || '402-9823410921';
                  const seqNumber = data.seqNumber || '0042';
                  const foodOption = data.foodOption || data.mealPreference || 'Gluten-Free Meal';
                  const cleanMeal = formatCleanMealName(foodOption);
                  const ssrMealCode = data.ssrCode || getSsrMealCode(foodOption);

                  const bpLegs = Array.isArray(data.legs) && data.legs.length > 0 ? data.legs : [data];
                  const primaryCarrierNames = Array.from(new Set(bpLegs.map(l => l.carrier || data.carrier || 'Horizon-X'))).join(' & ');
                  const firstOriginCode = (bpLegs[0]?.origin || data.origin || 'DEL').toUpperCase();
                  const firstOriginInfo = AIRPORT_DIRECTORY[firstOriginCode] || { city: bpLegs[0]?.originCity || 'Delhi', shortTerm: 'T3' };

                  return (
                    <div className="space-y-6">
                      {bpLegs.map((leg, legIdx) => {
                        const flightNumber = leg.flightNumber || data.flightNumber || 'SK-402';
                        const carrier = leg.carrier || data.carrier || 'Skybound Wings';
                        const carrierCode = (leg.carrierCode || data.carrierCode || flightNumber.split('-')[0] || 'SK').toUpperCase();
                        const flightTimes = calculateFlightTimes(leg.departureTime || data.departureTime || '21:10');
                        const departureDate = cleanIssueDate(leg.departureDate || data.departureDate || '12 Oct 2026');
                        const boardingTime = leg.boardingTime || flightTimes.boardingTime;
                        const gateCloseTime = leg.gateCloseTime || flightTimes.gateCloseTime;
                        const durationMins = leg.durationMinutes || data.durationMinutes || 120;
                        const durationLabel = `${Math.floor(durationMins / 60)}h ${durationMins % 60}m`;

                        const originCode = (leg.origin || data.origin || 'DEL').toUpperCase();
                        const destCode = (leg.destination || data.destination || 'BLR').toUpperCase();
                        const originInfo = AIRPORT_DIRECTORY[originCode] || { city: leg.originCity || data.originCity || 'Delhi', terminal: 'Terminal 3', shortTerm: 'T3' };
                        const destInfo = AIRPORT_DIRECTORY[destCode] || { city: leg.destinationCity || data.destinationCity || 'Bengaluru', terminal: 'Terminal 2', shortTerm: 'T2' };

                        const gate = leg.gate || data.gate || 'Gate 18B';
                        const terminal = leg.terminal || leg.originTerminal || resolveTerminalByAirportAndCarrier(originCode, carrierCode);
                        const destTerminal = leg.destinationTerminal || resolveTerminalByAirportAndCarrier(destCode, carrierCode);
                        const boardingGroup = leg.boardingGroup || data.boardingGroup || 'ZONE 2';
                        const seatNumber = leg.seatNumber || data.seatNumber || '14A';
                        const rawBagTag = leg.baggageTag || data.baggageTag || `SK-${pnr || '849201'}`;
                        const bagTagRef = String(rawBagTag).replace(/\s*•\s*CABIN:\s*\d+KG/gi, '').trim();
                        const barcodeString = leg.barcodeString || data.barcodeString || `M1${passengerName.padEnd(20, ' ')}E${pnr} ${originCode}${destCode}${carrierCode} ${flightNumber.replace(/[^0-9]/g, '').padStart(4, '0')} 285Y${seatNumber.padEnd(4, ' ')}${seqNumber} 147>2180`;
                        const airlineLogo = getAirlineLogo(carrierCode, carrier);
                        const legBadge = leg.legLabel || (bpLegs.length >= 2 ? (legIdx === 0 ? 'Departure' : 'Return') : null);

                        return (
                          <div key={`${flightNumber}-${legIdx}`} className="bg-white border border-[#E6E6E6] rounded-2xl shadow-md overflow-hidden flex flex-col lg:flex-row relative">
                            {/* Top Accent Banner */}
                            <div className="absolute top-0 left-0 right-0 h-2 bg-[#005cab]"></div>

                            {/* LEFT / MAIN BOARDING PASS PORTION (70%) */}
                            <div className="lg:w-8/12 p-6 sm:p-7 flex flex-col justify-between pt-7">
                              {/* Pass Header */}
                              <div className="flex justify-between items-start pb-4 border-b border-[#E6E6E6] gap-2">
                                <div className="flex items-center gap-3">
                                  {airlineLogo ? (
                                    <img src={airlineLogo} alt={carrier} className="h-10 w-auto max-w-[120px] object-contain rounded" />
                                  ) : (
                                    <div className="w-10 h-10 rounded-lg bg-[#005cab] text-white flex items-center justify-center font-bold">
                                      <span className="material-symbols-outlined text-[24px]">flight</span>
                                    </div>
                                  )}
                                  <div>
                                    <div className="flex items-center gap-2">
                                      <h4 className="text-sm font-black text-[#005cab] tracking-tight">{carrier.toUpperCase()}</h4>
                                      {legBadge && bpLegs.length >= 2 && (
                                        <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-[#005cab] text-white">
                                          {legBadge}
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-xs text-[#1b1c1c] font-bold whitespace-nowrap">FLIGHT {flightNumber} • {departureDate}</p>
                                  </div>
                                </div>
                                {/* Indicators Badge Row */}
                                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                  <span className="px-2.5 py-1 bg-[#005cab] text-white font-sans text-[10px] font-bold rounded whitespace-nowrap shrink-0">DOCS OK</span>
                                  <span className="px-2.5 py-1 bg-[#d3e1f6] text-[#005cab] font-sans text-[10px] font-bold rounded whitespace-nowrap shrink-0">SKY PRIORITY</span>
                                  <span className="px-2.5 py-1 bg-emerald-100 text-emerald-800 font-sans text-[10px] font-bold rounded whitespace-nowrap shrink-0">SSR: {ssrMealCode}</span>
                                </div>
                              </div>

                              {/* Passenger & Route Banner */}
                              <div className="py-4">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                                  <div>
                                    <p className="text-[10px] font-bold text-[#566476] tracking-wider uppercase">Passenger Name</p>
                                    <p className="text-xl sm:text-2xl font-black text-[#1b1c1c] tracking-wide">{passengerName}</p>
                                  </div>
                                  <div className="sm:text-right text-xs">
                                    <span className="text-[#566476]">E-Ticket:</span>
                                    <span className="font-semibold text-[#1b1c1c]"> {ticketNumber}</span>
                                    <br />
                                    <span className="text-[#566476]">PNR:</span>
                                    <strong className="text-[#005cab] font-bold"> {pnr}</strong>
                                  </div>
                                </div>

                                {/* Route Large Code Display */}
                                <div className="flex items-center justify-between bg-[#F2F8FF]/80 rounded-xl p-4 border border-[#d3e1f6]/60">
                                  <div>
                                    <span className="text-[10px] font-bold text-[#566476]">ORIGIN</span>
                                    <p className="text-3xl font-black text-[#1b1c1c] leading-tight my-0.5">{originCode}</p>
                                    <p className="text-xs font-semibold text-[#1b1c1c]">{originInfo.city}</p>
                                    <span className="inline-block text-[10px] font-bold text-[#005cab] bg-[#e0f2fe] border border-[#bae6fd] px-1.5 py-0.5 rounded mt-1">{terminal}</span>
                                  </div>
                                  <div className="flex flex-col items-center px-4">
                                    <span className="text-[10px] font-bold text-[#566476]">NON-STOP</span>
                                    <div className="flex items-center gap-1 w-24 sm:w-36 my-1">
                                      <div className="h-0.5 flex-grow bg-[#005cab]"></div>
                                      <span className="material-symbols-outlined text-[#005cab] text-[20px]">flight</span>
                                      <div className="h-0.5 flex-grow bg-[#005cab]"></div>
                                    </div>
                                    <span className="text-[10px] text-[#566476]">{durationLabel}</span>
                                  </div>
                                  <div className="text-right">
                                    <span className="text-[10px] font-bold text-[#566476]">DESTINATION</span>
                                    <p className="text-3xl font-black text-[#1b1c1c] leading-tight my-0.5">{destCode}</p>
                                    <p className="text-xs font-semibold text-[#1b1c1c]">{destInfo.city}</p>
                                    <span className="inline-block text-[10px] font-bold text-[#005cab] bg-[#e0f2fe] border border-[#bae6fd] px-1.5 py-0.5 rounded mt-1">{destTerminal}</span>
                                  </div>
                                </div>
                              </div>

                              {/* 4 Logistics Cards */}
                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 py-1">
                                <div className="bg-[#fbf9f8] border border-[#E6E6E6] rounded-xl p-2.5 text-center flex flex-col justify-center">
                                  <span className="text-[10px] font-bold text-[#566476] uppercase tracking-wider block">Boarding Gate</span>
                                  <span className="text-xl font-black text-[#1b1c1c] block mt-0.5">{gate}</span>
                                </div>
                                <div className="bg-[#0075d7] text-white rounded-xl p-2.5 text-center shadow-sm">
                                  <span className="text-[10px] font-bold tracking-wider uppercase opacity-90 block">Boarding Time</span>
                                  <span className="text-xl font-black block mt-0.5">{boardingTime}</span>
                                  <span className="text-[10px] font-bold opacity-90 block">Closes {gateCloseTime}</span>
                                </div>
                                <div className="bg-[#fbf9f8] border border-[#E6E6E6] rounded-xl p-2.5 text-center">
                                  <span className="text-[10px] font-bold text-[#566476] uppercase tracking-wider block">Zone / Group</span>
                                  <span className="text-xl font-black text-[#1b1c1c] block mt-0.5">{boardingGroup}</span>
                                  <span className="text-[10px] text-[#566476]">SEQ {seqNumber}</span>
                                </div>
                                <div className="bg-[#fbf9f8] border-2 border-[#005cab] rounded-xl p-2.5 text-center">
                                  <span className="text-[10px] font-bold text-[#005cab] uppercase tracking-wider block">Seat</span>
                                  <span className="text-2xl font-black text-[#005cab] block mt-0.5">{seatNumber}</span>
                                  <span className="text-[10px] font-semibold text-[#566476]">{cabinClass} / Win</span>
                                </div>
                              </div>

                              {/* Barcode & Operational Metadata */}
                              <div className="pt-4 mt-3 border-t border-[#E6E6E6] flex flex-col sm:flex-row items-center justify-between gap-4">
                                <div className="flex items-center gap-3 w-full sm:w-auto">
                                  <div className="w-16 h-16 bg-[#1b1c1c] rounded p-1 flex items-center justify-center shrink-0">
                                    <div dangerouslySetInnerHTML={{ __html: generate2DMatrixBarcodeSvg(barcodeString, 58, 58) }} />
                                  </div>
                                  <div className="text-[10px] text-[#566476] leading-tight">
                                    <p className="font-bold text-[#005cab]">SECURE ELECTRONIC BOARDING PASS</p>
                                    <p className="text-[#1b1c1c] font-bold mt-0.5">BAG TAG: {bagTagRef} • CABIN: 7KG</p>
                                    <p className="text-emerald-700 font-semibold mt-0.5">✓ {cleanMeal} ({ssrMealCode})</p>
                                  </div>
                                </div>
                                <div className="text-right text-[10px] text-[#566476] hidden sm:block">
                                  <span>Gate closes 20 min prior</span><br />
                                  <span className="font-bold text-amber-700">Valid Govt Photo ID Required</span>
                                </div>
                              </div>
                            </div>

                            {/* Perforation Divider Line */}
                            <div className="relative hidden lg:flex items-center justify-center w-3 bg-[#f5f3f3] border-l border-r border-[#E6E6E6]">
                              <div className="h-full w-px border-l-2 border-dashed border-[#94a3b8]"></div>
                            </div>

                            {/* RIGHT / PASSENGER TEAR-OFF STUB (30%) */}
                            <div className="lg:w-4/12 p-6 bg-[#fbf9f8] flex flex-col justify-between pt-7 border-t lg:border-t-0 border-[#E6E6E6]">
                              <div>
                                <div className="flex items-center justify-between pb-3 border-b border-[#E6E6E6]">
                                  <span className="text-base font-black text-[#005cab] tracking-tight whitespace-nowrap">{carrier.replace(/\s*\([A-Z0-9]+\)/gi, '').trim()}</span>
                                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[#005cab] whitespace-nowrap">{legBadge ? legBadge.toUpperCase() : 'FLIGHT STUB'}</span>
                                </div>
                                <div className="mt-3.5 space-y-2.5">
                                  <div>
                                    <span className="text-[9px] uppercase tracking-wider font-bold text-[#566476]">Passenger</span>
                                    <p className="text-xs font-bold text-[#1b1c1c] truncate">{passengerName}</p>
                                  </div>
                                  <div className="grid grid-cols-2 gap-2 text-xs">
                                    <div>
                                      <span className="text-[9px] uppercase tracking-wider text-[#566476]">Flight</span>
                                      <p className="font-mono font-bold text-[#1b1c1c]">{flightNumber}</p>
                                    </div>
                                    <div>
                                      <span className="text-[9px] uppercase tracking-wider text-[#566476]">Date</span>
                                      <p className="font-mono font-bold text-[#1b1c1c]">{departureDate}</p>
                                    </div>
                                  </div>
                                  <div className="grid grid-cols-2 gap-2 text-xs">
                                    <div>
                                      <span className="text-[9px] uppercase tracking-wider text-[#566476]">Route</span>
                                      <p className="font-mono font-bold text-[#1b1c1c]">{originCode} → {destCode}</p>
                                    </div>
                                    <div>
                                      <span className="text-[9px] uppercase tracking-wider text-[#566476]">Gate</span>
                                      <p className="font-mono font-bold text-[#1b1c1c]">{gate}</p>
                                    </div>
                                  </div>
                                  <div className="grid grid-cols-2 gap-2 p-2 rounded-xl bg-white border border-[#E6E6E6]">
                                    <div>
                                      <span className="text-[9px] uppercase tracking-wider font-bold text-[#005cab]">Seat</span>
                                      <p className="text-lg font-black text-[#005cab]">{seatNumber}</p>
                                    </div>
                                    <div>
                                      <span className="text-[9px] uppercase tracking-wider font-bold text-[#566476]">Boarding</span>
                                      <p className="text-lg font-black text-[#1b1c1c]">{boardingTime}</p>
                                    </div>
                                  </div>
                                  <div className="flex justify-between items-center text-[10px] font-mono text-[#566476] pt-1">
                                    <span>PNR: <strong className="text-[#1b1c1c] font-bold">{pnr}</strong></span>
                                    <span>SEQ: <strong className="text-[#1b1c1c] font-bold">{seqNumber}</strong></span>
                                    <span className="font-bold">{boardingGroup}</span>
                                  </div>
                                </div>
                              </div>

                              {/* 1D Linear Barcode on Stub */}
                              <div className="pt-4 mt-3 border-t border-[#E6E6E6] flex flex-col items-center">
                                <div
                                  dangerouslySetInnerHTML={{
                                    __html: generateSvgBarcode(`${carrierCode}${flightNumber.replace(/[^0-9]/g, '')}-${pnr}-${seatNumber}`, 180, 36)
                                  }}
                                />
                              </div>
                            </div>
                          </div>
                        );
                      })}

                      {/* Travel Tips for Departure */}
                      <div className="bg-white border border-[#E6E6E6] rounded-xl p-4 shadow-xs">
                        <h3 className="text-xs font-bold text-[#1b1c1c] mb-2.5 flex items-center gap-2">
                          <span className="material-symbols-outlined text-[#005cab] text-[18px]">info</span>
                          {primaryCarrierNames} Travel Tips for Departure
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs text-[#566476]">
                          <div className="p-3 bg-[#fbf9f8] rounded-lg border border-[#E6E6E6]">
                            <strong className="text-[#1b1c1c] block font-semibold mb-1">1. Terminal Entry</strong>
                            Show this boarding pass on your mobile device along with government photo ID at {firstOriginInfo.city} Airport ({firstOriginInfo.shortTerm || 'T3'}).
                          </div>
                          <div className="p-3 bg-[#fbf9f8] rounded-lg border border-[#E6E6E6]">
                            <strong className="text-[#1b1c1c] block font-semibold mb-1">2. Fast Track Bag Drop</strong>
                            Since you are checked-in to Seat {bpLegs[0]?.seatNumber || data.seatNumber || '14A'}, proceed directly to the {primaryCarrierNames} Express Counter for instantaneous baggage tag printing.
                          </div>
                          <div className="p-3 bg-[#fbf9f8] rounded-lg border border-[#E6E6E6]">
                            <strong className="text-[#1b1c1c] block font-semibold mb-1">3. In-flight Dining</strong>
                            Your complimentary {foodOption} ({ssrMealCode}) will be served approximately 35 minutes after takeoff.
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()
              )}
            </div>

            {/* DOWNLOAD BUTTONS (Requirement 7) */}
            <div className="border-t border-border pt-5 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="text-xs text-muted-foreground">
                Official aviation document • Instant PDF export saved directly to your device
              </div>
              <div className="flex gap-3 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={handleDownloadPdf}
                  disabled={isDownloadingPdf}
                  className="w-full sm:w-auto bg-[#0066FF] hover:bg-[#0052CC] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] text-white h-9 px-4 rounded-lg font-semibold text-xs transition-colors flex items-center justify-center gap-2 shadow-xs disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  {isDownloadingPdf ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  <span>
                    {isDownloadingPdf
                      ? 'Generating PDF...'
                      : (previewDoc.type === 'TICKET' ? 'Download E Ticket' : 'Download Boarding Pass')}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 3. WEB CHECK-IN MODAL */}
      {/* ============================================================== */}
      {isCheckinOpen && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-card text-card-foreground rounded-2xl max-w-lg w-full p-5 sm:p-6 md:p-7 border border-border shadow-2xl my-8">
            <div className="flex items-center justify-between pb-4 border-b border-border mb-5">
              <div>
                <h2 className="text-xl font-extrabold text-foreground">Express Web Check-in</h2>
                <p className="text-xs text-muted-foreground mt-0.5">Cleared for all booked tickets • No 48h limit in sandbox</p>
              </div>
              <button
                type="button"
                onClick={() => setIsCheckinOpen(false)}
                aria-label="Close web check-in modal"
                className="w-8 h-8 rounded-full bg-secondary hover:bg-secondary/80 text-muted-foreground hover:text-foreground flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {checkinSuccess ? (
              // Check-in Success View
              <div className="text-center py-3">
                <div className="w-14 h-14 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/25 rounded-full flex items-center justify-center mx-auto mb-4">
                  <CheckCircle2 className="w-8 h-8" />
                </div>
                <h3 className="text-lg font-bold text-foreground mb-1">Boarding Pass Issued!</h3>
                <p className="text-xs text-muted-foreground mb-5">
                  Web check-in cleared for <strong className="text-foreground">{checkinSuccess.passengerName}</strong> on PNR <strong className="font-mono text-foreground">{checkinSuccess.pnr}</strong>.
                </p>

                <div className="bg-secondary/60 border border-border rounded-xl p-4 text-left grid grid-cols-2 gap-3 text-xs mb-6">
                  <div>
                    <span className="text-muted-foreground">Seat</span>
                    <div className="font-black text-xl text-[#0066FF] dark:text-[#3B82F6]">{checkinSuccess.seatNumber}</div>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Gate</span>
                    <div className="font-bold text-sm text-foreground">{checkinSuccess.gate}</div>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Terminal</span>
                    <div className="font-bold text-sm text-foreground">{checkinSuccess.terminal}</div>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Boarding Time</span>
                    <div className="font-bold text-sm text-foreground">{checkinSuccess.boardingTime}</div>
                  </div>
                </div>

                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsCheckinOpen(false);
                      handleOpenBoardingPass(checkinSuccess.pnr);
                    }}
                    className="w-full bg-[#0066FF] hover:bg-[#0052CC] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] text-white h-10 rounded-lg font-semibold text-xs sm:text-sm transition-colors shadow-xs cursor-pointer"
                  >
                    View & Download Boarding Pass
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsCheckinOpen(false)}
                    className="w-full h-9 text-xs text-muted-foreground hover:text-foreground font-semibold rounded-lg hover:bg-secondary transition-colors cursor-pointer"
                  >
                    Close
                  </button>
                </div>
              </div>
            ) : (
              // Check-in Input Form (hardened against browser autofill popups covering Complete Check-in)
              <form onSubmit={handleCheckinSubmit} autoComplete="off" className="space-y-4">
                {checkinError && (
                  <div className="p-3 bg-rose-500/10 border border-rose-500/25 text-rose-700 dark:text-rose-300 rounded-xl text-xs flex items-center gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{checkinError}</span>
                  </div>
                )}

                <div>
                  <label htmlFor="hx_checkin_pnr" className="block text-xs font-bold text-foreground uppercase tracking-wider mb-1.5">
                    Booking Reference (PNR) <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="hx_checkin_pnr"
                    name="hx_checkin_pnr_code"
                    type="text"
                    required
                    maxLength={6}
                    autoComplete="off"
                    data-lpignore="true"
                    data-form-type="other"
                    placeholder="e.g. 6N8R3E"
                    value={checkinForm.pnr}
                    onChange={(e) => setCheckinForm({ ...checkinForm, pnr: e.target.value.toUpperCase() })}
                    className="w-full px-3.5 py-2 rounded-lg border border-input bg-background text-foreground font-mono text-sm tracking-wider uppercase focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>

                <div>
                  <label htmlFor="hx_checkin_lastname" className="block text-xs font-bold text-foreground uppercase tracking-wider mb-1.5">
                    Passenger Last Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="hx_checkin_lastname"
                    name="hx_checkin_pax_surname"
                    type="text"
                    required
                    autoComplete="one-time-code"
                    data-lpignore="true"
                    data-form-type="other"
                    placeholder="e.g. Sharma"
                    value={checkinForm.lastName}
                    onChange={(e) => setCheckinForm({ ...checkinForm, lastName: e.target.value })}
                    className="w-full px-3.5 py-2 rounded-lg border border-input bg-background text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                  />
                </div>

                {checkinPrefillMasked && (checkinPrefillMasked.email || checkinPrefillMasked.mobileLast4) && !showCheckinOptionalFields ? (
                  <div className="p-3 rounded-xl bg-secondary/60 border border-border flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 min-w-0">
                      <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                      <div className="truncate text-muted-foreground">
                        <span className="font-semibold text-foreground">Contact verified: </span>
                        <span>
                          {[checkinPrefillMasked.email, checkinPrefillMasked.mobileLast4].filter(Boolean).join(' • ')}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setShowCheckinOptionalFields(true)}
                      className="text-[#0066FF] dark:text-[#3B82F6] font-semibold hover:underline shrink-0 cursor-pointer"
                    >
                      Edit
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <button
                        type="button"
                        onClick={() => setShowCheckinOptionalFields((prev) => !prev)}
                        className="text-xs font-semibold text-[#0066FF] dark:text-[#3B82F6] hover:underline cursor-pointer"
                      >
                        {showCheckinOptionalFields
                          ? 'Hide optional contact verification'
                          : '+ Verify optional email or mobile last 4 digits'}
                      </button>
                    </div>

                    {showCheckinOptionalFields && (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 p-3 rounded-xl bg-secondary/50 border border-border">
                        <div>
                          <label htmlFor="hx_checkin_opt_ref" className="block text-xs font-semibold text-muted-foreground mb-1">
                            Email Hint (Optional)
                          </label>
                          <input
                            id="hx_checkin_opt_ref"
                            name="hx_checkin_opt_ref"
                            type="text"
                            inputMode="email"
                            autoComplete="new-password"
                            data-lpignore="true"
                            data-1p-ignore="true"
                            data-form-type="other"
                            placeholder="a***@domain.com"
                            value={checkinForm.email}
                            onChange={(e) => setCheckinForm({ ...checkinForm, email: e.target.value })}
                            className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-xs focus:outline-none focus:ring-2 focus:ring-ring"
                          />
                        </div>
                        <div>
                          <label htmlFor="hx_checkin_opt_digits" className="block text-xs font-semibold text-muted-foreground mb-1">
                            Mobile Last 4 Digits (Optional)
                          </label>
                          <input
                            id="hx_checkin_opt_digits"
                            name="hx_checkin_opt_digits"
                            type="text"
                            inputMode="numeric"
                            maxLength={4}
                            autoComplete="one-time-code"
                            data-lpignore="true"
                            data-1p-ignore="true"
                            data-form-type="other"
                            placeholder="••••"
                            value={checkinForm.mobileLast4}
                            onChange={(e) => setCheckinForm({ ...checkinForm, mobileLast4: e.target.value.replace(/[^0-9]/g, '').slice(0, 4) })}
                            className="w-full px-3 py-2 rounded-lg border border-input bg-background text-foreground text-xs font-mono focus:outline-none focus:ring-2 focus:ring-ring"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                )}

                <div className="pt-4 border-t border-border flex gap-3">
                  <button
                    type="button"
                    onClick={() => setIsCheckinOpen(false)}
                    className="flex-1 h-9 border border-border bg-background hover:bg-secondary rounded-lg text-xs font-semibold text-foreground transition-colors cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={checkinLoading}
                    className="flex-1 bg-[#0066FF] hover:bg-[#0052CC] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] text-white h-9 rounded-lg text-xs font-semibold transition-colors shadow-xs flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                  >
                    {checkinLoading ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" />
                        Clearing Manifest...
                      </>
                    ) : (
                      'Complete Check-in'
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* ============================================================== */}
      {/* 4. CANCEL BOOKING & REFUND MODAL */}
      {/* ============================================================== */}
      {isCancelRefundOpen && (
        <div className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4 overflow-y-auto">
          <div className="bg-card text-card-foreground rounded-2xl max-w-2xl w-full p-5 sm:p-6 md:p-7 border border-border shadow-2xl my-auto max-h-[90vh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-center justify-between pb-4 border-b border-border mb-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-500/10 border border-rose-500/25 flex items-center justify-center text-rose-600 dark:text-rose-400">
                  <XCircle className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="text-lg sm:text-xl font-extrabold text-foreground">Cancel Booking & Refund</h2>
                  <p className="text-xs text-muted-foreground">Self-service ticket cancellation and refund processing</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => { setIsCancelRefundOpen(false); setSelectedBookingToCancel(null); }}
                aria-label="Close cancel modal"
                className="w-8 h-8 rounded-full bg-secondary hover:bg-secondary/80 text-muted-foreground hover:text-foreground flex items-center justify-center transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Empathy Message */}
            <div className="p-4 bg-amber-500/10 border border-amber-500/25 rounded-xl mb-5 flex items-start gap-3">
              <Frown className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-bold text-amber-900 dark:text-amber-200">We are sorry to see your plans change</h3>
                <p className="text-xs text-amber-800 dark:text-amber-300/90 mt-1">
                  Select one of your eligible bookings below, choose a cancellation reason, and pick your preferred refund method.
                </p>
              </div>
            </div>

            {/* List of Recent Bookings with Date, Journey and PNR */}
            <div className="mb-5">
              <label className="block text-xs font-bold text-foreground uppercase tracking-wider mb-2">
                1. Select a Booking to Cancel
              </label>
              <div className="space-y-2.5 max-h-52 overflow-y-auto pr-1">
                {bookings.filter(b => b.status !== 'CANCELLED' && b.status !== 'COMPLETED').length === 0 ? (
                  <div className="p-4 bg-secondary/50 border border-border rounded-xl text-center text-xs text-muted-foreground">
                    No active or confirmed bookings available for cancellation.
                  </div>
                ) : (
                  bookings
                    .filter(b => b.status !== 'CANCELLED' && b.status !== 'COMPLETED')
                    .map((b) => {
                      const isSelected = selectedBookingToCancel?.pnr === b.pnr;
                      return (
                        <div
                          key={b.pnr}
                          onClick={() => setSelectedBookingToCancel(b)}
                          className={`p-3.5 rounded-xl border transition-all cursor-pointer flex items-center justify-between ${isSelected
                              ? 'border-[#0066FF] dark:border-[#3B82F6] bg-[#0066FF]/10 dark:bg-[#3B82F6]/15 shadow-xs ring-1 ring-[#0066FF]/20 dark:ring-[#3B82F6]/25'
                              : 'border-border hover:bg-secondary/60'
                            }`}
                        >
                          <div className="flex items-center gap-3">
                            <input
                              type="radio"
                              name="cancel_booking_pnr"
                              checked={isSelected}
                              onChange={() => setSelectedBookingToCancel(b)}
                              className="accent-[#0066FF] dark:accent-[#3B82F6] w-4 h-4 cursor-pointer"
                            />
                            <div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-extrabold text-sm text-foreground">
                                  {b.journey?.origin || 'ORIGIN'} ➔ {b.journey?.destination || 'DEST'}
                                </span>
                                <span className="text-xs font-mono font-bold text-[#0066FF] dark:text-[#3B82F6] bg-[#0066FF]/10 dark:bg-[#3B82F6]/15 px-2 py-0.5 rounded-md border border-[#0066FF]/20 dark:border-[#3B82F6]/25">
                                  PNR: {b.pnr}
                                </span>
                                {b.isCheckedIn && (
                                  <span className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-500/10 px-2 py-0.5 rounded-md border border-emerald-500/25 flex items-center gap-1">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    Web Check-in Completed
                                  </span>
                                )}
                              </div>
                              <div className="text-xs text-muted-foreground mt-1 flex items-center gap-3">
                                <span>Travel Date: <strong className="text-foreground">{b.journey?.departureDate || 'Upcoming'}</strong></span>
                                <span>•</span>
                                <span>Fare: <strong className="text-foreground">₹{Number(b.totalAmount).toLocaleString('en-IN')}</strong></span>
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })
                )}
              </div>
            </div>

            {/* Check-in Blocking Notice & Reversal */}
            {selectedBookingToCancel && selectedBookingToCancel.isCheckedIn && (
              <div className="p-4 bg-rose-500/10 border border-rose-500/25 rounded-xl mb-5">
                <div className="flex items-start gap-3">
                  <Ban className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  <div className="flex-1">
                    <h4 className="text-sm font-bold text-rose-800 dark:text-rose-200">Web Check-in Completed</h4>
                    <p className="text-xs text-rose-700 dark:text-rose-300 mt-1">
                      Please cancel your web check-in before cancelling this booking. Passengers with issued boarding passes must offload clearance first.
                    </p>
                    <button
                      type="button"
                      onClick={() => handleCancelCheckinFromCancelModal(selectedBookingToCancel)}
                      className="mt-3 px-3.5 h-8 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-xs font-semibold transition-all shadow-xs cursor-pointer inline-flex items-center gap-1.5"
                    >
                      <Undo2 className="w-3.5 h-3.5" />
                      Cancel Web Check-in First
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Form Fields: Only active when booking is selected and NOT checked in */}
            {selectedBookingToCancel && !selectedBookingToCancel.isCheckedIn && (
              <>
                {/* 2. Cancellation Reason */}
                <div className="mb-5">
                  <label className="block text-xs font-bold text-foreground uppercase tracking-wider mb-2">
                    2. Reason for Cancellation
                  </label>
                  <select
                    value={cancelReason}
                    onChange={(e) => setCancelReason(e.target.value)}
                    className="w-full px-3.5 py-2 rounded-lg border border-input bg-background text-foreground text-xs font-medium focus:outline-none focus:ring-2 focus:ring-ring cursor-pointer"
                  >
                    {cancellationReasons.map((r) => (
                      <option key={r.reasonCode} value={r.reasonCode}>
                        {r.reasonText}
                      </option>
                    ))}
                  </select>
                </div>

                {/* 3. Refund Destination Mode */}
                <div className="mb-5">
                  <label className="block text-xs font-bold text-foreground uppercase tracking-wider mb-2">
                    3. Select Refund Mode
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div
                      onClick={() => setRefundMode('WALLET')}
                      className={`p-4 rounded-xl border-2 transition-all cursor-pointer flex flex-col justify-between ${refundMode === 'WALLET'
                          ? 'border-emerald-600 dark:border-emerald-500 bg-emerald-500/10 shadow-xs'
                          : 'border-border hover:bg-secondary/50 bg-background/60'
                        }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <Wallet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                          <span className="text-xs font-extrabold text-foreground">To the Wallet</span>
                        </div>
                        <input
                          type="radio"
                          name="refund_mode"
                          checked={refundMode === 'WALLET'}
                          onChange={() => setRefundMode('WALLET')}
                          className="accent-emerald-600 w-4 h-4 cursor-pointer"
                        />
                      </div>
                      <p className="text-[11px] text-muted-foreground leading-tight">
                        Instant credit to your Horizon-X Passenger Wallet. Available immediately for future bookings.
                      </p>
                    </div>

                    <div
                      onClick={() => setRefundMode('ORIGINAL_SOURCE')}
                      className={`p-4 rounded-xl border-2 transition-all cursor-pointer flex flex-col justify-between ${refundMode === 'ORIGINAL_SOURCE'
                          ? 'border-[#0066FF] dark:border-[#3B82F6] bg-[#0066FF]/10 dark:bg-[#3B82F6]/15 shadow-xs'
                          : 'border-border hover:bg-secondary/50 bg-background/60'
                        }`}
                    >
                      <div className="flex items-center justify-between mb-2">
                        <div className="flex items-center gap-2">
                          <CreditCard className="w-4 h-4 text-[#0066FF] dark:text-[#3B82F6]" />
                          <span className="text-xs font-extrabold text-foreground">To the original payment source</span>
                        </div>
                        <input
                          type="radio"
                          name="refund_mode"
                          checked={refundMode === 'ORIGINAL_SOURCE'}
                          onChange={() => setRefundMode('ORIGINAL_SOURCE')}
                          className="accent-[#0066FF] dark:accent-[#3B82F6] w-4 h-4 cursor-pointer"
                        />
                      </div>
                      <p className="text-[11px] text-muted-foreground leading-tight">
                        Refund returned to your original payment card or account in 5-7 business days.
                      </p>
                    </div>
                  </div>
                </div>

                {/* Refund Breakdown */}
                <div className="bg-secondary/60 border border-border rounded-xl p-4 mb-5">
                  <div className="text-xs font-bold text-foreground uppercase tracking-wider mb-3">Refund Breakdown</div>
                  <div className="space-y-2 text-xs">
                    <div className="flex justify-between text-muted-foreground">
                      <span>Total Paid</span>
                      <span className="text-foreground font-medium">₹{Number(selectedBookingToCancel.totalAmount).toLocaleString('en-IN')}</span>
                    </div>
                    <div className="flex justify-between text-rose-600 dark:text-rose-400">
                      <span>Cancellation Fee (Admin Cap)</span>
                      <span>-₹{Number(feeConfig.cancellationFee).toLocaleString('en-IN')}</span>
                    </div>
                    <div className="border-t border-border pt-2 flex justify-between font-bold text-sm text-foreground">
                      <span>Net Refund Amount</span>
                      <span className="text-emerald-600 dark:text-emerald-400 font-extrabold">
                        ₹{Math.max(0, Number(selectedBookingToCancel.totalAmount) - feeConfig.cancellationFee).toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                </div>
              </>
            )}

            {/* Actions */}
            <div className="flex gap-3 pt-2">
              <button
                type="button"
                onClick={() => { setIsCancelRefundOpen(false); setSelectedBookingToCancel(null); }}
                className="flex-1 h-9 border border-border bg-background hover:bg-secondary rounded-lg text-xs font-semibold text-foreground transition-colors cursor-pointer"
              >
                Keep Booking
              </button>
              <button
                type="button"
                disabled={!selectedBookingToCancel || selectedBookingToCancel.isCheckedIn || !refundMode || isCancelling}
                onClick={handleConfirmCancellation}
                className="flex-1 bg-rose-600 hover:bg-rose-700 disabled:bg-muted disabled:text-muted-foreground disabled:cursor-not-allowed text-white h-9 rounded-lg text-xs font-semibold transition-all shadow-xs flex items-center justify-center gap-2 cursor-pointer"
              >
                {isCancelling ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Processing Cancellation...
                  </>
                ) : (
                  'Confirm Cancellation & Refund'
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Toast Notification for Cancellation & Refund Confirmation (Top-right placement) */}
      {toast && (
        <div
          role="alert"
          className={`fixed top-20 right-6 z-50 px-5 py-4 rounded-xl shadow-xl flex items-center gap-3 border transition-all max-w-md bg-card ${toast.type === 'error'
              ? 'border-rose-500/40 text-rose-700 dark:text-rose-300'
              : 'border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
            }`}
        >
          {toast.type === 'error' ? (
            <AlertCircle className="w-5 h-5 shrink-0" />
          ) : (
            <CheckCircle2 className="w-5 h-5 shrink-0" />
          )}
          <div className="text-xs font-semibold flex-1 leading-snug text-foreground">{toast.message}</div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-muted-foreground hover:text-foreground text-sm font-bold ml-2 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

    </div>
  );
}
