/** Limits a creator's monthly membership price must stay inside, in so'm. Shared by the form and the server. */
export const SUBSCRIPTION_PRICE = { min: 19_000, max: 49_000 } as const;
/** A membership can be renewed once this few days are left, so nobody pays far ahead by mistake. */
export const RENEW_WITHIN_DAYS = 7;

export const isSubscriptionPrice = (n: number) => Number.isInteger(n) && n >= SUBSCRIPTION_PRICE.min && n <= SUBSCRIPTION_PRICE.max;
