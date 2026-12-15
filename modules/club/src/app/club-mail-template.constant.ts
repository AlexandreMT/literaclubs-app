export const CLUB_MAIL_TEMPLATES = {
  JOIN_REQUEST_RECEIVED: 'club.joinRequestReceived',
  JOIN_REQUEST_APPROVED: 'club.joinRequestApproved',
} as const;

/** The cover a club without one shows in e-mail: JPEG, since mail clients do not render WebP. */
export const CLUB_MAIL_DEFAULT_COVER_PATH = '/images/club-cover-default.jpg';
