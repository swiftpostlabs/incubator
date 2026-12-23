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
import type { Recipient, SharedCard } from '../../features/gifts';
import { useGiftTracker } from '../../GiftTrackerContext';
import { sharePath } from '../../routes';
import Modal from '../Modal';
import SharePicker, { pickCards } from './SharePicker';

/** Above this, some chat apps cut a link short. */
const LONG_LINK = 2000;

/** The site's own address up to the gift tracker, base path included. */
const siteRoot = () => {
  const { origin, pathname } = window.location;
  const at = pathname.indexOf('/gift-tracker');
  return origin + (at < 0 ? '' : pathname.slice(0, at));
};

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
    : { cardIds: [recipient.id], ideaIds: [ideaId] },
  );
  const [isPersonal, setIsPersonal] = useState(false);
  const [link, setLink] = useState<{
    url: string;
    cards: SharedCard[];
  } | null>(null);

  useEffect(() => {
    // Never the link of an earlier choice, which may hold more than ticked.
    setLink(null);
    const cards = toSharedCards(
      data,
      { ...picked, isPersonal },
      readShareVersions(),
    );
    if (cards.length === 0) {
      return;
    }
    let isCurrent = true;
    void encodeSharedCards(cards).then((hash) => {
      if (isCurrent) {
        setLink({ url: `${siteRoot()}${sharePath}/#${hash}`, cards });
      }
    });
    return () => {
      isCurrent = false;
    };
  }, [data, picked, isPersonal]);

  const remember = () => {
    if (link) {
      saveShareVersions(link.cards);
    }
  };

  const copy = async () => {
    if (!link) {
      return;
    }
    try {
      await navigator.clipboard.writeText(link.url);
      remember();
      notify(t('copied'));
    } catch {
      notify(t('copyFailed'));
    }
  };

  const download = () => {
    if (!link) {
      return;
    }
    const name = recipient.name.replace(/[^\p{L}\p{N}]+/gu, '_');
    downloadJson(toSharedFile(link.cards), `gifts_${name}.json`);
    remember();
  };

  const isLong = link !== null && link.url.length > LONG_LINK;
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
        <TextField
          size="small"
          label={t('link')}
          value={link?.url ?? ''}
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
          {link ?
            `${t('length', { count: link.url.length })}${isLong ? ` · ${t('long')}` : ''}`
          : t('nothing')}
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
            disabled={!link}
            onClick={download}
            data-testid="share-download"
          >
            {t('download')}
          </Button>
          <Button
            variant={isLong ? 'outlined' : 'contained'}
            startIcon={<ContentCopyRoundedIcon />}
            disabled={!link}
            onClick={() => {
              void copy();
            }}
            data-testid="share-copy"
          >
            {t('copy')}
          </Button>
        </Box>
      </Stack>
    </Modal>
  );
};

export type ShareDialogProps = Props;
export default ShareDialog;
