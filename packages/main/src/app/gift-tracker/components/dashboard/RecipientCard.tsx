import CallSplitRoundedIcon from '@mui/icons-material/CallSplitRounded';
import UndoRoundedIcon from '@mui/icons-material/UndoRounded';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import AutoAwesomeOutlinedIcon from '@mui/icons-material/AutoAwesomeOutlined';
import ShareOutlinedIcon from '@mui/icons-material/ShareOutlined';
import ContentCopyRoundedIcon from '@mui/icons-material/ContentCopyRounded';
import NotesOutlinedIcon from '@mui/icons-material/NotesOutlined';
import GroupAddOutlinedIcon from '@mui/icons-material/GroupAddOutlined';
import DeleteOutlineRoundedIcon from '@mui/icons-material/DeleteOutlineRounded';
import LinkRoundedIcon from '@mui/icons-material/LinkRounded';
import MoreVertRoundedIcon from '@mui/icons-material/MoreVertRounded';
import DataUsageRoundedIcon from '@mui/icons-material/DataUsageRounded';
import { useRef, useState } from 'react';
import { useTranslations } from 'next-intl';
import Box from '@swiftpost/elysium/ui/base/Box';
import IconButton from '@swiftpost/elysium/ui/base/IconButton';
import ListItemIcon from '@swiftpost/elysium/ui/base/ListItemIcon';
import ListItemText from '@swiftpost/elysium/ui/base/ListItemText';
import Menu from '@swiftpost/elysium/ui/base/Menu';
import Select from '@swiftpost/elysium/ui/base/Select';
import MenuItem from '@swiftpost/elysium/ui/base/MenuItem';
import Stack from '@swiftpost/elysium/ui/base/Stack';
import Tooltip from '@swiftpost/elysium/ui/base/Tooltip';
import {
  CURRENCY,
  createId,
  countLinks,
  createIdeaDraft,
  suggestItems,
  getBoughtIdeas,
  groupByTheme,
  isGroup,
  sumCost,
  getMainLink,
} from '../../features/gifts';
import type { GiftActions, Idea, Recipient } from '../../features/gifts';
import { formatMoney } from '../formatMoney';
import AddButton from '../AddButton';
import InlineText from '../InlineText';
import { parsePrice } from '../parsePrice';
import styles from '../../GiftTracker.module.css';
import ShareDialog from '../share/ShareDialog';
import IdeaDetailsDialog from './IdeaDetailsDialog';
import { useGiftTracker } from '../../GiftTrackerContext';
import Markdown from '../Markdown';
import ResearchChip from '../ResearchChip';
import AiPromptsDialog from './AiPromptsDialog';
import IdeaRow from './IdeaRow';
import ThemeGroup from './ThemeGroup';
import ThemeMergeDialog from './ThemeMergeDialog';

// Likelihood first: the likeliest options are the ones to look at.
const sortOrders = {
  likelihood: (a: Idea, b: Idea) => b.likelihood - a.likelihood,
  price: (a: Idea, b: Idea) => a.price - b.price,
  score: (a: Idea, b: Idea) => b.appreciation - a.appreciation,
  default: undefined,
} as const;
type SortKey = keyof typeof sortOrders;
const sortKeys = Object.keys(sortOrders) as SortKey[];

interface BudgetStatusProps {
  spent: number;
  limit: number;
  /** Until the person is done, money not spent yet is "saving", not saved. */
  isDone: boolean;
}

const BudgetStatus: React.FC<BudgetStatusProps> = ({
  spent,
  limit,
  isDone,
}) => {
  const t = useTranslations('giftTracker.card');
  const percent = Math.round((Math.abs(spent - limit) / limit) * 100);
  const sx = { fontWeight: 700, fontSize: '0.8rem' };

  if (spent > limit) {
    return (
      <Box
        component="span"
        data-testid="budget-over"
        title={t('totalSelected', { amount: formatMoney(spent) })}
        sx={{ ...sx, color: 'error.light' }}
      >
        {t('over', { percent })}
      </Box>
    );
  }
  if (spent < limit) {
    return (
      <Box
        component="span"
        data-testid="budget-saving"
        title={t('amountSaved', { amount: formatMoney(limit - spent) })}
        sx={{ ...sx, color: 'success.main' }}
      >
        {t(isDone ? 'saved' : 'saving', { percent })}
      </Box>
    );
  }
  return null;
};

interface Props {
  recipient: Recipient;
  actions: GiftActions;
  onCopyIdea: (idea: Idea) => void;
  onDeleteIdea: (idea: Idea) => void;
  onDismissGroup: () => void;
  /** Picks others to share one card with this one. */
  onGroup: () => void;
  /** False when the name cannot be used, such as one already on the list. */
  onRename: (name: string) => boolean;
  onDuplicate: () => void;
  /** The idea whose details are open, if one on this card. */
  detailsId: string | null;
  onDetailsIdChange: (ideaId: string | null) => void;
  onRemove: () => void;
  onToggleArchived: () => void;
}

const RecipientCard: React.FC<Props> = ({
  recipient,
  actions,
  onCopyIdea,
  onDeleteIdea,
  onDismissGroup,
  onGroup,
  onRename,
  onDuplicate,
  detailsId,
  onDetailsIdChange,
  onRemove,
  onToggleArchived,
}) => {
  const t = useTranslations('giftTracker');
  const { confirm, ask, data, runUndoable } = useGiftTracker();
  // The theme being joined to another, by id.
  const [mergingThemeId, setMergingThemeId] = useState<string | null>(null);
  const mergingTheme = data.themes.find(({ id }) => id === mergingThemeId);
  // Themes folded on this card, by id.
  const [closedThemes, setClosedThemes] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  // The option just added, whose name is being typed in its row.
  const [newIdeaId, setNewIdeaId] = useState<string | null>(null);
  const [sortKey, setSortKey] = useState<SortKey>('likelihood');
  const [isEditingBudget, setIsEditingBudget] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const [isMenuOpen, setIsMenuOpen] = useState(false);
  const [isAiOpen, setIsAiOpen] = useState(false);
  /** What the share dialog starts with: an option, or the card; null closed. */
  const [sharing, setSharing] = useState<{ ideaId?: string } | null>(null);
  const [isEditingName, setIsEditingName] = useState(false);
  const [isEditingNotes, setIsEditingNotes] = useState(false);
  const afterMenu = useRef<(() => void) | null>(null);
  const closeMenu = () => {
    setIsMenuOpen(false);
  };

  const { id, name, members, ideas, isArchived, targetBudget } = recipient;
  // The live idea, so a choice made in the dialog shows at once; gone if deleted.
  const detailsIdea = ideas.find((idea) => idea.id === detailsId);
  const bought = getBoughtIdeas(recipient);
  const spent = sumCost(bought);
  // Known prices alone already past the target: certain even with one missing.
  const isOver = targetBudget > 0 && spent > targetBudget;
  const sortOrder = sortOrders[sortKey];
  // Scores come after the gift is given, so the option shows once there is one.
  const hasScores = ideas.some((idea) => idea.appreciation > 0);
  const shownSortKeys = sortKeys.filter((key) => key !== 'score' || hasScores);
  const hasUnpriced = bought.some((idea) => idea.price === 0);
  const noPrice = t('idea.noPrice', { currency: CURRENCY });
  // The new option stays at the end while it is named, where the add was.
  const sortedIdeas = (sortOrder ? [...ideas].sort(sortOrder) : ideas)
    .filter((idea) => idea.id !== newIdeaId)
    .concat(ideas.filter((idea) => idea.id === newIdeaId));
  const archiveLabel = t(isArchived ? 'card.markNotDone' : 'card.markDone');

  const linkCounts = countLinks(data);
  const renderRow = (idea: Idea) => (
    <IdeaRow
      key={idea.id}
      idea={idea}
      members={members}
      targetBudget={targetBudget}
      onToggle={() => {
        actions.toggleIdea(id, idea.id);
      }}
      onChange={(changes) => {
        actions.updateIdea(id, idea.id, changes);
      }}
      onOpenDetails={() => {
        onDetailsIdChange(idea.id);
      }}
      onShare={() => {
        setSharing({ ideaId: idea.id });
      }}
      onDelete={() => {
        onDeleteIdea(idea);
      }}
      onCopy={() => {
        onCopyIdea(idea);
      }}
      otherCards={(linkCounts.get(idea.itemId) ?? 1) - 1}
      onMakeTheme={() => {
        runUndoable(t('theme.made', { name: idea.title }), () => {
          actions.optionToTheme(id, idea.id);
        });
      }}
      isNew={idea.id === newIdeaId}
      getSuggestions={(text) => suggestItems(data, id, text)}
      onPickItem={(itemId) => {
        actions.replaceWithItem(id, idea.id, itemId);
        setNewIdeaId(null);
      }}
      onNewDone={(title) => {
        // Left without a name: it was never wanted.
        if (title === '') {
          actions.removeIdea(id, idea.id);
        }
        setNewIdeaId(null);
      }}
    />
  );

  return (
    <article
      className={`${styles.recipientCard} ${isArchived ? styles.archived : ''}`}
      aria-label={name}
    >
      <Stack direction="row" alignItems="flex-start" gap={0.5} sx={{ mb: 1.5 }}>
        <Stack sx={{ flex: 1, minWidth: 0 }}>
          <Box
            component="h2"
            sx={{ m: 0, fontSize: '1.25rem', overflowWrap: 'anywhere' }}
          >
            <InlineText
              value={name}
              onSave={(text) => {
                // An empty name is no name: the card keeps the old one.
                if (text !== '') {
                  onRename(text);
                }
              }}
              isEditing={isEditingName}
              onEditingChange={setIsEditingName}
              label={t('card.editName', { name })}
              testId="card-name"
            />
          </Box>
          <Stack
            direction="row"
            alignItems="center"
            flexWrap="wrap"
            columnGap={1.5}
            rowGap={0.5}
          >
            {/* An icon in place of the words; they show on hover or a long press. */}
            <Tooltip title={t('card.targetBudget')}>
              <Stack
                direction="row"
                alignItems="center"
                gap={0.5}
                data-testid="card-budget-row"
                sx={{
                  alignSelf: 'flex-start',
                  color: isOver ? 'error.light' : 'text.secondary',
                }}
              >
                <DataUsageRoundedIcon fontSize="small" aria-hidden="true" />
                <InlineText
                  value={targetBudget > 0 ? String(targetBudget) : ''}
                  label={t('card.targetBudget')}
                  testId="card-budget"
                  inputMode="decimal"
                  isSelectedOnEdit
                  placeholder={t('idea.noPrice', { currency: CURRENCY })}
                  isEditing={isEditingBudget}
                  onEditingChange={setIsEditingBudget}
                  onSave={(text) => {
                    const amount = text === '' ? 0 : parsePrice(text);
                    if (amount !== null) {
                      actions.setTargetBudget(id, Math.max(0, amount));
                    }
                  }}
                  sx={{ fontSize: '0.85rem', color: 'inherit' }}
                >
                  {targetBudget > 0 ?
                    formatMoney(targetBudget)
                  : t('card.noBudget')}
                </InlineText>
              </Stack>
            </Tooltip>
            <ResearchChip
              isResearched={recipient.isResearched}
              onToggle={() => {
                actions.setResearched(id, !recipient.isResearched);
              }}
              subject={name}
              testId="person-researched"
            />
          </Stack>
        </Stack>
        <IconButton
          size="small"
          data-testid="person-done"
          aria-label={archiveLabel}
          title={archiveLabel}
          onClick={() => {
            // Done hides the card, so ask; bringing it back needs no question.
            if (isArchived) {
              onToggleArchived();
              return;
            }
            void confirm(t('card.confirmDone', { name }), {
              confirmLabel: t('card.markDone'),
            }).then((yes) => {
              if (yes) {
                onToggleArchived();
              }
            });
          }}
        >
          {isArchived ?
            <UndoRoundedIcon fontSize="small" />
          : <CheckRoundedIcon fontSize="small" />}
        </IconButton>
        <IconButton
          size="small"
          ref={menuButton}
          data-testid="person-menu"
          aria-label={t('card.more', { name })}
          aria-haspopup="menu"
          aria-expanded={isMenuOpen}
          onClick={() => {
            setIsMenuOpen(true);
          }}
        >
          <MoreVertRoundedIcon fontSize="small" />
        </IconButton>
        <Menu
          anchorEl={menuButton.current}
          open={isMenuOpen}
          // Locking the scroll removes the scrollbar and shifts the page.
          disableScrollLock
          onClose={closeMenu}
          slotProps={{
            transition: {
              onExited: () => {
                const action = afterMenu.current;
                afterMenu.current = null;
                action?.();
              },
            },
          }}
        >
          {recipient.notes === '' && (
            <MenuItem
              data-testid="person-add-note"
              onClick={() => {
                closeMenu();
                // Closing gives the focus back to the menu button, which
                // would end an edit started any sooner.
                afterMenu.current = () => {
                  setIsEditingNotes(true);
                };
              }}
            >
              <ListItemIcon>
                <NotesOutlinedIcon fontSize="small" />
              </ListItemIcon>
              <ListItemText>{t('idea.addNote')}</ListItemText>
            </MenuItem>
          )}
          <MenuItem
            data-testid="person-ai"
            onClick={() => {
              closeMenu();
              setIsAiOpen(true);
            }}
          >
            <ListItemIcon>
              <AutoAwesomeOutlinedIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>{t('ai.open')}</ListItemText>
          </MenuItem>
          <MenuItem
            data-testid="person-share"
            onClick={() => {
              closeMenu();
              setSharing({});
            }}
          >
            <ListItemIcon>
              <ShareOutlinedIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>{t('share.menu')}</ListItemText>
          </MenuItem>
          <MenuItem
            data-testid="person-duplicate"
            onClick={() => {
              closeMenu();
              onDuplicate();
            }}
          >
            <ListItemIcon>
              <ContentCopyRoundedIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>{t('card.duplicate')}</ListItemText>
          </MenuItem>
          <MenuItem
            data-testid="person-group"
            onClick={() => {
              closeMenu();
              onGroup();
            }}
          >
            <ListItemIcon>
              <GroupAddOutlinedIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>{t('card.groupWith')}</ListItemText>
          </MenuItem>
          {isGroup(recipient) && (
            <MenuItem
              data-testid="group-dismiss"
              title={members.join(', ')}
              onClick={() => {
                closeMenu();
                onDismissGroup();
              }}
            >
              <ListItemIcon>
                <CallSplitRoundedIcon fontSize="small" />
              </ListItemIcon>
              <ListItemText>{t('card.dismissGroup')}</ListItemText>
            </MenuItem>
          )}
          <MenuItem
            data-testid="person-delete"
            sx={{ color: 'error.light' }}
            onClick={() => {
              closeMenu();
              onRemove();
            }}
          >
            <ListItemIcon sx={{ color: 'inherit' }}>
              <DeleteOutlineRoundedIcon fontSize="small" />
            </ListItemIcon>
            <ListItemText>{t('card.delete')}</ListItemText>
          </MenuItem>
        </Menu>
      </Stack>

      {(recipient.notes !== '' || isEditingNotes) && (
        <InlineText
          value={recipient.notes}
          onSave={(notes) => {
            actions.setRecipientNotes(id, notes);
          }}
          isEditing={isEditingNotes}
          onEditingChange={setIsEditingNotes}
          label={t('card.editNotes', { name })}
          testId="person-notes"
          isMultiline
          placeholder={t('card.notesPlaceholder')}
          sx={{
            display: 'block',
            mt: -0.5,
            mb: 1.5,
            color: 'text.secondary',
            fontSize: '0.9rem',
          }}
        >
          <Markdown text={recipient.notes} isPreview />
        </InlineText>
      )}

      {/* Green while within the target; over it, a dark red tint, with only
          the percentage in red. */}
      <Box
        data-testid="card-preview"
        data-over={isOver || undefined}
        sx={{
          p: 1.25,
          borderRadius: '8px',
          fontSize: '0.9rem',
          border: '1px solid',
          borderColor:
            isOver ? 'rgba(239, 68, 68, 0.45)' : 'rgba(16, 185, 129, 0.2)',
          bgcolor:
            isOver ? 'rgba(239, 68, 68, 0.1)' : 'rgba(16, 185, 129, 0.1)',
          '& a': { color: 'success.main', textDecoration: 'none' },
          '& a:hover': { textDecoration: 'underline' },
        }}
      >
        {bought.length === 0 && (
          <Box
            sx={{
              color: 'text.secondary',
              fontStyle: 'italic',
              textAlign: 'center',
              fontSize: '0.85rem',
            }}
          >
            {t('card.noGift')}
          </Box>
        )}
        {bought.map((idea) => {
          const url = getMainLink(idea);
          return (
            <Stack
              key={idea.id}
              direction="row"
              justifyContent="space-between"
              alignItems="center"
              gap={1}
              sx={{ mb: 0.625 }}
            >
              <Box sx={{ overflow: 'hidden' }}>
                <strong>{idea.title}</strong>{' '}
                {url !== null && (
                  <a
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={t('idea.openLink', { title: idea.title })}
                  >
                    <LinkRoundedIcon fontSize="inherit" />
                  </a>
                )}
              </Box>
              <Box
                component="span"
                data-testid="preview-price"
                sx={{ whiteSpace: 'nowrap', color: 'text.secondary' }}
              >
                {idea.qty > 1 && idea.price > 0 && `${idea.qty} × `}
                {idea.price > 0 ? formatMoney(idea.price) : noPrice}
              </Box>
            </Stack>
          );
        })}
        {/* Nothing picked yet: nothing spent or saved to speak of. */}
        {bought.length > 0 && (
          <Stack
            data-testid="preview-total"
            direction="row"
            justifyContent="space-between"
            gap={1}
            sx={{
              mt: 1,
              pt: 1,
              borderTop: '1px solid rgba(255, 255, 255, 0.1)',
              fontWeight: 700,
              color: 'text.primary',
            }}
          >
            <span>
              {t('total')}: {formatMoney(spent)}
              {/* A gift without a price leaves the total unknown. */}
              {hasUnpriced && ` + ${noPrice}`}
            </span>
            {/* With a price missing, only being over is already certain. */}
            {targetBudget > 0 && (!hasUnpriced || isOver) && (
              <BudgetStatus
                spent={spent}
                limit={targetBudget}
                isDone={isArchived}
              />
            )}
          </Stack>
        )}
      </Box>

      <div className={styles.ideasList}>
        <Stack
          direction="row"
          alignItems="center"
          justifyContent="space-between"
          gap={1}
        >
          <h3 className={styles.optionsHeading}>
            {t('card.options', { count: ideas.length })}
          </h3>
          {ideas.length > 1 && (
            // Native, so phones get their own picker; a quiet text control,
            // since sorting is rare next to the options themselves.
            <Select
              native
              variant="standard"
              disableUnderline
              value={sortKey}
              title={t('card.sort')}
              inputProps={{
                'aria-label': t('card.sort'),
                'data-testid': 'card-sort',
              }}
              onChange={(event) => {
                setSortKey(event.target.value);
              }}
              sx={{
                fontSize: '0.8rem',
                color: 'text.secondary',
                '&:hover': { color: 'text.primary' },
                // The select sets its own size; match the options heading.
                '& select': { fontSize: 'inherit', py: 0 },
              }}
            >
              {shownSortKeys.map((key) => (
                <option key={key} value={key}>
                  {t(`sort.${key}`, { currency: CURRENCY })}
                </option>
              ))}
            </Select>
          )}
        </Stack>
        {groupByTheme(sortedIdeas, data.themes).map(
          ({ theme, ideas: inTheme }) =>
            theme === null ?
              renderRow(inTheme[0])
            : <ThemeGroup
                key={theme.id}
                theme={theme}
                count={inTheme.length}
                spent={sumCost(
                  getBoughtIdeas({ ...recipient, ideas: inTheme }),
                )}
                isOpen={!closedThemes.has(theme.id)}
                onToggleOpen={() => {
                  setClosedThemes((closed) => {
                    const next = new Set(closed);
                    if (!next.delete(theme.id)) {
                      next.add(theme.id);
                    }
                    return next;
                  });
                }}
                onAdd={() => {
                  const ideaId = createId();
                  actions.addIdea(
                    id,
                    { ...createIdeaDraft(), themeId: theme.id },
                    ideaId,
                  );
                  setNewIdeaId(ideaId);
                  setClosedThemes((closed) => {
                    const next = new Set(closed);
                    next.delete(theme.id);
                    return next;
                  });
                }}
                onRename={() => {
                  void (async () => {
                    const answer = await ask({
                      message: t('theme.renamePrompt'),
                      confirmLabel: t('theme.renameConfirm'),
                      input: {
                        label: t('theme.nameLabel'),
                        defaultValue: theme.name,
                        validate: (text) =>
                          text === '' ? t('theme.nameNeeded') : null,
                      },
                    });
                    if (answer) {
                      actions.renameTheme(theme.id, answer);
                    }
                  })();
                }}
                onMerge={
                  data.themes.length > 1 ?
                    () => {
                      setMergingThemeId(theme.id);
                    }
                  : undefined
                }
              >
                {inTheme.map(renderRow)}
              </ThemeGroup>,
        )}
      </div>

      {sharing && (
        <ShareDialog
          recipient={recipient}
          ideaId={sharing.ideaId}
          onClose={() => {
            setSharing(null);
          }}
        />
      )}
      {isAiOpen && (
        <AiPromptsDialog
          recipient={recipient}
          onApply={(plan) => {
            actions.applyAiPlan(id, plan);
          }}
          onClose={() => {
            setIsAiOpen(false);
          }}
        />
      )}

      {mergingTheme !== undefined && (
        <ThemeMergeDialog
          theme={mergingTheme}
          others={data.themes.filter(
            ({ id: other }) => other !== mergingTheme.id,
          )}
          onMerge={(intoId, themeName) => {
            setMergingThemeId(null);
            runUndoable(t('theme.merged', { name: themeName }), () => {
              actions.mergeThemes(mergingTheme.id, intoId, themeName);
            });
          }}
          onClose={() => {
            setMergingThemeId(null);
          }}
        />
      )}

      {detailsIdea !== undefined && (
        <IdeaDetailsDialog
          recipientId={id}
          idea={detailsIdea}
          members={members}
          onClose={() => {
            onDetailsIdChange(null);
          }}
        />
      )}

      {newIdeaId === null && (
        <AddButton
          testId="idea-add"
          label={t('card.addOption')}
          onClick={() => {
            const ideaId = createId();
            actions.addIdea(id, createIdeaDraft(), ideaId);
            setNewIdeaId(ideaId);
          }}
          sx={{ mt: 0.5 }}
        />
      )}
    </article>
  );
};

export type RecipientCardProps = Props;
export default RecipientCard;
