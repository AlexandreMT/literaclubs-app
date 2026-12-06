---
trigger: glob
globs: '**/modules/**, **/apps/backend/prisma/**'
description: 'User Holds Login Data Only; Profile and Password History Are Separate'
---

<!-- Generated from .claude/rules/domain/identity-vs-profile.md by .agents/scripts/sync-claude-rules.mjs — edit the source file and re-run the script -->

# User Holds Login Data Only; Profile and Password History Are Separate

`user` holds only what is needed to sign in (email, account state, timestamps). Name, avatar and other display data live in `profile`, whose `id` is the user's id (primary key and foreign key). Passwords live in their own table with their own `id`, a `user_id` and no `updated_at`: each change inserts a row, and the current password is the one with the greatest `created_at`. A password column on `user` loses the history, and display data on `user` couples sign-in to presentation.

## Incorrect

Display data and a single 1:1 password are tied to the user.

```prisma
model User {
  id        String    @id
  name      String
  email     String    @unique
  avatarUrl String?   @map("avatar_url")
  password  Password?
}

model Password {
  id        String   @id
  value     String
  updatedAt DateTime @updatedAt @map("updated_at")
  user      User     @relation(fields: [id], references: [id])
}
```

## Correct

`user` has login data, `profile` shares its id, and passwords are an append-only history.

```prisma
model User {
  id        String     @id
  email     String     @unique
  passwords Password[]
  profile   Profile?
}

model Password {
  id        String   @id
  userId    String   @map("user_id")
  value     String
  createdAt DateTime @default(now()) @map("created_at") @db.Timestamptz(3)
  user      User     @relation(fields: [userId], references: [id], onDelete: Cascade)

  @@index([userId, createdAt(sort: Desc)])
}

model Profile {
  id        String  @id
  name      String
  avatarUrl String? @map("avatar_url")
  user      User    @relation(fields: [id], references: [id], onDelete: Cascade)
}
```

## Reference (example paths)

- `apps/backend/prisma/models/account.model.prisma`
