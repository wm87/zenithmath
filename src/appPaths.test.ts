import { describe, expect, it } from 'vitest';
import { appPath, appRoute } from './appPaths';

describe('application base paths', () => {
  it('prefixes internal links with the deployment path', () => {
    expect(appPath('/modules/geometry', '/zenithmath/')).toBe('/zenithmath/modules/geometry');
  });

  it('strips the deployment path before matching application routes', () => {
    expect(appRoute('/zenithmath/modules/geometry/', '/zenithmath/')).toBe('/modules/geometry');
    expect(appRoute('/zenithmath/', '/zenithmath/')).toBe('/');
  });

  it('preserves root-hosted routes', () => {
    expect(appPath('/modules/geometry', '/')).toBe('/modules/geometry');
    expect(appRoute('/modules/geometry/', '/')).toBe('/modules/geometry');
  });
});
