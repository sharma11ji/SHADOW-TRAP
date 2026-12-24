import React from 'react';
import { Coins, Flame, Gem, X } from 'lucide-react';
import { UI } from './uiTokens';

export interface ModalTabItem {
  id: string;
  label: string;
  subLabel?: string;
  icon?: React.ReactNode;
  badge?: number | string;
  testId?: string;
  tone?: 'default' | 'danger';
  disabled?: boolean;
  onClick?: () => void;
}

interface ModalShellProps {
  title: string;
  ariaLabel?: string;
  testId?: string;
  maxWidthClass?: string;
  zIndexClass?: string;
  closeLabel?: string;
  headerCenter?: React.ReactNode;
  headerRight?: React.ReactNode;
  tabs?: ModalTabItem[];
  activeTabId?: string;
  onSelectTab?: (id: string) => void;
  railFooter?: React.ReactNode;
  railClassName?: string;
  contentClassName?: string;
  onClose: () => void;
  onBackdropClick?: () => void;
  children: React.ReactNode;
}

export const CurrencyChips: React.FC<{
  coins?: number;
  gems?: number;
  embers?: number;
  extra?: React.ReactNode;
}> = ({ coins, gems, embers, extra }) => (
  <div className="flex items-center gap-1.5 shrink-0">
    {coins !== undefined && (
      <span className={`${UI.chip} text-[#F8FAFC]`} aria-label={`${coins} coins`}>
        <Coins className="w-3.5 h-3.5 text-[#38BDF8]" />
        <span>{coins.toLocaleString()}</span>
      </span>
    )}
    {embers !== undefined && (
      <span className={`${UI.chip} text-[#F8FAFC]`} aria-label={`${embers} embers`}>
        <Flame className="w-3.5 h-3.5 text-[#FB923C]" />
        <span>{embers.toLocaleString()}</span>
      </span>
    )}
    {gems !== undefined && (
      <span className={`${UI.chip} text-[#F8FAFC]`} aria-label={`${gems} gems`}>
        <Gem className="w-3.5 h-3.5 text-[#A78BFA]" />
        <span>{gems.toLocaleString()}</span>
      </span>
    )}
    {extra}
  </div>
);

export const GoogleIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4 shrink-0' }) => (
  <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
    <path
      fill="#4285F4"
      d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
    />
    <path
      fill="#34A853"
      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
    />
    <path
      fill="#FBBC05"
      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
    />
    <path
      fill="#EA4335"
      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
    />
  </svg>
);

export const ModalShell: React.FC<ModalShellProps> = ({
  title,
  ariaLabel,
  testId,
  maxWidthClass = 'max-w-[920px]',
  zIndexClass = 'z-40',
  closeLabel = 'Close',
  headerCenter,
  headerRight,
  tabs,
  activeTabId,
  onSelectTab,
  railFooter,
  railClassName,
  contentClassName,
  onClose,
  onBackdropClick,
  children,
}) => {
  const hasRail = Boolean(tabs && tabs.length > 0);

  return (
    <div
      className={`${UI.backdrop} ${zIndexClass}`}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel ?? title}
      data-testid={testId}
      onClick={onBackdropClick}
    >
      <div
        className={`${UI.panel} ${maxWidthClass}`}
        onClick={onBackdropClick ? (e) => e.stopPropagation() : undefined}
      >
        {/* Slim 36-40px Top Bar */}
        <div className={UI.panelHeader}>
          <div className="flex items-center gap-2 min-w-0 shrink">
            <h2 className={UI.panelTitle}>{title}</h2>
          </div>

          {headerCenter && (
            <div className="flex items-center gap-1.5 min-w-0 shrink-0">{headerCenter}</div>
          )}

          <div className="flex items-center gap-1.5 shrink-0">
            {headerRight}
            <button
              type="button"
              onClick={onClose}
              aria-label={closeLabel}
              className={UI.btnIcon}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body: Optional Left Vertical Tab Rail + Main Content */}
        <div className="flex-1 min-h-0 flex overflow-hidden">
          {hasRail && (
            <nav
              className={railClassName ?? UI.rail}
              role="tablist"
              aria-orientation="vertical"
              aria-label={`${title} sections`}
            >
              <div className="flex flex-col gap-1 flex-1 min-h-0">
                {tabs!.map((tab) => {
                  const active = tab.id === activeTabId;
                  const isDanger = tab.tone === 'danger';
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role={tab.onClick ? undefined : 'tab'}
                      aria-selected={tab.onClick ? undefined : active}
                      disabled={tab.disabled}
                      data-testid={tab.testId}
                      onClick={() => {
                        if (tab.disabled) return;
                        if (tab.onClick) {
                          tab.onClick();
                        } else {
                          onSelectTab?.(tab.id);
                        }
                      }}
                      className={
                        isDanger
                          ? 'w-full min-h-[36px] px-1.5 py-1.5 rounded-[8px] text-[#FDA4AF] hover:bg-[#F43F5E]/15 border border-transparent hover:border-[#F43F5E]/35 text-[12px] font-semibold leading-tight flex items-center gap-1.5 text-left cursor-pointer active:scale-[0.97] transition-all shrink-0'
                          : active
                            ? UI.railTabActive
                            : tab.disabled
                              ? 'w-full min-h-[36px] px-1.5 py-1.5 rounded-[8px] text-[#475569] text-[12px] font-medium leading-tight flex items-center gap-1.5 text-left cursor-not-allowed shrink-0'
                              : UI.railTabIdle
                      }
                    >
                      {tab.icon && <span className="w-4 h-4 flex items-center justify-center shrink-0">{tab.icon}</span>}
                      <span className="min-w-0 flex-1 flex flex-col">
                        <span className="truncate">{tab.label}</span>
                        {tab.subLabel && (
                          <span
                            className={`text-[12px] leading-none mt-0.5 tabular-nums truncate ${
                              active ? 'text-white/85' : 'text-[#64748B]'
                            }`}
                          >
                            {tab.subLabel}
                          </span>
                        )}
                      </span>
                      {tab.badge !== undefined && tab.badge !== 0 && tab.badge !== '' && (
                        <span
                          className={`px-1 min-w-[18px] h-[18px] rounded-full text-[12px] leading-none font-bold flex items-center justify-center shrink-0 tabular-nums ${
                            active
                              ? 'bg-white/25 text-white'
                              : 'bg-[#7C3AED]/30 text-[#DDD6FE]'
                          }`}
                        >
                          {tab.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              {railFooter && <div className="pt-1 mt-1 border-t border-white/[0.08] shrink-0">{railFooter}</div>}
            </nav>
          )}

          <div className={contentClassName ?? UI.content}>{children}</div>
        </div>
      </div>
    </div>
  );
};
