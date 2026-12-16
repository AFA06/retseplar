import { BRAND_NAME } from "@/lib/brand";

export const PLATFORM_CONFIG = {
  name: BRAND_NAME,
  urls: {
    recipes: "/recipes",
    login: "/auth/login",
    signup: "/auth/signup",
    account: "/account",
    shopping: "/shopping",
  },
  creator: {
    /** For now creators keep the whole price: they bring their audience, which is the platform's marketing. */
    foundingCommissionRate: 0,
    standardCommissionRate: 0,
    foundingCreatorCount: 10,
  },
  pricing: {
    currency: "UZS",
    examples: [10000, 20000],
  },
  supportedLocales: ["uz", "ru", "en", "kz"] as const,
  defaultLocale: "uz" as const,
} as const;

export type SupportedLocale = (typeof PLATFORM_CONFIG.supportedLocales)[number];

/** Link labels are message keys: translate them with t(label). */
export const NAVIGATION_LINKS = {
  public: [
    { label: "nav.home", href: "/" },
    { label: "nav.recipes", href: PLATFORM_CONFIG.urls.recipes },
    { label: "nav.community", href: "/community" },
  ],
  footer: {
    product: [{ label: "nav.recipes", href: PLATFORM_CONFIG.urls.recipes }, { label: "nav.community", href: "/community" }],
    legal: [
      { label: "nav.terms", href: "/terms" },
      { label: "nav.privacy", href: "/privacy" },
    ],
  },
} as const;

/** Telegram account (without @) that helps people who forgot their password: it issues a temporary one from the admin panel. */
export const SUPPORT_TELEGRAM = "xusnida_azim";
