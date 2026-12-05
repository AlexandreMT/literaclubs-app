// The signed-in user's own profile page: profile fields plus e-mail and password date from User/Password.
export type MyProfileDTO = {
  id: string;
  name: string;
  email: string;
  bio: string | null;
  countryCode: string | null;
  city: string | null;
  languages: string[];
  // ISO 8601, UTC
  passwordChangedAt: string;
};
