import type { Delivery, Idea } from '../types.ts';
import { createId } from './gifts.ts';

/**
 * The ways to get an option: its chosen variant's own, such as one shop's
 * shipping, then the gift's, which hold for any variant.
 */
export const getDeliveries = (idea: Idea): Delivery[] => {
  const chosen = idea.variants.find(({ id }) => id === idea.chosenVariant);
  return [...(chosen?.deliveries ?? []), ...idea.deliveries];
};

/** Picks a delivery, or none with '': its cost is copied to this card. */
export const pickDelivery = (idea: Idea, deliveryId: string): Partial<Idea> => {
  const delivery = getDeliveries(idea).find(({ id }) => id === deliveryId);
  return {
    deliveryId: delivery?.id ?? '',
    deliveryCost: delivery?.amount ?? 0,
  };
};

/**
 * Adds a way to get the option: to its chosen variant, whose shop it likely
 * is, or else to the gift. Shared, like the gift's other details.
 */
export const addDelivery = (
  idea: Idea,
  label: string,
  amount: number,
  id = createId(),
): Partial<Idea> => {
  const delivery: Delivery = { id, label: label.trim(), amount };
  if (idea.chosenVariant === '') {
    return { deliveries: [...idea.deliveries, delivery] };
  }
  return {
    variants: idea.variants.map((variant) =>
      variant.id === idea.chosenVariant ?
        { ...variant, deliveries: [...variant.deliveries, delivery] }
      : variant,
    ),
  };
};

/**
 * Takes a way to get the option off the list. When it was the one picked, the
 * pick goes, but its cost stays: it may have been paid already.
 */
export const removeDelivery = (
  idea: Idea,
  deliveryId: string,
): Partial<Idea> => {
  const without = (list: Delivery[]) =>
    list.filter(({ id }) => id !== deliveryId);
  return {
    deliveries: without(idea.deliveries),
    variants: idea.variants.map((variant) =>
      variant.deliveries.some(({ id }) => id === deliveryId) ?
        { ...variant, deliveries: without(variant.deliveries) }
      : variant,
    ),
    ...(idea.deliveryId === deliveryId && { deliveryId: '' }),
  };
};
