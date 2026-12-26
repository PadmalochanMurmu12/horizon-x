import React, { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import LandingPage from './pages/LandingPage';
import FlightItineraryPage from './pages/FlightItineraryPage';
import CheckoutPage from './pages/CheckoutPage';
import BookingSuccessPage from './pages/BookingSuccessPage';
import SignUpPage from './pages/SignUpPage';
import SignInPage from './pages/SignInPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import MyBookingsPage from './pages/MyBookingsPage';
import ProfilePage from './pages/ProfilePage';
import AdminLogin from './pages/admin/AdminLogin';
import AdminDashboard from './pages/admin/AdminDashboard';
import { USER_ENDPOINTS } from './services/api';
import { ThemeProvider } from './context/ThemeContext';

function getDocumentTitle(pathname, hash = '') {
  const path = String(pathname || '/').toLowerCase();
  const cleanHash = String(hash || '').replace('#', '').toLowerCase();

  if (path === '/') {
    if (cleanHash === 'offers') return 'Offers | Horizon-X';
    if (cleanHash === 'deals') return 'Deals | Horizon-X';
    if (cleanHash === 'support') return 'Support | Horizon-X';
    return 'Home | Horizon-X';
  }
  if (path === '/flights' || path === '/itinerary' || path === '/search') {
    return 'Flight Itinerary | Horizon-X';
  }
  if (path === '/checkout' || path === '/booking/checkout') {
    return 'Checkout | Horizon-X';
  }
  if (path === '/booking/success' || path === '/booking/confirmation') {
    return 'Booking Confirmed | Horizon-X';
  }
  if (path === '/signin' || path === '/login' || path === '/signup' || path === '/register') {
    return 'Sign In | Horizon-X';
  }
  if (path === '/forgot-password' || path === '/admin/forgot-password') {
    return 'Reset Password | Horizon-X';
  }
  if (path === '/checkin') {
    return 'Web Check-in | Horizon-X';
  }
  if (path === '/bookings') {
    return 'My Bookings | Horizon-X';
  }
  if (path === '/profile') {
    return 'Profile | Horizon-X';
  }
  if (path === '/admin' || path === '/admin/login') {
    return 'Admin Sign In | Horizon-X';
  }
  if (path.startsWith('/admin')) {
    return 'Admin Dashboard | Horizon-X';
  }
  return 'Horizon-X | Book Your Journey';
}

function syncFaviconsForScope(isAdmin) {
  const base = isAdmin ? '/icons/admin' : '/icons/users';
  const updates = [
    ['link[data-hx-favicon="svg"]', 'href', `${base}/favicon.svg`],
    ['link[data-hx-favicon="svg-light"]', 'href', `${base}/favicon-light.svg`],
    ['link[data-hx-favicon="svg-dark"]', 'href', `${base}/favicon-dark.svg`],
    ['link[data-hx-favicon="ico"]', 'href', `${base}/favicon.ico`],
    ['link[data-hx-favicon="png-32"]', 'href', `${base}/favicon-32x32.png`],
    ['link[data-hx-favicon="png-16"]', 'href', `${base}/favicon-16x16.png`],
    ['link[data-hx-favicon="apple"]', 'href', `${base}/apple-touch-icon.png`],
    ['link[data-hx-favicon="manifest"]', 'href', `${base}/site.webmanifest`],
    ['meta[data-hx-theme="light"]', 'content', isAdmin ? '#0F172A' : '#0066FF'],
    ['meta[data-hx-theme="dark"]', 'content', isAdmin ? '#1E293B' : '#2563EB']
  ];

  updates.forEach(([selector, attr, value]) => {
    const el = document.querySelector(selector);
    if (el) el.setAttribute(attr, value);
  });
}

function RouteTitleSync() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    document.title = getDocumentTitle(pathname, hash);
    syncFaviconsForScope(String(pathname || '').toLowerCase().startsWith('/admin'));
  }, [pathname, hash]);

  return null;
}

function App() {
  const [token, setToken] = useState(() => sessionStorage.getItem('hx_admin_token'));

  const updateToken = (newToken) => {
    if (newToken) {
      sessionStorage.setItem('hx_admin_token', newToken);
    } else {
      sessionStorage.removeItem('hx_admin_token');
    }
    setToken(newToken);
  };

  const handleFlightSearch = async (searchPayload) => {
    try {
      console.log('Dispatching Search Payload:', searchPayload);
      const res = await fetch(USER_ENDPOINTS.SEARCH_ITINERARY, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(searchPayload)
      });
      const data = await res.json();
      console.log('Search Results from Backend:', data);
    } catch (err) {
      console.error('Search request failed:', err);
    }
  };

  return (
    <ThemeProvider>
      <BrowserRouter>
        <RouteTitleSync />
        <Routes>
          {/* Public Flight Search Engine & Itinerary */}
          <Route path="/" element={<LandingPage onSearch={handleFlightSearch} />} />
          <Route path="/flights" element={<FlightItineraryPage />} />
          <Route path="/itinerary" element={<FlightItineraryPage />} />
          <Route path="/search" element={<FlightItineraryPage />} />

          {/* Passenger Details, Booking & Checkout Session */}
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/booking/checkout" element={<CheckoutPage />} />
          <Route path="/booking/cancelled" element={<Navigate to="/checkout?cancelled=true" replace />} />
          <Route path="/booking/success" element={<BookingSuccessPage />} />
          <Route path="/booking/confirmation" element={<BookingSuccessPage />} />

          {/* User Fast Passwordless Onboarding & Sign In (Cleartrip model) */}
          <Route path="/signup" element={<Navigate to="/signin" replace />} />
          <Route path="/register" element={<Navigate to="/signin" replace />} />
          <Route path="/signin" element={<SignInPage />} />
          <Route path="/login" element={<SignInPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage isAdmin={false} />} />
          
          {/* My Bookings & Web Check-in */}
          <Route path="/bookings" element={<MyBookingsPage />} />
          <Route path="/checkin" element={<MyBookingsPage defaultTab="checkin" />} />
          <Route path="/profile" element={<ProfilePage />} />
          
          {/* Admin Authentication & Control Panel */}
          <Route 
            path="/admin" 
            element={<AdminLogin token={token} setToken={updateToken} />} 
          />
          <Route 
            path="/admin/login" 
            element={<Navigate to="/admin" replace />} 
          />
          <Route 
            path="/admin/forgot-password" 
            element={<ForgotPasswordPage isAdmin={true} />} 
          />
          
          <Route 
            path="/admin/dashboard" 
            element={
              token ? (
                <AdminDashboard token={token} setToken={updateToken} />
              ) : (
                <Navigate to="/admin" replace />
              )
            } 
          />

          {/* Fallback Catch-All */}
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </ThemeProvider>
  );
}

export default App;