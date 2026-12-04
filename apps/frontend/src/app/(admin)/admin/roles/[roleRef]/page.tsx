import { RoleDraftEditor } from '@/modules/access';

// Rendered per request under the role's layout, which reads the role: navigations here are not instant.
export const instant = false;

/** C2, C5 and C6: the role draft, from the role the layout read. */
export default function RoleDraftPage() {
  return <RoleDraftEditor />;
}
