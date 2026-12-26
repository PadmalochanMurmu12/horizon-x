import React, { useState, useEffect, useRef } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Camera,
  ZoomIn,
  ZoomOut,
  Check,
  Trash2,
  ShieldCheck,
  User as UserIcon,
  Mail,
  Phone,
  Calendar,
  AlertCircle,
  PlaneTakeoff,
  LogOut
} from 'lucide-react';
import NationalitySelect from '../components/NationalitySelect';
import ThemeToggle from '../components/ThemeToggle';
import { API_BASE_URL, USER_ENDPOINTS } from '../services/api';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_AVATAR_BYTES = 2 * 1024 * 1024; // 2 MB strict max

const getAuthToken = () =>
  localStorage.getItem('hx_user_token') || sessionStorage.getItem('hx_user_token') || '';

const resolveFullAvatarUrl = (avatarUrl) => {
  if (!avatarUrl) return null;
  if (avatarUrl.startsWith('http://') || avatarUrl.startsWith('https://') || avatarUrl.startsWith('blob:')) {
    return avatarUrl;
  }
  const serverOrigin = API_BASE_URL.replace(/\/api\/?$/, '');
  return `${serverOrigin}${avatarUrl.startsWith('/') ? '' : '/'}${avatarUrl}`;
};

export default function ProfilePage() {
  const navigate = useNavigate();
  const location = useLocation();
  const backTarget = location.state?.from || '/';

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [dob, setDob] = useState('');
  const [gender, setGender] = useState('UNSPECIFIED');
  const [nationality, setNationality] = useState('India');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [origEmail, setOrigEmail] = useState('');
  const [origPhone, setOrigPhone] = useState('');
  const [avatarUrl, setAvatarUrl] = useState(null);

  // OTP state when email or phone changes
  const [otp, setOtp] = useState('');
  const [otpSent, setOtpSent] = useState(false);
  const [otpSending, setOtpSending] = useState(false);

  // UI feedback
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // HTML5 Canvas Crop / Zoom state (zero external deps, lossless PNG export)
  const fileInputRef = useRef(null);
  const cropImgRef = useRef(null);
  const cropCanvasRef = useRef(null);
  const [cropSrc, setCropSrc] = useState(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef({ x: 0, y: 0, origX: 0, origY: 0 });
  const [avatarUploading, setAvatarUploading] = useState(false);

  const emailOrPhoneChanged =
    (email.trim().toLowerCase() !== String(origEmail || '').trim().toLowerCase()) ||
    (phone.trim().replace(/[\s-]/g, '') !== String(origPhone || '').trim().replace(/[\s-]/g, ''));

  useEffect(() => {
    const token = getAuthToken();
    if (!token) {
      navigate('/signin', { state: { from: '/profile' }, replace: true });
      return;
    }

    const fetchLatestProfile = async () => {
      setLoadingProfile(true);
      try {
        const authHeader = token.startsWith('Bearer ') ? token : `Bearer ${token}`;
        const res = await fetch(USER_ENDPOINTS.USER_PROFILE, {
          headers: { Authorization: authHeader }
        });
        if (res.status === 401) {
          navigate('/signin', { state: { from: '/profile' }, replace: true });
          return;
        }
        if (!res.ok) throw new Error('Unable to load profile');
        const data = await res.json();
        setFirstName(data.firstName || '');
        setLastName(data.lastName || '');
        setDob(data.dob || '');
        setGender(data.gender || 'UNSPECIFIED');
        setNationality(data.nationality || 'India');
        setEmail(data.email || '');
        setPhone(data.phone || '');
        setOrigEmail(data.email || '');
        setOrigPhone(data.phone || '');
        setAvatarUrl(data.avatarUrl ? resolveFullAvatarUrl(data.avatarUrl) : null);
      } catch {
        try {
          const raw = localStorage.getItem('hx_user_profile') || sessionStorage.getItem('hx_user_profile');
          if (raw) {
            const cached = JSON.parse(raw);
            setFirstName(cached.firstName || '');
            setLastName(cached.lastName || '');
            setDob(cached.dob || '');
            setGender(cached.gender || 'UNSPECIFIED');
            setNationality(cached.nationality || 'India');
            setEmail(cached.email || '');
            setPhone(cached.phone || '');
            setOrigEmail(cached.email || '');
            setOrigPhone(cached.phone || '');
            setAvatarUrl(cached.avatarUrl ? resolveFullAvatarUrl(cached.avatarUrl) : null);
          }
        } catch {
          // ignore cache parse errors
        }
      } finally {
        setLoadingProfile(false);
      }
    };

    fetchLatestProfile();
  }, [navigate]);

  useEffect(() => {
    if (!cropSrc || !cropCanvasRef.current) return;
    const canvas = cropCanvasRef.current;
    const ctx = canvas.getContext('2d');
    const img = cropImgRef.current;
    if (!img || !img.complete || img.naturalWidth === 0) return;

    const size = canvas.width;
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, size, size);

    const scale = Math.max(size / img.naturalWidth, size / img.naturalHeight) * zoom;
    const drawW = img.naturalWidth * scale;
    const drawH = img.naturalHeight * scale;
    const dx = (size - drawW) / 2 + offset.x;
    const dy = (size - drawH) / 2 + offset.y;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, dx, dy, drawW, drawH);
  }, [cropSrc, zoom, offset]);

  const syncUserStorage = (patch) => {
    try {
      const raw = localStorage.getItem('hx_user_profile') || sessionStorage.getItem('hx_user_profile');
      const existing = raw ? JSON.parse(raw) : {};
      const merged = { ...existing, ...patch };
      localStorage.setItem('hx_user_profile', JSON.stringify(merged));
      sessionStorage.setItem('hx_user_profile', JSON.stringify(merged));
    } catch {
      // ignore storage quota errors
    }
  };

  const handleSignOut = () => {
    localStorage.removeItem('hx_user_token');
    localStorage.removeItem('hx_user_profile');
    sessionStorage.removeItem('hx_user_token');
    sessionStorage.removeItem('hx_user_profile');
    navigate('/', { replace: true });
  };

  const handleFileChange = (e) => {
    setErrorMsg('');
    setSuccessMsg('');
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!ALLOWED_TYPES.includes(file.type)) {
      setErrorMsg('Only JPG, JPEG, PNG, and WEBP images are supported.');
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setErrorMsg('Profile photo must be 2 MB or smaller.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      setCropSrc(reader.result);
      setZoom(1);
      setOffset({ x: 0, y: 0 });
    };
    reader.readAsDataURL(file);
  };

  const handlePointerDown = (e) => {
    setDragging(true);
    dragStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      origX: offset.x,
      origY: offset.y
    };
  };

  const handlePointerMove = (e) => {
    if (!dragging) return;
    setOffset({
      x: dragStartRef.current.origX + (e.clientX - dragStartRef.current.x),
      y: dragStartRef.current.origY + (e.clientY - dragStartRef.current.y)
    });
  };

  const handlePointerUp = () => setDragging(false);

  const handleUploadCroppedAvatar = async () => {
    if (!cropImgRef.current) return;
    setErrorMsg('');
    setSuccessMsg('');
    setAvatarUploading(true);
    try {
      const exportSize = 512;
      const previewSize = 240;
      const outCanvas = document.createElement('canvas');
      outCanvas.width = exportSize;
      outCanvas.height = exportSize;
      const ctx = outCanvas.getContext('2d');
      const img = cropImgRef.current;

      const ratio = exportSize / previewSize;
      const scale = Math.max(previewSize / img.naturalWidth, previewSize / img.naturalHeight) * zoom * ratio;
      const drawW = img.naturalWidth * scale;
      const drawH = img.naturalHeight * scale;
      const dx = (exportSize - drawW) / 2 + offset.x * ratio;
      const dy = (exportSize - drawH) / 2 + offset.y * ratio;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, dx, dy, drawW, drawH);

      const blob = await new Promise((resolve, reject) => {
        outCanvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('Failed to export cropped image'))),
          'image/png'
        );
      });

      if (blob.size > MAX_AVATAR_BYTES) {
        throw new Error('Cropped image exceeds 2 MB. Please zoom in slightly or pick a smaller image.');
      }

      const token = getAuthToken();
      const authHeader = token.startsWith('Bearer ') ? token : `Bearer ${token}`;
      const res = await fetch(USER_ENDPOINTS.USER_PROFILE_AVATAR, {
        method: 'PUT',
        headers: {
          Authorization: authHeader,
          'Content-Type': 'image/png'
        },
        body: blob
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to upload profile photo.');

      const fullUrl = resolveFullAvatarUrl(data.data?.avatarUrl);
      setAvatarUrl(fullUrl);
      setCropSrc(null);
      setSuccessMsg('Profile photo saved.');
      syncUserStorage({ hasAvatar: true, avatarUrl: data.data?.avatarUrl });
    } catch (err) {
      setErrorMsg(err.message || 'Unable to upload profile photo.');
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleRemoveAvatar = async () => {
    setErrorMsg('');
    setSuccessMsg('');
    setAvatarUploading(true);
    try {
      const token = getAuthToken();
      const authHeader = token.startsWith('Bearer ') ? token : `Bearer ${token}`;
      const res = await fetch(USER_ENDPOINTS.USER_PROFILE_AVATAR, {
        method: 'DELETE',
        headers: { Authorization: authHeader }
      });
      if (!res.ok) throw new Error('Unable to remove profile photo.');
      setAvatarUrl(null);
      setSuccessMsg('Profile photo removed.');
      syncUserStorage({ hasAvatar: false, avatarUrl: null });
    } catch (err) {
      setErrorMsg(err.message || 'Unable to remove profile photo.');
    } finally {
      setAvatarUploading(false);
    }
  };

  const handleSendOtp = async () => {
    setErrorMsg('');
    setSuccessMsg('');
    setOtpSending(true);
    try {
      const res = await fetch(USER_ENDPOINTS.AUTH_SEND_OTP, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          phone: phone.trim().replace(/[\s-]/g, ''),
          identifier: email.trim().toLowerCase() || phone.trim()
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to send verification OTP.');
      setOtpSent(true);
      setSuccessMsg('A 4-digit OTP has been sent. Enter it below to confirm your contact change.');
    } catch (err) {
      setErrorMsg(err.message || 'Unable to send OTP.');
    } finally {
      setOtpSending(false);
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const cleanFirst = firstName.trim();
    if (!cleanFirst || !/^[A-Za-z]{1,15}$/.test(cleanFirst)) {
      setErrorMsg('First name is required and must contain only alphabets (max 15 characters).');
      return;
    }
    if (!dob || !/^\d{4}-\d{2}-\d{2}$/.test(dob) || new Date(dob) > new Date()) {
      setErrorMsg('Please select a valid date of birth.');
      return;
    }
    if (!nationality || !nationality.trim()) {
      setErrorMsg('Nationality is required.');
      return;
    }
    const cleanEmail = email.trim().toLowerCase();
    const cleanPhone = phone.trim().replace(/[\s-]/g, '');
    if (!cleanEmail && !cleanPhone) {
      setErrorMsg('Email or phone number is required.');
      return;
    }
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMsg('Please enter a valid email address.');
      return;
    }
    if (cleanPhone && !/^\+?\d{7,15}$/.test(cleanPhone)) {
      setErrorMsg('Please enter a valid phone number (7 to 15 digits).');
      return;
    }
    if (emailOrPhoneChanged && (!otp || otp.trim().length !== 4)) {
      setErrorMsg('Please verify the 4-digit OTP to update your email or phone number.');
      return;
    }

    setSaving(true);
    try {
      const token = getAuthToken();
      const authHeader = token.startsWith('Bearer ') ? token : `Bearer ${token}`;
      const res = await fetch(USER_ENDPOINTS.USER_PROFILE, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: authHeader
        },
        body: JSON.stringify({
          firstName: cleanFirst,
          lastName: lastName.trim(),
          dob,
          gender,
          nationality: nationality.trim(),
          email: cleanEmail,
          phone: cleanPhone,
          ...(emailOrPhoneChanged ? { otp: otp.trim() } : {})
        })
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update profile.');

      setOrigEmail(cleanEmail);
      setOrigPhone(cleanPhone);
      setOtp('');
      setOtpSent(false);
      setSuccessMsg('Profile updated successfully.');
      syncUserStorage(data.user || {
        firstName: cleanFirst,
        lastName: lastName.trim(),
        dob,
        gender,
        nationality: nationality.trim(),
        email: cleanEmail,
        phone: cleanPhone
      });
    } catch (err) {
      setErrorMsg(err.message || 'Unable to update profile.');
    } finally {
      setSaving(false);
    }
  };

  const initials = (firstName || 'U').charAt(0).toUpperCase();

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 h-16 bg-card/95 backdrop-blur-md border-b border-border px-4 sm:px-8 flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Link to="/" className="flex items-center gap-2 font-black text-lg tracking-tight text-foreground">
            <PlaneTakeoff className="w-5 h-5 text-[#0066FF] dark:text-[#3B82F6]" />
            <span>Horizon<span className="text-[#0066FF] dark:text-[#3B82F6]">-X</span></span>
          </Link>
          <nav className="hidden md:flex items-center gap-5 text-sm ml-4">
            <Link to="/" className="text-muted-foreground hover:text-[#0066FF] font-medium">Flights</Link>
            <Link to="/bookings" className="text-muted-foreground hover:text-[#0066FF] font-medium">My Bookings</Link>
          </nav>
        </div>
        <div className="flex items-center gap-2">
          <ThemeToggle showLabel={false} />
          <button
            type="button"
            onClick={handleSignOut}
            title="Sign Out"
            className="text-xs text-muted-foreground hover:text-destructive transition-colors p-2 rounded-lg hover:bg-secondary cursor-pointer inline-flex items-center gap-1"
          >
            <LogOut className="w-4 h-4" />
            <span className="hidden sm:inline font-semibold">Sign Out</span>
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-2xl w-full mx-auto px-4 py-8">
        <button
          type="button"
          onClick={() => navigate(backTarget)}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-[#0066FF] dark:hover:text-[#3B82F6] mb-5 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>

        <div className="bg-card text-card-foreground border border-border rounded-2xl shadow-sm overflow-hidden">
          <div className="border-b border-border px-6 py-5 flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-[#0066FF]/10 dark:bg-[#3B82F6]/15 text-[#0066FF] dark:text-[#3B82F6] flex items-center justify-center">
              <UserIcon className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-foreground">Passenger Profile</h1>
              <p className="text-xs text-muted-foreground">Manage your personal details &amp; profile photo</p>
            </div>
          </div>

          <div className="p-6 space-y-6">
            {errorMsg && (
              <div className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2.5 text-xs text-red-700 dark:text-red-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}
            {successMsg && (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2.5 text-xs text-emerald-700 dark:text-emerald-300">
                <Check className="w-4 h-4 shrink-0" />
                <span>{successMsg}</span>
              </div>
            )}

            {/* Avatar Section + Built-in Canvas Cropper */}
            <div className="flex flex-col items-center gap-3 pb-6 border-b border-border">
              {cropSrc ? (
                <div className="w-full flex flex-col items-center gap-3">
                  <div className="text-xs font-semibold text-foreground">
                    Drag to reposition &bull; Zoom to crop
                  </div>
                  <div
                    className="relative w-[240px] h-[240px] rounded-full overflow-hidden border-2 border-[#0066FF] dark:border-[#3B82F6] shadow-md cursor-grab active:cursor-grabbing touch-none"
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerLeave={handlePointerUp}
                  >
                    <img
                      ref={cropImgRef}
                      src={cropSrc}
                      alt="Crop source"
                      className="hidden"
                      onLoad={() => setOffset({ x: 0, y: 0 })}
                    />
                    <canvas ref={cropCanvasRef} width={240} height={240} className="w-full h-full block" />
                  </div>

                  <div className="flex items-center gap-2 w-60">
                    <ZoomOut className="w-4 h-4 text-muted-foreground shrink-0" />
                    <input
                      type="range"
                      min="1"
                      max="3"
                      step="0.05"
                      value={zoom}
                      onChange={(e) => setZoom(Number(e.target.value))}
                      className="flex-1 accent-[#0066FF]"
                      aria-label="Zoom avatar"
                    />
                    <ZoomIn className="w-4 h-4 text-muted-foreground shrink-0" />
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setCropSrc(null)}
                      disabled={avatarUploading}
                      className="px-3 py-1.5 rounded-lg border border-border text-xs font-semibold text-foreground hover:bg-secondary cursor-pointer disabled:opacity-50"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleUploadCroppedAvatar}
                      disabled={avatarUploading}
                      className="px-4 py-1.5 rounded-lg bg-[#0066FF] hover:bg-[#0052CC] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      {avatarUploading ? 'Saving...' : 'Save Photo'}
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-4 w-full">
                  <div className="w-20 h-20 rounded-full overflow-hidden border-2 border-[#0066FF]/30 bg-[#0066FF]/10 flex items-center justify-center shrink-0">
                    {avatarUrl ? (
                      <img src={avatarUrl} alt={firstName || 'Avatar'} className="w-full h-full object-cover" />
                    ) : (
                      <span className="text-2xl font-black text-[#0066FF] dark:text-[#3B82F6]">{initials}</span>
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleFileChange}
                        className="hidden"
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={avatarUploading}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-border bg-background hover:bg-secondary text-xs font-semibold text-foreground cursor-pointer disabled:opacity-50"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>{avatarUrl ? 'Change Photo' : 'Upload Photo'}</span>
                      </button>
                      {avatarUrl && (
                        <button
                          type="button"
                          onClick={handleRemoveAvatar}
                          disabled={avatarUploading}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-xs font-semibold text-destructive hover:bg-destructive/10 cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-muted-foreground mt-2">
                      JPG, JPEG, PNG or WEBP &bull; Max 2 MB &bull; Lossless binary storage
                    </p>
                  </div>
                </div>
              )}
            </div>

            {loadingProfile ? (
              <div className="py-8 text-center text-xs text-muted-foreground">Loading profile...</div>
            ) : (
              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-foreground mb-1.5">
                      First Name <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      maxLength={15}
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value.replace(/[^A-Za-z]/g, '').slice(0, 15))}
                      placeholder="Alphabets only (max 15)"
                      required
                      className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground focus:outline-hidden focus:ring-1 focus:ring-[#0066FF]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-foreground mb-1.5">
                      Last Name <span className="text-muted-foreground font-normal">(Optional)</span>
                    </label>
                    <input
                      type="text"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="Optional"
                      className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground focus:outline-hidden focus:ring-1 focus:ring-[#0066FF]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-foreground mb-1.5">
                      <span className="inline-flex items-center gap-1"><Calendar className="w-3.5 h-3.5" /> Date of Birth <span className="text-red-500">*</span></span>
                    </label>
                    <input
                      type="date"
                      max={new Date().toISOString().split('T')[0]}
                      value={dob}
                      onChange={(e) => setDob(e.target.value)}
                      required
                      className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground focus:outline-hidden focus:ring-1 focus:ring-[#0066FF]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-foreground mb-1.5">
                      Nationality <span className="text-red-500">*</span>
                    </label>
                    <NationalitySelect
                      id="profileNationality"
                      value={nationality || 'India'}
                      onChange={setNationality}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-foreground mb-1.5">
                      <span className="inline-flex items-center gap-1"><Mail className="w-3.5 h-3.5" /> Email <span className="text-red-500">*</span></span>
                    </label>
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground focus:outline-hidden focus:ring-1 focus:ring-[#0066FF]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-foreground mb-1.5">
                      <span className="inline-flex items-center gap-1"><Phone className="w-3.5 h-3.5" /> Phone <span className="text-red-500">*</span></span>
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="+919876543210"
                      className="w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground focus:outline-hidden focus:ring-1 focus:ring-[#0066FF]"
                    />
                  </div>
                </div>

                {emailOrPhoneChanged && (
                  <div className="rounded-xl border border-[#0066FF]/30 bg-[#0066FF]/5 p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0066FF] dark:text-[#60A5FA]">
                        <ShieldCheck className="w-4 h-4" />
                        OTP required to update email/phone
                      </span>
                      <button
                        type="button"
                        onClick={handleSendOtp}
                        disabled={otpSending}
                        className="text-xs font-bold text-[#0066FF] dark:text-[#3B82F6] hover:underline cursor-pointer disabled:opacity-50"
                      >
                        {otpSending ? 'Sending...' : otpSent ? 'Resend OTP' : 'Send OTP'}
                      </button>
                    </div>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      value={otp}
                      onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 4))}
                      placeholder="Enter 4-digit OTP"
                      className="w-full rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground tracking-[0.25em] font-mono focus:outline-hidden focus:ring-1 focus:ring-[#0066FF]"
                    />
                  </div>
                )}

                <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
                  <button
                    type="button"
                    onClick={() => navigate(backTarget)}
                    className="px-4 py-2.5 rounded-lg border border-border text-xs font-semibold text-foreground hover:bg-secondary cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-6 py-2.5 rounded-lg bg-[#0066FF] hover:bg-[#0052CC] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    {saving ? 'Saving...' : 'Save Changes'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
