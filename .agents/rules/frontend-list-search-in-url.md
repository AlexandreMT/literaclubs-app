---
trigger: glob
globs: '**/apps/frontend/src/**/*.tsx'
description: "A List's Search Box Lives in the URL"
---

<!-- Generated from .claude/rules/frontend/list-search-in-url.md by .agents/scripts/sync-claude-rules.mjs — edit the source file and re-run the script -->

# A List's Search Box Lives in the URL

The search box of a list is bound to the `?search=` query parameter: typing updates the field at once and, after a short pause, `router.replace` writes the term to the URL (`{ scroll: false }`); the server page reads `searchParams.search` and asks the API. Kept in local state, the search is lost on reload, cannot be shared or linked, and filters only what the page already loaded.

## Incorrect

The term lives in state and filters the rows already in the browser.

```tsx
const [search, setSearch] = useState('');
const shown = team.filter((member) => member.account.name.includes(search));
```

## Correct

The term goes to the URL, and the server page answers the filtered list.

```tsx
useEffect(() => {
  const term = value.trim();
  if (term === sent) return;
  const timer = setTimeout(
    () => router.replace(term ? `${path}?search=${encodeURIComponent(term)}` : path, { scroll: false }),
    SEARCH_DELAY_MS,
  );
  return () => clearTimeout(timer);
}, [value, sent]);
```

## Reference (example paths)

- `apps/frontend/src/modules/access/components/team-list.component.tsx`
- `apps/frontend/src/app/(private)/admin/roles/people/page.tsx`
