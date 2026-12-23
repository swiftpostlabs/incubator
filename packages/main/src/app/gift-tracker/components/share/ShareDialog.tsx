import ContentCopyRoundedIcon from '@mui/icons-material/ContentCopyRounded';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import Box from '@swiftpost/elysium/ui/base/Box';
import Button from '@swiftpost/elysium/ui/base/Button';
import Checkbox from '@swiftpost/elysium/ui/base/Checkbox';
import FormControlLabel from '@swiftpost/elysium/ui/base/FormControlLabel';
import Stack from '@swiftpost/elysium/ui/base/Stack';
import Text from '@swiftpost/elysium/ui/base/Text';
import TextField from '@swiftpost/elysium/ui/base/TextField';
import { downloadJson } from '@/features/file-transfer';
import {
  encodeSharedCards,
  getPersonCards,
  readShareVersions,
  saveShareVersions,
  toSharedCards,
  toSharedFile,
} from '../../features/gifts';
import type { GiftData, Recipient, SharedCard } from '../../features/gifts';
import { useGiftTracker } from '../../GiftTrackerContext';
import { sharePath } from '../../routes';
import Modal from '../Modal';
import SharePicker, { pickCards } from './SharePicker';
import type { CardPick } from './SharePicker';

/** Above this, some chat apps cut a link short. */
const LONG_LINK = 2000;

/** The site's own address up to the gift tracker, base path included. */
const siteRoot = () => {
  const { origin, pathname } = window.location;
  const at = pathname.indexOf('/gift-tracker');
  return origin + (at < 0 ? '' : pathname.slice(0, at));
};

interface ShareLink {
  /** Names the gift, when there is a link for each. */
  title: string;
  url: string;
  cards: SharedCard[];
}

/** One pick for each option ticked, named after it. */
const splitPick = ({ recipients }: GiftData, pick: CardPick) =>
  recipients
    .filter(({ id }) => pick.cardIds.includes(id))
    .flatMap(({ id, year, ideas }) =>
      ideas
        .filter((idea) => pick.ideaIds.includes(idea.id))
        .map((idea) => ({
          title: `${idea.title} (${String(year)})`,
          cardIds: [id],
          ideaIds: [idea.id],
          variantIds: pick.variantIds,
        })),
    );

interface Props {
  recipient: Recipient;
  /** Starts with this option alone; without it, with the whole card. */
  ideaId?: string;
  onClose: () => void;
}

/**
 * A link that carries what is ticked, so it can be shared without an account.
 * Copying it remembers what was sent, so a link that comes back merges three
 * ways.
 */
const ShareDialog: React.FC<Props> = ({ recipient, ideaId, onClose }) => {
  const t = useTranslations('giftTracker.share');
  const { data, notify } = useGiftTracker();
  const [picked, setPicked] = useState(() =>
    ideaId === undefined ?
      pickCards([recipient])
    : { ...pickCards([recipient]), ideaIds: [ideaId] },
  );
  const [isPersonal, setIsPersonal] = useState(false);
  const [isSplit, setIsSplit] = useState(false);
  const [links, setLinks] = useState<ShareLink[]>([]);

  useEffect(() => {
    // Never the links of an earlier choice, which may hold more than ticked.
    setLinks([]);
    const versions = readShareVersions();
    const picks =
      isSplit ? splitPick(data, picked) : [{ ...picked, title: '' }];
    let isCurrent = true;
    void Promise.all(
      picks
        .map(({ title, ...pick }) => ({
          title,
          cards: toSharedCards(data, { ...pick, isPersonal }, versions),
        }))
        .filter(({ cards }) => cards.length > 0)
        .map(async ({ title, cards }): Promise<ShareLink> => {
          const hash = await encodeSharedCards(cards);
          return { title, cards, url: `${siteRoot()}${sharePath}/#${hash}` };
        }),
    ).then((made) => {
      if (isCurrent) {
        setLinks(made);
      }
    });
    return () => {
      isCurrent = false;
    };
  }, [data, picked, isPersonal, isSplit]);

  const isReady = links.length > 0;
  const text = links
    .map(({ title, url }) => (title === '' ? url : `${title}\n${url}`))
    .join('\n\n');
  const longest = Math.max(0, ...links.map(({ url }) => url.length));
  const isLong = longest > LONG_LINK;

  const remember = () => {
    saveShareVersions(links.flatMap(({ cards }) => cards));
  };

  const copy = async () => {
    if (!isReady) {
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      remember();
      notify(t('copied', { count: links.length }));
    } catch {
      notify(t('copyFailed'));
    }
  };

  const download = () => {
    if (!isReady) {
      return;
    }
    const name = recipient.name.replace(/[^\p{L}\p{N}]+/gu, '_');
    // One file for it all, however many links there are.
    const cards = toSharedCards(
      data,
      { ...picked, isPersonal },
      readShareVersions(),
    );
    downloadJson(toSharedFile(cards), `gifts_${name}.json`);
    saveShareVersions(cards);
  };

  return (
    <Modal
      title={t('title', { name: recipient.name })}
      description={t('intro')}
      onClose={onClose}
      actions={
        <Button onClick={onClose} data-testid="share-done">
          {t('done')}
        </Button>
      }
    >
      <Stack spacing={1.5} data-testid="share-dialog">
        <SharePicker
          cards={getPersonCards(data, recipient)}
          themes={data.themes}
          value={picked}
          onChange={setPicked}
        />
        <FormControlLabel
          control={
            <Checkbox
              checked={isPersonal}
              onChange={() => {
                setIsPersonal(!isPersonal);
              }}
              slotProps={{
                input: {
                  'data-testid': 'share-personal',
                } as React.InputHTMLAttributes<HTMLInputElement>,
              }}
            />
          }
          label={t('personal')}
        />
        {picked.ideaIds.length > 1 && (
          <FormControlLabel
            control={
              <Checkbox
                checked={isSplit}
                onChange={() => {
                  setIsSplit(!isSplit);
                }}
                slotProps={{
                  input: {
                    'data-testid': 'share-split',
                  } as React.InputHTMLAttributes<HTMLInputElement>,
                }}
              />
            }
            label={t('split')}
          />
        )}
        <TextField
          size="small"
          label={t('link')}
          value={text}
          fullWidth
          multiline
          maxRows={3}
          onFocus={(event) => {
            // One tap selects it all, for copying by hand.
            event.target.select();
          }}
          onCopy={remember}
          slotProps={{
            htmlInput: { readOnly: true, 'data-testid': 'share-link' },
            inputLabel: { shrink: true },
          }}
        />
        <Text
          variant="caption"
          color={isLong ? 'warning.main' : 'text.secondary'}
          data-testid="share-length"
        >
          {!isReady ?
            t('nothing')
          : links.length > 1 ?
            t('lengths', { links: links.length, count: longest })
          : t('length', { count: longest })}
          {isLong && ` · ${t('long')}`}
        </Text>
        <Box
          sx={{
            display: 'grid',
            gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
            gap: 1,
          }}
        >
          <Button
            variant={isLong ? 'contained' : 'outlined'}
            startIcon={<FileDownloadOutlinedIcon />}
            disabled={!isReady}
            onClick={download}
            data-testid="share-download"
          >
            {t('download')}
          </Button>
          <Button
            variant={isLong ? 'outlined' : 'contained'}
            startIcon={<ContentCopyRoundedIcon />}
            disabled={!isReady}
            onClick={() => {
              void copy();
            }}
            data-testid="share-copy"
          >
            {t('copy', { count: links.length })}
          </Button>
        </Box>
      </Stack>
    </Modal>
  );
};

export type ShareDialogProps = Props;
export default ShareDialog;
