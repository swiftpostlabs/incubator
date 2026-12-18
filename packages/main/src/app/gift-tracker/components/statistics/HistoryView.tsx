'use client';

import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import LightbulbOutlinedIcon from '@mui/icons-material/LightbulbOutlined';
import BlockRoundedIcon from '@mui/icons-material/BlockRounded';
import PersonOutlineRoundedIcon from '@mui/icons-material/PersonOutlineRounded';
import { useState } from 'react';
import { useTranslations } from 'next-intl';
import {
  getHistory,
  getPeople,
  historyModes,
  rejectedReasonKeys,
} from '../../features/gifts';
import type { HistoryMode, RejectedReasonKey } from '../../features/gifts';
import { formatMoney } from '../formatMoney';
import StatusBadge from '../StatusBadge';
import styles from '../../GiftTracker.module.css';
import { useGiftTracker } from '../../GiftTrackerContext';
import Markdown from '../Markdown';
import GiftName from './GiftName';
import ScoreBar from './ScoreBar';

const modeClassNames: Record<HistoryMode, string> = {
  bought: '',
  ideas: styles.ideasMode,
  rejected: styles.rejectedMode,
};

const modeIcons: Record<HistoryMode, React.ReactNode> = {
  bought: <CheckRoundedIcon fontSize="inherit" />,
  ideas: <LightbulbOutlinedIcon fontSize="inherit" />,
  rejected: <BlockRoundedIcon fontSize="inherit" />,
};

const HistoryView: React.FC = () => {
  const { data } = useGiftTracker();
  const t = useTranslations('giftTracker');
  const [mode, setMode] = useState<HistoryMode>('bought');
  const [people, setPeople] = useState<string[]>([]);
  const [reasons, setReasons] =
    useState<RejectedReasonKey[]>(rejectedReasonKeys);

  const rows = getHistory(data, { mode, people, reasons });
  const totalSpent = rows.reduce((sum, row) => sum + row.price, 0);

  return (
    <div>
      <h3>
        <PersonOutlineRoundedIcon fontSize="inherit" /> {t('history.filter')}
      </h3>
      <div className={styles.historyControls}>
        <div className={styles.filterCloud}>
          {getPeople(data).map((person) => {
            const isSelected = people.includes(person);
            return (
              <button
                key={person}
                type="button"
                className={`${styles.filterTag} ${isSelected ? styles.selected : ''}`}
                aria-pressed={isSelected}
                onClick={() => {
                  setPeople(
                    isSelected ?
                      people.filter((other) => other !== person)
                    : [...people, person],
                  );
                }}
              >
                {person}
              </button>
            );
          })}
        </div>
        <div className={styles.viewToggles}>
          {historyModes.map((option) => (
            <button
              key={option}
              type="button"
              className={[
                styles.viewToggleBtn,
                option === mode && styles.active,
                option === mode && modeClassNames[option],
              ]
                .filter(Boolean)
                .join(' ')}
              aria-pressed={option === mode}
              onClick={() => {
                setMode(option);
              }}
            >
              {modeIcons[option]} {t(`history.${option}`)}
            </button>
          ))}
        </div>
        {mode === 'rejected' && (
          <div className={styles.reasonFilter}>
            <label>
              <small>{t('history.reasons')}</small>
              <select
                multiple
                className={styles.rejectionFilterSelect}
                value={reasons}
                onChange={(event) => {
                  setReasons(
                    Array.from(
                      event.target.selectedOptions,
                      (option) => option.value as RejectedReasonKey,
                    ),
                  );
                }}
              >
                {rejectedReasonKeys.map((key) => (
                  <option key={key} value={key}>
                    {t(`reasons.${key}`)}
                  </option>
                ))}
              </select>
            </label>
            <div className={styles.reasonFilterActions}>
              <button
                type="button"
                className={styles.secondary}
                onClick={() => {
                  setReasons(rejectedReasonKeys);
                }}
              >
                {t('history.selectAll')}
              </button>
              <button
                type="button"
                className={styles.secondary}
                onClick={() => {
                  setReasons([]);
                }}
              >
                {t('history.clear')}
              </button>
            </div>
          </div>
        )}
      </div>

      {rows.length === 0 && (
        <div className={styles.emptyState}>{t('history.empty')}</div>
      )}
      {rows.length > 0 && mode === 'bought' && (
        <div className={styles.historySummary}>
          <strong>{t('history.totalSpent')}</strong>
          <span className={styles.historyTotal}>{formatMoney(totalSpent)}</span>
        </div>
      )}
      {rows.length > 0 && (
        <div className={`${styles.rankingSection} ${styles.tableScroll}`}>
          <table className={styles.historyTable}>
            <thead>
              <tr>
                <th>{t('table.year')}</th>
                <th>{t('table.person')}</th>
                <th>{t('table.gifts')}</th>
                <th>{t('table.priceShare')}</th>
                <th>{t('table.status')}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.key}>
                  <td>
                    <span className={styles.yearBadge}>{row.year}</span>
                  </td>
                  <td>{row.person}</td>
                  <td>
                    <GiftName gift={row} />
                    {row.notes !== '' && (
                      <div className={styles.historyNotes}>
                        <Markdown text={row.notes} isPreview />
                      </div>
                    )}
                  </td>
                  <td>{formatMoney(row.price)}</td>
                  <td>
                    {row.rejectionReason === '' ?
                      <ScoreBar
                        score={row.score}
                        emptyLabel={t('notAvailable')}
                      />
                    : <StatusBadge reason={row.rejectionReason} />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

export default HistoryView;
