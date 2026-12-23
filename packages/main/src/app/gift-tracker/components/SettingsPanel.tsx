import DeleteForeverOutlinedIcon from '@mui/icons-material/DeleteForeverOutlined';
import FileDownloadOutlinedIcon from '@mui/icons-material/FileDownloadOutlined';
import FileUploadOutlinedIcon from '@mui/icons-material/FileUploadOutlined';
import TableChartOutlinedIcon from '@mui/icons-material/TableChartOutlined';
import FolderOpenOutlinedIcon from '@mui/icons-material/FolderOpenOutlined';
import { useRouter } from 'next/navigation';
import { useRef } from 'react';
import { useTranslations } from 'next-intl';
import Box from '@swiftpost/elysium/ui/base/Box';
import Button from '@swiftpost/elysium/ui/base/Button';
import Divider from '@swiftpost/elysium/ui/base/Divider';
import Stack from '@swiftpost/elysium/ui/base/Stack';
import Text from '@swiftpost/elysium/ui/base/Text';
import { sharePath } from '../routes';

export interface DataActions {
  onExportCsv: () => void;
  onBackup: () => void;
  onRestore: (file: File) => void;
  onReset: () => void;
}

interface Props extends DataActions {
  /** Called after any action, so a drawer can close. */
  onDone?: () => void;
}

const buttonSx = { justifyContent: 'flex-start' } as const;

/**
 * What people need now and then: local copies of the data, and deleting it.
 * The same panel is a page on wide screens and a drawer on phones.
 */
const SettingsPanel: React.FC<Props> = ({
  onExportCsv,
  onBackup,
  onRestore,
  onReset,
  onDone,
}) => {
  const t = useTranslations('giftTracker');
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const run = (action: () => void) => () => {
    onDone?.();
    action();
  };

  return (
    <Stack gap={3}>
      <Stack component="section" gap={1}>
        <Text
          component="h2"
          sx={{ m: 0, fontSize: '1.05rem', fontWeight: 700 }}
        >
          {t('settings.localFiles')}
        </Text>
        <Text sx={{ color: 'text.secondary', fontSize: '0.9rem' }}>
          {t('settings.localFilesHelp')}
        </Text>
        <Button
          data-testid="settings-backup"
          variant="outlined"
          color="inherit"
          startIcon={<FileDownloadOutlinedIcon />}
          onClick={run(onBackup)}
          sx={buttonSx}
        >
          {t('data.backup')}
        </Button>
        <Button
          variant="outlined"
          color="inherit"
          startIcon={<FileUploadOutlinedIcon />}
          onClick={() => fileInput.current?.click()}
          sx={buttonSx}
        >
          {t('data.restore')}
        </Button>
        <Box
          component="input"
          ref={fileInput}
          data-testid="settings-restore-file"
          type="file"
          accept=".json,application/json"
          hidden
          onChange={(event: React.ChangeEvent<HTMLInputElement>) => {
            const file = event.target.files?.[0];
            if (file) {
              run(() => {
                onRestore(file);
              })();
            }
            // The same file can be chosen again later.
            event.target.value = '';
          }}
        />
        <Button
          data-testid="settings-open-shared"
          variant="outlined"
          color="inherit"
          startIcon={<FolderOpenOutlinedIcon />}
          onClick={run(() => {
            router.push(sharePath);
          })}
          sx={buttonSx}
        >
          {t('share.open')}
        </Button>
        <Button
          data-testid="settings-csv"
          variant="outlined"
          color="inherit"
          startIcon={<TableChartOutlinedIcon />}
          onClick={run(onExportCsv)}
          sx={buttonSx}
        >
          {t('data.csv')}
        </Button>
      </Stack>
      <Divider />
      <Stack component="section" gap={1}>
        <Text
          component="h2"
          sx={{ m: 0, fontSize: '1.05rem', fontWeight: 700 }}
        >
          {t('settings.deleteData')}
        </Text>
        <Button
          data-testid="settings-reset"
          variant="outlined"
          color="error"
          startIcon={<DeleteForeverOutlinedIcon />}
          onClick={run(onReset)}
          sx={buttonSx}
        >
          {t('data.reset')}
        </Button>
      </Stack>
    </Stack>
  );
};

export type SettingsPanelProps = Props;
export default SettingsPanel;
