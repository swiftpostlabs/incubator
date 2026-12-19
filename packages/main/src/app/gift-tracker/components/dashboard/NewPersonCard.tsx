import { useState } from 'react';
import { useTranslations } from 'next-intl';
import Box from '@swiftpost/elysium/ui/base/Box';
import Text from '@swiftpost/elysium/ui/base/Text';
import styles from '../../GiftTracker.module.css';
import InlineText from '../InlineText';

interface Props {
  /**
   * Called when the name is done. Returns an error to show, such as a name
   * already on the list, and the field stays open to fix it.
   */
  onName: (name: string) => string | null;
  onCancel: () => void;
}

/**
 * A card that is only a name being typed, where the new person will be. It
 * becomes a real card once named; left empty, it goes away.
 */
const NewPersonCard: React.FC<Props> = ({ onName, onCancel }) => {
  const t = useTranslations('giftTracker');
  const [name, setName] = useState('');
  const [isEditing, setIsEditing] = useState(true);
  const [error, setError] = useState<string | null>(null);

  return (
    <article className={styles.recipientCard} data-testid="new-person">
      <Box
        component="h2"
        sx={{ m: 0, fontSize: '1.25rem', overflowWrap: 'anywhere' }}
      >
        <InlineText
          value={name}
          onSave={setName}
          onClose={(text) => {
            // Empty, or left as it was after an error: not wanted after all.
            if (text === '' || (error !== null && text === name)) {
              onCancel();
              return;
            }
            const problem = onName(text);
            setError(problem);
            // Open again to fix it; the typed name stays.
            setIsEditing(problem !== null);
          }}
          isEditing={isEditing}
          onEditingChange={(next) => {
            setIsEditing(next);
            if (next) {
              setError(null);
            }
          }}
          label={t('people.addLabel')}
          placeholder={t('people.namePlaceholder')}
          testId="person-name"
        />
      </Box>
      <Text
        role={error === null ? undefined : 'alert'}
        variant="body2"
        sx={{
          mt: 0.5,
          color: error === null ? 'text.secondary' : 'error.light',
        }}
      >
        {error ?? t('people.personHelp')}
      </Text>
    </article>
  );
};

export type NewPersonCardProps = Props;
export default NewPersonCard;
