import { useEffect, useMemo, useState } from 'react';
import { formatINR } from '../lib/money';
import type { Member, SettlementResult } from '../types';
import { IconArrowRight, IconCheck, IconCopy } from './Icons';

interface SettlementSlipsProps {
  groupName: string;
  members: readonly Member[];
  settlement: SettlementResult;
  hasExpenses: boolean;
}

export function SettlementSlips({
  groupName,
  members,
  settlement,
  hasExpenses,
}: SettlementSlipsProps) {
  const [copied, setCopied] = useState(false);

  const memberNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of members) {
      map.set(m.id, m.name);
    }
    return map;
  }, [members]);

  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(false), 2400);
    return () => window.clearTimeout(t);
  }, [copied]);

  const handleCopySummary = async () => {
    const lines = [
      `HISAAB — ${groupName}`,
      settlement.method === 'simplified' ? 'Settlement (simplified):' : 'Settlement (fewest transfers):',
      ...settlement.transfers.map((t, i) => {
        const from = memberNameById.get(t.fromMemberId) ?? 'Unknown';
        const to = memberNameById.get(t.toMemberId) ?? 'Unknown';
        return `${i + 1}. ${from} pays ${to} ${formatINR(t.amountPaise)}`;
      }),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopied(true);
    } catch {
      // Clipboard API may be blocked in restricted contexts; ignore silently.
    }
  };

  return (
    <section className="settlement-section" aria-labelledby="settlement-heading">
      <div className="settlement-header">
        <div className="settlement-title-group">
          <span className="settlement-kicker">Who pays whom</span>
          <div className="settlement-heading-row">
            <h2 id="settlement-heading">Settlement</h2>
            {settlement.transfers.length > 0 && (
              <span
                className={`method-badge ${
                  settlement.method === 'simplified' ? 'method-badge-simplified' : ''
                }`}
                title={
                  settlement.method === 'simplified'
                    ? 'More than 15 people have non-zero balances, so a fast greedy simplification is used.'
                    : 'Computed using exact zero-sum subgroup partitioning for the fewest possible transfers.'
                }
              >
                {settlement.method === 'simplified' ? 'Simplified' : 'Fewest transfers'}
              </span>
            )}
          </div>
        </div>

        {settlement.transfers.length > 0 && (
          <button type="button" className="btn btn-secondary btn-compact" onClick={handleCopySummary}>
            {copied ? <IconCheck size={14} /> : <IconCopy size={14} />}
            {copied ? 'Copied' : 'Copy'}
          </button>
        )}
      </div>

      {settlement.transfers.length === 0 ? (
        <div className="settled-card">
          <div className="settled-icon">
            <IconCheck size={20} />
          </div>
          <div className="settled-copy">
            <h3>{hasExpenses ? 'All squared up' : 'Nothing to settle yet'}</h3>
            <p>
              {hasExpenses
                ? 'Every balance in this ledger is ₹0.'
                : 'Settlement slips appear here once expenses create balances.'}
            </p>
          </div>
        </div>
      ) : (
        <>
          <ul className="slips-stack" aria-label="Settlement receipt slips">
            {settlement.transfers.map((transfer, idx) => {
              const fromName = memberNameById.get(transfer.fromMemberId) ?? 'Unknown';
              const toName = memberNameById.get(transfer.toMemberId) ?? 'Unknown';
              const slipNum = String(idx + 1).padStart(2, '0');

              return (
                <li key={`${transfer.fromMemberId}-${transfer.toMemberId}-${idx}`} className="slip-wrap">
                  <article
                    className="receipt-slip"
                    aria-label={`${fromName} pays ${toName} ${formatINR(transfer.amountPaise)}`}
                  >
                    <div className="slip-top tabular">
                      <span className="slip-voucher-num">SLIP {slipNum}</span>
                      <span>HISAAB VOUCHER</span>
                    </div>
                    <div className="slip-body">
                      <div className="slip-flow">
                        <div className="slip-party-row">
                          <span className="slip-payer">{fromName}</span>
                          <span className="slip-arrow">
                            pays
                            <IconArrowRight size={13} />
                          </span>
                          <span className="slip-payee">{toName}</span>
                        </div>
                        <span className="slip-subline">Direct transfer · exact settlement</span>
                      </div>
                      <div className="slip-amount tabular">{formatINR(transfer.amountPaise)}</div>
                    </div>
                  </article>
                </li>
              );
            })}
          </ul>

          <p className="slip-summary-note tabular">
            {settlement.transfers.length}{' '}
            {settlement.transfers.length === 1 ? 'transfer' : 'transfers'} settle{' '}
            {groupName} completely
            {settlement.method === 'simplified'
              ? ' (simplified greedy plan for 16+ active balances).'
              : '.'}
          </p>
        </>
      )}
    </section>
  );
}
