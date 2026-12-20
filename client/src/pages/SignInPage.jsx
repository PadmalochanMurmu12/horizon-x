import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation, Link } from 'react-router-dom';
import axios from 'axios';
import {
  PlaneTakeoff,
  ShieldCheck,
  CheckCircle2,
  ArrowLeft,
  ArrowRight,
  AlertCircle,
  Info,
  Phone,
  Mail
} from 'lucide-react';
import { USER_ENDPOINTS } from '../services/api';
import ThemeToggle from '../components/ThemeToggle';
import CountryCodeSelect from '../components/CountryCodeSelect';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  Button,
  Input,
  Tabs,
  TabsList,
  TabsTrigger,
  TabsContent,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription
} from '../components/ui';

export default function SignInPage() {
  const navigate = useNavigate();
  const location = useLocation();

  // Multi-step OTP authentication: 'INPUT' -> 'OTP' -> 'SUCCESS'
  const [step, setStep] = useState('INPUT');
  const [authTab, setAuthTab] = useState('phone'); // 'phone' | 'email'
  const [countryIso, setCountryIso] = useState('in');
  const [countryCode, setCountryCode] = useState('+91');
  const [phoneInput, setPhoneInput] = useState('');
  const [emailInput, setEmailInput] = useState('');
  const [otp, setOtp] = useState('');
  const [inlineError, setInlineError] = useState('');
  const [touched, setTouched] = useState(false);

  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [legalDoc, setLegalDoc] = useState(null); // 'terms' | 'privacy' | null

  // Auto-redirect destination if provided in query or state (default back to landing page)
  const returnTo = location.state?.from || '/';

  useEffect(() => {
    document.title = 'Sign In | Horizon-X';
    // If user is already authenticated, redirect back to calling page or landing page
    const existingToken = localStorage.getItem('hx_user_token') || sessionStorage.getItem('hx_user_token');
    if (existingToken) {
      navigate(returnTo, { replace: true });
    }
  }, [navigate, returnTo]);

  // Derived active identifier
  const cleanPhone = phoneInput.replace(/\D/g, '');
  const cleanEmail = emailInput.trim();
  const hasActiveInput = authTab === 'phone' ? cleanPhone.length > 0 : cleanEmail.length > 0;

  const activeIdentifier = authTab === 'phone' ? `${countryCode} ${cleanPhone}` : cleanEmail;

  const validateActiveInput = (tab = authTab, valOverride = null) => {
    if (tab === 'phone') {
      const digits = (valOverride !== null ? valOverride : phoneInput).replace(/\D/g, '');
      const valid = countryCode === '+91' ? /^\d{10}$/.test(digits) : /^\d{7,15}$/.test(digits);
      if (!valid) {
        return countryCode === '+91'
          ? 'Enter a valid 10-digit mobile number'
          : 'Enter a valid mobile number';
      }
      return '';
    }
    const mail = (valOverride !== null ? valOverride : emailInput).trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) {
      return 'Enter a valid email address';
    }
    return '';
  };

  const handleTabChange = (nextTab) => {
    setAuthTab(nextTab);
    setInlineError('');
    setErrorMessage('');
    setTouched(false);
  };

  const handleBack = () => {
    if (location.state?.from) {
      navigate(location.state.from);
    } else if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/');
    }
  };

  // ==========================================
  // STEP 1: SEND 4-DIGIT OTP
  // ==========================================
  const handleSendOtp = async (e) => {
    if (e) e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');
    setTouched(true);

    const validationMsg = validateActiveInput();
    if (validationMsg) {
      setInlineError(validationMsg);
      return;
    }

    setInlineError('');

    setLoading(true);
    try {
      const res = await axios.post(USER_ENDPOINTS.AUTH_SEND_OTP, {
        identifier: activeIdentifier
      });

      setSuccessMessage(res.data?.message || `4-digit verification code sent to ${activeIdentifier}.`);
      setStep('OTP');
    } catch (err) {
      const serverErr = err.response?.data?.error || err.response?.data?.message;
      setErrorMessage(serverErr || 'Unable to dispatch verification code. Please check your network.');
    } finally {
      setLoading(false);
    }
  };

  // ==========================================
  // STEP 2: VERIFY 4-DIGIT OTP & ONBOARD/LOGIN
  // ==========================================
  const handleVerifyOtp = async (e) => {
    if (e) e.preventDefault();
    setErrorMessage('');
    setSuccessMessage('');

    const cleanOtp = otp.trim();
    if (!cleanOtp || cleanOtp.length !== 4) {
      setErrorMessage('Please enter the 4-digit verification code.');
      return;
    }

    setLoading(true);
    try {
      const res = await axios.post(USER_ENDPOINTS.AUTH_OTP_LOGIN, {
        identifier: activeIdentifier,
        otp: cleanOtp
      });

      const token = res.data.token;
      const user = res.data.user;

      if (token) {
        localStorage.setItem('hx_user_token', token);
        sessionStorage.setItem('hx_user_token', token);
      }
      if (user) {
        localStorage.setItem('hx_user_profile', JSON.stringify(user));
        sessionStorage.setItem('hx_user_profile', JSON.stringify(user));
      }

      setStep('SUCCESS');
      setSuccessMessage(res.data.message || 'Onboarding complete! Welcome to Horizon-X.');

      setTimeout(() => {
        navigate(returnTo, { replace: true });
      }, 1200);
    } catch (err) {
      const serverErr = err.response?.data?.error || err.response?.data?.message;
      setErrorMessage(serverErr || 'Invalid verification code. Please enter the 4-digit OTP.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen flex flex-col justify-between overflow-x-hidden bg-gradient-to-br from-[#f4f9ff] via-[#fbf9f8] to-[#eef5fc] dark:from-[#070b14] dark:via-[#0b1120] dark:to-[#09131c] text-foreground font-sans antialiased selection:bg-blue-100 selection:text-blue-900 dark:selection:bg-blue-900/40 dark:selection:text-blue-100 transition-colors">

      {/* Subtle CSS-only Sky & Flight-Contour Animated Background (pointer-events-none) */}
      <div aria-hidden="true" className="fixed inset-0 z-0 pointer-events-none overflow-hidden">
        {/* Drifting Atmospheric Gradient Mesh */}
        <div className="animate-sky-drift absolute -top-[18%] -left-[12%] w-[55vw] h-[55vw] max-w-[720px] max-h-[720px] rounded-full bg-sky-200/45 dark:bg-indigo-900/20 blur-3xl" />
        <div className="animate-sky-drift-reverse absolute -bottom-[20%] -right-[10%] w-[52vw] h-[52vw] max-w-[680px] max-h-[680px] rounded-full bg-amber-100/45 dark:bg-teal-900/15 blur-3xl" />
        <div className="animate-sky-drift absolute top-[28%] right-[12%] w-[36vw] h-[36vw] max-w-[460px] max-h-[460px] rounded-full bg-blue-100/40 dark:bg-slate-800/25 blur-3xl" />

        {/* Subtle Top-Down Flight-Path & Cloud-Contour Lines */}
        <svg
          className="absolute inset-0 w-full h-full text-sky-700/12 dark:text-sky-300/10"
          viewBox="0 0 1440 900"
          fill="none"
          preserveAspectRatio="xMidYMid slice"
        >
          <path
            d="M-80 220 C 260 110, 560 320, 920 180 C 1180 80, 1340 160, 1520 110"
            stroke="currentColor"
            strokeWidth="1.25"
            strokeDasharray="6 8"
            className="animate-contour-dash"
          />
          <path
            d="M-60 660 C 290 540, 620 760, 980 610 C 1220 510, 1370 590, 1520 520"
            stroke="currentColor"
            strokeWidth="1.25"
            strokeDasharray="5 9"
            className="animate-contour-dash"
          />
          <path
            d="M140 920 C 320 620, 660 440, 1020 340 C 1240 280, 1380 180, 1480 40"
            stroke="currentColor"
            strokeWidth="1"
            strokeOpacity="0.65"
          />
          <ellipse
            cx="720"
            cy="450"
            rx="540"
            ry="290"
            stroke="currentColor"
            strokeWidth="0.9"
            strokeOpacity="0.45"
          />
          <ellipse
            cx="720"
            cy="450"
            rx="680"
            ry="370"
            stroke="currentColor"
            strokeWidth="0.75"
            strokeOpacity="0.3"
          />
        </svg>
      </div>

      {/* Top Compact Brand Header */}
      <header className="relative z-20 w-full h-16 shrink-0 border-b border-border bg-card/85 backdrop-blur-md">
        <div className="max-w-[1200px] mx-auto px-6 h-full flex items-center justify-between">
          <Link
            to="/"
            className="text-xl font-bold tracking-tight text-[#0066FF] dark:text-[#3B82F6] hover:opacity-90 flex items-center gap-2 cursor-pointer transition-opacity"
          >
            <PlaneTakeoff className="w-5 h-5" />
            <span>Horizon-X</span>
          </Link>

          <div className="flex items-center gap-4">
            <ThemeToggle showLabel={false} />
            <Link
              to="/#support"
              className="text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors"
            >
              Support
            </Link>
          </div>
        </div>
      </header>

      {/* Main Authentication Container */}
      <main className="relative z-30 flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-[430px]">

          {/* Back Navigation Link above top-left of card */}
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground mb-3 px-1 py-0.5 rounded-md transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </button>

          <Card className="border-border bg-white/95 dark:bg-slate-900/95 backdrop-blur-md text-card-foreground shadow-lg dark:shadow-2xl dark:shadow-black/50">
            {/* Card Header Icon & Titles */}
            <CardHeader className="text-center pb-2.5 sm:pb-3">
              <div className="mx-auto inline-flex items-center justify-center w-11 h-11 rounded-2xl bg-[#0066FF]/10 dark:bg-[#3B82F6]/15 border border-[#0066FF]/20 dark:border-[#3B82F6]/25 text-[#0066FF] dark:text-[#3B82F6] mb-2">
                {step === 'INPUT' && <PlaneTakeoff className="w-5 h-5" strokeWidth={2} />}
                {step === 'OTP' && <ShieldCheck className="w-5 h-5" strokeWidth={2} />}
                {step === 'SUCCESS' && <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400" strokeWidth={2} />}
              </div>

              <CardTitle className="text-xl sm:text-2xl font-bold tracking-tight text-foreground">
                {step === 'INPUT' && 'Sign in to continue'}
                {step === 'OTP' && 'Enter Verification Code'}
                {step === 'SUCCESS' && 'Cleared for Takeoff!'}
              </CardTitle>

              <CardDescription className="text-xs sm:text-[13px] text-muted-foreground leading-relaxed pt-0.5">
                {step === 'INPUT' && 'Enter your mobile number or email to track your bookings, PNR, and transaction history.'}
                {step === 'OTP' && `We sent a 4-digit code to ${activeIdentifier}.`}
                {step === 'SUCCESS' && 'Your passenger profile has been authenticated.'}
              </CardDescription>
            </CardHeader>

            <CardContent className="pt-0">
              {/* Server Feedback Banners */}
              {errorMessage && (
                <div
                  role="alert"
                  className="mb-4 p-3 bg-destructive/10 border border-destructive/25 rounded-xl text-red-600 dark:text-red-400 text-xs flex items-center gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{errorMessage}</span>
                </div>
              )}

              {successMessage && step !== 'SUCCESS' && (
                <div className="mb-4 p-3 bg-[#0066FF]/10 dark:bg-[#3B82F6]/15 border border-[#0066FF]/20 dark:border-[#3B82F6]/25 rounded-xl text-[#0066FF] dark:text-[#60A5FA] text-xs flex items-center gap-2">
                  <Info className="w-4 h-4 shrink-0" />
                  <span>{successMessage}</span>
                </div>
              )}

              {/* STEP 1: MOBILE NUMBER OR EMAIL TABS */}
              {step === 'INPUT' && (
                <form onSubmit={handleSendOtp} noValidate className="space-y-4">
                  <Tabs value={authTab} onValueChange={handleTabChange}>
                    <TabsList className="grid w-full grid-cols-2 bg-muted/80 dark:bg-slate-800/80 border border-border">
                      <TabsTrigger
                        value="phone"
                        className="w-full py-2 text-xs font-bold gap-1.5"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>Mobile Number</span>
                      </TabsTrigger>
                      <TabsTrigger
                        value="email"
                        className="w-full py-2 text-xs font-bold gap-1.5"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>Email</span>
                      </TabsTrigger>
                    </TabsList>

                    {/* MOBILE NUMBER TAB */}
                    <TabsContent value="phone" className="mt-5">
                      <div className="space-y-1.5">
                        <div className="flex items-stretch gap-2">
                          {/* Searchable Country Code Dropdown with SVG Flags */}
                          <CountryCodeSelect
                            value={countryIso}
                            onChange={(country) => {
                              setCountryIso(country.iso);
                              setCountryCode(country.code);
                              setInlineError('');
                            }}
                          />

                          {/* Phone Input with Floating Label & Static Placeholder */}
                          <div className="relative flex-1 group">
                            <label
                              htmlFor="signin-phone"
                              className={`absolute -top-2 left-3 z-10 px-1.5 bg-card text-[11px] font-semibold transition-colors pointer-events-none ${
                                inlineError
                                  ? 'text-red-600 dark:text-red-400'
                                  : 'text-muted-foreground group-focus-within:text-[#0066FF] dark:group-focus-within:text-[#3B82F6]'
                              }`}
                            >
                              Mobile Number
                            </label>
                            <Input
                              id="signin-phone"
                              type="tel"
                              inputMode="numeric"
                              maxLength={countryCode === '+91' ? 10 : 15}
                              value={phoneInput}
                              onChange={(e) => {
                                const digitsOnly = e.target.value.replace(/\D/g, '');
                                setPhoneInput(digitsOnly);
                                setErrorMessage('');
                                if (touched) {
                                  setInlineError(validateActiveInput('phone', digitsOnly));
                                } else {
                                  setInlineError('');
                                }
                              }}
                              onBlur={() => {
                                if (phoneInput.length > 0) {
                                  setTouched(true);
                                  setInlineError(validateActiveInput('phone'));
                                }
                              }}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  handleSendOtp(e);
                                }
                              }}
                              placeholder="9845673455"
                              autoFocus
                              aria-invalid={Boolean(inlineError)}
                              aria-describedby={inlineError ? 'signin-identifier-error' : undefined}
                              className={`h-12 border-border bg-slate-50/70 dark:bg-slate-900/90 text-foreground placeholder:text-slate-400 dark:placeholder:text-slate-500 focus-visible:ring-2 focus-visible:ring-[#0066FF] dark:focus-visible:ring-[#3B82F6] focus-visible:border-transparent ${
                                inlineError ? 'border-red-500 dark:border-red-500/80 focus-visible:ring-red-500' : ''
                              }`}
                            />
                          </div>
                        </div>

                        {inlineError && (
                          <p
                            id="signin-identifier-error"
                            className="text-[11px] font-medium text-red-600 dark:text-red-400 pt-0.5"
                          >
                            {inlineError}
                          </p>
                        )}
                      </div>
                    </TabsContent>

                    {/* EMAIL TAB */}
                    <TabsContent value="email" className="mt-5">
                      <div className="space-y-1.5">
                        <div className="relative group">
                          <label
                            htmlFor="signin-email"
                            className={`absolute -top-2 left-3 z-10 px-1.5 bg-card text-[11px] font-semibold transition-colors pointer-events-none ${
                              inlineError
                                ? 'text-red-600 dark:text-red-400'
                                : 'text-muted-foreground group-focus-within:text-[#0066FF] dark:group-focus-within:text-[#3B82F6]'
                            }`}
                          >
                            Email Address
                          </label>
                          <Input
                            id="signin-email"
                            type="email"
                            value={emailInput}
                            onChange={(e) => {
                              const nextEmail = e.target.value;
                              setEmailInput(nextEmail);
                              setErrorMessage('');
                              if (touched) {
                                setInlineError(validateActiveInput('email', nextEmail));
                              } else {
                                setInlineError('');
                              }
                            }}
                            onBlur={() => {
                              if (emailInput.trim().length > 0) {
                                setTouched(true);
                                setInlineError(validateActiveInput('email'));
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                e.preventDefault();
                                handleSendOtp(e);
                              }
                            }}
                            placeholder="johndoe@gmail.com"
                            autoFocus
                            aria-invalid={Boolean(inlineError)}
                            aria-describedby={inlineError ? 'signin-identifier-error' : undefined}
                            className={`h-12 border-border bg-slate-50/70 dark:bg-slate-900/90 text-foreground placeholder:text-slate-400 dark:placeholder:text-slate-500 focus-visible:ring-2 focus-visible:ring-[#0066FF] dark:focus-visible:ring-[#3B82F6] focus-visible:border-transparent ${
                              inlineError ? 'border-red-500 dark:border-red-500/80 focus-visible:ring-red-500' : ''
                            }`}
                          />
                        </div>

                        {inlineError && (
                          <p
                            id="signin-identifier-error"
                            className="text-[11px] font-medium text-red-600 dark:text-red-400 pt-0.5"
                          >
                            {inlineError}
                          </p>
                        )}
                      </div>
                    </TabsContent>
                  </Tabs>

                  <Button
                    type="submit"
                    disabled={loading || !hasActiveInput}
                    className="w-full h-11 rounded-xl bg-[#0066FF] hover:bg-[#0052CC] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] text-white dark:text-white text-sm font-bold shadow-sm transition-all duration-200 disabled:opacity-50"
                  >
                    <span>{loading ? 'Sending Code...' : 'Continue'}</span>
                    <ArrowRight className="w-4 h-4" />
                  </Button>

                  <div className="pt-1 text-center">
                    <p className="text-[11px] text-muted-foreground leading-normal">
                      By continuing, you agree to Horizon-X{' '}
                      <button
                        type="button"
                        onClick={() => setLegalDoc('terms')}
                        className="underline underline-offset-2 hover:text-foreground transition-colors cursor-pointer"
                      >
                        Terms of Service
                      </button>{' '}
                      and{' '}
                      <button
                        type="button"
                        onClick={() => setLegalDoc('privacy')}
                        className="underline underline-offset-2 hover:text-foreground transition-colors cursor-pointer"
                      >
                        Privacy Policy
                      </button>
                      .
                    </p>
                  </div>
                </form>
              )}

              {/* STEP 2: 4-DIGIT OTP VERIFICATION */}
              {step === 'OTP' && (
                <form onSubmit={handleVerifyOtp} className="space-y-4">
                  <div className="relative group mt-1">
                    <label
                      htmlFor="signin-otp"
                      className="absolute -top-2 left-3 z-10 px-1.5 bg-card text-[11px] font-semibold text-muted-foreground group-focus-within:text-[#0066FF] dark:group-focus-within:text-[#3B82F6] transition-colors pointer-events-none"
                    >
                      4-Digit Verification Code <span className="text-red-500">*</span>
                    </label>
                    <Input
                      id="signin-otp"
                      type="text"
                      inputMode="numeric"
                      pattern="[0-9]*"
                      maxLength={4}
                      value={otp}
                      onChange={(e) => {
                        setOtp(e.target.value.replace(/\D/g, ''));
                        setErrorMessage('');
                      }}
                      autoFocus
                      placeholder="Enter 4-digit OTP"
                      className="h-12 tracking-[0.25em] font-semibold border-border bg-slate-50/70 dark:bg-slate-900/90 text-foreground placeholder:tracking-normal placeholder:font-normal placeholder:text-slate-400 dark:placeholder:text-slate-500 focus-visible:ring-2 focus-visible:ring-[#0066FF] dark:focus-visible:ring-[#3B82F6]"
                    />
                  </div>

                  <div className="flex items-center gap-3 pt-1">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setStep('INPUT');
                        setOtp('');
                        setErrorMessage('');
                        setSuccessMessage('');
                      }}
                      className="h-11 px-4 rounded-xl border-border text-xs font-semibold"
                    >
                      Change
                    </Button>
                    <Button
                      type="submit"
                      disabled={loading || otp.length !== 4}
                      className="flex-1 h-11 rounded-xl bg-[#0066FF] hover:bg-[#0052CC] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] text-white dark:text-white text-xs sm:text-sm font-bold shadow-sm transition-all duration-200 disabled:opacity-50"
                    >
                      {loading ? 'Verifying...' : 'Verify & Sign In'}
                    </Button>
                  </div>

                  <div className="pt-1 text-center">
                    <button
                      type="button"
                      onClick={handleSendOtp}
                      disabled={loading}
                      className="text-xs text-[#0066FF] dark:text-[#3B82F6] hover:underline font-semibold cursor-pointer disabled:opacity-50"
                    >
                      Didn&apos;t receive code? Resend OTP
                    </button>
                  </div>
                </form>
              )}

              {/* STEP 3: SUCCESS CELEBRATION */}
              {step === 'SUCCESS' && (
                <div className="text-center py-4 space-y-3">
                  <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto animate-bounce">
                    <CheckCircle2 className="w-9 h-9" />
                  </div>
                  <p className="text-sm font-semibold text-foreground">
                    Authentication successful! Redirecting...
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </main>

      {/* Modern Compact Footer */}
      <footer className="relative z-10 w-full py-4 text-center border-t border-border text-[12px] text-muted-foreground">
        <p>© 2026 Horizon-X. All rights reserved.</p>
      </footer>

      {/* Subtle Terms / Privacy Sandbox Dialog */}
      <Dialog open={Boolean(legalDoc)} onOpenChange={(open) => !open && setLegalDoc(null)}>
        <DialogContent className="max-w-md border-border bg-card text-card-foreground">
          <DialogHeader>
            <DialogTitle>
              {legalDoc === 'terms' ? 'Horizon-X Terms of Service' : 'Horizon-X Privacy Policy'}
            </DialogTitle>
            <DialogDescription>
              {legalDoc === 'terms'
                ? 'Horizon-X Sandbox OTA operates simulated flight discovery, itinerary reservation, wallet refunds, and test payment processing.'
                : 'Your mobile number and email address are used solely within this sandbox environment to manage bookings, PNRs, and travel documents.'}
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end pt-2">
            <Button
              type="button"
              onClick={() => setLegalDoc(null)}
              className="bg-[#0066FF] hover:bg-[#0052CC] dark:bg-[#3B82F6] dark:hover:bg-[#2563EB] text-white dark:text-white"
            >
              Close
            </Button>
          </div>
        </DialogContent>
      </Dialog>

    </div>
  );
}
