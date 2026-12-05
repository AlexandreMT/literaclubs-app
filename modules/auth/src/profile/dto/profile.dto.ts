// What reads answer to the API: plain fields, no entity or Prisma types (see dto-shape).
export type ProfileDTO = {
  id: string;
  name: string;
  avatarUrl?: string;
  bio?: string;
  countryCode?: string;
  city?: string;
  languages: string[];
};
