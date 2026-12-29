import { useMemo } from 'react';
import { formatINR } from '../lib/money';
import type { MemberBalance } from '../types';
import { IconArrowDownLeft, IconArrowUpRight, IconCheck, IconUsers } from './Icons';

interface BalancesPanelProps {
  balances: readonly MemberBalance[];
}

export function BalancesPanel({ balances }: BalancesPanelProps) {
  const maxAbs = useMemo(() => {
    let m = 0;
    for (const b of balances) {
      const a = Math.abs(b.netPaise);
      if (a > m) m = a;
    }
    return m;
  }, [balances]);

  if (balances.length === 0) {
    return (
      <section className="sheet" aria-labelledby="balances-heading">
        <div className="sheet-header">
          <div className="sheet-title-wrap">
            <span className="sheet-kicker">Khata Totals</span>
            <h2 id="balances-heading" className="sheet-title">
              Balances
            </h2>
          </div>
        </div>
        <div className="empty-state">
          <div className="empty-icon-box">
            <IconUsers size={20} />
          </div>
          <p>Add people to this group to track each person's net balance.</p>
        </div>
      </section>
    );
  }

  return (
    <section className="sheet" aria-labelledby="balances-heading">
      <div className="sheet-header">
        <div className="sheet-title-wrap">
          <span className="sheet-kicker">Paid minus share</span>
          <h2 id="balances-heading" className="sheet-title">
            Balances
          </h2>
        </div>
      </div>

      <div className="sheet-body">
        <ul className="balance-list" aria-label="Net balances">
          {balances.map((b) => {
            const state =
              b.netPaise > 0
                ? 'balance-positive'
                : b.netPaise < 0
                  ? 'balance-negative'
                  : 'balance-settled';
            const barWidth = maxAbs > 0 ? Math.round((Math.abs(b.netPaise) / maxAbs) * 100) : 0;

            return (
              <li key={b.memberId} className={`balance-row ${state}`}>
                <div className="balance-row-top">
                  <div className="balance-person">
                    <div className="balance-name">{b.name}</div>
                    <div className="balance-breakdown tabular">
                      Paid {formatINR(b.paidPaise)} · Share {formatINR(b.sharePaise)}
                    </div>
                  </div>
                  <div className="balance-figure">
                    <span className="balance-amount tabular">
                      {formatINR(b.netPaise, { showPlus: true })}
                    </span>
                    <span className="balance-status">
                      {b.netPaise > 0 && (
                        <>
                          <IconArrowDownLeft size={11} />
                          gets back
                        </>
                      )}
                      {b.netPaise < 0 && (
                        <>
                          <IconArrowUpRight size={11} />
                          owes
                        </>
                      )}
                      {b.netPaise === 0 && (
                        <>
                          <IconCheck size={11} />
                          settled
                        </>
                      )}
                    </span>
                  </div>
                </div>
                {b.netPaise !== 0 && (
                  <div className="balance-bar-track" aria-hidden="true">
                    <div className="balance-bar-fill" style={{ width: `${Math.max(4, barWidth)}%` }} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
