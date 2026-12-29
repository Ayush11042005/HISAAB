import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { createPortal } from 'react-dom';
import { IconCheck, IconChevronDown } from './Icons';

interface DropdownManagerContextValue {
  openId: string | null;
  setOpenId: (id: string | null) => void;
}

const DropdownManagerContext = createContext<DropdownManagerContextValue>({
  openId: null,
  setOpenId: () => {},
});

/**
 * Ensures strictly one dropdown menu is open at a time across the entire app.
 */
export function DropdownProvider({ children }: { children: React.ReactNode }) {
  const [openId, setOpenId] = useState<string | null>(null);
  return (
    <DropdownManagerContext.Provider value={{ openId, setOpenId }}>
      {children}
    </DropdownManagerContext.Provider>
  );
}

export interface DropdownOption {
  value: string;
  label: string;
  meta?: string;
  danger?: boolean;
  dividerBefore?: boolean;
}

interface AnchoredDropdownProps {
  id?: string;
  options: readonly DropdownOption[];
  /** Selected value for select-style dropdowns. Omit for action menus. */
  value?: string;
  placeholder?: string;
  ariaLabel: string;
  onSelect: (value: string) => void;
  /** Optional custom trigger contents for icon/action menus. */
  triggerContent?: React.ReactNode;
  triggerClassName?: string;
  align?: 'start' | 'end';
  fullWidth?: boolean;
  disabled?: boolean;
  invalid?: boolean;
  mode?: 'select' | 'menu';
  wrapperClassName?: string;
}

const VIEWPORT_MARGIN = 8;
const MENU_GAP = 6;
const MAX_MENU_HEIGHT = 280;

export function Dropdown({
  id: explicitId,
  options,
  value,
  placeholder = 'Select',
  ariaLabel,
  onSelect,
  triggerContent,
  triggerClassName = '',
  align = 'start',
  fullWidth = false,
  disabled = false,
  invalid = false,
  mode = 'select',
  wrapperClassName = '',
}: AnchoredDropdownProps) {
  const reactId = useId();
  const dropdownId = explicitId ?? `dd-${reactId}`;
  const listboxId = `${dropdownId}-list`;

  const { openId, setOpenId } = useContext(DropdownManagerContext);
  const isOpen = openId === dropdownId;

  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const typeaheadRef = useRef<{ buffer: string; timer: number | null }>({ buffer: '', timer: null });

  const [activeIndex, setActiveIndex] = useState<number>(-1);
  const [coords, setCoords] = useState<{
    top: number;
    left: number;
    minWidth: number;
    maxHeight: number;
    placement: 'top' | 'bottom';
  } | null>(null);

  const closeMenu = useCallback(
    (restoreFocus = false) => {
      setOpenId(null);
      setCoords(null);
      if (restoreFocus) {
        triggerRef.current?.focus();
      }
    },
    [setOpenId],
  );

  const openMenu = useCallback(
    (initial: 'selected' | 'first' | 'last' = 'selected') => {
      if (disabled || options.length === 0) return;
      setOpenId(dropdownId);
      let nextIdx = 0;
      if (initial === 'last') {
        nextIdx = options.length - 1;
      } else if (initial === 'selected' && value !== undefined) {
        const found = options.findIndex((o) => o.value === value);
        nextIdx = found >= 0 ? found : 0;
      }
      setActiveIndex(nextIdx);
    },
    [disabled, dropdownId, options, setOpenId, value],
  );

  const updatePosition = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;

    const menuEl = menuRef.current;
    const measuredWidth = menuEl ? menuEl.offsetWidth : Math.max(rect.width, 190);
    const measuredHeight = menuEl
      ? Math.min(menuEl.scrollHeight + 10, MAX_MENU_HEIGHT)
      : Math.min(options.length * 44 + 12, MAX_MENU_HEIGHT);

    const spaceBelow = vh - rect.bottom - MENU_GAP - VIEWPORT_MARGIN;
    const spaceAbove = rect.top - MENU_GAP - VIEWPORT_MARGIN;

    const shouldFlipUp = spaceBelow < measuredHeight && spaceAbove > spaceBelow;
    const placement: 'top' | 'bottom' = shouldFlipUp ? 'top' : 'bottom';
    const availableHeight = Math.max(120, Math.min(MAX_MENU_HEIGHT, shouldFlipUp ? spaceAbove : spaceBelow));
    const renderedHeight = Math.min(measuredHeight, availableHeight);

    const top = shouldFlipUp
      ? Math.max(VIEWPORT_MARGIN, rect.top - MENU_GAP - renderedHeight)
      : Math.min(vh - VIEWPORT_MARGIN - renderedHeight, rect.bottom + MENU_GAP);

    const effectiveWidth = Math.min(Math.max(measuredWidth, fullWidth ? rect.width : 180), vw - VIEWPORT_MARGIN * 2);
    let left = align === 'end' ? rect.right - effectiveWidth : rect.left;
    left = Math.max(VIEWPORT_MARGIN, Math.min(left, vw - VIEWPORT_MARGIN - effectiveWidth));

    setCoords({
      top: Math.round(top),
      left: Math.round(left),
      minWidth: Math.round(fullWidth ? rect.width : Math.min(Math.max(rect.width, 180), vw - VIEWPORT_MARGIN * 2)),
      maxHeight: Math.round(availableHeight),
      placement,
    });
  }, [align, fullWidth, options.length]);

  useLayoutEffect(() => {
    if (!isOpen) return;
    updatePosition();
    // Second pass after portal renders with real offsetWidth/scrollHeight.
    const raf = requestAnimationFrame(updatePosition);
    return () => cancelAnimationFrame(raf);
  }, [isOpen, updatePosition]);

  // Reposition on scroll/resize while open; close on outside pointerdown or Escape.
  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (triggerRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      closeMenu(false);
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeMenu(true);
      } else if (event.key === 'Tab') {
        closeMenu(false);
      }
    };

    const handleReposition = () => {
      updatePosition();
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown, true);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown, true);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [closeMenu, isOpen, updatePosition]);

  // Move focus into the menu when opened via keyboard/click and keep active item visible.
  useEffect(() => {
    if (!isOpen || !menuRef.current) return;
    menuRef.current.focus({ preventScroll: true });
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || activeIndex < 0 || !menuRef.current) return;
    const item = menuRef.current.querySelector<HTMLElement>(`[data-index="${activeIndex}"]`);
    item?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, isOpen]);

  useEffect(() => {
    return () => {
      if (typeaheadRef.current.timer !== null) {
        window.clearTimeout(typeaheadRef.current.timer);
      }
    };
  }, []);

  const handleTriggerClick = () => {
    if (isOpen) {
      closeMenu(false);
    } else {
      openMenu('selected');
    }
  };

  const handleTriggerKeyDown = (event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      openMenu(isOpen ? 'first' : 'selected');
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      openMenu('last');
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      if (isOpen) {
        closeMenu(false);
      } else {
        openMenu('selected');
      }
    }
  };

  const handleMenuKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (options.length === 0) return;
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((prev) => (prev + 1) % options.length);
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((prev) => (prev - 1 + options.length) % options.length);
    } else if (event.key === 'Home') {
      event.preventDefault();
      setActiveIndex(0);
    } else if (event.key === 'End') {
      event.preventDefault();
      setActiveIndex(options.length - 1);
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      const picked = options[activeIndex];
      if (picked) {
        onSelect(picked.value);
        closeMenu(true);
      }
    } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      // Typeahead jump
      const ta = typeaheadRef.current;
      ta.buffer += event.key.toLowerCase();
      if (ta.timer !== null) window.clearTimeout(ta.timer);
      ta.timer = window.setTimeout(() => {
        ta.buffer = '';
        ta.timer = null;
      }, 500);

      const matchIndex = options.findIndex((o) =>
        o.label.toLowerCase().startsWith(ta.buffer),
      );
      if (matchIndex >= 0) {
        setActiveIndex(matchIndex);
      }
    }
  };

  const selectedOption = mode === 'select' ? options.find((o) => o.value === value) : undefined;

  return (
    <div className={wrapperClassName} style={{ display: fullWidth ? 'block' : 'inline-flex', minWidth: 0 }}>
      <button
        ref={triggerRef}
        id={dropdownId}
        type="button"
        className={`dropdown-trigger ${fullWidth ? 'dropdown-trigger-full' : ''} ${triggerClassName}`.trim()}
        aria-haspopup={mode === 'menu' ? 'menu' : 'listbox'}
        aria-expanded={isOpen}
        aria-controls={isOpen ? listboxId : undefined}
        aria-label={ariaLabel}
        aria-invalid={invalid || undefined}
        disabled={disabled}
        onClick={handleTriggerClick}
        onKeyDown={handleTriggerKeyDown}
      >
        {triggerContent ? (
          triggerContent
        ) : (
          <>
            <span className="dropdown-trigger-label">
              {selectedOption ? selectedOption.label : placeholder}
            </span>
            <IconChevronDown size={15} className="dropdown-chevron" />
          </>
        )}
      </button>

      {isOpen &&
        createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role={mode === 'menu' ? 'menu' : 'listbox'}
            aria-labelledby={dropdownId}
            aria-activedescendant={activeIndex >= 0 ? `${listboxId}-opt-${activeIndex}` : undefined}
            tabIndex={-1}
            className="dropdown-menu"
            data-placement={coords?.placement ?? 'bottom'}
            style={{
              top: coords ? `${coords.top}px` : '-9999px',
              left: coords ? `${coords.left}px` : '-9999px',
              minWidth: coords ? `${coords.minWidth}px` : undefined,
              maxHeight: coords ? `${coords.maxHeight}px` : undefined,
              visibility: coords ? 'visible' : 'hidden',
            }}
            onKeyDown={handleMenuKeyDown}
          >
            {options.map((opt, index) => {
              const isSelected = mode === 'select' && opt.value === value;
              const isActive = index === activeIndex;
              return (
                <React.Fragment key={opt.value}>
                  {opt.dividerBefore && <div className="dropdown-divider" role="separator" />}
                  <button
                    id={`${listboxId}-opt-${index}`}
                    data-index={index}
                    type="button"
                    role={mode === 'menu' ? 'menuitem' : 'option'}
                    aria-selected={mode === 'select' ? isSelected : undefined}
                    data-active={isActive}
                    className={`dropdown-option ${opt.danger ? 'dropdown-option-danger' : ''}`}
                    onMouseEnter={() => setActiveIndex(index)}
                    onClick={() => {
                      onSelect(opt.value);
                      closeMenu(true);
                    }}
                  >
                    <span className="dropdown-option-text">
                      <span className="dropdown-option-label">{opt.label}</span>
                      {opt.meta && <span className="dropdown-option-meta">{opt.meta}</span>}
                    </span>
                    {isSelected && <IconCheck size={15} className="dropdown-check" />}
                  </button>
                </React.Fragment>
              );
            })}
          </div>,
          document.body,
        )}
    </div>
  );
}
