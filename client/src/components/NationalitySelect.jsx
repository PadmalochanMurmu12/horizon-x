import React, { useState, useRef, useEffect, useMemo } from 'react';
import { ChevronDown, Search, Check } from 'lucide-react';
import 'flag-icons/css/flag-icons.min.css';
import { COUNTRY_CODES } from '../data/countryCodes';

export default function NationalitySelect({
  id = 'passengerNationality',
  value = 'India',
  onChange
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const [alignRight, setAlignRight] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef(null);
  const searchInputRef = useRef(null);

  const selectedCountry = useMemo(() => {
    const normalized = String(value || '').trim().toLowerCase();
    return (
      COUNTRY_CODES.find((c) => c.name.toLowerCase() === normalized) ||
      COUNTRY_CODES.find((c) => c.iso === normalized) ||
      COUNTRY_CODES.find((c) => c.iso === 'in')
    );
  }, [value]);

  const filteredCountries = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return COUNTRY_CODES;
    return COUNTRY_CODES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.iso.toLowerCase().includes(q)
    );
  }, [search]);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e) => {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setIsOpen(false);
        setSearch('');
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
        setSearch('');
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  useEffect(() => {
    if (isOpen && searchInputRef.current) {
      searchInputRef.current.focus();
    }
  }, [isOpen]);

  const handleToggle = () => {
    if (!isOpen && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom - 24;
      const spaceAbove = rect.top - 72;
      setOpenUpward(spaceBelow < 260 && spaceAbove > spaceBelow);
      // Right-align popover if opening left-aligned would clip past viewport or sidebar edge
      setAlignRight(rect.left + 288 > window.innerWidth - 16);
    }
    setIsOpen((prev) => !prev);
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <button
        id={id}
        type="button"
        onClick={handleToggle}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={`Selected nationality ${selectedCountry.name}`}
        className={`w-full rounded-lg border px-3 py-2.5 text-sm bg-background text-foreground transition-all flex items-center justify-between gap-2 cursor-pointer focus:outline-hidden ${
          isOpen
            ? 'border-[#0066FF] dark:border-[#3B82F6] ring-1 ring-[#0066FF] dark:ring-[#3B82F6]'
            : 'border-border hover:border-slate-300 dark:hover:border-slate-600'
        }`}
      >
        <span className="flex items-center gap-2 min-w-0">
          <span
            className={`fi fi-${selectedCountry.iso} text-[14px] rounded-[2px] shadow-2xs shrink-0`}
            aria-hidden="true"
          />
          <span className="truncate">{selectedCountry.name}</span>
        </span>
        <ChevronDown
          className={`w-4 h-4 text-muted-foreground shrink-0 transition-transform duration-150 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-label="Select nationality"
          className={`absolute ${alignRight ? 'right-0' : 'left-0'} ${
            openUpward ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          } z-50 w-72 max-w-[calc(100vw-2rem)] rounded-xl border border-border bg-card text-card-foreground shadow-xl dark:shadow-2xl dark:shadow-black/70 overflow-hidden`}
        >
          {/* Search Bar */}
          <div className="p-2 border-b border-border bg-card">
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search country..."
                className="w-full h-8 pl-8 pr-2.5 rounded-lg border border-border bg-background text-xs text-foreground placeholder:text-muted-foreground focus:outline-hidden focus:ring-1 focus:ring-[#0066FF] dark:focus:ring-[#3B82F6]"
              />
            </div>
          </div>

          {/* All Countries List with Flags */}
          <div className="max-h-56 overflow-y-auto py-1">
            {filteredCountries.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs text-muted-foreground">
                No matching country found
              </div>
            ) : (
              filteredCountries.map((country) => {
                const isSelected = country.iso === selectedCountry.iso;
                return (
                  <button
                    key={country.iso}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onChange(country.name);
                      setIsOpen(false);
                      setSearch('');
                    }}
                    className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#0066FF]/10 dark:bg-[#3B82F6]/15 text-[#0066FF] dark:text-[#60A5FA] font-semibold'
                        : 'text-foreground hover:bg-muted/70'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`fi fi-${country.iso} text-[15px] rounded-[2px] shadow-2xs shrink-0`}
                        aria-hidden="true"
                      />
                      <span className="truncate">{country.name}</span>
                    </span>
                    {isSelected && (
                      <Check className="w-3.5 h-3.5 text-[#0066FF] dark:text-[#3B82F6] shrink-0" />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
