import React from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { API_BASE_URL } from '../services/api';

const resolveAvatarSrc = (user) => {
  if (!user?.avatarUrl) return null;
  if (
    user.avatarUrl.startsWith('http://') ||
    user.avatarUrl.startsWith('https://') ||
    user.avatarUrl.startsWith('blob:')
  ) {
    return user.avatarUrl;
  }
  const serverOrigin = API_BASE_URL.replace(/\/api\/?$/, '');
  return `${serverOrigin}${user.avatarUrl.startsWith('/') ? '' : '/'}${user.avatarUrl}`;
};

export default function UserProfileMenuButton({ user }) {
  const navigate = useNavigate();
  const location = useLocation();
  const avatarSrc = resolveAvatarSrc(user);
  const initial = user?.firstName ? user.firstName.charAt(0).toUpperCase() : 'U';

  return (
    <button
      type="button"
      onClick={() => navigate('/profile', { state: { from: `${location.pathname}${location.search}` } })}
      title="Edit Profile & Photo"
      aria-label="Open profile page"
      className="flex items-center gap-2 rounded-full pr-2 pl-0.5 py-0.5 hover:bg-secondary/80 transition-colors cursor-pointer"
    >
      <div className="w-8 h-8 rounded-full overflow-hidden bg-[#0066FF]/10 dark:bg-[#3B82F6]/20 text-[#0066FF] dark:text-[#3B82F6] flex items-center justify-center text-xs font-bold border border-[#0066FF]/20 shrink-0">
        {avatarSrc ? (
          <img src={avatarSrc} alt={user?.firstName || 'User'} className="w-full h-full object-cover" />
        ) : (
          initial
        )}
      </div>
      <span className="text-xs font-semibold text-foreground hidden sm:inline max-w-[100px] truncate">
        {user?.firstName || 'Traveler'}
      </span>
    </button>
  );
}
