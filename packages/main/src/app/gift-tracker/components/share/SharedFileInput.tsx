import FileUploadOutlinedIcon from '@mui/icons-material/FileUploadOutlined';
import { useRef } from 'react';
import { useTranslations } from 'next-intl';
import Box from '@swiftpost/elysium/ui/base/Box';
import Button from '@swiftpost/elysium/ui/base/Button';
import { readJsonFile } from '@/features/file-transfer';
import { parseSharedFile } from '../../features/gifts';
import type { SharedCard } from '../../features/gifts';
import { useGiftTracker } from '../../GiftTrackerContext';

interface Props {
  onOpen: (cards: SharedCard[]) => void;
}

/** Opens a file someone downloaded from their share dialog. */
const SharedFileInput: React.FC<Props> = ({ onOpen }) => {
  const t = useTranslations('giftTracker.share');
  const { ask } = useGiftTracker();
  const input = useRef<HTMLInputElement>(null);

  const read = async (file: File) => {
    const cards = await readJsonFile(file, parseSharedFile);
    if (cards === null) {
      await ask({ message: t('invalidFile'), isNotice: true });
      return;
    }
    onOpen(cards);
  };

  return (
    <>
      <Button
        variant="contained"
        startIcon={<FileUploadOutlinedIcon />}
        onClick={() => input.current?.click()}
      >
        {t('openFile')}
      </Button>
      <Box
        component="input"
        ref={input}
        data-testid="share-file"
        type="file"
        accept=".json,application/json"
        hidden
        onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
          const file = event.target.files?.[0];
          if (file) {
            void read(file);
          }
          // The same file can be chosen again later.
          event.target.value = '';
        }}
      />
    </>
  );
};

export type SharedFileInputProps = Props;
export default SharedFileInput;
