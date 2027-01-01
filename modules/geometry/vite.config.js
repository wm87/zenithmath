export default ({ mode }) => ({
  base: process.env.ZENITHMATH_GITHUB_PAGES === 'true'
    ? '/zenithmath/geometry/'
    : mode === 'embedded'
      ? '/geometry/'
      : '/',
  build: {
    modulePreload: {
      resolveDependencies(_filename, dependencies) {
        return dependencies.filter((dependency) => !dependency.includes('three.core-'));
      },
    },
  },
});
