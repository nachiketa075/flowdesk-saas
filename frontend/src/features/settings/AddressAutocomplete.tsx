import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, KeyboardEvent } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import clsx from "clsx";

import {
  createSessionToken, fetchPlaceDetails, fetchPredictions, loadGooglePlaces,
  type PlacePrediction, type StructuredAddress,
} from "./googlePlaces";

const MIN_QUERY_LENGTH = 3;
const DEBOUNCE_MS = 300;

interface AddressAutocompleteProps {
  value: string;
  onChange: (value: string) => void;
  onAddressSelected: (address: StructuredAddress, description: string) => void;
  disabled?: boolean;
  error?: string;
}

type Status = "idle" | "loading" | "error";

export function AddressAutocomplete({ value, onChange, onAddressSelected, disabled, error }: AddressAutocompleteProps) {
  const [predictions, setPredictions] = useState<PlacePrediction[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [status, setStatus] = useState<Status>("idle");
  const [activeIndex, setActiveIndex] = useState(-1);
  const reduceMotion = useReducedMotion();

  const sessionTokenRef = useRef<unknown>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<number>();

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) setIsOpen(false);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => () => window.clearTimeout(debounceRef.current), []);

  function runSearch(query: string) {
    if (query.trim().length < MIN_QUERY_LENGTH) {
      setPredictions([]);
      setIsOpen(false);
      return;
    }
    setStatus("loading");
    setIsOpen(true);
    loadGooglePlaces()
      .then((google) => {
        sessionTokenRef.current ??= createSessionToken(google);
        return fetchPredictions(google, query, sessionTokenRef.current);
      })
      .then((results) => {
        setPredictions(results);
        setStatus("idle");
        setActiveIndex(-1);
      })
      .catch(() => {
        setStatus("error");
        setPredictions([]);
      });
  }

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const next = event.target.value;
    onChange(next);
    window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(() => runSearch(next), DEBOUNCE_MS);
  }

  function selectPrediction(prediction: PlacePrediction) {
    setIsOpen(false);
    setPredictions([]);
    onChange(prediction.description);
    const token = sessionTokenRef.current;
    sessionTokenRef.current = null;
    loadGooglePlaces()
      .then((google) => fetchPlaceDetails(google, prediction.placeId, token))
      .then((address) => onAddressSelected(address, prediction.description))
      .catch(() => setStatus("error"));
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Escape") { setIsOpen(false); return; }
    if (!isOpen || predictions.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => Math.min(index + 1, predictions.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === "Enter" && activeIndex >= 0) {
      event.preventDefault();
      selectPrediction(predictions[activeIndex]);
    }
  }

  return (
    <div className="relative flex flex-col gap-1.5" ref={containerRef}>
      <label htmlFor="business-address-autocomplete" className="text-sm font-medium text-gray-700 dark:text-gray-300">
        Address / Locality
      </label>
      <input
        id="business-address-autocomplete"
        role="combobox"
        aria-expanded={isOpen}
        aria-controls="business-address-listbox"
        aria-autocomplete="list"
        aria-activedescendant={activeIndex >= 0 ? `business-address-option-${activeIndex}` : undefined}
        autoComplete="off"
        value={value}
        onChange={handleChange}
        onKeyDown={handleKeyDown}
        onFocus={() => { if (predictions.length > 0) setIsOpen(true); }}
        disabled={disabled}
        placeholder="Search address... (e.g. Malad East, Indiranagar)"
        className={clsx(
          "h-10 rounded-lg border bg-white px-3 text-sm text-gray-900 shadow-sm transition-colors",
          "placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-500/40",
          "dark:bg-gray-900 dark:text-gray-100 dark:placeholder:text-gray-500",
          error ? "border-red-400 focus:border-red-500 dark:border-red-500" : "border-gray-300 focus:border-brand-500 dark:border-gray-700",
        )}
      />
      <AnimatePresence>
        {isOpen && (
          <motion.ul
            id="business-address-listbox"
            role="listbox"
            aria-label="Address suggestions"
            initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.98 }}
            transition={{ duration: reduceMotion ? 0.1 : 0.16 }}
            className="absolute left-0 right-0 top-full z-20 mt-1 max-h-64 overflow-auto rounded-lg border border-gray-200 bg-white py-1 shadow-lg dark:border-white/[0.08] dark:bg-gradient-to-b dark:from-slate-900 dark:to-slate-950"
          >
            {status === "loading" && (
              <li className="px-3 py-2 text-sm text-gray-500 dark:text-gray-400">Searching addresses…</li>
            )}
            {status === "error" && (
              <li role="alert" className="px-3 py-2 text-sm text-amber-700 dark:text-amber-400">
                Address suggestions are unavailable right now. Enter the address manually.
              </li>
            )}
            {status === "idle" && predictions.length === 0 && (
              <li className="px-3 py-2 text-sm text-gray-500 dark:text-gray-400">No matching addresses</li>
            )}
            {status === "idle" && predictions.map((prediction, index) => (
              <li
                key={prediction.placeId}
                id={`business-address-option-${index}`}
                role="option"
                aria-selected={index === activeIndex}
                onMouseDown={(event) => { event.preventDefault(); selectPrediction(prediction); }}
                onMouseEnter={() => setActiveIndex(index)}
                className={clsx(
                  "cursor-pointer px-3 py-2 text-sm",
                  index === activeIndex ? "bg-brand-50 dark:bg-brand-500/10" : "hover:bg-gray-50 dark:hover:bg-gray-800/60",
                )}
              >
                <p className="font-medium text-gray-900 dark:text-gray-100">{prediction.mainText}</p>
                {prediction.secondaryText && (
                  <p className="text-xs text-gray-500 dark:text-gray-400">{prediction.secondaryText}</p>
                )}
              </li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
      {error && <p className="text-xs font-medium text-red-600 dark:text-red-400">{error}</p>}
    </div>
  );
}
