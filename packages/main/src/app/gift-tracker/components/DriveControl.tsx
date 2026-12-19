import CloudDoneOutlinedIcon from '@mui/icons-material/CloudDoneOutlined';
import CloudOutlinedIcon from '@mui/icons-material/CloudOutlined';
import CloudSyncOutlinedIcon from '@mui/icons-material/CloudSyncOutlined';
import ErrorOutlineRoundedIcon from '@mui/icons-material/ErrorOutlineRounded';
import SyncProblemRoundedIcon from '@mui/icons-material/SyncProblemRounded';
import { useEffect, useState } from 'react';
import { useTranslations } from 'next-intl';
import IconButton from '@swiftpost/elysium/ui/base/IconButton';
import Tooltip from '@swiftpost/elysium/ui/base/Tooltip';
import type { DriveSync, SyncStatus } from '@/features/google-drive-sync';
import styles from '../GiftTracker.module.css';
import ConflictDialog from './ConflictDialog';
import Modal from './Modal';

const icons: Record<SyncStatus, React.ReactNode> = {
  disconnected: <CloudOutlinedIcon />,
  connecting: <CloudSyncOutlinedIcon />,
  syncing: <CloudSyncOutlinedIcon />,
  synced: <CloudDoneOutlinedIcon />,
  conflict: <SyncProblemRoundedIcon />,
  error: <ErrorOutlineRoundedIcon />,
};

/** Grey until connected; green when in step; amber when it needs a look. */
const getColor = (status: SyncStatus, needsReconnect: boolean) => {
  if (needsReconnect || status === 'error' || status === 'conflict') {
    return 'warning';
  }
  if (status === 'synced') {
    return 'success';
  }
  return status === 'disconnected' ? 'default' : 'primary';
};

const formatSavedAt = (savedAt: string): string =>
  new Date(savedAt).toLocaleString(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

interface Props {
  drive: DriveSync;
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  /** Reconnects, or opens the dialog when there is something to decide. */
  onPress: () => void;
}

/** The header's Drive button and its dialog. */
const DriveControl: React.FC<Props> = ({
  drive,
  isOpen,
  onOpenChange,
  onPress,
}) => {
  const t = useTranslations('giftTracker');
  const {
    status,
    errorCode,
    conflict,
    isConnected,
    isLinked,
    needsReconnect,
    prepare,
  } = drive;
  const [isSignInReady, setIsSignInReady] = useState(false);
  const [hasLoadError, setHasLoadError] = useState(false);

  const isConflict = status === 'conflict' && conflict !== null;
  // An error comes first: while signed out, for one, no answer can be saved.
  const items =
    isConflict && conflict.reason === 'sameItems' ? conflict.items : null;
  // Other errors can be retried with the session there is.
  const canRetry =
    status === 'error' && errorCode !== 'expired' && errorCode !== 'signIn';

  // Google's script loads when the dialog opens, so that people who do not use
  // Drive never contact Google, and the sign-in window opens within the click.
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    setHasLoadError(false);
    prepare().then(
      () => {
        setIsSignInReady(true);
      },
      () => {
        setHasLoadError(true);
      },
    );
  }, [isOpen, prepare]);

  useEffect(() => {
    if (isConflict) {
      onOpenChange(true);
    }
  }, [isConflict, onOpenChange]);

  const close = () => {
    onOpenChange(false);
  };

  const getDescription = () => {
    if (isConflict && conflict.reason !== 'sameItems') {
      return t(`drive.conflicts.${conflict.reason}`, {
        date: formatSavedAt(conflict.savedAt),
      });
    }
    if (hasLoadError) {
      return t('drive.errors.signIn');
    }
    if (status === 'error' && errorCode !== null) {
      return t(`drive.errors.${errorCode}`);
    }
    return isConnected ? t('drive.connected') : t('drive.intro');
  };

  const renderActions = () => {
    if (isConflict) {
      return (
        <>
          <button
            type="button"
            data-testid="drive-keep-remote"
            className={styles.secondary}
            onClick={() => {
              close();
              void drive.sync('remote');
            }}
          >
            {t('drive.keepRemote')}
          </button>
          <button
            type="button"
            data-testid="drive-keep-local"
            className={styles.secondary}
            onClick={() => {
              close();
              void drive.sync('local');
            }}
          >
            {t('drive.keepLocal')}
          </button>
        </>
      );
    }
    return (
      <>
        {isLinked && (
          <button
            type="button"
            data-testid="drive-disconnect"
            className={styles.secondary}
            onClick={() => {
              drive.disconnect();
              close();
            }}
          >
            {t('drive.disconnect')}
          </button>
        )}
        <button type="button" className={styles.secondary} onClick={close}>
          {t('cancel')}
        </button>
        {isConnected || canRetry ?
          <button
            type="button"
            data-testid={
              errorCode === 'permission' ? 'drive-connect' : 'drive-sync'
            }
            disabled={status === 'syncing'}
            onClick={() => {
              close();
              // Access that was refused needs another sign-in, not a retry.
              void (errorCode === 'permission' ?
                drive.connect()
              : drive.sync());
            }}
          >
            {errorCode === 'permission' ?
              t('drive.connect')
            : t('drive.syncNow')}
          </button>
        : <button
            type="button"
            data-testid="drive-connect"
            disabled={!isSignInReady || status === 'connecting'}
            onClick={() => {
              close();
              void drive.connect();
            }}
          >
            {t('drive.connect')}
          </button>
        }
      </>
    );
  };

  const stateLabel =
    needsReconnect ? t('drive.reconnect') : t(`drive.status.${status}`);

  return (
    <>
      {/* Icon only: the state shows on hover, focus, or a long press. */}
      <Tooltip title={`${t('drive.title')}: ${stateLabel}`}>
        <IconButton
          data-testid="drive-button"
          data-status={needsReconnect ? 'reconnect' : status}
          aria-label={`${t('drive.title')}: ${stateLabel}`}
          color={getColor(status, needsReconnect)}
          onClick={onPress}
        >
          {icons[status]}
        </IconButton>
      </Tooltip>
      {isOpen && items && (
        <ConflictDialog
          conflicts={items}
          onClose={close}
          onResolve={(answers) => {
            close();
            void drive.resolve(answers);
          }}
        />
      )}
      {isOpen && !items && (
        <Modal
          title={t('drive.title')}
          description={getDescription()}
          onClose={close}
          actions={renderActions()}
        />
      )}
    </>
  );
};

export type DriveControlProps = Props;
export default DriveControl;
