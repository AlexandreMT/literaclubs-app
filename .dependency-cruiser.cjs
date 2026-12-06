/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'no-circular',
      severity: 'error',
      comment: 'Circular dependencies are forbidden across shared kernel, domain modules, backend, and frontend.',
      from: {
        path: '^(?:packages/[^/]+/src|modules/[^/]+/src|apps/backend/src|apps/frontend/src)',
      },
      to: {
        circular: true,
      },
    },
    {
      name: 'shared-kernel-pure',
      severity: 'error',
      comment: 'packages/shared/src must stay pure: no modules/*, apps/*, or framework/infra libraries.',
      from: {
        path: '^packages/shared/src',
      },
      to: {
        path: '(?:^modules/|^apps/|@literaclubs/(?!shared\\b)|(?:^|node_modules/)(?:@nestjs/|@prisma/|next(?:/|$)|react(?:/|$)|react-dom(?:/|$)|bcrypt(?:/|$)|nodemailer(?:/|$)))',
      },
    },
    {
      name: 'domain-modules-pure',
      severity: 'error',
      comment: 'modules/*/src must stay framework-free: no apps/* or framework/infra libraries.',
      from: {
        path: '^modules/[^/]+/src',
      },
      to: {
        path: '(?:^apps/|(?:^|node_modules/)(?:@nestjs/|@prisma/|next(?:/|$)|react(?:/|$)|react-dom(?:/|$)|bcrypt(?:/|$)|nodemailer(?:/|$)))',
      },
    },
    {
      name: 'notification-domain-agnostic',
      severity: 'error',
      comment: 'modules/notification/src must not depend on any other business domain module.',
      from: {
        path: '^modules/notification/src',
      },
      to: {
        path: '(?:^modules/(?!notification/)|@literaclubs/(?!shared\\b|notification\\b))',
      },
    },
    {
      name: 'domain-cross-module-types-only',
      severity: 'error',
      comment: 'Cross-module imports inside modules/<A>/src (excluding tests) must be type-only contracts.',
      from: {
        path: '^modules/([^/]+)/src',
        pathNot: '__tests__',
      },
      to: {
        path: '(?:^modules/(?!$1/)|@literaclubs/(?!shared\\b|$1\\b))',
        dependencyTypesNot: ['type-only'],
      },
    },
    {
      name: 'backend-module-public-api-only',
      severity: 'error',
      comment: 'Backend modules may import another backend module only through its public index.ts barrel.',
      from: {
        path: '^apps/backend/src/modules/([^/]+)/',
        pathNot: '__tests__',
      },
      to: {
        path: '^apps/backend/src/modules/(?!$1/)[^/]+/',
        pathNot: '^apps/backend/src/modules/[^/]+/index\\.ts$',
      },
    },
    {
      name: 'backend-shared-no-modules',
      severity: 'error',
      comment: 'apps/backend/src/shared and apps/backend/src/db must never import backend or domain modules.',
      from: {
        path: '^apps/backend/src/(?:shared|db)/',
      },
      to: {
        path: '(?:^apps/backend/src/modules/|@literaclubs/(?!shared\\b))',
      },
    },
    {
      name: 'frontend-no-cross-module-imports',
      severity: 'error',
      comment: 'Frontend modules must never import another frontend module; compose in app/ or proxy.ts instead.',
      from: {
        path: '^apps/frontend/src/modules/([^/]+)/',
      },
      to: {
        path: '^apps/frontend/src/modules/(?!$1/)',
      },
    },
    {
      name: 'frontend-shared-no-modules',
      severity: 'error',
      comment: 'apps/frontend/src/shared must never import frontend or business domain modules.',
      from: {
        path: '^apps/frontend/src/shared/',
      },
      to: {
        path: '(?:^apps/frontend/src/modules/|@literaclubs/(?!shared\\b))',
      },
    },
  ],
  options: {
    tsPreCompilationDeps: 'specify',
    tsConfig: {
      fileName: 'apps/frontend/tsconfig.json',
    },
    preserveSymlinks: true,
    combinedDependencies: true,
    doNotFollow: {
      path: ['node_modules'],
    },
    exclude: {
      // Workspace build output only: `@literaclubs/*` imports resolve into `node_modules/@literaclubs/<m>/dist/`
      // and must stay in the graph so the cross-package rules can see them.
      path: '^(?:apps|modules|packages(?:/config)?)/[^/]+/(?:dist|\\.next|coverage|\\.turbo)/',
    },
    enhancedResolveOptions: {
      exportsFields: ['exports'],
      conditionNames: ['import', 'require', 'node', 'default', 'types'],
      mainFields: ['types', 'typings', 'main'],
    },
    reporterOptions: {
      text: {
        highlightFocused: true,
      },
    },
  },
};
