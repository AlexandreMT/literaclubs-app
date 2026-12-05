import { RoleReview } from '@/modules/access';

// Rendered per request under the role's layout, which reads the role: navigations here are not instant.
export const instant = false;

/** C3 and C4: the review of the role draft the layout holds, where the change is applied. */
export default function RoleReviewPage() {
  return <RoleReview />;
}
