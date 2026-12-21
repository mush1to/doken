import { describe, expect, it } from '@jest/globals';
import manifest from '../../../package.json';
import { compareLicenseNames, readLicenseText, THIRD_PARTY_LICENSES } from './thirdPartyLicenses';

describe('サードパーティのライセンス一覧', () => {
  it('パッケージ名の A→Z 順に並び、package.json の dependencies を版まで一致させて全件含む', () => {
    const names = THIRD_PARTY_LICENSES.map((entry) => entry.name);
    const sorted = [...names];

    sorted.sort(compareLicenseNames);
    const listed = new Set(THIRD_PARTY_LICENSES.map((entry) => `${entry.name}@${entry.version}`));
    const prodDependencies = Object.entries(manifest.dependencies)
      .filter(([, spec]) => !spec.startsWith('file:'))
      .map(([name, spec]) => `${name}@${spec}`);

    expect(names).toEqual(sorted);
    expect(prodDependencies.filter((dependency) => !listed.has(dependency))).toEqual([]);
  });

  it('全エントリにライセンス種別があり、本文か出典 URL の少なくとも一方を持つ', () => {
    const lacking = THIRD_PARTY_LICENSES.filter(
      (entry) =>
        entry.license === null ||
        entry.license.length === 0 ||
        (readLicenseText(entry) === null && entry.licenseUrls.length === 0),
    ).map((entry) => entry.id);

    expect(lacking).toEqual([]);
  });
});
