module.exports = {
  forbidden: [
    {
      name: 'no-circular-dependencies',
      severity: 'error',
      from: { pathNot: '\\.(test|spec)\\.[cm]?[jt]sx?$' },
      to: { circular: true },
    },
    {
      name: 'domain-has-no-framework-or-io-dependencies',
      severity: 'error',
      from: { path: '^src/domain/', pathNot: '\\.(test|spec)\\.[cm]?[jt]sx?$' },
      to: { path: '^src/(application|infrastructure|store|features|shared|components)/|^src/(App|main)' },
    },
    {
      name: 'application-depends-on-domain-only',
      severity: 'error',
      from: { path: '^src/application/', pathNot: '\\.(test|spec)\\.[cm]?[jt]sx?$' },
      to: { path: '^src/(infrastructure|store|features|shared|components)/|^src/(App|main)' },
    },
    {
      name: 'store-does-not-depend-on-infrastructure-or-ui',
      severity: 'error',
      from: { path: '^src/store/' },
      to: { path: '^src/(infrastructure|features|shared|components)/|^src/(App|main)' },
    },
    {
      name: 'shared-does-not-depend-on-domain-or-features',
      severity: 'error',
      from: { path: '^src/shared/' },
      to: { path: '^src/(domain|application|infrastructure|store|features|components)/|^src/(App|main)' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: { extensions: ['.ts', '.tsx', '.js', '.jsx', '.json'] },
  },
};
