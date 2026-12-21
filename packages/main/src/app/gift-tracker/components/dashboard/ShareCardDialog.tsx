import ContentCopyRoundedIcon from '@mui/icons-material/ContentCopyRounded';
import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import Button from '@swiftpost/elysium/ui/base/Button';
import Checkbox from '@swiftpost/elysium/ui/base/Checkbox';
import FormControlLabel from '@swiftpost/elysium/ui/base/FormControlLabel';
import Stack from '@swiftpost/elysium/ui/base/Stack';
import Text from '@swiftpost/elysium/ui/base/Text';
import TextField from '@swiftpost/elysium/ui/base/TextField';
import {
  encodeSharedCard,
  saveShareBase,
  toSharedCard,
} from '../../features/gifts';
import type { Recipient, SharedCard } from '../../features/gifts';
import { useGiftTracker } from '../../GiftTrackerContext';
import { sharePath } from '../../routes';
import Modal from '../Modal';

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
  onClose: () => void;
}

/**
 * A link that carries the card, so it can be shared without an account.
 * Copying it remembers what was sent, so a link that comes back merges three
 * ways.
 */
const ShareCardDialog: React.FC<Props> = ({ recipient, onClose }) => {
  const t = useTranslations('giftTracker.share');
  const { data, notify } = useGiftTracker();
  const [isPersonal, setIsPersonal] = useState(false);
  const [link, setLink] = useState<{ url: string; shared: SharedCard } | null>(
    null,
  );

  useEffect(() => {
    const shared = toSharedCard(data, recipient.id, isPersonal);
    if (!shared) {
      return;
    }
    let isCurrent = true;
    void encodeSharedCard(shared).then((hash) => {
      if (isCurrent) {
        setLink({ url: `${siteRoot()}${sharePath}/#${hash}`, shared });
      }
    });
    return () => {
      isCurrent = false;
    };
  }, [data, recipient.id, isPersonal]);

  const copy = async () => {
    if (!link) {
      return;
    }
    try {
      await navigator.clipboard.writeText(link.url);
      saveShareBase(link.shared);
      notify(t('copied'));
    } catch {
      notify(t('copyFailed'));
    }
  };

  return (
    <Modal
      title={t('title', { name: recipient.name })}
      description={t('intro')}
      onClose={onClose}
      actions={
        <>
          <Button onClick={onClose}>{t('close')}</Button>
          <Button
            variant="contained"
            startIcon={<ContentCopyRoundedIcon />}
            disabled={!link}
            onClick={() => {
              void copy();
            }}
            data-testid="share-copy"
          >
            {t('copy')}
          </Button>
        </>
      }
    >
      <Stack spacing={1.5} data-testid="share-dialog">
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
          maxRows={4}
          onFocus={(event) => {
            // One tap selects it all, for copying by hand.
            event.target.select();
          }}
          slotProps={{
            htmlInput: { readOnly: true, 'data-testid': 'share-link' },
            inputLabel: { shrink: true },
          }}
        />
        {link && (
          <Text
            variant="caption"
            color={
              link.url.length > LONG_LINK ? 'warning.main' : 'text.secondary'
            }
            data-testid="share-length"
          >
            {t('length', { count: link.url.length })}
            {link.url.length > LONG_LINK && ` · ${t('long')}`}
          </Text>
        )}
      </Stack>
    </Modal>
  );
};

export type ShareCardDialogProps = Props;
export default ShareCardDialog;
