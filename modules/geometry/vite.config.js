export default {
  build: {
    modulePreload: {
      resolveDependencies(_filename, dependencies) {
        return dependencies.filter((dependency) => !dependency.includes('three.core-'));
      },
    },
  },
};
