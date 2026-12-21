import data from './thirdPartyLicensesData.json';

export type ThirdPartyLicense = {
  id: string;
  name: string;
  version: string | null;
  license: string | null;
  copyright: string | null;
  repository: string | null;
  licenseTextId: string | null;
  licenseUrls: string[];
};

const LICENSE_TEXTS: Readonly<Record<string, string>> = data.texts;

export const THIRD_PARTY_LICENSES: readonly ThirdPartyLicense[] = data.packages;

function toSortKey(name: string): string {
  return name.replace(/^@/, '').toLowerCase();
}

export function compareLicenseNames(left: string, right: string): number {
  const leftKey = toSortKey(left);
  const rightKey = toSortKey(right);

  if (leftKey === rightKey) {
    return 0;
  }

  return leftKey < rightKey ? -1 : 1;
}

export function findThirdPartyLicense(id: string): ThirdPartyLicense | null {
  return THIRD_PARTY_LICENSES.find((entry) => entry.id === id) ?? null;
}

export function readLicenseText(entry: ThirdPartyLicense): string | null {
  return entry.licenseTextId === null ? null : (LICENSE_TEXTS[entry.licenseTextId] ?? null);
}
