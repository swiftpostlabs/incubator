'use client';

import Box from '@swiftpost/elysium/ui/base/Box';
import { useGiftTracker } from '../GiftTrackerContext';
import SettingsPanel from './SettingsPanel';

/** The settings as a page, for wide screens' Settings tab. */
const SettingsView: React.FC = () => {
  const { dataActions } = useGiftTracker();
  return (
    <Box sx={{ maxWidth: 480 }}>
      <SettingsPanel {...dataActions} />
    </Box>
  );
};

export default SettingsView;
