"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";

export interface CustomSelectOption {
  value: string;
  label: string;
  tag?: string;
  meta?: string;
}

export interface CustomSelectGroup {
  label: string;
  options: CustomSelectOption[];
}

export interface CustomSelectProps {
  value: string;
  onChange: (value: string) => void;
  options?: CustomSelectOption[];
  groups?: CustomSelectGroup[];
  icon?: React.ReactNode;
  placeholder?: string;
  ariaLabel: string;
  className?: string;
  menuClassName?: string;
  align?: "left" | "right";
  size?: "sm" | "md" | "lg";
  disabled?: boolean;
}

export default function CustomSelect({
  value,
  onChange,
  options,
  groups,
  icon,
  placeholder = "Pilih opsi",
  ariaLabel,
  className = "",
  menuClassName = "",
  align = "left",
  size = "md",
  disabled = false,
}: CustomSelectProps) {
  const [open, setOpen] = useState(false);
  const [openUpward, setOpenUpward] = useState(false);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);

  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const optionRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const listboxId = useId();

  const normalizedGroups = useMemo<CustomSelectGroup[]>(() => {
    if (groups && groups.length > 0) return groups;
    if (options && options.length > 0) return [{ label: "", options }];
    return [];
  }, [groups, options]);

  const flatOptions = useMemo<CustomSelectOption[]>(
    () => normalizedGroups.flatMap((g) => g.options),
    [normalizedGroups]
  );

  const selectedIndex = useMemo(
    () => flatOptions.findIndex((o) => o.value === value),
    [flatOptions, value]
  );

  const selectedOption = selectedIndex >= 0 ? flatOptions[selectedIndex] : undefined;

  useEffect(() => {
    if (!open) return;

    function handlePointerDown(event: PointerEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    }

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      } else if (event.key === "Tab") {
        setOpen(false);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  useEffect(() => {
    if (!open || highlightedIndex < 0) return;
    const el = optionRefs.current[highlightedIndex];
    if (el) {
      el.scrollIntoView({ block: "nearest" });
    }
  }, [open, highlightedIndex]);

  function openMenu(initialIndex?: number) {
    if (disabled || flatOptions.length === 0) return;
    if (triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      setOpenUpward(spaceBelow < 240 && spaceAbove > spaceBelow);
    }
    const targetIdx =
      initialIndex !== undefined
        ? initialIndex
        : selectedIndex >= 0
        ? selectedIndex
        : 0;
    setHighlightedIndex(targetIdx);
    setOpen(true);
  }

  function selectOption(option: CustomSelectOption) {
    onChange(option.value);
    setOpen(false);
    triggerRef.current?.focus();
  }

  function handleTriggerKeyDown(event: React.KeyboardEvent<HTMLButtonElement>) {
    if (disabled || flatOptions.length === 0) return;

    if (!open) {
      if (event.key === "ArrowDown" || event.key === "ArrowUp") {
        event.preventDefault();
        openMenu(selectedIndex >= 0 ? selectedIndex : 0);
      } else if (event.key === "Home") {
        event.preventDefault();
        openMenu(0);
      } else if (event.key === "End") {
        event.preventDefault();
        openMenu(flatOptions.length - 1);
      } else if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        openMenu();
      }
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setHighlightedIndex((prev) =>
        prev < flatOptions.length - 1 ? prev + 1 : 0
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setHighlightedIndex((prev) =>
        prev > 0 ? prev - 1 : flatOptions.length - 1
      );
    } else if (event.key === "Home") {
      event.preventDefault();
      setHighlightedIndex(0);
    } else if (event.key === "End") {
      event.preventDefault();
      setHighlightedIndex(flatOptions.length - 1);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      const target = flatOptions[highlightedIndex];
      if (target) selectOption(target);
    }
  }

  const sizeClass =
    size === "sm"
      ? "h-[38px] rounded-xl"
      : size === "lg"
      ? "h-[48px] rounded-2xl sm:h-[54px]"
      : "h-[42px] rounded-xl";
  let optionCursor = 0;

  return (
    <div ref={rootRef} className={`relative ${className}`}>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listboxId : undefined}
        aria-label={ariaLabel}
        onClick={() => {
          if (open) setOpen(false);
          else openMenu();
        }}
        onKeyDown={handleTriggerKeyDown}
        className={`inline-flex ${sizeClass} w-full items-center justify-between gap-2 border px-3 text-left text-xs font-medium shadow-card transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
          open
            ? "border-indigo-500/60 bg-elevated text-ink ring-2 ring-indigo-500/20"
            : "border-hairline bg-surface text-ink hover:border-strong hover:bg-elevated/70"
        }`}
      >
        <span className="flex min-w-0 flex-1 items-center gap-2">
          {icon && <span className="shrink-0 text-subtle" aria-hidden="true">{icon}</span>}
          <span className="truncate font-medium text-ink">
            {selectedOption ? selectedOption.label : placeholder}
          </span>
        </span>

        <span className="flex shrink-0 items-center gap-1.5">
          {selectedOption?.meta && (
            <span className="hidden shrink-0 rounded-md border border-hairline bg-canvas/70 px-1.5 py-0.5 text-[11px] font-medium tabular-nums text-subtle sm:inline">
              {selectedOption.meta}
            </span>
          )}
          <ChevronDown
            aria-hidden="true"
            className={`h-3.5 w-3.5 shrink-0 text-subtle transition-transform duration-150 ${
              open ? "rotate-180 text-indigo-300" : ""
            }`}
          />
        </span>
      </button>

      {open && (
        <div
          id={listboxId}
          role="listbox"
          aria-label={ariaLabel}
          className={`absolute z-50 max-h-72 min-w-full overflow-y-auto rounded-xl border border-strong bg-popover p-1.5 shadow-popover animate-dropdown-in ${
            openUpward ? "bottom-full mb-1.5" : "top-full mt-1.5"
          } ${align === "right" ? "right-0" : "left-0"} ${menuClassName}`}
        >
          {normalizedGroups.map((group, groupIdx) => {
            if (group.options.length === 0) return null;
            return (
              <div
                key={group.label || `group-${groupIdx}`}
                className={groupIdx > 0 ? "mt-1 border-t border-hairline pt-1" : ""}
              >
                {group.label && (
                  <div className="px-2.5 pb-1 pt-1.5 text-[10px] font-semibold uppercase tracking-wider text-muted">
                    {group.label}
                  </div>
                )}
                <div className="space-y-0.5">
                  {group.options.map((opt) => {
                    const currentIdx = optionCursor++;
                    const isSelected = opt.value === value;
                    const isHighlighted = currentIdx === highlightedIndex;
                    return (
                      <button
                        key={opt.value}
                        ref={(el) => {
                          optionRefs.current[currentIdx] = el;
                        }}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onMouseEnter={() => setHighlightedIndex(currentIdx)}
                        onClick={() => selectOption(opt)}
                        className={`flex min-h-[38px] w-full items-center justify-between gap-2.5 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors ${
                          isSelected
                            ? "bg-indigo-500/15 font-semibold text-ink"
                            : isHighlighted
                            ? "bg-white/[0.06] text-ink"
                            : "text-subtle hover:bg-white/[0.05] hover:text-ink"
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="truncate">{opt.label}</span>
                          {opt.tag && (
                            <span className="shrink-0 rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
                              {opt.tag}
                            </span>
                          )}
                        </span>

                        <span className="flex shrink-0 items-center gap-2">
                          {opt.meta && (
                            <span className="text-[11px] font-medium tabular-nums text-muted">
                              {opt.meta}
                            </span>
                          )}
                          <Check
                            aria-hidden="true"
                            className={`h-3.5 w-3.5 shrink-0 ${
                              isSelected ? "text-indigo-400 opacity-100" : "opacity-0"
                            }`}
                          />
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
