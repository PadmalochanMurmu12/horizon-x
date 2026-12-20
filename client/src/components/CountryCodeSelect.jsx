import React, { useState, useRef, useEffect, useMemo } from 'react';
import { ChevronDown, Search, Check } from 'lucide-react';
import 'flag-icons/css/flag-icons.min.css';
import { COUNTRY_CODES } from '../data/countryCodes';

export default function CountryCodeSelect({
  value = 'in',
  onChange,
  id = 'signin-country-code-btn',
  showLabel = true,
  buttonClassName = ''
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef(null);
  const searchInputRef = useRef(null);

  const selectedCountry = useMemo(
    () => COUNTRY_CODES.find((c) => c.iso === value) || COUNTRY_CODES.find((c) => c.iso === 'in'),
    [value]
  );

  const filteredCountries = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return COUNTRY_CODES;
    return COUNTRY_CODES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q) ||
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

  return (
    <div ref={containerRef} className="relative group shrink-0">
      {showLabel && (
        <label
          htmlFor={id}
          className={`absolute -top-2 left-2.5 z-10 px-1 bg-card text-[10px] font-semibold transition-colors pointer-events-none ${
            isOpen
              ? 'text-[#0066FF] dark:text-[#3B82F6]'
              : 'text-muted-foreground group-focus-within:text-[#0066FF] dark:group-focus-within:text-[#3B82F6]'
          }`}
        >
          Code
        </label>
      )}

      <button
        id={id}
        type="button"
        onClick={() => {
          if (!isOpen && containerRef.current) {
            const rect = containerRef.current.getBoundingClientRect();
            const spaceBelow = window.innerHeight - rect.bottom - 56; // leave room for footer
            const spaceAbove = rect.top - 72; // leave room for header
            setOpenUpward(spaceBelow < 240 && spaceAbove > spaceBelow);
          }
          setIsOpen((prev) => !prev);
        }}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={`Selected country ${selectedCountry.name} ${selectedCountry.code}`}
        className={`h-12 min-w-[96px] rounded-xl border bg-slate-50/70 dark:bg-slate-900/90 px-2.5 text-xs sm:text-sm font-semibold text-foreground shadow-2xs transition-all flex items-center justify-between gap-1.5 cursor-pointer focus:outline-none ${
          isOpen
            ? 'border-transparent ring-2 ring-[#0066FF] dark:ring-[#3B82F6]'
            : 'border-border hover:border-slate-300 dark:hover:border-slate-700'
        } ${buttonClassName}`}
      >
        <span className="flex items-center gap-2">
          <span
            className={`fi fi-${selectedCountry.iso} text-[15px] rounded-[2px] shadow-2xs shrink-0`}
            aria-hidden="true"
          />
          <span className="tabular-nums">{selectedCountry.code}</span>
        </span>
        <ChevronDown
          className={`w-3.5 h-3.5 text-muted-foreground transition-transform duration-150 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-label="Country calling codes"
          className={`absolute left-0 ${
            openUpward ? 'bottom-full mb-1.5' : 'top-full mt-1.5'
          } z-50 w-72 rounded-xl border border-border bg-white dark:bg-[#0f172a] text-card-foreground shadow-xl dark:shadow-2xl dark:shadow-black/70 overflow-hidden animate-in fade-in zoom-in-95 duration-150`}
        >
          {/* Search Bar */}
          <div className="p-2 border-b border-border bg-white dark:bg-[#0f172a]">
            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-2.5 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search country or +code..."
                className="w-full h-8 pl-8 pr-2.5 rounded-lg border border-border bg-slate-50/80 dark:bg-slate-900 text-xs text-foreground placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0066FF] dark:focus:ring-[#3B82F6]"
              />
            </div>
          </div>

          {/* Country Options List */}
          <div className="max-h-44 overflow-y-auto py-1">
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
                      onChange(country);
                      setIsOpen(false);
                      setSearch('');
                    }}
                    className={`w-full px-3 py-2 text-left text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#0066FF]/10 dark:bg-[#3B82F6]/15 text-[#0066FF] dark:text-[#60A5FA] font-semibold'
                        : 'text-foreground hover:bg-slate-100 dark:hover:bg-slate-800/70'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <span
                        className={`fi fi-${country.iso} text-[15px] rounded-[2px] shadow-2xs shrink-0`}
                        aria-hidden="true"
                      />
                      <span className="truncate">{country.name}</span>
                    </span>
                    <span className="flex items-center gap-1.5 shrink-0 tabular-nums text-muted-foreground">
                      <span>{country.code}</span>
                      {isSelected && <Check className="w-3.5 h-3.5 text-[#0066FF] dark:text-[#3B82F6]" />}
                    </span>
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
